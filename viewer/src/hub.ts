import type { DeploymentSummary, Job, VersionSummary } from '../bin/host.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const root = new URL('./', document.baseURI.replace(/\/v\/\d+\/$/, '/')).href;
const api = (path: string) => new URL(`api/${path}`, root).href;

type Child = Node | string | null | undefined | false;
function h(tag: string, attrs: Record<string, string> = {}, ...children: Child[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  for (const c of children) if (c) el.append(c);
  return el;
}

const state = {
  q: '', repo: '', offset: 0, total: 0,
  rows: [] as VersionSummary[],
  picked: [] as VersionSummary[],
  focus: undefined as number | undefined,
  needsToken: false,
};

async function json<T>(url: string, init?: RequestInit): Promise<{ status: number; body: T }> {
  const res = await fetch(url, init);
  return { status: res.status, body: await res.json() as T };
}

function ago(iso: string): string {
  const t = Date.parse(iso);
  if (!t) return '';
  const s = (Date.now() - t) / 1000;
  const units: [number, string][] = [[31536000, 'year'], [2592000, 'month'], [86400, 'day'], [3600, 'hour'], [60, 'minute']];
  for (const [n, u] of units) if (s >= n) { const k = Math.floor(s / n); return `${k} ${u}${k > 1 ? 's' : ''} ago`; }
  return 'just now';
}

const viewUrl = (v: VersionSummary, d: DeploymentSummary) => new URL(`v/${v.id}/${encodeURIComponent(d.name)}/`, root).href;

function deploymentLabel(d: DeploymentSummary): string {
  return d.path || d.name.split('.').pop()!;
}

function row(v: VersionSummary): HTMLElement {
  const box = h('input', { type: 'checkbox', title: 'Pick two versions to compare' }) as HTMLInputElement;
  box.checked = state.picked.some(p => p.id === v.id);
  box.onchange = () => pick(v, box.checked);
  const refs = [...v.tags.map(t => h('span', { class: 'chip tag' }, t)), v.branch ? h('span', { class: 'chip' }, v.branch) : null];
  const deps = h('div', { class: 'deps' }, ...v.deployments.map(d =>
    h('a', { href: viewUrl(v, d), title: `${d.name}: ${d.instances} instances, ${d.connections} connections` }, deploymentLabel(d))));
  const tr = h('tr', { 'data-id': String(v.id), class: state.focus === v.id ? 'focus' : '' },
    h('td', {}, box),
    h('td', {}, h('code', { title: v.commit }, v.commit.slice(0, 10)), h('div', { class: 'refs' }, ...refs)),
    h('td', { class: 'repo' }, v.repo),
    h('td', { class: 'msg' }, h('div', {}, v.message), h('div', { class: 'muted' }, v.author)),
    h('td', { title: v.committedAt }, ago(v.committedAt)),
    h('td', {}, deps));
  return tr;
}

function render(): void {
  const body = ($('versions') as HTMLTableElement).tBodies[0];
  body.replaceChildren(...state.rows.map(row));
  $('versions').hidden = !state.rows.length;
  $('more').hidden = state.rows.length >= state.total;
  $('count').textContent = state.total ? `${state.total} version${state.total > 1 ? 's' : ''}${state.q ? ` matching “${state.q}”` : ''}` : '';
  const empty = $('empty');
  empty.hidden = !!state.rows.length;
  empty.replaceChildren(state.q || state.repo
    ? h('p', {}, 'No version matches.')
    : h('div', {}, h('h2', {}, 'No versions yet'), h('p', {}, 'Upload the first one: '), uploadButton()));
}

function uploadButton(): HTMLElement {
  const b = h('button', { class: 'primary' }, 'Upload a version');
  b.onclick = openUpload;
  return b;
}

async function load(append = false): Promise<void> {
  const params = new URLSearchParams({ limit: '50', offset: String(append ? state.rows.length : 0) });
  if (state.q) params.set('q', state.q);
  if (state.repo) params.set('repo', state.repo);
  const { body } = await json<{ total: number; versions: VersionSummary[] }>(api(`versions?${params}`));
  state.total = body.total;
  state.rows = append ? [...state.rows, ...body.versions] : body.versions;
  render();
}

async function loadRepos(): Promise<void> {
  const { body } = await json<{ repos: { repo: string; versions: number }[] }>(api('repos'));
  const select = $('repo') as HTMLSelectElement;
  select.replaceChildren(h('option', { value: '' }, 'All repositories'),
    ...body.repos.map(r => h('option', { value: r.repo }, `${r.repo} (${r.versions})`)));
  select.value = state.repo;
}

function syncUrl(): void {
  const params = new URLSearchParams();
  if (state.q) params.set('q', state.q);
  if (state.repo) params.set('repo', state.repo);
  const qs = params.toString();
  history.replaceState(null, '', `${root}${qs ? `?${qs}` : ''}`);
}

function pick(v: VersionSummary, on: boolean): void {
  state.picked = state.picked.filter(p => p.id !== v.id);
  if (on) state.picked.push(v);
  if (state.picked.length > 2) state.picked = state.picked.slice(-2);
  render();
  renderCompare();
}

function renderCompare(): void {
  const bar = $('compare');
  const [x, y] = state.picked;
  bar.hidden = !x;
  if (!x) return;
  if (!y) {
    $('compare-what').textContent = `${x.commit.slice(0, 10)} picked. Pick one more version to compare with.`;
    for (const id of ['compare-dep', 'compare-go', 'compare-md']) $(id).hidden = true;
    return;
  }
  const [base, head] = Date.parse(x.committedAt) <= Date.parse(y.committedAt) ? [x, y] : [y, x];
  const common = head.deployments.filter(d => base.deployments.some(b => b.name === d.name));
  $('compare-what').replaceChildren(h('code', {}, base.commit.slice(0, 10)), ' → ', h('code', {}, head.commit.slice(0, 10)));
  const select = $('compare-dep') as HTMLSelectElement;
  const keep = select.value;
  select.replaceChildren(...common.map(d => h('option', { value: d.name }, deploymentLabel(d))));
  if (common.some(d => d.name === keep)) select.value = keep;
  const go = $('compare-go') as HTMLAnchorElement, md = $('compare-md') as HTMLAnchorElement;
  const update = () => {
    const dep = encodeURIComponent(select.value);
    go.href = new URL(`c/${base.id}/${head.id}/${dep}/`, root).href;
    md.href = new URL(`c/${base.id}/${head.id}/${dep}/summary.md`, root).href;
  };
  select.onchange = update;
  select.hidden = go.hidden = md.hidden = !common.length;
  if (!common.length) $('compare-what').append('  These two versions share no deployment.');
  else update();
}

function command(): string {
  const origin = root.replace(/\/$/, '');
  return `curl -fsSL ${origin}/pack.py | python3 - . --upload ${origin}${state.needsToken ? ' --token <token>' : ''}`;
}

function openUpload(): void {
  $('upload').hidden = false;
  $('cmd').textContent = command();
  $('token-wrap').hidden = !state.needsToken;
  ($('token') as HTMLInputElement).value = localStorage.getItem('fprime-viz:token') ?? '';
}

function jobCard(job: Job): HTMLElement {
  const text = { queued: 'Waiting to export', running: 'Exporting', done: 'Stored', failed: 'Failed' }[job.state];
  return h('div', { class: `job ${job.state}`, 'data-job': String(job.id) },
    h('div', { class: 'job-head' }, h('span', { class: 'dot' }), h('b', {}, text), ' ', h('code', {}, job.commit.slice(0, 10)), ` ${job.repo}`,
      job.url ? h('a', { href: new URL(job.url.slice(1), root).href }, 'Show it') : null),
    job.error ? h('pre', { class: 'error' }, job.error) : job.log.length ? h('pre', {}, job.log.slice(-4).join('\n')) : null);
}

function showJob(job: Job): void {
  const list = $('jobs');
  const card = jobCard(job);
  const old = list.querySelector(`[data-job="${job.id}"]`);
  if (old) old.replaceWith(card); else list.prepend(card);
}

async function follow(job: Job): Promise<void> {
  showJob(job);
  while (job.state === 'queued' || job.state === 'running') {
    await new Promise(r => setTimeout(r, 1500));
    job = (await json<{ job: Job }>(api(`jobs/${job.id}`))).body.job;
    showJob(job);
  }
  if (job.state === 'done') {
    state.focus = job.versionId;
    await Promise.all([loadRepos(), load()]);
  }
}

async function upload(file: File): Promise<void> {
  const token = ($('token') as HTMLInputElement).value.trim();
  if (token) localStorage.setItem('fprime-viz:token', token);
  const headers: Record<string, string> = { 'content-type': 'application/gzip' };
  if (token) headers.authorization = `Bearer ${token}`;
  const { status, body } = await json<{ job?: Job; error?: string; url?: string }>(api('versions'), { method: 'POST', body: file, headers });
  const list = $('jobs');
  if (status === 202 && body.job) { void follow(body.job); return; }
  const note = h('div', { class: `job ${status === 409 ? 'done' : 'failed'}` },
    h('div', { class: 'job-head' }, h('span', { class: 'dot' }), h('b', {}, status === 409 ? 'Already stored' : 'Refused'), ` ${body.error ?? ''}`,
      body.url ? h('a', { href: new URL(body.url.slice(1), root).href }, 'Show it') : null));
  list.prepend(note);
}

function bind(): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const q = $('q') as HTMLInputElement;
  q.value = state.q;
  q.oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(() => { state.q = q.value.trim(); syncUrl(); void load(); }, 200);
  };
  const repo = $('repo') as HTMLSelectElement;
  repo.onchange = () => { state.repo = repo.value; syncUrl(); void load(); };
  $('more').onclick = () => void load(true);
  $('upload-open').onclick = openUpload;
  $('upload-close').onclick = () => { $('upload').hidden = true; };
  $('compare-clear').onclick = () => { state.picked = []; render(); renderCompare(); };
  $('copy').onclick = () => {
    void navigator.clipboard?.writeText(command());
    $('copy').textContent = 'Copied';
    setTimeout(() => { $('copy').textContent = 'Copy'; }, 1500);
  };
  const file = $('file') as HTMLInputElement;
  file.onchange = () => { if (file.files?.[0]) void upload(file.files[0]); file.value = ''; };
  const zone = $('dropzone');
  document.addEventListener('dragover', ev => { ev.preventDefault(); if ($('upload').hidden) openUpload(); zone.classList.add('over'); });
  document.addEventListener('dragleave', ev => { if (!ev.relatedTarget) zone.classList.remove('over'); });
  document.addEventListener('drop', ev => {
    ev.preventDefault();
    zone.classList.remove('over');
    const f = ev.dataTransfer?.files[0];
    if (f) void upload(f);
  });
}

async function boot(): Promise<void> {
  const params = new URLSearchParams(location.search);
  state.q = params.get('q') ?? '';
  state.repo = params.get('repo') ?? '';
  const focus = /\/v\/(\d+)\/$/.exec(location.pathname);
  const info = (await json<{ uploadsNeedToken: boolean }>(api('info'))).body;
  state.needsToken = info.uploadsNeedToken;
  if (focus) {
    const { status, body } = await json<{ version: VersionSummary }>(api(`versions/${focus[1]}`));
    if (status === 200) { state.repo = body.version.repo; state.focus = body.version.id; state.picked = [body.version]; }
  }
  bind();
  await Promise.all([loadRepos(), load()]);
  renderCompare();
  if (state.focus) document.querySelector(`tr[data-id="${state.focus}"]`)?.scrollIntoView({ block: 'center' });
  for (const job of (await json<{ jobs: Job[] }>(api('jobs'))).body.jobs) {
    if (job.state === 'queued' || job.state === 'running') { openUpload(); void follow(job); }
  }
}

void boot();
