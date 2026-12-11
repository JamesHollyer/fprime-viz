import elkWorkerUrl from 'elkjs/lib/elk-worker.min.js?url';
import { parse } from 'yaml';
import { App, type Session, type ViewCommand, useLayoutWorkerScript } from './app.ts';
import type { Sidecar } from './core/groups.ts';
import type { Model } from './core/model.ts';
import { followEditorTheme, useLiveChannel, vscode } from './host.ts';

const drop = document.getElementById('drop')!;

let app: App | undefined;
/** Requests that arrived before the diagram was up */
const waiting: ViewCommand[] = [];

function start(session: Session): void {
  drop.hidden = true;
  if (session.home) {
    const home = document.createElement('a');
    home.className = 'home';
    home.href = session.home;
    home.textContent = '← Versions';
    document.querySelector('#top .brand')?.after(home);
  }
  app = new App(session);
  (window as unknown as { app: App }).app = app;
  for (const c of waiting.splice(0)) app.command(c);
}

/** A request from the fprime-viz MCP server to change the view */
function command(c: ViewCommand | undefined): void {
  if (!c || typeof c !== 'object') return;
  if (app) app.command(c); else waiting.push(c);
}

function fail(message: string): void {
  drop.hidden = false;
  drop.querySelector('.error')?.remove();
  const p = document.createElement('p');
  p.className = 'error';
  p.textContent = message;
  drop.append(p);
}

function asModel(text: string, name: string): Model {
  const m = JSON.parse(text) as Model;
  if (m.schema !== 1 || !Array.isArray(m.instances)) throw new Error(`${name} is not a topology model written by fpp-to-model`);
  return m;
}

async function fromFiles(after?: File, before?: File, groups?: File): Promise<void> {
  try {
    if (!after) throw new Error('Choose a model file first.');
    const session: Session = {
      after: asModel(await after.text(), after.name),
      before: before ? asModel(await before.text(), before.name) : undefined,
      sidecar: groups ? parse(await groups.text()) as Sidecar : undefined,
      labels: before ? { before: before.name, after: after.name } : undefined,
    };
    start(session);
  } catch (e) {
    fail((e as Error).message);
  }
}

function bindDropZone(): void {
  const input = (id: string) => (document.getElementById(id) as HTMLInputElement).files?.[0];
  document.getElementById('open-files')!.onclick = () => void fromFiles(input('file-after'), input('file-before'), input('file-groups'));
  document.addEventListener('dragover', ev => { ev.preventDefault(); drop.classList.add('over'); });
  document.addEventListener('dragleave', () => drop.classList.remove('over'));
  document.addEventListener('drop', ev => {
    ev.preventDefault();
    drop.classList.remove('over');
    const files = [...(ev.dataTransfer?.files ?? [])];
    const models = files.filter(f => f.name.endsWith('.json'));
    const groups = files.find(f => /\.ya?ml$/.test(f.name));
    // Two models: the first is the older one
    void fromFiles(models[models.length - 1], models.length > 1 ? models[0] : undefined, groups);
  });
}

/** Inside VS Code: the extension sends the models once the page says it is ready */
async function bootInEditor(): Promise<void> {
  followEditorTheme();
  // A panel may not start a worker from a file address, only from a copy held in memory
  try {
    const script = await (await fetch(elkWorkerUrl)).text();
    useLayoutWorkerScript(URL.createObjectURL(new Blob([script], { type: 'text/javascript' })));
  } catch {
    useLayoutWorkerScript(undefined);
  }
  window.addEventListener('message', ev => {
    const message = ev.data as { type?: string; session?: Session; error?: string; command?: ViewCommand };
    if (message.type === 'session' && message.session) start(message.session);
    else if (message.type === 'command') command(message.command);
    else if (message.type === 'error') fail(message.error ?? 'Could not load the topology.');
  });
  vscode!.postMessage({ type: 'ready' });
}

async function boot(): Promise<void> {
  if (vscode) { await bootInEditor(); return; }
  bindDropZone();
  try {
    // The fprime-viz command serves the models it was given as session.json
    const res = await fetch('session.json');
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) throw new Error('no session');
    start(await res.json() as Session);
    // The command that serves this page can change the view while it is open
    try {
      const events = new EventSource('events');
      events.onopen = () => { useLiveChannel(); app?.report(); };
      events.onmessage = ev => { try { command(JSON.parse(ev.data as string) as ViewCommand); } catch { /* not a command */ } };
      // A server without the channel (an older command, a static copy): stop asking
      events.onerror = () => { if (events.readyState !== EventSource.OPEN) events.close(); };
    } catch { /* no live channel */ }
  } catch {
    drop.hidden = false;
  }
}

void boot();
