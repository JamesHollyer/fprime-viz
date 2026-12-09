#!/usr/bin/env python3
import argparse
import io
import json
import os
import re
import ssl
import subprocess
import sys
import tarfile
import time
import urllib.error
import urllib.request

FORMAT = "fprime-viz/bundle"
FORMAT_VERSION = 1
BUILD_PREFIX = "build-fprime-automatic-"
META = {"fpp-source-list", "fpp-import-list", "sub-directories.fprime-util",
        "fprime-source-locations.fprime-util", "locs.fpp"}
SKIP = {"CMakeFiles", "fpp-cache", "lib", "bin"}
INCLUDE = re.compile(r'^\s*include\s+"([^"]+)"', re.M)
MAX_FILES = 50000


def fail(message, code=1):
    print(f"pack: {message}", file=sys.stderr)
    sys.exit(code)


def real(path):
    return os.path.realpath(os.path.abspath(path))


def under(path, root):
    return path == root or path.startswith(root.rstrip("/") + "/")


def lines(path):
    if not os.path.exists(path):
        return []
    with open(path, encoding="utf-8", errors="replace") as f:
        return [l.strip() for l in f if l.strip() and not l.strip().startswith("#")]


def is_cache(path):
    return os.path.isdir(path) and (os.path.exists(os.path.join(path, "locs.fpp"))
                                    or os.path.exists(os.path.join(path, "CMakeCache.txt")))


def find_build(start, wanted):
    if wanted and is_cache(wanted):
        return real(wanted)
    d = real(start)
    while True:
        if os.path.isdir(d):
            found = sorted(n for n in os.listdir(d) if n.startswith(BUILD_PREFIX) and is_cache(os.path.join(d, n)))
            if found:
                if wanted:
                    if BUILD_PREFIX + wanted not in found:
                        fail(f"no build cache for {wanted!r} in {d}; found: {', '.join(n[len(BUILD_PREFIX):] for n in found)}")
                    return os.path.join(d, BUILD_PREFIX + wanted)
                if BUILD_PREFIX + "native" in found:
                    return os.path.join(d, BUILD_PREFIX + "native")
                return max((os.path.join(d, n) for n in found), key=os.path.getmtime)
        parent = os.path.dirname(d)
        if parent == d:
            return None
        d = parent


def walk_cache(build):
    for d, dirs, files in os.walk(build):
        rel = os.path.relpath(d, build)
        dirs[:] = sorted(x for x in dirs if x not in SKIP and not x.startswith(".")
                         and not (rel == "." and x.startswith("sub-build-")))
        yield d, files


def file_list(path):
    with open(path, encoding="utf-8", errors="replace") as f:
        return [real(p.strip()) for p in f.read().split(";") if p.strip()]


def deployments_of(build, project):
    found = []
    for d, files in walk_cache(build):
        if d == build or "build-targets.fprime-util" not in files or "fpp-source-list" in files:
            continue
        if not lines(os.path.join(d, "build-targets.fprime-util")):
            continue
        rel = os.path.relpath(d, build)
        if not os.path.isdir(os.path.join(project, rel)):
            continue
        if any("fpp-source-list" in f for _, f in walk_cache(d)):
            found.append(rel)
    return found


def git(cwd, *argv, check=True):
    r = subprocess.run(["git", "-C", cwd, *argv], capture_output=True, text=True)
    if check and r.returncode != 0:
        fail(f"git {' '.join(argv)} failed in {cwd}: {r.stderr.strip()}")
    return r.stdout.strip() if r.returncode == 0 else None


def normalize_repo(url):
    u = url.strip()
    u = re.sub(r"^[a-z+]+://", "", u)
    u = re.sub(r"^[^@/]+@", "", u)
    m = re.match(r"^([^/:]+):(?!\d+/)(.*)$", u)
    if m:
        u = f"{m.group(1)}/{m.group(2)}"
    u = re.sub(r"^([^/:]+):\d+/", r"\1/", u)
    u = re.sub(r"/scm/", "/", u, count=1)
    u = re.sub(r"\.git$", "", u.rstrip("/"))
    return u.lower()


def provenance(project, files, repo_override):
    top = git(project, "rev-parse", "--show-toplevel", check=False)
    if not top:
        fail(f"{project} is not in a git repository: a version is a repository and a commit")
    top = real(top)
    dirty = subprocess.run(["git", "-C", top, "status", "--porcelain", "--untracked-files=no"], capture_output=True, text=True).stdout.rstrip()
    if dirty:
        shown = "\n  ".join(dirty.splitlines()[:5])
        fail(f"the working tree has uncommitted changes; commit or stash them first:\n  {shown}")
    tracked = set()
    out = subprocess.run(["git", "-C", top, "ls-files", "-z", "--recurse-submodules"], capture_output=True).stdout
    for name in out.decode("utf-8", "replace").split("\0"):
        if name:
            tracked.add(os.path.join(top, name))
    candidates = [f for f in files if under(f, top) and f not in tracked]
    skip = ignored(top, candidates)
    untracked = [f for f in candidates if f not in skip]
    if untracked:
        shown = "\n  ".join(os.path.relpath(f, top) for f in untracked[:5])
        fail(f"{len(untracked)} FPP file(s) the build uses are not committed:\n  {shown}")
    remote = repo_override or git(top, "remote", "get-url", "origin", check=False)
    if not remote:
        fail("the repository has no remote named origin; pass --repo <name>")
    commit = git(top, "rev-parse", "HEAD")
    branch = git(top, "rev-parse", "--abbrev-ref", "HEAD", check=False)
    tags = [t for t in (git(top, "tag", "--points-at", "HEAD", check=False) or "").splitlines() if t]
    log = git(top, "log", "-1", "--format=%cI%x00%an%x00%s").split("\0")
    return {
        "repo": repo_override or normalize_repo(remote),
        "commit": commit,
        "branch": None if branch in (None, "HEAD") else branch,
        "tags": tags,
        "committedAt": log[0],
        "author": log[1],
        "message": log[2],
    }


def ignored(top, paths):
    subs = [os.path.join(top, l.split()[1]) for l in (git(top, "submodule", "status", "--recursive", check=False) or "").splitlines() if len(l.split()) > 1]
    by_repo = {}
    for p in paths:
        owner = max((s for s in subs if under(p, s)), key=len, default=top)
        by_repo.setdefault(owner, []).append(p)
    out = set()
    for repo, ps in by_repo.items():
        r = subprocess.run(["git", "-C", repo, "check-ignore", "--stdin", "-z"], input="\0".join(ps).encode(), capture_output=True)
        out.update(real(os.path.join(repo, n)) if not os.path.isabs(n) else n for n in r.stdout.decode("utf-8", "replace").split("\0") if n)
    return out


def collect(build, project, roots):
    metas, fpps = [], set()
    for d, files in walk_cache(build):
        for n in sorted(files):
            if n in META:
                metas.append(os.path.join(d, n))
                if n in ("fpp-source-list", "fpp-import-list"):
                    fpps.update(file_list(os.path.join(d, n)))
    todo = list(fpps)
    while todo:
        f = todo.pop()
        if not os.path.isfile(f):
            continue
        with open(f, encoding="utf-8", errors="replace") as h:
            text = h.read()
        for inc in INCLUDE.findall(text):
            p = real(os.path.join(os.path.dirname(f), inc))
            if p not in fpps:
                fpps.add(p)
                todo.append(p)
    missing = sorted(f for f in fpps if not os.path.isfile(f))
    if missing:
        fail(f"{len(missing)} file(s) in the build cache no longer exist ({', '.join(os.path.basename(m) for m in missing[:3])}); run \"fprime-util generate\" again")
    fpps |= config_sources(build, roots, metas, fpps)
    outside = sorted(f for f in fpps if not any(under(f, r) for r in roots))
    if outside:
        fail(f"{len(outside)} FPP file(s) lie outside the project and its source locations: {', '.join(outside[:3])}")
    return metas, sorted(fpps)


def config_sources(build, roots, metas, fpps):
    dirs = {real(l) for m in metas if os.path.basename(m) == "sub-directories.fprime-util" for l in lines(m)}
    found = set()
    for f in fpps:
        if not under(f, build):
            continue
        name = os.path.basename(f)
        parts = os.path.relpath(f, build).split(os.sep)
        spots = [os.path.join(d, name) for d in dirs]
        spots += [os.path.join(r, *parts) for r in roots] + [os.path.join(r, *parts[1:]) for r in roots if len(parts) > 1]
        found.update(p for p in map(real, spots) if os.path.isfile(p) and not under(p, build))
    return found


def viz_files(project, deps):
    out = []
    for d in dict.fromkeys([project] + [os.path.join(project, r) for r in deps]):
        if os.path.isdir(d):
            out += [os.path.join(d, n) for n in sorted(os.listdir(d)) if n.endswith(".viz.yaml")]
    return out


def fpp_pin(roots):
    for r in roots:
        if os.path.isdir(os.path.join(r, "Fw")) and os.path.isdir(os.path.join(r, "Svc")):
            for l in lines(os.path.join(r, "requirements.txt")):
                m = re.match(r"^fprime-fpp==([^\s;]+)", l)
                if m:
                    return m.group(1)
    return None


def pack(dirs, wanted_build, repo_override):
    build = find_build(dirs[0], wanted_build)
    if not build:
        fail(f"{dirs[0]} is not inside a generated F Prime project; run \"fprime-util generate\" first")
    project = os.path.dirname(build)
    roots = [real(l if os.path.isabs(l) else os.path.join(build, l))
             for l in lines(os.path.join(build, "fprime-source-locations.fprime-util"))]
    roots = [r for r in dict.fromkeys([project] + roots) if os.path.isdir(r)]
    named = [real(d) for d in dirs if real(d) != project]
    for d in named:
        if not under(d, project):
            fail(f"{d} is not inside the project at {project}")
    deps = [os.path.relpath(d, project) for d in named] or deployments_of(build, project)
    if not deps:
        fail("found no deployment in the build cache; name the deployment directories")
    metas, fpps = collect(build, project, roots)
    groups = viz_files(project, deps)
    if len(metas) + len(fpps) > MAX_FILES:
        fail(f"the bundle would hold {len(metas) + len(fpps)} files; the limit is {MAX_FILES}")
    meta = provenance(project, [f for f in fpps if not under(f, build)], repo_override)
    order = sorted(range(len(roots)), key=lambda i: -len(roots[i]))

    def place(path):
        i = next(i for i in order if under(path, roots[i]))
        return f"roots/{i}/{os.path.relpath(path, roots[i])}"

    def rewrite(data):
        for i in order:
            data = data.replace(roots[i].encode(), f"@FPVIZ_ROOT_{i}@".encode())
        return data

    manifest = {
        "format": FORMAT,
        "formatVersion": FORMAT_VERSION,
        **meta,
        "roots": [os.path.basename(r) for r in roots],
        "project": 0,
        "build": os.path.basename(build),
        "deployments": deps,
        "fppVersion": fpp_pin(roots),
        "packedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz", format=tarfile.PAX_FORMAT) as t:
        def add(name, data):
            info = tarfile.TarInfo(name)
            info.size = len(data)
            info.mtime = 0
            t.addfile(info, io.BytesIO(data))
        add("manifest.json", json.dumps(manifest, indent=2).encode())
        for path in metas + fpps + groups:
            with open(path, "rb") as f:
                add(place(path), rewrite(f.read()))
    return manifest, buf.getvalue(), len(metas) + len(fpps)


def context(args):
    if args.insecure:
        return ssl._create_unverified_context()
    if args.cacert:
        return ssl.create_default_context(cafile=args.cacert)
    return None


def request(url, args, data=None, method="GET"):
    headers = {"accept": "application/json"}
    if data is not None:
        headers["content-type"] = "application/gzip"
    token = args.token or os.environ.get("FPVIZ_UPLOAD_TOKEN")
    if token:
        headers["authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, context=context(args), timeout=120) as r:
            return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        body = e.read()
        try:
            return e.code, json.loads(body)
        except ValueError:
            return e.code, {"error": body.decode("utf-8", "replace")[:500]}
    except urllib.error.URLError as e:
        fail(f"could not reach {url}: {e.reason}")


def upload(server, data, args):
    base = server.rstrip("/")
    status, body = request(f"{base}/api/versions", args, data, "POST")
    if status == 409:
        print(f"pack: this version is already on the server: {base}{body.get('url', '')}")
        return
    if status != 202:
        fail(f"upload refused ({status}): {body.get('error', body)}")
    job = body["job"]
    print(f"pack: uploaded; the server is exporting it (job {job['id']})")
    while job["state"] in ("queued", "running"):
        time.sleep(2)
        _, body = request(f"{base}/api/jobs/{job['id']}", args)
        job = body["job"]
    if job["state"] != "done":
        fail(f"the server could not export this version:\n{job.get('error', '')}")
    print(f"pack: ready at {base}{job['url']}")


def main():
    p = argparse.ArgumentParser(prog="pack.py", description="Packs the FPP files an F Prime build uses into a bundle for an fprime-viz host.")
    p.add_argument("dirs", nargs="*", default=["."], help="the project, or its deployment directories (default: here)")
    p.add_argument("--build", help="build cache platform, as in build-fprime-automatic-<platform> (default: native)")
    p.add_argument("--repo", help="repository name, when origin is missing or should not be used")
    p.add_argument("-o", "--output", help="write the bundle to this file")
    p.add_argument("--upload", metavar="URL", help="upload the bundle to the fprime-viz host at URL")
    p.add_argument("--token", help="upload token (default: $FPVIZ_UPLOAD_TOKEN)")
    p.add_argument("--cacert", help="CA certificate file for a host with its own certificate")
    p.add_argument("--insecure", action="store_true", help="do not check the host's certificate")
    args = p.parse_args()
    if not args.output and not args.upload:
        p.error("pass -o <file>, --upload <url>, or both")
    manifest, data, count = pack(args.dirs, args.build, args.repo)
    print(f"pack: {manifest['repo']} @ {manifest['commit'][:12]}: {len(manifest['deployments'])} deployment(s), {count} files, {len(data) // 1024} KiB")
    if args.output:
        with open(args.output, "wb") as f:
            f.write(data)
        print(f"pack: wrote {args.output}")
    if args.upload:
        upload(args.upload, data, args)


if __name__ == "__main__":
    main()
