import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { normalizeRepo, provenance } from '../bin/provenance.ts';
import { parseVersionFile, type VersionFile } from '../src/core/version.ts';
import { loadModel } from './helpers.ts';

const SHA = '0123456789abcdef0123456789abcdef01234567';

function versionFile(extra: Record<string, unknown> = {}, path = 'Kestrel'): unknown {
  return {
    format: 'fprime-viz/version', formatVersion: 1, repo: 'github.com/jameshollyer/fprime-viz', commit: SHA,
    exporter: { fprimeViz: '0.2.10', fpp: '4.0.0a2' },
    deployments: { 'Kestrel.Kestrel': { path, model: loadModel('base') } },
    ...extra,
  };
}

describe('version files', () => {
  it('takes a valid file and fills in what it leaves out', () => {
    const v = parseVersionFile(versionFile());
    expect(v).toMatchObject({ branch: null, tags: [], committedAt: '', author: '', message: '', fppVersion: null });
    expect(Object.keys(v.deployments)).toEqual(['Kestrel.Kestrel']);
  });

  it('stores commit times in UTC so text order is time order', () => {
    const a = parseVersionFile(versionFile({ committedAt: '2026-12-10T01:00:00+09:00' }));
    const b = parseVersionFile(versionFile({ committedAt: '2026-12-09T23:24:31-06:00' }));
    expect(a.committedAt).toBe('2026-12-09T16:00:00.000Z');
    expect(b.committedAt).toBe('2026-12-10T05:24:31.000Z');
    expect(a.committedAt < b.committedAt).toBe(true);
  });

  it('refuses a deployment path that leaves the project', () => {
    expect(() => parseVersionFile(versionFile({}, '/home/huejpark/repos-personal/fprime-viz/testbed/kestrel/Kestrel'))).toThrow(/not inside the project/);
    expect(() => parseVersionFile(versionFile({}, '../Kestrel'))).toThrow(/not inside the project/);
  });

  it('refuses a commit that is not a git commit id', () => {
    expect(() => parseVersionFile(versionFile({ commit: 'main' }))).toThrow(/commit is not a git commit id/);
    expect(() => parseVersionFile(versionFile({ commit: SHA.toUpperCase() }))).toThrow(/commit/);
  });

  it('refuses other formats, missing models and an empty deployment list', () => {
    expect(() => parseVersionFile({ format: 'fprime-viz/bundle', formatVersion: 1 })).toThrow(/not an fprime-viz version file/);
    expect(() => parseVersionFile(versionFile({ formatVersion: 2 }))).toThrow(/format version "2"/);
    expect(() => parseVersionFile(versionFile({ deployments: {} }))).toThrow(/names no deployment/);
    expect(() => parseVersionFile(versionFile({ deployments: { K: { path: 'K', model: { schema: 2 } } } }))).toThrow(/no topology model/);
    expect(() => parseVersionFile(versionFile({ tags: 'v1' }))).toThrow(/tags/);
    expect(() => parseVersionFile(versionFile({ exporter: undefined }))).toThrow(/exporter/);
  });
});

describe('repository names', () => {
  it('names the same repository whichever way origin is written', () => {
    for (const url of ['git@github.com:JamesHollyer/fprime-viz.git', 'https://github.com/JamesHollyer/fprime-viz.git', 'ssh://git@github.com/JamesHollyer/fprime-viz', 'https://github.com/JamesHollyer/fprime-viz/']) {
      expect(normalizeRepo(url)).toBe('github.com/jameshollyer/fprime-viz');
    }
  });

  it('drops a port and the /scm/ of a Bitbucket server', () => {
    expect(normalizeRepo('ssh://git@bitbucket.example.com:7999/scm/fsw/kestrel.git')).toBe('bitbucket.example.com/fsw/kestrel');
    expect(normalizeRepo('https://hue.park@bitbucket.example.com/scm/fsw/kestrel.git')).toBe('bitbucket.example.com/fsw/kestrel');
    expect(normalizeRepo('bitbucket.example.com:7999/fsw/kestrel.git')).toBe('bitbucket.example.com/fsw/kestrel');
  });
});

describe('provenance', () => {
  let repo: string, project: string, fpp: string;
  const git = (...argv: string[]) => execFileSync('git', ['-C', repo, '-c', 'user.name=Hue Park', '-c', 'user.email=hue.park@example.com', ...argv], { encoding: 'utf8' }).trim();
  const write = (file: string, text: string) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); return file; };

  beforeAll(() => {
    repo = realpathSync(mkdtempSync(join(tmpdir(), 'fprime-viz-provenance-')));
    project = join(repo, 'kestrel');
    fpp = write(join(project, 'Kestrel/topology.fpp'), 'topology');
    write(join(repo, '.gitignore'), 'build-fprime-automatic-*/\n');
    write(join(project, 'build-fprime-automatic-native/Kestrel/Generated.fpp'), 'generated');
    git('init', '-q', '-b', 'main');
    git('remote', 'add', 'origin', 'git@github.com:JamesHollyer/fprime-viz.git');
    git('add', '-A');
    git('commit', '-q', '-m', 'Kestrel flight software');
    git('tag', 'v1.0.0');
  });
  afterAll(() => rmSync(repo, { recursive: true, force: true }));

  it('records the repository, commit, branch, tags and message', () => {
    const ignoredFile = join(project, 'build-fprime-automatic-native/Kestrel/Generated.fpp');
    expect(provenance(project, [fpp, ignoredFile])).toMatchObject({
      repo: 'github.com/jameshollyer/fprime-viz', commit: git('rev-parse', 'HEAD'), branch: 'main', tags: ['v1.0.0'],
      author: 'Hue Park', message: 'Kestrel flight software',
    });
  });

  it('has no branch on a detached checkout unless one is given, and takes the repository name as given', () => {
    git('checkout', '-q', '--detach');
    try {
      expect(provenance(project, [fpp]).branch).toBeNull();
      expect(provenance(project, [fpp], { branch: 'main', repo: 'kestrel' })).toMatchObject({ branch: 'main', repo: 'kestrel' });
    } finally {
      git('checkout', '-q', 'main');
    }
  });

  it('refuses a working tree with uncommitted changes', () => {
    writeFileSync(fpp, 'edited');
    try {
      expect(() => provenance(project, [fpp])).toThrow(/uncommitted changes[\s\S]*Kestrel\/topology\.fpp/);
    } finally {
      git('checkout', '--', '.');
    }
  });

  it('refuses FPP files the build uses that were never committed', () => {
    const extra = write(join(project, 'Kestrel/Extra.fpp'), 'new');
    try {
      expect(() => provenance(project, [fpp, extra])).toThrow(/1 FPP file\(s\) the build uses are not committed[\s\S]*Extra\.fpp/);
    } finally {
      rmSync(extra);
    }
  });
});

const root = fileURLToPath(new URL('../..', import.meta.url));
const kestrel = join(root, 'testbed/kestrel');
const ready = existsSync(join(kestrel, 'build-fprime-automatic-native')) && existsSync(join(root, 'tools/bin/fpp.jar'));

describe.skipIf(!ready)('fprime-viz version', () => {
  it('writes one version file with every deployment of the commit', () => {
    const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'fprime-viz-version-')));
    const gitDir = join(scratch, 'git');
    const env = { ...process.env, GIT_DIR: gitDir, GIT_WORK_TREE: root, GIT_AUTHOR_NAME: 'Hue Park', GIT_AUTHOR_EMAIL: 'hue.park@example.com', GIT_COMMITTER_NAME: 'Hue Park', GIT_COMMITTER_EMAIL: 'hue.park@example.com' };
    try {
      execFileSync('git', ['init', '-q', '--bare', gitDir]);
      execFileSync('git', ['config', 'core.bare', 'false'], { env });
      execFileSync('git', ['add', '-A'], { env });
      execFileSync('git', ['commit', '-q', '-m', 'Kestrel as it is now'], { env });
      const out = join(scratch, 'k.version.json');
      const r = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', join(root, 'viewer/bin/fprime-viz.ts'), 'version', kestrel, '-o', out, '--repo', 'github.com/jameshollyer/fprime-viz', '--branch', 'ci-build'],
        { env, encoding: 'utf8' });
      expect(r.stderr).not.toMatch(/uncommitted|not committed|could not/);
      expect(r.status).toBe(0);
      expect(r.stdout.trim()).toBe(out);
      const v = parseVersionFile(JSON.parse(readFileSync(out, 'utf8'))) as VersionFile;
      expect(v).toMatchObject({ repo: 'github.com/jameshollyer/fprime-viz', branch: 'ci-build', message: 'Kestrel as it is now', fppVersion: expect.any(String) });
      expect(v.commit).toBe(execFileSync('git', ['rev-parse', 'HEAD'], { env, encoding: 'utf8' }).trim());
      expect(Object.keys(v.deployments)).toEqual(['Kestrel.Kestrel']);
      expect(v.deployments['Kestrel.Kestrel'].path).toBe('Kestrel');
      expect(v.deployments['Kestrel.Kestrel'].groups).toBeDefined();
      expect(JSON.stringify(v)).not.toContain(root);
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  }, 60_000);
});
