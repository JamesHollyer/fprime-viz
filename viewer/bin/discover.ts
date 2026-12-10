// Finds the FPP files that make up a deployment by reading the F Prime build cache,
// the same way fprime-util does for `fprime-util visualize` and its other FPP commands. `fprime-util generate` writes, for every module in the
// build, the list of its own FPP files (fpp-source-list) and the list of every FPP file
// those depend on (fpp-import-list). Together they are exactly the files the build
// analyses, wherever they live: the project, shared component folders, libraries, the
// framework, and configuration overrides.

import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

export interface Discovery {
  /** The build cache that was read */
  buildDir: string;
  /** Every FPP file to analyse, as source files (not build cache copies) where possible */
  files: string[];
  /** Source tree roots (project, framework, libraries), used to shorten file names */
  roots: string[];
  /** Directory the build cache belongs to */
  projectRoot: string;
  /** Build cache copies in `files` that are out of date, with the source file each came from */
  copies: Record<string, string>;
  /** Things the user should know: stale cache, files not in the build, and so on */
  notes: string[];
}

const BUILD_PREFIX = 'build-fprime-automatic-';

/** Absolute path with symbolic links resolved, so the same file always has one name */
export function real(p: string): string {
  const abs = resolve(p);
  try { return realpathSync(abs); } catch { return abs; }
}

export function isDir(p: string): boolean {
  try { return statSync(p).isDirectory(); } catch { return false; }
}

export function under(file: string, dir: string): boolean {
  const rel = relative(dir, file);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

export function lines(file: string): string[] {
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
}

/** A build cache holds one of these once `fprime-util generate` has finished */
function isBuildCache(dir: string): boolean {
  return isDir(dir) && (existsSync(join(dir, 'locs.fpp')) || existsSync(join(dir, 'CMakeCache.txt')));
}

/**
 * Finds the build cache for a path inside an F Prime project: the nearest ancestor
 * directory holding a `build-fprime-automatic-*` directory. With several (one per
 * platform), `wanted` picks one by platform name; otherwise `native` is preferred, then
 * the most recently generated.
 */
export function findBuildDir(start: string, wanted?: string): { buildDir: string; note?: string } | undefined {
  if (wanted && isBuildCache(resolve(wanted))) return { buildDir: real(wanted) };
  for (let dir = real(start); ; dir = dirname(dir)) {
    const found = isDir(dir)
      ? readdirSync(dir).filter(n => n.startsWith(BUILD_PREFIX) && isBuildCache(join(dir, n)))
      : [];
    if (found.length) {
      const age = (n: string) => statSync(join(dir, n, existsSync(join(dir, n, 'locs.fpp')) ? 'locs.fpp' : 'CMakeCache.txt')).mtimeMs;
      const pick = (wanted && found.find(n => n === BUILD_PREFIX + wanted))
        ?? found.find(n => n === `${BUILD_PREFIX}native`)
        ?? [...found].sort((a, b) => age(b) - age(a))[0];
      if (wanted && pick !== BUILD_PREFIX + wanted) {
        throw new Error(`no build cache for "${wanted}" in ${dir}; found: ${found.map(n => n.slice(BUILD_PREFIX.length)).join(', ')}`);
      }
      const note = found.length > 1 && !wanted
        ? `${dir} has ${found.length} build caches (${found.map(n => n.slice(BUILD_PREFIX.length)).join(', ')}); using ${pick.slice(BUILD_PREFIX.length)}. Pass --build <platform> to choose.`
        : undefined;
      return { buildDir: join(dir, pick), note };
    }
    if (dirname(dir) === dir) return undefined;
  }
}

/** Every `fpp-source-list` in the build cache: one per module */
function moduleDirs(buildDir: string, out: string[] = [], dir = buildDir): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'CMakeFiles' || name === 'fpp-cache' || name === 'lib' || name === 'bin' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (name === 'fpp-source-list') out.push(dir);
    else if (isDir(p)) moduleDirs(buildDir, out, p);
  }
  return out;
}

function cacheDirs(buildDir: string, dir = buildDir, out: { dir: string; files: string[] }[] = []): { dir: string; files: string[] }[] {
  const names = readdirSync(dir).sort();
  const subdirs = names.filter(n => isDir(join(dir, n)));
  out.push({ dir, files: names.filter(n => !subdirs.includes(n)) });
  for (const name of subdirs) {
    if (name === 'CMakeFiles' || name === 'fpp-cache' || name === 'lib' || name === 'bin' || name.startsWith('.')) continue;
    if (dir === buildDir && name.startsWith('sub-build-')) continue;
    cacheDirs(buildDir, join(dir, name), out);
  }
  return out;
}

export function deploymentsOf(buildDir: string, projectRoot: string): string[] {
  const all = cacheDirs(buildDir);
  return all.filter(({ dir, files }) => dir !== buildDir
    && files.includes('build-targets.fprime-util') && !files.includes('fpp-source-list')
    && lines(join(dir, 'build-targets.fprime-util')).length > 0
    && isDir(join(projectRoot, relative(buildDir, dir)))
    && all.some(m => m.dir !== dir && under(m.dir, dir) && m.files.includes('fpp-source-list')))
    .map(({ dir }) => relative(buildDir, dir));
}

function fileList(file: string): string[] {
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8').split(';').map(f => f.trim()).filter(Boolean).map(real);
}

/**
 * Configuration files are copied into the build cache, with a project's overrides
 * replacing the defaults, and the build reads the copies. When a copy is byte-for-byte
 * the same as a source file, the source file is used in its place: the analysis is
 * identical, and the viewer reports the real file name and can find the same file in
 * another revision. Returns `stale` when the source has changed since the copy was made;
 * the copy is then used, as the build would.
 */
function originOf(copy: string, buildDir: string, sourceDirs: string[], roots: string[]): { file: string; stale?: string } {
  const name = basename(copy);
  const same = (a: string) => {
    try { return readFileSync(a).equals(readFileSync(copy)); } catch { return false; }
  };
  const candidates = sourceDirs.map(d => join(d, name)).filter(f => existsSync(f) && !under(f, buildDir));
  // The file at the copy's own place in a source tree is the default; anything else is an override
  const rel = relative(buildDir, copy).split(sep);
  const defaults = roots.flatMap(r => [join(r, ...rel), join(r, ...rel.slice(1))]).filter(existsSync);
  const overrides = candidates.filter(c => !defaults.includes(c));
  const identical = [...overrides, ...defaults, ...candidates].find(same);
  if (identical) return { file: identical };
  const likely = overrides.length === 1 ? overrides[0] : !overrides.length ? defaults[0] : undefined;
  return { file: copy, stale: likely };
}

/**
 * The FPP files for the deployment (or project) at `path`, from its build cache.
 * Returns undefined when the path is not inside a generated F Prime project.
 */
export function discover(path: string, wanted?: string): Discovery | undefined {
  const target = real(path);
  const found = findBuildDir(target, wanted);
  if (!found) return undefined;
  const { buildDir } = found;
  const projectRoot = dirname(buildDir);
  const notes = found.note ? [found.note] : [];

  let roots = lines(join(buildDir, 'fprime-source-locations.fprime-util'))
    .map(l => real(isAbsolute(l) ? l : resolve(buildDir, l))).filter(isDir);
  if (!roots.length) roots = [projectRoot];
  // Every source directory registered with the build, at any depth
  const sourceDirs: string[] = [];
  const collect = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      if (name === 'CMakeFiles' || name === 'fpp-cache' || name.startsWith('.')) continue;
      const p = join(dir, name);
      if (name === 'sub-directories.fprime-util') sourceDirs.push(...lines(p).map(real));
      else if (isDir(p)) collect(p);
    }
  };
  collect(buildDir);
  const uniqueDirs = [...new Set(sourceDirs)];

  // Modules in scope: those with an FPP file under the path the user gave
  // F Prime configures the project a second time in a nested build (sub-build-info-cache)
  // to gather information. FPP files a project generates into the build cache then exist
  // twice, and the lists can name either copy: use the main build's copy for both.
  const mainCopy = (f: string): string => {
    const rel = relative(buildDir, f).split(sep);
    if (rel.length < 2 || !rel[0].startsWith('sub-build-')) return f;
    const main = join(buildDir, ...rel.slice(1));
    return existsSync(main) ? main : f;
  };
  const modules = moduleDirs(buildDir).map(dir => ({
    dir,
    sources: fileList(join(dir, 'fpp-source-list')).map(mainCopy),
    imports: fileList(join(dir, 'fpp-import-list')).map(mainCopy),
  }));
  const inScope = modules.filter(m => m.sources.some(f => under(f, target)));
  if (!inScope.length) {
    throw new Error(`${target} has no FPP modules in the build cache at ${buildDir}.\n`
      + '  If the directory was added recently, run "fprime-util generate" again.');
  }

  const files = new Set<string>();
  for (const m of inScope) for (const f of [...m.imports, ...m.sources]) files.add(f);

  const result: string[] = [], missing: string[] = [], stale: string[] = [];
  const copies: Record<string, string> = {};
  for (const f of files) {
    let file = f;
    if (under(f, buildDir)) {
      const origin = originOf(f, buildDir, uniqueDirs, roots);
      file = origin.file;
      if (origin.stale) { stale.push(origin.stale); copies[f] = origin.stale; }
    }
    if (!existsSync(file)) missing.push(file);
    else if (!result.includes(file)) result.push(file);
  }
  if (stale.length) {
    notes.push(`${stale.length} configuration file(s) changed since the build cache was generated (${stale.slice(0, 3).map(f => relative(projectRoot, f)).join(', ')}${stale.length > 3 ? ', ...' : ''}); the build cache copies are shown. Run "fprime-util generate" to pick up the changes.`);
  }
  if (missing.length) {
    notes.push(`${missing.length} file(s) in the build cache no longer exist (${missing.slice(0, 3).map(f => basename(f)).join(', ')}${missing.length > 3 ? ', ...' : ''}); run "fprime-util generate" to refresh it.`);
  }

  // FPP files sitting next to the modules' own files but unknown to the build
  const known = new Set(modules.flatMap(m => m.sources));
  const extra: string[] = [];
  for (const dir of new Set(inScope.flatMap(m => m.sources.map(f => dirname(f))))) {
    if (under(dir, buildDir) || !isDir(dir)) continue;
    for (const name of readdirSync(dir)) {
      if (name.endsWith('.fpp') && !known.has(join(dir, name))) extra.push(join(dir, name));
    }
  }
  if (extra.length) {
    notes.push(`${extra.length} FPP file(s) are not part of the build and were left out (${extra.slice(0, 3).map(f => relative(projectRoot, f)).join(', ')}${extra.length > 3 ? ', ...' : ''}). If they are new, run "fprime-util generate".`);
  }

  return { buildDir, files: result, roots, projectRoot, notes, copies };
}
