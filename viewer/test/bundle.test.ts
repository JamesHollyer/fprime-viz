import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { readTarGz, unpackBundle } from '../bin/bundle.ts';
import { discover } from '../bin/discover.ts';

const packPy = fileURLToPath(new URL('../../tools/pack.py', import.meta.url));
let repo: string;
let project: string;

function write(file: string, text = ''): string {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  return file;
}

function git(...argv: string[]): string {
  return execFileSync('git', ['-C', repo, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...argv], { encoding: 'utf8' });
}

function pack(...argv: string[]): { status: number | null; out: string; err: string } {
  const r = spawnSync('python3', [packPy, ...argv], { encoding: 'utf8' });
  return { status: r.status, out: r.stdout, err: r.stderr };
}

beforeAll(() => {
  repo = realpathSync(mkdtempSync(join(tmpdir(), 'fprime-viz-pack-')));
  project = join(repo, 'projects/alpha');
  const build = join(project, 'build-fprime-automatic-native');
  const fw = join(repo, 'fprime'), shared = join(repo, 'shared');
  const svc = write(join(fw, 'Svc/Svc.fpp'), 'include "SvcPorts.fppi"\n');
  write(join(fw, 'Svc/SvcPorts.fppi'), 'ports');
  write(join(fw, 'default/config/AcConstants.fpp'), 'framework constants');
  const fpConfig = write(join(fw, 'default/config/FpConfig.fpp'), 'framework config');
  write(join(fw, 'requirements.txt'), 'fprime-fpp==4.0.0a2\n');
  mkdirSync(join(fw, 'Fw'), { recursive: true });
  write(join(fw, 'Fw/Fw.fpp'), 'fw');
  const gnc = write(join(shared, 'Gnc/Gnc.fpp'), 'gnc');
  const top = [write(join(project, 'Dep/Top/instances.fpp'), 'i'), write(join(project, 'Dep/Top/topology.fpp'), 't')];
  const own = write(join(project, 'Own/Own.fpp'), 'own');
  write(join(project, 'config/AcConstants.fpp'), 'project constants');
  write(join(project, 'Dep/Dep.viz.yaml'), 'version: 1\ngroups: []\n');
  write(join(project, 'notes.txt'), 'not FPP');
  const constants = write(join(build, 'F-Prime/default/config/AcConstants.fpp'), 'project constants');
  const generated = write(join(build, 'Dep/Top/Generated.fppi'), `include "${join(project, 'Own/Own.fpp')}"\n`);
  write(join(build, 'locs.fpp'), `locate x at "${join(project, 'Own/Own.fpp')}"\n`);
  write(join(build, 'fprime-source-locations.fprime-util'), [project, fw, shared].join('\n'));
  write(join(build, 'sub-directories.fprime-util'), [join(fw, 'default/config'), join(project, 'config')].join('\n'));
  write(join(build, 'Dep/build-targets.fprime-util'), 'Dep\n');
  write(join(build, 'F-Prime/Os/build-targets.fprime-util'), 'Os\n');
  write(join(build, 'F-Prime/Os/Posix/fpp-source-list'), '');
  const mod = (cache: string, sources: string[], imports: string[]) => {
    write(join(build, cache, 'fpp-source-list'), sources.join(';'));
    write(join(build, cache, 'fpp-import-list'), imports.join(';'));
  };
  mod('Dep/Top', [...top, generated], [svc, gnc, own, constants, fpConfig]);
  mod('Own', [own], [svc, constants]);
  write(join(repo, '.gitignore'), 'build-fprime-automatic-*/\n');
  git('init', '-q', '-b', 'main');
  git('remote', 'add', 'origin', 'git@github.com:Example/Alpha-Sat.git');
  git('add', '-A');
  git('commit', '-q', '-m', 'Alpha flight software');
  git('tag', 'v1.0.0');
});

const rel = (files: string[], roots: string[]) => files.map(f => {
  const i = roots.map((r, k) => [r, k] as const).filter(([r]) => f.startsWith(`${r}/`)).sort((a, b) => b[0].length - a[0].length)[0];
  return `${i[1]}:${relative(i[0], f)}`;
}).sort();

describe('pack.py bundles', () => {
  it('holds exactly the files discovery finds, wherever the bundle is unpacked', () => {
    const out = join(repo, '..', `${repo.split('/').pop()}.tgz`);
    const r = pack(project, '-o', out);
    expect(r.err).toBe('');
    expect(r.status).toBe(0);
    const u = unpackBundle(readFileSync(out));
    try {
      const original = discover(join(project, 'Dep'))!;
      const unpacked = discover(join(u.projectRoot, 'Dep'), join(u.projectRoot, u.manifest.build))!;
      const roots = [project, join(repo, 'fprime'), join(repo, 'shared')];
      expect(rel(unpacked.files, u.roots)).toEqual(rel(original.files, roots));
      expect(unpacked.notes).toEqual([]);
      expect(readFileSync(join(u.projectRoot, u.manifest.build, 'Dep/Top/Generated.fppi'), 'utf8')).toContain(u.projectRoot);
    } finally {
      u.dispose();
    }
  });

  it('records the repository, commit, branch and tags, and finds the deployments', () => {
    const out = join(repo, '..', 'meta.tgz');
    expect(pack(project, '-o', out).status).toBe(0);
    const u = unpackBundle(readFileSync(out));
    u.dispose();
    const m = u.manifest;
    expect(m.repo).toBe('github.com/example/alpha-sat');
    expect(m.commit).toBe(git('rev-parse', 'HEAD').trim());
    expect(m.branch).toBe('main');
    expect(m.tags).toEqual(['v1.0.0']);
    expect(m.message).toBe('Alpha flight software');
    expect(m.deployments).toEqual(['Dep']);
    expect(m.fppVersion).toBe('4.0.0a2');
    expect(m.roots).toEqual(['alpha', 'fprime', 'shared']);
  });

  it('carries no path of the machine that packed it', () => {
    const out = join(repo, '..', 'paths.tgz');
    expect(pack(project, '-o', out).status).toBe(0);
    for (const e of readTarGz(readFileSync(out))) expect(e.data.toString('utf8')).not.toContain(repo);
  });

  it('takes the deployment directories it is given', () => {
    const out = join(repo, '..', 'named.tgz');
    expect(pack(join(project, 'Dep'), '-o', out).status).toBe(0);
    const u = unpackBundle(readFileSync(out));
    u.dispose();
    expect(u.manifest.deployments).toEqual(['Dep']);
  });

  it('refuses a working tree with uncommitted changes', () => {
    write(join(project, 'Own/Own.fpp'), 'edited');
    try {
      const r = pack(project, '-o', join(repo, '..', 'dirty.tgz'));
      expect(r.status).toBe(1);
      expect(r.err).toMatch(/uncommitted changes[\s\S]*Own\/Own\.fpp/);
    } finally {
      git('checkout', '--', '.');
    }
  });

  it('refuses FPP files the build uses that were never committed, and ignores other untracked files', () => {
    write(join(project, 'scratch.txt'), 'untracked, not used');
    expect(pack(project, '-o', join(repo, '..', 'scratch.tgz')).status).toBe(0);
    const build = join(project, 'build-fprime-automatic-native');
    const extra = write(join(project, 'Own/Extra.fpp'), 'new');
    const list = join(build, 'Own/fpp-source-list');
    const before = readFileSync(list, 'utf8');
    writeFileSync(list, `${before};${extra}`);
    try {
      const r = pack(project, '-o', join(repo, '..', 'untracked.tgz'));
      expect(r.status).toBe(1);
      expect(r.err).toMatch(/not committed[\s\S]*Own\/Extra\.fpp/);
    } finally {
      writeFileSync(list, before);
    }
  });

  it('names the same repository whichever way origin is written', () => {
    const remotes = ['https://github.com/Example/Alpha-Sat.git', 'ssh://git@github.com/Example/Alpha-Sat', 'git@github.com:Example/Alpha-Sat.git'];
    const names = remotes.map(url => {
      git('remote', 'set-url', 'origin', url);
      const out = join(repo, '..', 'remote.tgz');
      expect(pack(project, '-o', out).status).toBe(0);
      const u = unpackBundle(readFileSync(out));
      u.dispose();
      return u.manifest.repo;
    });
    git('remote', 'set-url', 'origin', 'git@github.com:Example/Alpha-Sat.git');
    expect(new Set(names)).toEqual(new Set(['github.com/example/alpha-sat']));
  });
});

function tar(entries: { name: string; type?: string; data?: string }[]): Buffer {
  const blocks: Buffer[] = [];
  for (const e of entries) {
    const data = Buffer.from(e.data ?? '');
    const h = Buffer.alloc(512);
    h.write(e.name, 0, 100);
    h.write('0000644\0', 100);
    h.write(`${data.length.toString(8).padStart(11, '0')}\0`, 124);
    h.write(e.type ?? '0', 156);
    blocks.push(h, data, Buffer.alloc((512 - (data.length % 512)) % 512));
  }
  blocks.push(Buffer.alloc(1024));
  return gzipSync(Buffer.concat(blocks));
}

describe('reading bundles', () => {
  it('rejects paths that leave the bundle', () => {
    expect(() => readTarGz(tar([{ name: '../etc/passwd', data: 'x' }]))).toThrow(/unsafe path/);
    expect(() => readTarGz(tar([{ name: '/etc/passwd', data: 'x' }]))).toThrow(/unsafe path/);
  });

  it('rejects links and other special files', () => {
    expect(() => readTarGz(tar([{ name: 'roots/0/link', type: '2' }]))).toThrow(/not a plain file/);
  });

  it('rejects a bundle that unpacks to more than the limit', () => {
    expect(() => readTarGz(tar([{ name: 'big', data: 'x'.repeat(4096) }]), { maxUnpacked: 2048, maxFiles: 10 })).toThrow(/more than/);
  });

  it('rejects files outside the roots and manifests of another kind', () => {
    const manifest = JSON.stringify({ format: 'fprime-viz/bundle', formatVersion: 1, repo: 'r', commit: 'abcdef1', roots: ['p'], project: 0, build: 'build-fprime-automatic-native', deployments: ['Dep'] });
    expect(() => unpackBundle(tar([{ name: 'manifest.json', data: manifest }, { name: 'elsewhere/x.fpp', data: 'x' }]))).toThrow(/outside its roots/);
    expect(() => unpackBundle(tar([{ name: 'manifest.json', data: '{"format":"other"}' }]))).toThrow(/not an fprime-viz bundle/);
    expect(() => unpackBundle(tar([{ name: 'manifest.json', data: manifest.replace('"Dep"', '"../Dep"') }]))).toThrow(/not a path inside the project/);
  });
});
