import type { Sidecar } from './groups.ts';
import type { Model } from './model.ts';

export const VERSION_FORMAT = 'fprime-viz/version';
export const BUNDLE_FORMAT = 'fprime-viz/bundle';

export interface Provenance {
  repo: string;
  commit: string;
  branch: string | null;
  tags: string[];
  committedAt: string;
  author: string;
  message: string;
}

export interface BundleManifest extends Provenance {
  format: typeof BUNDLE_FORMAT;
  formatVersion: 1;
  roots: string[];
  project: number;
  build: string;
  deployments: string[];
  fppVersion: string | null;
  packedAt: string;
}

export interface Deployment {
  path: string;
  model: Model;
  groups?: Sidecar;
}

export interface VersionFile extends Provenance {
  format: typeof VERSION_FORMAT;
  formatVersion: 1;
  fppVersion: string | null;
  exporter: { fprimeViz: string; fpp: string };
  exportedAt: string;
  deployments: Record<string, Deployment>;
}

const SHA = /^[0-9a-f]{7,64}$/;

function text(v: unknown, what: string, max = 4096): string {
  if (typeof v !== 'string' || !v || v.length > max) throw new Error(`${what} is missing or not text`);
  return v;
}

export function parseManifest(v: unknown): BundleManifest {
  const m = v as Partial<BundleManifest>;
  if (!m || typeof m !== 'object' || m.format !== BUNDLE_FORMAT) throw new Error('not an fprime-viz bundle (manifest.json has the wrong format)');
  if (m.formatVersion !== 1) throw new Error(`bundle format version ${String(m.formatVersion)} is not supported`);
  text(m.repo, 'repo', 512);
  if (!SHA.test(text(m.commit, 'commit', 64))) throw new Error('commit is not a git commit id');
  if (!Array.isArray(m.roots) || !m.roots.length || !m.roots.every(r => typeof r === 'string')) throw new Error('roots is missing');
  if (typeof m.project !== 'number' || !Number.isInteger(m.project) || m.project < 0 || m.project >= m.roots.length) throw new Error('project is not one of the roots');
  if (!/^build-fprime-automatic-[\w.-]+$/.test(text(m.build, 'build', 256))) throw new Error('build is not a build cache name');
  if (!Array.isArray(m.deployments) || !m.deployments.length) throw new Error('the bundle names no deployment');
  for (const d of m.deployments) {
    if (typeof d !== 'string' || d.startsWith('/') || d.split('/').includes('..')) throw new Error(`deployment ${String(d)} is not a path inside the project`);
  }
  return {
    ...m as BundleManifest,
    branch: typeof m.branch === 'string' ? m.branch : null,
    tags: Array.isArray(m.tags) ? m.tags.filter((t): t is string => typeof t === 'string') : [],
    committedAt: typeof m.committedAt === 'string' ? m.committedAt : '',
    author: typeof m.author === 'string' ? m.author : '',
    message: typeof m.message === 'string' ? m.message : '',
    fppVersion: typeof m.fppVersion === 'string' ? m.fppVersion : null,
  };
}

export function isVersionFile(v: unknown): v is VersionFile {
  const f = v as Partial<VersionFile>;
  return !!f && typeof f === 'object' && f.format === VERSION_FORMAT && typeof f.deployments === 'object';
}

export function pickDeployment(file: VersionFile, wanted?: string): { name: string; deployment: Deployment } {
  const names = Object.keys(file.deployments);
  const match = wanted
    ? names.filter(n => n === wanted || n.split('.').pop() === wanted || file.deployments[n].path === wanted)
    : names;
  if (match.length !== 1) {
    throw new Error(wanted
      ? `${file.repo} @ ${file.commit.slice(0, 12)} has no deployment "${wanted}"; it has: ${names.join(', ')}`
      : `${file.repo} @ ${file.commit.slice(0, 12)} holds ${names.length} deployments: ${names.join(', ')}; pass --deployment <name>`);
  }
  return { name: match[0], deployment: file.deployments[match[0]] };
}

export function shortLabel(p: Pick<Provenance, 'commit' | 'tags' | 'branch'>): string {
  return p.tags[0] ?? `${p.commit.slice(0, 9)}${p.branch ? ` (${p.branch})` : ''}`;
}
