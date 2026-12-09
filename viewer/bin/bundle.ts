import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { parse } from 'yaml';
import type { Sidecar } from '../src/core/groups.ts';
import type { Model } from '../src/core/model.ts';
import { type BundleManifest, parseManifest, VERSION_FORMAT, type VersionFile } from '../src/core/version.ts';
import { discover } from './discover.ts';
import { exporterFppVersion, runExporter, toolVersion } from './exporter.ts';

export interface Limits {
  maxUnpacked: number;
  maxFiles: number;
}

export const DEFAULT_LIMITS: Limits = { maxUnpacked: 512 << 20, maxFiles: 50_000 };

export interface TarEntry {
  name: string;
  data: Buffer;
}

function octal(b: Buffer): number {
  const s = b.toString('latin1').replace(/\0.*$/s, '').trim();
  return s ? parseInt(s, 8) : 0;
}

function paxRecords(data: Buffer): Record<string, string> {
  const out: Record<string, string> = {};
  let i = 0;
  while (i < data.length) {
    const space = data.indexOf(0x20, i);
    if (space < 0) break;
    const len = parseInt(data.toString('latin1', i, space), 10);
    if (!len) break;
    const rec = data.toString('utf8', space + 1, i + len - 1);
    const eq = rec.indexOf('=');
    if (eq > 0) out[rec.slice(0, eq)] = rec.slice(eq + 1);
    i += len;
  }
  return out;
}

export function readTarGz(gz: Buffer, limits: Limits = DEFAULT_LIMITS): TarEntry[] {
  let tar: Buffer;
  try {
    tar = gunzipSync(gz, { maxOutputLength: limits.maxUnpacked });
  } catch (e) {
    throw new Error(/maxOutputLength|buffer/i.test(String(e))
      ? `the bundle unpacks to more than ${limits.maxUnpacked >> 20} MiB`
      : 'the bundle is not a gzip-compressed tar file');
  }
  const entries: TarEntry[] = [];
  let pax: Record<string, string> = {};
  let longName: string | undefined;
  for (let off = 0; off + 512 <= tar.length;) {
    const h = tar.subarray(off, off + 512);
    if (h.every(b => b === 0)) break;
    const size = octal(h.subarray(124, 136));
    const type = String.fromCharCode(h[156] || 0x30);
    const body = tar.subarray(off + 512, off + 512 + size);
    off += 512 + Math.ceil(size / 512) * 512;
    if (type === 'x') { pax = paxRecords(body); continue; }
    if (type === 'g') continue;
    if (type === 'L') { longName = body.toString('utf8').replace(/\0+$/, ''); continue; }
    const prefix = h.subarray(345, 500).toString('utf8').replace(/\0.*$/s, '');
    const short = h.subarray(0, 100).toString('utf8').replace(/\0.*$/s, '');
    const name = pax.path ?? longName ?? (prefix ? `${prefix}/${short}` : short);
    pax = {};
    longName = undefined;
    if (type === '5') continue;
    if (type !== '0' && type !== '\0') throw new Error(`the bundle holds ${name}, which is not a plain file`);
    if (name.startsWith('/') || name.split('/').some(p => p === '..') || name.includes('\\')) throw new Error(`the bundle holds an unsafe path: ${name}`);
    entries.push({ name, data: Buffer.from(body) });
    if (entries.length > limits.maxFiles) throw new Error(`the bundle holds more than ${limits.maxFiles} files`);
  }
  return entries;
}

export interface Unpacked {
  dir: string;
  manifest: BundleManifest;
  projectRoot: string;
  roots: string[];
  dispose(): void;
}

export function unpackBundle(gz: Buffer, limits: Limits = DEFAULT_LIMITS): Unpacked {
  const entries = readTarGz(gz, limits);
  const man = entries.find(e => e.name === 'manifest.json');
  if (!man) throw new Error('the bundle has no manifest.json');
  let raw: unknown;
  try { raw = JSON.parse(man.data.toString('utf8')); } catch { throw new Error('manifest.json is not JSON'); }
  const manifest = parseManifest(raw);
  const dir = mkdtempSync(join(tmpdir(), 'fprime-viz-bundle-'));
  const roots = manifest.roots.map((_, i) => join(dir, 'roots', String(i)));
  const order = roots.map((_, i) => i).sort((a, b) => b - a);
  try {
    for (const r of roots) mkdirSync(r, { recursive: true });
    for (const e of entries) {
      if (e === man) continue;
      const m = /^roots\/(\d+)\/(.+)$/.exec(e.name);
      if (!m || Number(m[1]) >= roots.length) throw new Error(`the bundle holds ${e.name}, outside its roots`);
      let text = e.data.toString('latin1');
      for (const i of order) text = text.split(`@FPVIZ_ROOT_${i}@`).join(roots[i]);
      const file = join(roots[Number(m[1])], m[2]);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, Buffer.from(text, 'latin1'));
    }
  } catch (e) {
    rmSync(dir, { recursive: true, force: true });
    throw e;
  }
  return {
    dir, manifest, roots, projectRoot: roots[manifest.project],
    dispose: () => rmSync(dir, { recursive: true, force: true }),
  };
}

export interface IngestOptions {
  limits?: Limits;
  timeoutMs?: number;
  log?: (line: string) => void;
}

export async function versionFromBundle(gz: Buffer, opts: IngestOptions = {}): Promise<VersionFile> {
  const log = opts.log ?? (() => {});
  const u = unpackBundle(gz, opts.limits);
  try {
    const { manifest } = u;
    const deployments: VersionFile['deployments'] = {};
    const groupsFor = (path: string, topology: string): Sidecar | undefined => {
      const name = `${topology.split('.').pop()}.viz.yaml`;
      for (const d of [join(u.projectRoot, path), u.projectRoot]) {
        try { return parse(readFileSync(join(d, name), 'utf8')) as Sidecar; } catch { /* none here */ }
      }
      return undefined;
    };
    for (const path of manifest.deployments) {
      log(`exporting ${path}`);
      const found = discover(join(u.projectRoot, path), join(u.projectRoot, manifest.build));
      if (!found) throw new Error(`${path}: the bundle has no build cache`);
      for (const n of found.notes) log(`${path}: ${n.replaceAll(u.dir, '<bundle>')}`);
      const out = mkdtempSync(join(u.dir, 'out-'));
      const result = await runExporter(found, out, opts.timeoutMs);
      if ('error' in result) throw new Error(`could not analyse ${path}:\n${result.error.replaceAll(u.dir, '<bundle>')}`);
      for (const f of result.models) {
        const model = JSON.parse(readFileSync(f, 'utf8')) as Model;
        if (deployments[model.topology]) continue;
        deployments[model.topology] = { path, model, groups: groupsFor(path, model.topology) };
        log(`${path}: ${model.topology}, ${model.instances.length} instances, ${model.connections.length} connections`);
      }
    }
    if (!Object.keys(deployments).length) throw new Error('the bundle has no deployment topology');
    const { format: _f, formatVersion: _v, roots: _r, project: _p, build: _b, deployments: _d, packedAt: _a, ...provenance } = manifest;
    return {
      format: VERSION_FORMAT, formatVersion: 1, ...provenance,
      exporter: { fprimeViz: toolVersion(), fpp: exporterFppVersion() },
      exportedAt: new Date().toISOString(),
      deployments,
    };
  } finally {
    u.dispose();
  }
}
