import { parse } from 'yaml';
import { App, type Session } from './app.ts';
import type { Sidecar } from './core/groups.ts';
import type { Model } from './core/model.ts';

const drop = document.getElementById('drop')!;

function start(session: Session): void {
  drop.hidden = true;
  (window as unknown as { app: App }).app = new App(session);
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

async function boot(): Promise<void> {
  bindDropZone();
  try {
    // The fprime-viz command serves the models it was given as session.json
    const res = await fetch('session.json');
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) throw new Error('no session');
    start(await res.json() as Session);
  } catch {
    drop.hidden = false;
  }
}

void boot();
