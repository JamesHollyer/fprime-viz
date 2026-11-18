// Build cache discovery, against a hand-made cache shaped like the one fprime-util generate writes:
// a repository with a framework, a shared components folder and two projects.
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { discover, findBuildDir } from '../bin/discover.ts';

let repo: string;

function write(file: string, text = ''): string {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  return file;
}

/** Writes one project's sources and its build cache; returns the project directory */
function project(name: string, opts: { override?: string; platform?: string } = {}): string {
  const dir = join(repo, 'projects', name);
  const build = join(dir, `build-fprime-automatic-${opts.platform ?? 'native'}`);
  const fw = join(repo, 'fprime'), shared = join(repo, 'shared');
  const top = [write(join(dir, 'Dep/Top/instances.fpp'), 'i'), write(join(dir, 'Dep/Top/topology.fpp'), 't')];
  const own = write(join(dir, 'Own/Own.fpp'), 'own');
  const other = write(join(dir, 'Other/Other.fpp'), 'not used by the deployment');
  write(join(dir, 'config/AcConstants.fpp'), opts.override ?? 'project constants');
  // The build cache holds copies of configuration files, overrides applied
  const constants = write(join(build, 'F-Prime/default/config/AcConstants.fpp'), 'project constants');
  const fpConfig = write(join(build, 'F-Prime/default/config/FpConfig.fpp'), 'framework config');
  write(join(build, 'locs.fpp'));
  write(join(build, 'fprime-source-locations.fprime-util'), [dir, fw, shared].join('\n'));
  write(join(build, 'sub-directories.fprime-util'), [join(fw, 'default/config'), join(dir, 'config'), join(dir, 'config')].join('\n'));
  const mod = (cache: string, sources: string[], imports: string[]) => {
    write(join(build, cache, 'fpp-source-list'), sources.join(';'));
    write(join(build, cache, 'fpp-import-list'), imports.join(';'));
  };
  const svc = join(fw, 'Svc/Svc.fpp'), gnc = join(shared, 'Gnc/Gnc.fpp');
  mod('Dep/Top', top, [svc, gnc, own, constants, fpConfig]);
  mod('Own', [own], [svc, constants]);
  mod('Other', [other], [svc]);
  mod('F-Prime/Svc', [svc], [fpConfig]);
  mod('Gnc', [gnc], [svc]);
  return dir;
}

beforeAll(() => {
  repo = realpathSync(mkdtempSync(join(tmpdir(), 'fprime-viz-test-')));
  write(join(repo, 'fprime/Svc/Svc.fpp'), 'svc');
  write(join(repo, 'fprime/default/config/AcConstants.fpp'), 'framework constants');
  write(join(repo, 'fprime/default/config/FpConfig.fpp'), 'framework config');
  write(join(repo, 'shared/Gnc/Gnc.fpp'), 'gnc');
  project('alpha');
  project('beta');
});

const names = (files: string[]) => files.map(f => f.slice(repo.length + 1)).sort();

describe('build cache discovery', () => {
  it('finds the build cache from a directory deep inside the project', () => {
    const found = findBuildDir(join(repo, 'projects/alpha/Dep/Top'));
    expect(found?.buildDir).toBe(join(repo, 'projects/alpha/build-fprime-automatic-native'));
    expect(findBuildDir(join(repo, 'shared'))).toBeUndefined();
  });

  it('lists the deployment\'s files: its own, the project\'s, shared components and the framework', () => {
    const d = discover(join(repo, 'projects/alpha/Dep'))!;
    expect(names(d.files)).toEqual([
      'fprime/Svc/Svc.fpp',
      'fprime/default/config/FpConfig.fpp',
      'projects/alpha/Dep/Top/instances.fpp',
      'projects/alpha/Dep/Top/topology.fpp',
      'projects/alpha/Own/Own.fpp',
      'projects/alpha/config/AcConstants.fpp',
      'shared/Gnc/Gnc.fpp',
    ]);
    expect(d.notes).toEqual([]);
  });

  it('reports configuration by its source file: the override where there is one, the default otherwise', () => {
    const files = names(discover(join(repo, 'projects/alpha/Dep'))!.files);
    expect(files).toContain('projects/alpha/config/AcConstants.fpp');
    expect(files).not.toContain('fprime/default/config/AcConstants.fpp');
    expect(files).toContain('fprime/default/config/FpConfig.fpp');
    expect(files.some(f => f.includes('build-fprime-automatic'))).toBe(false);
  });

  it('leaves out modules the deployment does not use, and other projects', () => {
    const files = names(discover(join(repo, 'projects/alpha/Dep'))!.files);
    expect(files).not.toContain('projects/alpha/Other/Other.fpp');
    expect(files.some(f => f.startsWith('projects/beta'))).toBe(false);
  });

  it('takes every module of the project when pointed at the project root', () => {
    const files = names(discover(join(repo, 'projects/alpha'))!.files);
    expect(files).toContain('projects/alpha/Other/Other.fpp');
    expect(files).toContain('projects/alpha/Dep/Top/topology.fpp');
  });

  it('keeps the build cache copy, and says so, when an override was edited after generating', () => {
    const dir = project('gamma', { override: 'edited since generate' });
    const d = discover(join(dir, 'Dep'))!;
    expect(names(d.files)).toContain('projects/gamma/build-fprime-automatic-native/F-Prime/default/config/AcConstants.fpp');
    expect(d.copies[join(dir, 'build-fprime-automatic-native/F-Prime/default/config/AcConstants.fpp')])
      .toBe(join(dir, 'config/AcConstants.fpp'));
    expect(d.notes.join(' ')).toMatch(/changed since the build cache was generated/);
  });

  it('notes FPP files that sit beside the deployment\'s files but are not in the build', () => {
    const dir = project('delta');
    write(join(dir, 'Dep/Top/new.fpp'), 'new');
    expect(discover(join(dir, 'Dep'))!.notes.join(' ')).toMatch(/1 FPP file\(s\) are not part of the build.*new\.fpp/);
  });

  it('uses one copy of a generated file that is also in the nested information build', () => {
    const dir = project('gamma');
    const build = join(dir, 'build-fprime-automatic-native');
    const main = write(join(build, 'Dep/Top/generated.fpp'), 'generated');
    const nested = write(join(build, 'sub-build-info-cache/Dep/Top/generated.fpp'), 'generated');
    const top = [join(dir, 'Dep/Top/instances.fpp'), join(dir, 'Dep/Top/topology.fpp')];
    write(join(build, 'Dep/Top/fpp-source-list'), [...top, main].join(';'));
    write(join(build, 'Dep/Top/fpp-import-list'), nested);
    write(join(build, 'sub-build-info-cache/Dep/Top/fpp-source-list'), [...top, nested].join(';'));
    const found = discover(join(dir, 'Dep'))!;
    expect(found.files.filter(f => f.endsWith('generated.fpp'))).toEqual([main]);
  });

  it('chooses between build caches for several platforms', () => {
    const dir = project('epsilon', { platform: 'native' });
    project('epsilon', { platform: 'arm-linux' });
    expect(findBuildDir(dir)?.buildDir).toMatch(/automatic-native$/);
    expect(findBuildDir(dir)?.note).toMatch(/2 build caches/);
    expect(findBuildDir(dir, 'arm-linux')?.buildDir).toMatch(/automatic-arm-linux$/);
    expect(() => findBuildDir(dir, 'rtems')).toThrow(/no build cache for "rtems"/);
  });

  it('explains when the directory has nothing in the build cache', () => {
    mkdirSync(join(repo, 'projects/alpha/Docs'), { recursive: true });
    expect(() => discover(join(repo, 'projects/alpha/Docs'))).toThrow(/no FPP modules in the build cache/);
  });
});
