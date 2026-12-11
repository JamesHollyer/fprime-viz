import type { Sidecar } from './groups.ts';
import type { Model } from './model.ts';

export const VERSION_FORMAT = 'fprime-viz/version';

export interface Provenance {
  repo: string;
  commit: string;
  branch: string | null;
  tags: string[];
  committedAt: string;
  author: string;
  message: string;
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

const show = (v: unknown) => JSON.stringify(String(v).slice(0, 80));

function utc(t: unknown): string {
  if (typeof t !== 'string') return '';
  const ms = Date.parse(t);
  return Number.isNaN(ms) ? t : new Date(ms).toISOString();
}

export function parseVersionFile(v: unknown): VersionFile {
  const f = v as Partial<VersionFile>;
  if (!f || typeof f !== 'object' || f.format !== VERSION_FORMAT) throw new Error('not an fprime-viz version file (format is not fprime-viz/version)');
  if (f.formatVersion !== 1) throw new Error(`version file format version ${show(f.formatVersion)} is not supported`);
  text(f.repo, 'repo', 512);
  if (!SHA.test(text(f.commit, 'commit', 64))) throw new Error('commit is not a git commit id');
  if (f.branch != null && typeof f.branch !== 'string') throw new Error('branch is not text');
  if (f.tags != null && (!Array.isArray(f.tags) || !f.tags.every(t => typeof t === 'string'))) throw new Error('tags is not a list of text');
  for (const k of ['committedAt', 'author', 'message', 'exportedAt'] as const) {
    if (f[k] != null && typeof f[k] !== 'string') throw new Error(`${k} is not text`);
  }
  if (f.fppVersion != null && typeof f.fppVersion !== 'string') throw new Error('fppVersion is not text');
  const ex = f.exporter;
  if (!ex || typeof ex !== 'object' || typeof ex.fprimeViz !== 'string' || typeof ex.fpp !== 'string') throw new Error('exporter is missing or not { fprimeViz, fpp }');
  const deps = f.deployments;
  if (!deps || typeof deps !== 'object' || Array.isArray(deps) || !Object.keys(deps).length) throw new Error('the version file names no deployment');
  for (const [key, d] of Object.entries(deps)) {
    const name = show(key);
    if (!d || typeof d !== 'object') throw new Error(`deployment ${name} is not an object`);
    if (typeof d.path !== 'string' || d.path.startsWith('/') || /^[A-Za-z]:|\\/.test(d.path) || d.path.split('/').includes('..')) {
      throw new Error(`deployment ${name} has a path that is not inside the project`);
    }
    const m = d.model;
    if (!m || typeof m !== 'object' || m.schema !== 1 || typeof m.topology !== 'string' || !Array.isArray(m.instances) || !Array.isArray(m.connections)) {
      throw new Error(`deployment ${name} has no topology model of schema 1`);
    }
    if (d.groups != null && typeof d.groups !== 'object') throw new Error(`deployment ${name} has groups that are not an object`);
  }
  return {
    ...f as VersionFile,
    branch: typeof f.branch === 'string' ? f.branch : null,
    tags: Array.isArray(f.tags) ? f.tags : [],
    committedAt: utc(f.committedAt),
    author: typeof f.author === 'string' ? f.author : '',
    message: typeof f.message === 'string' ? f.message : '',
    fppVersion: typeof f.fppVersion === 'string' ? f.fppVersion : null,
    exportedAt: typeof f.exportedAt === 'string' ? f.exportedAt : '',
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
