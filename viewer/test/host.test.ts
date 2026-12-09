import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readTarGz } from '../bin/bundle.ts';
import { createHost, type Job, type VersionSummary } from '../bin/host.ts';
import { parseManifest, type VersionFile } from '../src/core/version.ts';
import { loadModel } from './helpers.ts';

const BASE = '1111111111111111111111111111111111111111';
const NEXT = '2222222222222222222222222222222222222222';

function bundle(commit: string, extra: object = {}): Buffer {
  const dir = mkdtempSync(join(tmpdir(), 'fprime-viz-host-bundle-'));
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify({
    format: 'fprime-viz/bundle', formatVersion: 1, repo: 'github.com/example/kestrel', commit,
    branch: commit === BASE ? 'main' : 'add-propulsion', tags: commit === BASE ? ['v1.0.0'] : [],
    committedAt: commit === BASE ? '2026-12-01T10:00:00Z' : '2026-12-02T10:00:00Z', author: 'Hue Park',
    message: commit === BASE ? 'First flight build' : 'Add cold-gas propulsion', roots: ['kestrel'], project: 0,
    build: 'build-fprime-automatic-native', deployments: ['Kestrel'], fppVersion: '4.0.0a2', packedAt: '2026-12-02T10:00:00Z',
    ...extra,
  }));
  execFileSync('tar', ['-czf', join(dir, 'b.tgz'), '-C', dir, 'manifest.json']);
  return readFileSync(join(dir, 'b.tgz'));
}

function fakeIngest(b: Buffer): Promise<VersionFile> {
  const entry = readTarGz(b).find(e => e.name === 'manifest.json')!;
  const { format: _f, formatVersion: _v, roots: _r, project: _p, build: _b, deployments: _d, packedAt: _a, ...m } = parseManifest(JSON.parse(entry.data.toString('utf8')));
  if (m.message === 'does not analyse') return Promise.reject(new Error('could not analyse Kestrel'));
  const model = loadModel(m.commit === BASE ? 'base' : 'next');
  return Promise.resolve({
    format: 'fprime-viz/version', formatVersion: 1, ...m,
    exporter: { fprimeViz: 'test', fpp: '4.0.0a2' }, exportedAt: '2026-12-02T10:00:00Z',
    deployments: { [model.topology]: { path: 'Kestrel', model } },
  });
}

async function start(token?: string) {
  const host = createHost({ dataDir: mkdtempSync(join(tmpdir(), 'fprime-viz-host-')), port: 0, listen: '127.0.0.1', token, maxUpload: 1 << 20, exportTimeoutMs: 10_000, ingest: fakeIngest });
  await new Promise<void>(r => host.server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${(host.server.address() as AddressInfo).port}`;
  const upload = (b: Buffer, auth?: string) => fetch(`${url}/api/versions`, { method: 'POST', body: new Uint8Array(b), headers: { 'content-type': 'application/gzip', ...(auth ? { authorization: `Bearer ${auth}` } : {}) } });
  const get = async <T>(path: string) => (await fetch(`${url}${path}`)).json() as Promise<T>;
  return { host, url, upload, get, stop: () => new Promise<void>(r => host.server.close(() => r())) };
}

describe('host', () => {
  let h: Awaited<ReturnType<typeof start>>;
  beforeAll(async () => {
    h = await start();
    for (const c of [BASE, NEXT]) {
      const r = await h.upload(bundle(c));
      expect(r.status).toBe(202);
      await h.host.idle();
    }
  });
  afterAll(() => h.stop());

  it('stores each uploaded commit once, newest first', async () => {
    const { total, versions } = await h.get<{ total: number; versions: VersionSummary[] }>('/api/versions');
    expect(total).toBe(2);
    expect(versions.map(v => v.commit)).toEqual([NEXT, BASE]);
    expect(versions[1]).toMatchObject({ repo: 'github.com/example/kestrel', branch: 'main', tags: ['v1.0.0'], deployments: [{ name: 'Kestrel.Kestrel', path: 'Kestrel' }] });
  });

  it('refuses a commit that is already stored, and points at it', async () => {
    const r = await h.upload(bundle(BASE));
    expect(r.status).toBe(409);
    const body = await r.json() as { url: string };
    expect(body.url).toBe('/v/1/');
  });

  it('refuses a commit that is being exported', async () => {
    const commit = '3333333333333333333333333333333333333333';
    const first = await h.upload(bundle(commit, { message: 'Third upload', branch: 'third' }));
    const second = await h.upload(bundle(commit, { message: 'Third upload', branch: 'third' }));
    expect(first.status).toBe(202);
    expect(second.status).toBe(409);
    await h.host.idle();
  });

  it('searches commit messages, branches, tags and commit ids, and filters by repository', async () => {
    const find = async (q: string) => (await h.get<{ versions: VersionSummary[] }>(`/api/versions?q=${encodeURIComponent(q)}`)).versions.map(v => v.commit);
    expect(await find('propulsion')).toEqual([NEXT]);
    expect(await find('v1.0')).toEqual([BASE]);
    expect(await find('add-prop')).toEqual([NEXT]);
    expect(await find('2222222')).toEqual([NEXT]);
    expect(await find('Kestrel.Kestrel')).toHaveLength(3);
    expect((await h.get<{ total: number }>('/api/versions?repo=github.com/other/repo')).total).toBe(0);
    expect((await h.get<{ repos: { repo: string; versions: number }[] }>('/api/repos')).repos).toEqual([{ repo: 'github.com/example/kestrel', versions: 3, latest: '2026-12-02T10:00:00Z' }]);
  });

  it('gives the viewer one version, or two to compare', async () => {
    const one = await h.get<{ after: { topology: string }; before?: unknown; labels: object; home: string }>('/v/1/Kestrel.Kestrel/session.json');
    expect(one.after.topology).toBe('Kestrel.Kestrel');
    expect(one.before).toBeUndefined();
    expect(one.labels).toEqual({ after: 'v1.0.0' });
    expect(one.home).toBe('../../../?repo=github.com%2Fexample%2Fkestrel');
    const two = await h.get<{ after: object; before: object; labels: object }>('/c/1/2/Kestrel.Kestrel/session.json');
    expect(two.before).toEqual(loadModel('base'));
    expect(two.after).toEqual(loadModel('next'));
    expect(two.labels).toEqual({ before: 'v1.0.0', after: '222222222 (add-propulsion)' });
  });

  it('writes the Markdown summary of a comparison', async () => {
    const md = await (await fetch(`${h.url}/c/1/2/Kestrel.Kestrel/summary.md`)).text();
    expect(md).toMatch(/^## Topology changes: Kestrel\.Kestrel \(v1\.0\.0 → 222222222 \(add-propulsion\)\)/);
  });

  it('serves the whole version file', async () => {
    const r = await fetch(`${h.url}/api/versions/2/file`);
    const v = await r.json() as VersionFile;
    expect(v.commit).toBe(NEXT);
    expect(Object.keys(v.deployments)).toEqual(['Kestrel.Kestrel']);
  });

  it('says what is missing', async () => {
    expect((await fetch(`${h.url}/v/1/Nope/session.json`)).status).toBe(404);
    expect((await fetch(`${h.url}/v/99/Kestrel.Kestrel/session.json`)).status).toBe(404);
    expect((await fetch(`${h.url}/api/jobs/999`)).status).toBe(404);
  });

  it('refuses bundles it cannot read, and reports an export that fails', async () => {
    expect((await h.upload(Buffer.from('not a bundle'))).status).toBe(400);
    expect((await h.upload(bundle('not-a-commit'))).status).toBe(400);
    const r = await h.upload(bundle('4444444444444444444444444444444444444444', { message: 'does not analyse' }));
    const { job } = await r.json() as { job: Job };
    await h.host.idle();
    const after = await h.get<{ job: Job }>(`/api/jobs/${job.id}`);
    expect(after.job).toMatchObject({ state: 'failed', error: 'could not analyse Kestrel' });
  });

  it('refuses a bundle larger than the limit', async () => {
    expect((await h.upload(Buffer.alloc(2 << 20))).status).toBe(413);
  });
});

describe('host with an upload token', () => {
  it('takes uploads only with the token, and still lets anyone read', async () => {
    const h = await start('s3cret');
    try {
      expect((await h.upload(bundle(BASE))).status).toBe(401);
      expect((await h.upload(bundle(BASE), 'wrong')).status).toBe(401);
      expect((await h.upload(bundle(BASE), 's3cret')).status).toBe(202);
      await h.host.idle();
      expect((await h.get<{ total: number }>('/api/versions')).total).toBe(1);
      expect((await h.get<{ uploadsNeedToken: boolean }>('/api/info')).uploadsNeedToken).toBe(true);
    } finally {
      await h.stop();
    }
  });
});
