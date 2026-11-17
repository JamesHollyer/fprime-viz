#!/usr/bin/env node
// fprime-viz: export topology models, open the viewer, and summarise changes.

import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { release, tmpdir } from 'node:os';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import type { Sidecar } from '../src/core/groups.ts';
import type { Model } from '../src/core/model.ts';
import { summarise } from '../src/core/summary.ts';
import { unify } from '../src/core/unified.ts';
import { discover } from './discover.ts';

const here = dirname(fileURLToPath(import.meta.url));
// Two layouts: the source tree (this file in viewer/bin), and a packaged release
// (this file bundled into lib/ beside the jars; see tools/package.sh)
const packaged = existsSync(join(here, 'fpp-to-model.jar'));
const repo = resolve(here, '../..');
const dist = packaged ? join(here, 'viewer') : resolve(here, '../dist');
const exporterTool = packaged ? resolve(here, '../bin/fpp-to-model') : join(repo, 'tools/bin/fpp-to-model');
const fppVersionFile = packaged ? join(here, 'fpp.version') : join(repo, 'tools/bin/fpp.version');

const USAGE = `fprime-viz: topology viewer for F Prime

Usage:
  fprime-viz view <deployment-dir | model.json> [--groups file]
  fprime-viz diff <before> <after> [--groups file]
      <before> and <after> are deployment directories or model files
  fprime-viz diff --base <git-ref> [deployment-dir] [--groups file]
      compare the deployment as it is now against a git revision
  fprime-viz diff --since <branch> [deployment-dir] [--groups file]
      compare against the point where the current branch left <branch>: what this
      branch changes, whatever has happened on <branch> since
  fprime-viz summary <before> <after>             Markdown summary of the changes
  fprime-viz summary --base <git-ref> | --since <branch> [deployment-dir]
  fprime-viz export <deployment-dir> [-o out-dir] write the model JSON

A deployment directory is any directory inside an F Prime project that has been
generated (fprime-util generate): the deployment's own directory, or the project root.
The FPP files are found through the project's build cache, exactly as the build sees them.
A plain directory of .fpp files with no build cache is scanned instead.

Options:
  --deployment <name>  which deployment to show when the directory holds several
  --build <platform>   which build cache to read (build-fprime-automatic-<platform>), or its path
  --fprime <dir>       F Prime checkout; only needed for a directory with no build cache
                       (default: $FPRIME_ROOT, or upstream/fprime next to this tool)
  --groups <file>      groups file (YAML); defaults to <Deployment>.viz.yaml in the project
  --port <n>           port for the viewer (default 4470)
  --no-open            do not open a browser
`;

interface Args {
  positional: string[];
  flags: Map<string, string | true>;
}

function parseArgs(argv: string[]): Args {
  const positional: string[] = [], flags = new Map<string, string | true>();
  const valued = new Set(['--groups', '--port', '--fprime', '--base', '--since', '--build', '--deployment', '-o']);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (valued.has(a)) flags.set(a, argv[++i] ?? '');
    else if (a.startsWith('-')) flags.set(a, true);
    else positional.push(a);
  }
  return { positional, flags };
}

function die(message: string): never {
  console.error(`fprime-viz: ${message}`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Exporting models
// ---------------------------------------------------------------------------

function note(message: string): void {
  console.error(`fprime-viz: ${message}`);
}

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.') || name.startsWith('build-')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith('.fpp')) out.push(p);
  }
  return out;
}

function fprimeRoot(args: Args): string {
  const root = (args.flags.get('--fprime') as string | undefined) ?? process.env.FPRIME_ROOT ?? join(repo, 'upstream/fprime');
  if (!existsSync(join(root, 'Fw'))) die(`no F Prime checkout at ${root}; pass --fprime <dir> or set FPRIME_ROOT`);
  return resolve(root);
}

/** What the exporter needs to analyse one version of a project */
interface Inputs {
  /** Every FPP file to analyse */
  files: string[];
  /** Source tree roots, used to shorten file names in the model */
  roots: string[];
  /** The F Prime checkout the project builds against, when known */
  fprime?: string;
  /** Where to look for the groups file */
  projectRoot: string;
  /** Set when the files came from an F Prime build cache */
  buildDir?: string;
  /** Out-of-date build cache copies among the files, with the source file each came from */
  copies?: Record<string, string>;
}

/**
 * The FPP files for a project or deployment directory. A generated F Prime project is
 * read through its build cache, which lists exactly the files the build uses. A plain
 * directory of FPP files (no build cache) is scanned, and the framework is added from
 * an F Prime checkout.
 */
function inputsFor(project: string, args: Args): Inputs {
  const dir = resolve(project);
  let found: ReturnType<typeof discover>;
  try {
    found = discover(dir, args.flags.get('--build') as string | undefined);
  } catch (e) {
    die((e as Error).message);
  }
  if (found) {
    for (const n of found.notes) note(n);
    const fprime = (args.flags.get('--fprime') as string | undefined)
      ?? found.roots.find(r => existsSync(join(r, 'Fw')) && existsSync(join(r, 'Svc')));
    return { files: found.files, roots: found.roots, fprime, projectRoot: found.projectRoot, buildDir: found.buildDir, copies: found.copies };
  }
  if (existsSync(join(dir, 'settings.ini')) || existsSync(join(dir, '..', 'settings.ini'))) {
    note(`no F Prime build cache found for ${dir}; scanning for .fpp files, which can miss or double-count files.\n`
      + '  Run "fprime-util generate" in the project for exact results.');
  }
  const fprime = fprimeRoot(args);
  const projectFiles = walk(dir);
  // A project's own configuration files replace the framework's files of the same name
  const overrides = new Set(projectFiles.filter(f => f.split(sep).includes('config')).map(f => basename(f)));
  const framework = ['Fpp', 'Fw', 'Svc', 'Drv', 'Os', 'Utils', 'CFDP', 'default/config', 'cmake/platform/unix/Platform']
    .map(d => join(fprime, d)).filter(existsSync).flatMap(d => walk(d))
    .filter(f => !/\/(test|ut|docs)\//i.test(f) && !/Tester/.test(f))
    .filter(f => !overrides.has(basename(f)));
  return { files: [...framework, ...projectFiles], roots: [fprime, dir], fprime, projectRoot: dir };
}

/** The exporter uses JPL's FPP compiler as a library, so it must match the FPP version
 *  the project builds with. Returns a note for the user when the two differ. */
function fppVersionNote(fprime: string | undefined): string | undefined {
  if (!fprime) return undefined;
  const read = (file: string) => (existsSync(file) ? readFileSync(file, 'utf8') : '');
  const built = read(fppVersionFile).trim();
  const pinned = /^fprime-fpp==([^\s;]+)/m.exec(read(join(fprime, 'requirements.txt')))?.[1];
  if (!pinned || built === pinned) return undefined;
  const what = built ? `was built on FPP ${built}` : 'does not record which FPP version it was built on';
  return `the exporter ${what}, but ${fprime} uses FPP ${pinned}.\n`
    + (packaged
      ? '  Use a release built for that FPP version, or build one from source (tools/build-exporter.sh, then tools/package.sh).'
      : `  To rebuild it to match: tools/build-exporter.sh --fprime ${fprime}`);
}

/** Runs the exporter; returns the model files written, or the compiler's error text */
function runExporter(inputs: Inputs, outDir: string): { models: string[] } | { error: string } {
  const tool = exporterTool;
  if (!existsSync(tool)) die(`exporter not found at ${tool}`);
  mkdirSync(outDir, { recursive: true });
  // The file list can be thousands of long paths: hand it over in a file
  const listFile = join(mkdtempSync(join(tmpdir(), 'fprime-viz-files-')), 'files.txt');
  writeFileSync(listFile, inputs.files.join('\n'));
  try {
    execFileSync(tool, ['-d', outDir, ...inputs.roots.flatMap(r => ['-r', r]), '-f', listFile], {
      stdio: ['ignore', 'ignore', 'pipe'], maxBuffer: 1 << 26,
    });
  } catch (e) {
    const err = e as { stderr?: Buffer };
    return { error: err.stderr?.toString() ?? String(e) };
  }
  return { models: readdirSync(outDir).filter(f => f.endsWith('.model.json')).map(f => join(outDir, f)) };
}

function exportInputs(inputs: Inputs, what: string, outDir: string): string[] {
  const version = fppVersionNote(inputs.fprime);
  if (version) note(`warning: ${version}`);
  const result = runExporter(inputs, outDir);
  if ('error' in result) {
    die(`could not analyse ${what}:\n${result.error}${version ? `\nThis may be the cause: ${version}` : ''}`);
  }
  if (!result.models.length) die(`${what} has no deployment topology`);
  return result.models;
}

/** Picks one deployment's model out of those exported */
function chooseModel(models: string[], what: string, args: Args): Model {
  const all = models.map(f => JSON.parse(readFileSync(f, 'utf8')) as Model);
  const wanted = args.flags.get('--deployment') as string | undefined;
  const names = all.map(m => m.topology);
  let model = all[0];
  if (wanted) {
    const match = all.filter(m => m.topology === wanted || m.topology.split('.').pop() === wanted);
    if (match.length !== 1) die(`${what} has no deployment "${wanted}"; it has: ${names.join(', ')}`);
    model = match[0];
  } else if (all.length > 1) {
    die(`${what} holds ${all.length} deployments: ${names.join(', ')}.\n`
      + '  Point at one deployment\'s directory, or pass --deployment <name>.');
  }
  if (model.schema !== 1) die(`${what} did not give a topology model (schema ${model.schema})`);
  return model;
}

/** Loads a model from a JSON file, or exports one from a project directory */
function loadModel(source: string, args: Args): { model: Model; inputs?: Inputs } {
  if (!existsSync(source)) die(`${source} does not exist`);
  if (!statSync(source).isDirectory()) {
    const model = JSON.parse(readFileSync(source, 'utf8')) as Model;
    if (model.schema !== 1) die(`${source} is not a topology model (schema ${model.schema})`);
    return { model };
  }
  const inputs = inputsFor(source, args);
  const models = exportInputs(inputs, source, mkdtempSync(join(tmpdir(), 'fprime-viz-')));
  return { model: chooseModel(models, source, args), inputs };
}

/** The groups file: --groups, or <Deployment>.viz.yaml in the given directory or the project root */
function loadSidecar(args: Args, model: Model, project?: string, inputs?: Inputs): Sidecar | undefined {
  let file = args.flags.get('--groups') as string | undefined;
  if (!file && project && statSync(project).isDirectory()) {
    const name = `${model.topology.split('.').pop()}.viz.yaml`;
    file = [resolve(project), inputs?.projectRoot].filter((d): d is string => !!d)
      .map(d => join(d, name)).find(existsSync);
  }
  if (!file) return undefined;
  if (!existsSync(file)) die(`groups file ${file} does not exist`);
  return parse(readFileSync(file, 'utf8')) as Sidecar;
}

// ---------------------------------------------------------------------------
// Another revision of the same project
// ---------------------------------------------------------------------------

function git(dir: string, ...argv: string[]): string {
  return execFileSync('git', ['-C', dir, ...argv], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
}

/**
 * The same project at a git revision. Only the working tree has a build cache, so the
 * revision's file list is derived from the current one: each file is taken from the
 * revision, files that did not exist then are dropped, and FPP files deleted since are
 * added back when they sat beside files that are part of the build.
 */
function inputsAtRevision(project: string, ref: string, current: Inputs): { inputs: Inputs; restored: string[] } {
  let top: string;
  try {
    top = realpathSync(git(project, 'rev-parse', '--show-toplevel').trim());
    git(top, 'rev-parse', '--verify', '--quiet', `${ref}^{commit}`);
  } catch {
    die(`${project} is not in a git repository that has a revision named "${ref}"`);
  }
  // FPP sources at the revision, including files that are only ever included (.fppi)
  const old = mkdtempSync(join(tmpdir(), 'fprime-viz-base-'));
  const archive = execFileSync('git', ['-C', top, 'archive', ref, '--', '*.fpp', '*.fppi'], { maxBuffer: 1 << 29 });
  execFileSync('tar', ['-x', '-C', old], { input: archive });
  // Generated include files (git-ignored, written into the source tree by the build)
  // are not in the archive, but files at the revision include them. The revision's own
  // version cannot be had without building it, so the current one stands in.
  const generated = git(top, 'ls-files', '--others', '--ignored', '--exclude-standard', '--', '*.fppi')
    .split('\n').filter(rel => rel.endsWith('.fppi') && !/(^|\/)build-(fprime-automatic-[^/]*|artifacts)\//.test(rel));
  for (const rel of generated) {
    const to = join(old, rel);
    if (existsSync(to)) continue;
    mkdirSync(dirname(to), { recursive: true });
    try { copyFileSync(join(top, rel), to); } catch { /* unreadable: the analysis reports it if it matters */ }
  }

  // Submodules (usually the framework) are not part of the archive: their files are read
  // from the working tree, which is only right if the revision pins the same commit
  const submodules = git(top, 'ls-files', '--stage').split('\n')
    .filter(l => l.startsWith('160000')).map(l => l.split('\t')[1]);
  const inSubmodule = (rel: string) => submodules.find(s => rel === s || rel.startsWith(`${s}/`));
  const used = new Set<string>();

  const within = (f: string) => !relative(top, f).startsWith('..');
  // Files git knows in the working tree: tracked, or new and not ignored. An FPP file
  // inside the repository directory that is neither (an ignored or separately cloned
  // framework or library checkout) is outside this repository's history: read it as it is.
  const known = new Set([
    ...git(top, 'ls-files', '--', '*.fpp', '*.fppi').split('\n'),
    ...git(top, 'ls-files', '--others', '--exclude-standard', '--', '*.fpp', '*.fppi').split('\n'),
  ].filter(Boolean));
  const files: string[] = [];
  for (const listed of current.files) {
    // A build cache copy stands for a source file; the revision has its own version of that
    const f = current.copies?.[listed] ?? listed;
    const rel = relative(top, f);
    if (!within(f)) files.push(f);
    else if (inSubmodule(rel)) { used.add(inSubmodule(rel)!); files.push(f); }
    else if (existsSync(join(old, rel))) files.push(join(old, rel));
    else if (current.buildDir && !relative(current.buildDir, f).startsWith('..')) files.push(f);
    else if (!known.has(rel)) files.push(f);
    // otherwise the file was added after the revision
  }
  for (const s of used) {
    const then = /^160000 commit ([0-9a-f]+)/.exec(git(top, 'ls-tree', ref, '--', s))?.[1];
    let now = '';
    try { now = git(join(top, s), 'rev-parse', 'HEAD').trim(); } catch { /* not checked out */ }
    if (then && now && then !== now) {
      note(`warning: ${s} is at a different commit in ${ref} (${then.slice(0, 9)}) than now (${now.slice(0, 9)}); `
        + `its files are read as they are now, so changes inside ${s} will not show.`);
    }
  }

  // FPP files deleted since the revision, when they sat in or beside a directory of the build
  const dirs = new Set(current.files.filter(within).map(f => dirname(relative(top, f))));
  const beside = (rel: string) => {
    const d = dirname(rel), parent = dirname(d);
    return [...dirs].some(x => x === d || (parent !== '.' && (x === parent || x.startsWith(`${parent}/`))));
  };
  const restored = git(top, 'diff', '--name-status', '--no-renames', ref, '--', '*.fpp').split('\n')
    .filter(l => l.startsWith('D\t')).map(l => l.slice(2))
    .filter(rel => !/(^|\/)(test|ut|docs)\//i.test(rel) && !inSubmodule(rel) && beside(rel))
    .map(rel => join(old, rel)).filter(existsSync);

  const roots = current.roots.flatMap(r => (within(r) && !inSubmodule(relative(top, r)) ? [join(old, relative(top, r)), r] : [r]));
  return { inputs: { ...current, files: [...files, ...restored], roots }, restored };
}

function loadModelAtRevision(project: string, ref: string, current: Inputs, args: Args, rootsOut?: string[]): Model {
  const what = `${project} at ${ref}`;
  const { inputs, restored } = inputsAtRevision(project, ref, current);
  rootsOut?.push(...inputs.roots);
  const out = () => mkdtempSync(join(tmpdir(), 'fprime-viz-'));
  let result = runExporter(inputs, out());
  if ('error' in result && restored.length) {
    // The deleted files were a guess: without them the rest may still stand
    const without = { ...inputs, files: inputs.files.filter(f => !restored.includes(f)) };
    const retry = runExporter(without, out());
    if (!('error' in retry)) {
      note(`warning: ${restored.length} FPP file(s) deleted since ${ref} could not be included, so what they defined will not show as removed.`);
      result = retry;
    }
  }
  if ('error' in result) {
    die(`could not analyse ${what}:\n${result.error}\n`
      + `The file list for ${ref} is derived from the current build cache. If modules were added, removed or moved since ${ref}, `
      + `check that revision out in a second working tree, run "fprime-util generate" there, and compare the two directories.`);
  }
  if (!result.models.length) die(`${what} has no deployment topology`);
  return chooseModel(result.models, what, args);
}

/** Checks a plain directory of FPP files out of git at a revision, into a temporary directory */
function atRevision(project: string, ref: string): string {
  const top = execFileSync('git', ['-C', project, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  const rel = relative(top, resolve(project)) || '.';
  const out = mkdtempSync(join(tmpdir(), 'fprime-viz-base-'));
  const archive = execFileSync('git', ['-C', top, 'archive', ref, '--', rel], { maxBuffer: 1 << 28 });
  execFileSync('tar', ['-x', '-C', out], { input: archive });
  return join(out, rel);
}

/** The revision to compare against: --base <ref>, or --since <branch> for the commit
 *  where the current branch left that branch */
function baseRevision(args: Args, project: string): { ref: string; label: string } | undefined {
  const since = args.flags.get('--since') as string | undefined;
  if (since) {
    let point: string;
    try {
      point = git(resolve(project), 'merge-base', 'HEAD', since).trim();
    } catch {
      die(`could not find where the current branch left "${since}" (is ${project} in a git repository that has that branch?)`);
    }
    return { ref: point, label: `branch point with ${since} (${point.slice(0, 9)})` };
  }
  const base = args.flags.get('--base') as string | undefined;
  return base ? { ref: base, label: base } : undefined;
}

// ---------------------------------------------------------------------------
// Viewer server
// ---------------------------------------------------------------------------

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml',
};

/** Opens the viewer in a browser. Failing to is not an error: the address has been printed. */
function openBrowser(url: string): void {
  // Under WSL the browser is on the Windows side
  const wsl = process.platform === 'linux' && (!!process.env.WSL_DISTRO_NAME || /microsoft/i.test(release()));
  const openers: [string, string[]][] = process.platform === 'darwin' ? [['open', [url]]]
    : process.platform === 'win32' ? [['cmd', ['/c', 'start', '', url]]]
    : wsl ? [['wslview', [url]], ['explorer.exe', [url]], ['xdg-open', [url]]]
    : [['xdg-open', [url]]];
  const attempt = (i: number): void => {
    if (i >= openers.length) return;
    const child = spawn(openers[i][0], openers[i][1], { stdio: 'ignore', detached: true });
    child.on('error', () => attempt(i + 1));
    child.unref();
  };
  attempt(0);
}

function serve(session: object, args: Args): void {
  if (!existsSync(join(dist, 'index.html'))) die(`the viewer is not built; run "npm run build" in ${resolve(here, '..')}`);
  const body = JSON.stringify(session);
  const server = createServer((req, res) => {
    const path = decodeURIComponent((req.url ?? '/').split('?')[0]);
    if (path === '/session.json') {
      res.writeHead(200, { 'content-type': TYPES['.json'], 'cache-control': 'no-store' });
      res.end(body);
      return;
    }
    const file = resolve(dist, `.${path === '/' ? '/index.html' : path}`);
    if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) {
      res.writeHead(404).end('not found');
      return;
    }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  let port = Number(args.flags.get('--port') ?? 4470);
  server.on('error', (e: NodeJS.ErrnoException) => {
    if (e.code === 'EADDRINUSE' && !args.flags.has('--port')) server.listen(++port, '127.0.0.1');
    else die(e.message);
  });
  server.on('listening', () => {
    const url = `http://127.0.0.1:${port}/`;
    console.log(`fprime-viz: viewer at ${url}  (Ctrl+C to stop)`);
    if (!args.flags.has('--no-open')) openBrowser(url);
  });
  server.listen(port, '127.0.0.1');
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

function main(): void {
  const [command, ...rest] = process.argv.slice(2);
  const args = parseArgs(rest);
  const [a, b] = args.positional;

  switch (command) {
    case 'view': {
      if (!a) die('usage: fprime-viz view <model.json | project-dir>');
      const { model: after, inputs } = loadModel(a, args);
      serve({ after, sidecar: loadSidecar(args, after, a, inputs) }, args);
      break;
    }
    case 'diff':
    case 'summary': {
      let before: Model, after: Model, labels: { before: string; after: string }, project: string | undefined;
      let inputs: Inputs | undefined;
      const base = baseRevision(args, a ?? '.');
      if (base) {
        project = a ?? '.';
        ({ model: after, inputs } = loadModel(project, args));
        before = inputs?.buildDir
          ? loadModelAtRevision(project, base.ref, inputs, args)
          : loadModel(atRevision(project, base.ref), args).model;
        labels = { before: base.label, after: 'working tree' };
      } else {
        if (!a || !b) die(`usage: fprime-viz ${command} <before> <after>`);
        before = loadModel(a, args).model;
        ({ model: after, inputs } = loadModel(b, args));
        // Name each side by the first path segment that tells them apart
        const pa = resolve(a).split(sep).reverse(), pb = resolve(b).split(sep).reverse();
        const i = pa.findIndex((part, k) => part !== pb[k]);
        labels = { before: pa[Math.max(0, i)], after: pb[Math.max(0, i)] };
        project = b;
      }
      if (command === 'summary') {
        process.stdout.write(summarise(unify(after, before), labels));
        break;
      }
      serve({ before, after, labels, sidecar: loadSidecar(args, after, project, inputs) }, args);
      break;
    }
    case 'session': {
      // For tools that show the viewer themselves (the VS Code extension): everything the
      // viewer needs, as one JSON document. With several deployments and none chosen,
      // the document lists them instead.
      const project = a ?? '.';
      if (!existsSync(project) || !statSync(project).isDirectory()) die(`${project} is not a directory`);
      const emit = (doc: object) => {
        const out = args.flags.get('-o') as string | undefined;
        if (out) writeFileSync(out, JSON.stringify(doc)); else process.stdout.write(JSON.stringify(doc));
      };
      const inputs = inputsFor(project, args);
      const models = exportInputs(inputs, project, mkdtempSync(join(tmpdir(), 'fprime-viz-')));
      if (models.length > 1 && !args.flags.has('--deployment')) {
        emit({ choose: models.map(f => (JSON.parse(readFileSync(f, 'utf8')) as Model).topology) });
        break;
      }
      const after = chooseModel(models, project, args);
      const base = baseRevision(args, project);
      const baseRoots: string[] = [];
      let before: Model | undefined;
      if (base) {
        before = inputs.buildDir
          ? loadModelAtRevision(project, base.ref, inputs, args, baseRoots)
          : loadModel(atRevision(project, base.ref), args).model;
      }
      emit({
        after, before, labels: base ? { before: base.label, after: 'working tree' } : undefined,
        sidecar: loadSidecar(args, after, project, inputs),
        roots: inputs.roots, baseRoots: baseRoots.length ? baseRoots : undefined, projectRoot: inputs.projectRoot,
      });
      break;
    }
    case 'export': {
      if (!a) die('usage: fprime-viz export <project-dir> [-o out-dir]');
      const files = exportInputs(inputsFor(a, args), a, (args.flags.get('-o') as string | undefined) ?? '.');
      for (const f of files) console.log(f);
      break;
    }
    default:
      process.stdout.write(USAGE);
      process.exit(command && command !== 'help' && command !== '--help' && command !== '-h' ? 1 : 0);
  }
}

main();
