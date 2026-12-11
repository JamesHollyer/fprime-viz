import { spawnSync } from 'node:child_process';
import { isAbsolute, join, relative } from 'node:path';
import type { Provenance } from '../src/core/version.ts';
import { real, under } from './discover.ts';

function run(cwd: string, argv: string[], input?: string): { status: number | null; stdout: string; stderr: string } {
  const r = spawnSync('git', ['-C', cwd, ...argv], { encoding: 'utf8', input, maxBuffer: 1 << 28 });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr || r.error?.message || '' };
}

function git(cwd: string, ...argv: string[]): string {
  const r = run(cwd, argv);
  if (r.status !== 0) throw new Error(`git ${argv.join(' ')} failed in ${cwd}: ${r.stderr.trim()}`);
  return r.stdout.trimEnd();
}

function maybeGit(cwd: string, ...argv: string[]): string | undefined {
  const r = run(cwd, argv);
  return r.status === 0 ? r.stdout.trimEnd() : undefined;
}

export function normalizeRepo(url: string): string {
  let u = url.trim();
  u = u.replace(/^[a-z+]+:\/\//, '');
  u = u.replace(/^[^@/]+@/, '');
  const scp = /^([^/:]+):(?!\d+\/)(.*)$/.exec(u);
  if (scp) u = `${scp[1]}/${scp[2]}`;
  u = u.replace(/^([^/:]+):\d+\//, '$1/');
  u = u.replace('/scm/', '/');
  u = u.replace(/\/+$/, '').replace(/\.git$/, '');
  return u.toLowerCase();
}

function ignored(top: string, paths: string[]): Set<string> {
  const subs = (maybeGit(top, 'submodule', 'status', '--recursive') ?? '').split('\n')
    .map(l => l.trim().split(/\s+/)[1]).filter(Boolean).map(s => join(top, s));
  const byRepo = new Map<string, string[]>();
  for (const p of paths) {
    const owner = subs.filter(s => under(p, s)).sort((a, b) => b.length - a.length)[0] ?? top;
    byRepo.set(owner, [...(byRepo.get(owner) ?? []), p]);
  }
  const out = new Set<string>();
  for (const [repo, ps] of byRepo) {
    const r = run(repo, ['check-ignore', '--stdin', '-z'], ps.join('\0'));
    for (const n of r.stdout.split('\0').filter(Boolean)) out.add(isAbsolute(n) ? n : real(join(repo, n)));
  }
  return out;
}

export function provenance(project: string, files: string[], given: { repo?: string; branch?: string } = {}): Provenance {
  const shown = maybeGit(project, 'rev-parse', '--show-toplevel');
  if (!shown) throw new Error(`${project} is not in a git repository: a version is a repository and a commit`);
  const top = real(shown);
  const dirty = git(top, 'status', '--porcelain', '--untracked-files=no');
  if (dirty) throw new Error(`the working tree has uncommitted changes; commit or stash them first:\n  ${dirty.split('\n').slice(0, 5).join('\n  ')}`);
  const tracked = new Set(git(top, 'ls-files', '-z', '--recurse-submodules').split('\0').filter(Boolean).map(n => join(top, n)));
  const candidates = files.filter(f => under(f, top) && !tracked.has(f));
  const skip = candidates.length ? ignored(top, candidates) : new Set<string>();
  const untracked = candidates.filter(f => !skip.has(f));
  if (untracked.length) {
    throw new Error(`${untracked.length} FPP file(s) the build uses are not committed:\n  ${untracked.slice(0, 5).map(f => relative(top, f)).join('\n  ')}`);
  }
  const remote = given.repo ?? maybeGit(top, 'remote', 'get-url', 'origin');
  if (!remote) throw new Error('the repository has no remote named origin; pass --repo <name>');
  const branch = given.branch ?? maybeGit(top, 'rev-parse', '--abbrev-ref', 'HEAD');
  const [committedAt = '', author = '', message = ''] = git(top, 'log', '-1', '--format=%cI%x00%an%x00%s').split('\0');
  return {
    repo: given.repo ?? normalizeRepo(remote),
    commit: git(top, 'rev-parse', 'HEAD'),
    branch: !branch || branch === 'HEAD' ? null : branch,
    tags: (maybeGit(top, 'tag', '--points-at', 'HEAD') ?? '').split('\n').filter(Boolean),
    committedAt, author, message,
  };
}
