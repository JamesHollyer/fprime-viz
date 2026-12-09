import { timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { extname, join, resolve } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { gunzipSync, gzipSync } from 'node:zlib';
import { summarise } from '../src/core/summary.ts';
import { unify } from '../src/core/unified.ts';
import { parseManifest, shortLabel, type VersionFile } from '../src/core/version.ts';
import { DEFAULT_LIMITS, readTarGz, versionFromBundle } from './bundle.ts';
import { dist, exporterFppVersion, packScript, toolVersion } from './exporter.ts';

export interface HostOptions {
  dataDir: string;
  port: number;
  listen: string;
  token?: string;
  maxUpload: number;
  exportTimeoutMs: number;
  ingest?: (bundle: Buffer, log: (line: string) => void) => Promise<VersionFile>;
}

export interface DeploymentSummary {
  name: string;
  path: string;
  instances: number;
  connections: number;
}

export interface VersionSummary {
  id: number;
  repo: string;
  commit: string;
  branch: string | null;
  tags: string[];
  committedAt: string;
  author: string;
  message: string;
  fppVersion: string | null;
  exportedAt: string;
  deployments: DeploymentSummary[];
  bytes: number;
  url: string;
}

type JobState = 'queued' | 'running' | 'done' | 'failed';

export interface Job {
  id: number;
  state: JobState;
  repo: string;
  commit: string;
  createdAt: string;
  log: string[];
  error?: string;
  versionId?: number;
  url?: string;
}

interface Row {
  id: number;
  repo: string;
  commit_id: string;
  branch: string | null;
  tags: string;
  committed_at: string;
  author: string;
  message: string;
  fpp_version: string | null;
  exported_at: string;
  deployments: string;
  bytes: number;
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.py': 'text/x-python; charset=utf-8',
};

class HttpError extends Error {
  readonly status: number;
  readonly extra: object;
  constructor(status: number, message: string, extra: object = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

function summary(r: Row): VersionSummary {
  return {
    id: r.id, repo: r.repo, commit: r.commit_id, branch: r.branch, tags: JSON.parse(r.tags) as string[],
    committedAt: r.committed_at, author: r.author, message: r.message, fppVersion: r.fpp_version,
    exportedAt: r.exported_at, deployments: JSON.parse(r.deployments) as DeploymentSummary[], bytes: r.bytes,
    url: `/v/${r.id}/`,
  };
}

function ftsQuery(q: string): string | undefined {
  const words = q.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? [];
  return words.length ? words.map(w => `"${w}"*`).join(' ') : undefined;
}

export class Store {
  readonly db: DatabaseSync;
  readonly files: string;

  constructor(dataDir: string) {
    mkdirSync(dataDir, { recursive: true });
    this.files = join(dataDir, 'versions');
    mkdirSync(this.files, { recursive: true });
    const sqlite = process.getBuiltinModule?.('node:sqlite') as typeof import('node:sqlite') | undefined;
    if (!sqlite) throw new Error(`the host needs Node 22.13 or newer for its database; this is Node ${process.versions.node}`);
    this.db = new sqlite.DatabaseSync(join(dataDir, 'fprime-viz.db'));
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS versions (
        id INTEGER PRIMARY KEY,
        repo TEXT NOT NULL,
        commit_id TEXT NOT NULL,
        branch TEXT,
        tags TEXT NOT NULL,
        committed_at TEXT NOT NULL,
        author TEXT NOT NULL,
        message TEXT NOT NULL,
        fpp_version TEXT,
        exported_at TEXT NOT NULL,
        deployments TEXT NOT NULL,
        bytes INTEGER NOT NULL,
        UNIQUE (repo, commit_id)
      );
      CREATE VIRTUAL TABLE IF NOT EXISTS versions_fts USING fts5(repo, commit_id, branch, tags, author, message, deployments);
    `);
  }

  find(repo: string, commit: string): VersionSummary | undefined {
    const r = this.db.prepare('SELECT * FROM versions WHERE repo = ? AND commit_id = ?').get(repo, commit) as Row | undefined;
    return r && summary(r);
  }

  get(id: number): VersionSummary | undefined {
    const r = this.db.prepare('SELECT * FROM versions WHERE id = ?').get(id) as Row | undefined;
    return r && summary(r);
  }

  add(v: VersionFile): VersionSummary {
    if (this.find(v.repo, v.commit)) throw new HttpError(409, `${v.repo} @ ${v.commit.slice(0, 12)} is already stored`);
    const deployments: DeploymentSummary[] = Object.entries(v.deployments).map(([name, d]) => ({
      name, path: d.path, instances: d.model.instances.length, connections: d.model.connections.length,
    }));
    const gz = gzipSync(JSON.stringify(v));
    const tmp = join(this.files, `.upload-${process.pid}-${Date.now()}.json.gz`);
    writeFileSync(tmp, gz);
    try {
      this.db.exec('BEGIN');
      const { lastInsertRowid } = this.db.prepare(`INSERT INTO versions
        (repo, commit_id, branch, tags, committed_at, author, message, fpp_version, exported_at, deployments, bytes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
        v.repo, v.commit, v.branch, JSON.stringify(v.tags), v.committedAt, v.author, v.message,
        v.fppVersion, v.exportedAt, JSON.stringify(deployments), gz.length);
      const id = Number(lastInsertRowid);
      this.db.prepare('INSERT INTO versions_fts (rowid, repo, commit_id, branch, tags, author, message, deployments) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
        id, v.repo, v.commit, v.branch ?? '', v.tags.join(' '), v.author, v.message,
        deployments.map(d => `${d.name} ${d.path}`).join(' '));
      renameSync(tmp, join(this.files, `${id}.json.gz`));
      this.db.exec('COMMIT');
      return this.get(id)!;
    } catch (e) {
      this.db.exec('ROLLBACK');
      rmSync(tmp, { force: true });
      throw e;
    }
  }

  list(opts: { q?: string; repo?: string; limit?: number; offset?: number }): { total: number; versions: VersionSummary[] } {
    const where: string[] = [], params: string[] = [];
    if (opts.repo) { where.push('repo = ?'); params.push(opts.repo); }
    const q = opts.q?.trim();
    if (q) {
      const fts = ftsQuery(q);
      const hex = /^[0-9a-f]{4,64}$/i.test(q) ? q.toLowerCase() : undefined;
      const parts: string[] = [];
      if (fts) { parts.push('id IN (SELECT rowid FROM versions_fts WHERE versions_fts MATCH ?)'); params.push(fts); }
      if (hex) { parts.push('commit_id LIKE ?'); params.push(`${hex}%`); }
      if (!parts.length) return { total: 0, versions: [] };
      where.push(`(${parts.join(' OR ')})`);
    }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = (this.db.prepare(`SELECT count(*) AS n FROM versions ${clause}`).get(...params) as { n: number }).n;
    const limit = Math.min(Math.max(1, opts.limit ?? 50), 200), offset = Math.max(0, opts.offset ?? 0);
    const rows = this.db.prepare(`SELECT * FROM versions ${clause} ORDER BY committed_at DESC, id DESC LIMIT ${limit} OFFSET ${offset}`).all(...params) as unknown as Row[];
    return { total, versions: rows.map(summary) };
  }

  repos(): { repo: string; versions: number; latest: string }[] {
    return this.db.prepare('SELECT repo, count(*) AS versions, max(committed_at) AS latest FROM versions GROUP BY repo ORDER BY repo')
      .all() as unknown as { repo: string; versions: number; latest: string }[];
  }

  gz(id: number): Buffer {
    const file = join(this.files, `${id}.json.gz`);
    if (!existsSync(file)) throw new HttpError(404, `version ${id} does not exist`);
    return readFileSync(file);
  }
}

export function createHost(opts: HostOptions): { server: Server; store: Store; jobs: Map<number, Job>; idle: () => Promise<void> } {
  const store = new Store(opts.dataDir);
  const ingest = opts.ingest ?? ((b, log) => versionFromBundle(b, {
    log, timeoutMs: opts.exportTimeoutMs, limits: { ...DEFAULT_LIMITS, maxUnpacked: Math.max(DEFAULT_LIMITS.maxUnpacked, opts.maxUpload * 8) },
  }));
  const jobs = new Map<number, Job>();
  const queue: { job: Job; bundle: Buffer }[] = [];
  let nextJob = 1, running: Promise<void> | undefined;
  const cache = new Map<number, VersionFile>();

  const load = (id: number): VersionFile => {
    const hit = cache.get(id);
    if (hit) { cache.delete(id); cache.set(id, hit); return hit; }
    const v = JSON.parse(gunzipSync(store.gz(id)).toString('utf8')) as VersionFile;
    cache.set(id, v);
    while (cache.size > 4) cache.delete(cache.keys().next().value!);
    return v;
  };

  const work = async (): Promise<void> => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      const { job, bundle } = item;
      job.state = 'running';
      try {
        const v = await ingest(bundle, line => { if (job.log.length < 500) job.log.push(line); });
        const s = store.add(v);
        Object.assign(job, { state: 'done', versionId: s.id, url: s.url });
      } catch (e) {
        Object.assign(job, { state: 'failed', error: (e as Error).message });
      }
    }
    running = undefined;
  };

  const enqueue = (bundle: Buffer): Job => {
    let manifest;
    try {
      const entry = readTarGz(bundle, { ...DEFAULT_LIMITS, maxUnpacked: Math.max(DEFAULT_LIMITS.maxUnpacked, opts.maxUpload * 8) })
        .find(e => e.name === 'manifest.json');
      if (!entry) throw new Error('the bundle has no manifest.json');
      manifest = parseManifest(JSON.parse(entry.data.toString('utf8')));
    } catch (e) {
      throw new HttpError(400, (e as Error).message);
    }
    const stored = store.find(manifest.repo, manifest.commit);
    if (stored) throw new HttpError(409, `${manifest.repo} @ ${manifest.commit.slice(0, 12)} is already stored`, { url: stored.url, version: stored });
    const pending = [...jobs.values()].find(j => j.repo === manifest.repo && j.commit === manifest.commit && (j.state === 'queued' || j.state === 'running'));
    if (pending) throw new HttpError(409, `${manifest.repo} @ ${manifest.commit.slice(0, 12)} is being exported now`, { job: pending });
    const job: Job = { id: nextJob++, state: 'queued', repo: manifest.repo, commit: manifest.commit, createdAt: new Date().toISOString(), log: [] };
    jobs.set(job.id, job);
    for (const old of [...jobs.keys()].slice(0, Math.max(0, jobs.size - 200))) jobs.delete(old);
    queue.push({ job, bundle });
    running ??= work();
    return job;
  };

  const authorized = (req: IncomingMessage): boolean => {
    if (!opts.token) return true;
    const given = Buffer.from(/^Bearer\s+(.+)$/i.exec(req.headers.authorization ?? '')?.[1] ?? '');
    const want = Buffer.from(opts.token);
    return given.length === want.length && timingSafeEqual(given, want);
  };

  const body = (req: IncomingMessage): Promise<Buffer> => new Promise((done, fail) => {
    const declared = Number(req.headers['content-length'] ?? 0);
    if (declared > opts.maxUpload) { fail(new HttpError(413, `the bundle is larger than ${opts.maxUpload >> 20} MiB`)); req.resume(); return; }
    const parts: Buffer[] = [];
    let size = 0;
    req.on('data', (d: Buffer) => {
      size += d.length;
      if (size > opts.maxUpload) { fail(new HttpError(413, `the bundle is larger than ${opts.maxUpload >> 20} MiB`)); req.destroy(); return; }
      parts.push(d);
    });
    req.on('end', () => done(Buffer.concat(parts)));
    req.on('error', fail);
  });

  const send = (res: ServerResponse, status: number, data: unknown): void => {
    res.writeHead(status, { 'content-type': TYPES['.json'], 'cache-control': 'no-store' });
    res.end(JSON.stringify(data));
  };

  const file = (res: ServerResponse, path: string, root = dist): void => {
    const f = resolve(root, `.${path}`);
    if (!f.startsWith(root) || !existsSync(f) || statSync(f).isDirectory()) throw new HttpError(404, 'not found');
    const immutable = /\/assets\//.test(f);
    res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream', 'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache' });
    res.end(readFileSync(f));
  };

  const deploymentOf = (v: VersionFile, name: string) => {
    const d = v.deployments[name];
    if (!d) throw new HttpError(404, `${v.repo} @ ${v.commit.slice(0, 12)} has no deployment ${name}`);
    return d;
  };

  const viewer = (res: ServerResponse, rest: string, session: () => object): void => {
    if (rest === '' || rest === 'index.html') return file(res, '/index.html');
    if (rest === 'session.json') return send(res, 200, session());
    if (rest === 'events') { res.writeHead(204).end(); return; }
    file(res, `/${rest}`);
  };

  const route = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const url = new URL(req.url ?? '/', 'http://host');
    const path = url.pathname;
    const seg = path.split('/').slice(1).map(decodeURIComponent);
    const method = req.method ?? 'GET';
    if (path === '/healthz') { res.writeHead(200, { 'content-type': 'text/plain' }).end('ok\n'); return; }
    if (path === '/pack.py') return file(res, `/${packScript.split('/').pop()}`, resolve(packScript, '..'));
    if (seg[0] === 'api') {
      if (path === '/api/info') return send(res, 200, { version: toolVersion(), fpp: exporterFppVersion(), uploadsNeedToken: !!opts.token, maxUploadMiB: opts.maxUpload >> 20 });
      if (path === '/api/repos') return send(res, 200, { repos: store.repos() });
      if (path === '/api/versions' && method === 'GET') {
        return send(res, 200, store.list({
          q: url.searchParams.get('q') ?? undefined, repo: url.searchParams.get('repo') ?? undefined,
          limit: Number(url.searchParams.get('limit') ?? 50), offset: Number(url.searchParams.get('offset') ?? 0),
        }));
      }
      if (path === '/api/versions' && method === 'POST') {
        if (!authorized(req)) throw new HttpError(401, 'uploads need a token: pass --token, or set FPVIZ_UPLOAD_TOKEN');
        const job = enqueue(await body(req));
        return send(res, 202, { job });
      }
      if (seg[1] === 'versions' && /^\d+$/.test(seg[2] ?? '') && method === 'GET') {
        const id = Number(seg[2]);
        if (seg.length === 3) {
          const v = store.get(id);
          if (!v) throw new HttpError(404, `version ${id} does not exist`);
          return send(res, 200, { version: v });
        }
        if (seg[3] === 'file' && seg.length === 4) {
          const v = store.get(id);
          if (!v) throw new HttpError(404, `version ${id} does not exist`);
          res.writeHead(200, {
            'content-type': TYPES['.json'], 'content-encoding': 'gzip',
            'content-disposition': `attachment; filename="${v.repo.split('/').pop()}-${v.commit.slice(0, 12)}.version.json"`,
          });
          res.end(store.gz(id));
          return;
        }
      }
      if (path === '/api/jobs') return send(res, 200, { jobs: [...jobs.values()].reverse().slice(0, 50) });
      if (seg[1] === 'jobs' && /^\d+$/.test(seg[2] ?? '')) {
        const job = jobs.get(Number(seg[2]));
        if (!job) throw new HttpError(404, `job ${seg[2]} does not exist (jobs are forgotten when the host restarts)`);
        return send(res, 200, { job });
      }
      throw new HttpError(404, `no API at ${method} ${path}`);
    }
    if (seg[0] === 'v' && /^\d+$/.test(seg[1] ?? '') && seg.length >= 3) {
      const id = Number(seg[1]);
      if (!store.get(id)) throw new HttpError(404, `version ${id} does not exist`);
      if (seg.length === 3 && seg[2] === '') return file(res, '/hub.html');
      if (seg[2] === 'assets') return file(res, `/${seg.slice(2).join('/')}`);
      if (seg.length === 3) { res.writeHead(301, { location: `${path}/` }).end(); return; }
      const name = seg[2], rest = seg.slice(3).join('/');
      return viewer(res, rest, () => {
        const v = load(id), d = deploymentOf(v, name);
        return { after: d.model, sidecar: d.groups, labels: { after: shortLabel(v) }, home: `../../../?repo=${encodeURIComponent(v.repo)}` };
      });
    }
    if (seg[0] === 'c' && /^\d+$/.test(seg[1] ?? '') && /^\d+$/.test(seg[2] ?? '') && seg.length >= 4) {
      const a = Number(seg[1]), b = Number(seg[2]);
      for (const id of [a, b]) if (!store.get(id)) throw new HttpError(404, `version ${id} does not exist`);
      if (seg.length === 4) { res.writeHead(301, { location: `${path}/` }).end(); return; }
      const name = seg[3], rest = seg.slice(4).join('/');
      const pair = () => {
        const va = load(a), vb = load(b);
        return { va, vb, before: deploymentOf(va, name), after: deploymentOf(vb, name) };
      };
      if (rest === 'summary.md') {
        const { va, vb, before, after } = pair();
        res.writeHead(200, { 'content-type': 'text/markdown; charset=utf-8' });
        res.end(summarise(unify(after.model, before.model), { before: shortLabel(va), after: shortLabel(vb) }));
        return;
      }
      return viewer(res, rest, () => {
        const { va, vb, before, after } = pair();
        return {
          before: before.model, after: after.model, sidecar: after.groups ?? before.groups,
          labels: { before: shortLabel(va), after: shortLabel(vb) }, home: `../../../../?repo=${encodeURIComponent(vb.repo)}`,
        };
      });
    }
    if (path === '/' || path === '/index.html') return file(res, '/hub.html');
    if (seg[0] === 'assets') return file(res, path);
    throw new HttpError(404, 'not found');
  };

  const server = createServer((req, res) => {
    route(req, res).catch((e: unknown) => {
      const err = e instanceof HttpError ? e : new HttpError(500, (e as Error).message);
      if (!res.headersSent) send(res, err.status, { error: err.message, ...err.extra });
      else res.end();
    });
  });
  server.on('close', () => store.db.close());
  return { server, store, jobs, idle: () => running ?? Promise.resolve() };
}

export function runHost(opts: HostOptions): void {
  if (!existsSync(join(dist, 'hub.html'))) {
    console.error(`fprime-viz: the viewer is not built; run "npm run build" in ${resolve(dist, '..')}`);
    process.exit(1);
  }
  const { server } = createHost(opts);
  server.on('error', e => { console.error(`fprime-viz: ${e.message}`); process.exit(1); });
  server.listen(opts.port, opts.listen, () => {
    console.log(`fprime-viz: host at http://${opts.listen}:${opts.port}/, data in ${opts.dataDir}${opts.token ? ', uploads need the token' : ''}`);
  });
  const stop = () => server.close(() => process.exit(0));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
