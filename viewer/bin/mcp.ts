// "fprime-viz mcp": a Model Context Protocol server, so that a coding agent can read a
// project's topology and put a chosen part of it on screen.
//
// It speaks MCP over standard input and output (one JSON-RPC message per line), so
// nothing but protocol messages may be written to standard output here. The diagram is
// shown in the VS Code panel when the fprime-viz extension is running in a window that
// has the project open, and in a browser window otherwise.

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs';
import { request } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline';
import type { Group, GroupTree, Sidecar } from '../src/core/groups.ts';
import { allInstances, ancestors, buildGroups } from '../src/core/groups.ts';
import type { MEndpoint, Model } from '../src/core/model.ts';
import type { UInstance, Unified } from '../src/core/unified.ts';
import { unify } from '../src/core/unified.ts';

/** A local viewer started by this server (see serve in fprime-viz.ts) */
export interface Viewer {
  /** Resolves with the address once the viewer is listening */
  url: Promise<string>;
  /** Sends a view change to the pages that are open; returns how many there are */
  push(command: object): number;
  /** Resolves once a page is listening for view changes, or with false after `ms` */
  connected(ms: number): Promise<boolean>;
  /** What the page last said it is showing, while a page is open */
  state(): ScreenState | undefined;
}

/** What a diagram reports about itself (App.report in the viewer) */
export interface ScreenState {
  at: number;
  topology: string;
  compare?: { before: string; after: string; side: string; onlyChanges: boolean };
  view: string[] | null;
  detail: string;
  drawn: string[];
  collapsed: { group: string; components: number }[];
  layersOn: string[];
  layersOff: string[];
  selection: null
    | { kind: 'component'; name: string }
    | { kind: 'group'; label: string; components: string[] }
    | { kind: 'several'; items: string[]; components: string[] }
    | { kind: 'connection'; connections: string[] };
  /** Added by the host: the deployment folder, and where the diagram is */
  folder?: string;
  where?: string;
}

export interface McpContext {
  /** Deployment folder used when a tool call names none */
  defaultDir: string;
  version: string;
  /** How to run this command again: the program and the arguments before the command name */
  self: [string, string[]];
  /** Flags to pass on when reading a project (--build, --fprime, --groups) */
  passFlags: string[];
  startViewer(session: object): Viewer;
  openBrowser(url: string): void;
}

interface Session {
  after: Model;
  sidecar?: Sidecar;
  choose?: string[];
}

interface Loaded {
  dir: string;
  session: Session;
  sessionFile: string;
  u: Unified;
  tree: GroupTree;
  instances: Map<string, UInstance>;
  /** Layers that are hidden until asked for: scheduling and the pattern connections */
  hidden: Set<string>;
  viewer?: Viewer;
}

/** What a tool call may say about which topology it means */
interface Target {
  deployment_dir?: string;
  deployment?: string;
  reload?: boolean;
}

class ToolError extends Error {}

const TARGET = {
  deployment_dir: {
    type: 'string',
    description: 'Deployment folder of a generated F Prime project (the folder that holds Top/), absolute or relative to where the server runs. Leave out to use the server\'s default.',
  },
  deployment: {
    type: 'string',
    description: 'Deployment name, needed only when the folder holds several.',
  },
};

const TOOLS = [
  {
    name: 'topology_overview',
    description: 'Summary of an F Prime deployment topology: component count, the groups and subtopologies with their sizes (nested), and the connection layers. Start here to learn the names that the other tools take.',
    inputSchema: {
      type: 'object',
      properties: {
        ...TARGET,
        reload: { type: 'boolean', description: 'Read the project again instead of using the copy read earlier. Use after the FPP has changed.' },
      },
    },
  },
  {
    name: 'list_components',
    description: 'Lists component instances of the topology: full name, component type, kind (active, queued, passive) and group. Narrow it with a filter on the name or type, or to one group.',
    inputSchema: {
      type: 'object',
      properties: {
        ...TARGET,
        filter: { type: 'string', description: 'Text that the instance name or component type must contain (case does not matter).' },
        group: { type: 'string', description: 'Only members of this group or subtopology, nested ones included.' },
      },
    },
  },
  {
    name: 'describe_component',
    description: 'Everything about one component instance: its type, group, where it is declared, and each connected port with the port type and what it connects to. Infrastructure connections (scheduling, commands, events, telemetry and the like) are summarised unless include_infrastructure is set.',
    inputSchema: {
      type: 'object',
      properties: {
        ...TARGET,
        name: { type: 'string', description: 'Instance name: the full name (Gnc.imu) or the short one (imu) when that is unambiguous.' },
        include_infrastructure: { type: 'boolean', description: 'List the infrastructure connections too.' },
      },
      required: ['name'],
    },
  },
  {
    name: 'current_view',
    description: 'What the user is looking at in the topology diagram right now: which components are shown (a custom view or the whole system), what is selected, the detail level and the connection layers that are on. Call this when the user refers to "this", "these components", "what I have selected" or "what is on screen", before answering. Takes no arguments.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'show_topology',
    description: 'Shows the topology diagram to the user, limited to the components that matter for the question at hand. It opens in the VS Code panel when the fprime-viz extension is running there, otherwise in a browser window, and a diagram that is already open is updated in place. Give components and/or groups to show only those (a custom view); give neither to show the whole system. The user sees the diagram; the result of this call only confirms what was shown.',
    inputSchema: {
      type: 'object',
      properties: {
        ...TARGET,
        components: { type: 'array', items: { type: 'string' }, description: 'Instance names to show (full or unambiguous short names).' },
        groups: { type: 'array', items: { type: 'string' }, description: 'Groups or subtopologies to show with all their members.' },
        include_neighbours: { type: 'boolean', description: 'Also show every component directly connected to the chosen ones on the visible layers.' },
        detail: { type: 'string', enum: ['auto', 'groups', 'components', 'ports'], description: 'How much detail: "ports" draws each port and connection, "components" one line per pair of components, "groups" only the groups, "auto" follows the zoom. Default: "ports" for up to 12 components, else "components".' },
        select: { type: 'string', description: 'Instance to select: it is framed, its connections are highlighted and its details are shown.' },
        show_layers: { type: 'array', items: { type: 'string' }, description: 'Infrastructure layers to switch on as well (names from topology_overview), for example Scheduling or Command.' },
        where: { type: 'string', enum: ['auto', 'browser'], description: '"browser" forces a browser window even when a VS Code panel is available.' },
      },
    },
  },
];

function endpoint(e: MEndpoint): string {
  return `${e.instance}.${e.port}${e.index !== undefined ? `[${e.index}]` : ''}`;
}

function groupPath(g: Group | undefined): string {
  return g ? [...ancestors(g).slice(1), g].filter(x => x.kind !== 'root').map(x => x.label).join(' > ') : '';
}

export function runMcp(ctx: McpContext): void {
  const loaded = new Map<string, Loaded>();

  /** Runs this command again and collects what it says */
  const run = (args: string[]): Promise<{ code: number; stderr: string }> => new Promise(done => {
    const child = spawn(ctx.self[0], [...ctx.self[1], ...args], { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', d => { stderr += String(d); });
    child.on('error', e => done({ code: 1, stderr: e.message }));
    child.on('close', code => done({ code: code ?? 1, stderr }));
  });

  const load = async (t: Target): Promise<Loaded> => {
    const dir = resolve(t.deployment_dir ?? ctx.defaultDir);
    if (!existsSync(dir) || !statSync(dir).isDirectory()) throw new ToolError(`${dir} is not a folder. Give deployment_dir: the deployment folder of a generated F Prime project.`);
    const key = `${dir}\n${t.deployment ?? ''}`;
    const had = loaded.get(key);
    if (had && !t.reload) return had;
    const out = join(mkdtempSync(join(tmpdir(), 'fprime-viz-mcp-')), 'session.json');
    const args = ['session', dir, '-o', out, ...ctx.passFlags];
    if (t.deployment) args.push('--deployment', t.deployment);
    const result = await run(args);
    const said = result.stderr.replace(/^fprime-viz: /gm, '').trim();
    if (result.code !== 0 || !existsSync(out)) {
      throw new ToolError(`Could not read the topology in ${dir}:\n${said || 'no reason given'}\n`
        + 'The folder must be a deployment of an F Prime project on which "fprime-util generate" has been run.');
    }
    const session = JSON.parse(readFileSync(out, 'utf8')) as Session;
    if (session.choose) {
      rmSync(out, { force: true });
      throw new ToolError(`${dir} holds several deployments: ${session.choose.join(', ')}. Pass one of them as "deployment".`);
    }
    const u = unify(session.after);
    const hidden = new Set(u.layers.filter(l => l.kind !== 'graph').map(l => l.name));
    for (const name of session.sidecar?.layers?.hidden ?? []) hidden.add(name);
    for (const name of session.sidecar?.layers?.shown ?? []) hidden.delete(name);
    const entry: Loaded = {
      dir, session, sessionFile: out, u, tree: buildGroups(u, session.sidecar),
      instances: new Map(u.instances.map(i => [i.name, i])), hidden,
    };
    loaded.set(key, entry);
    return entry;
  };

  /** The instance a name means: the full name, or a short name that only one has */
  const instance = (l: Loaded, name: string): UInstance => {
    const exact = l.instances.get(name);
    if (exact) return exact;
    const lower = name.toLowerCase();
    const matches = l.u.instances.filter(i => i.short.toLowerCase() === lower || i.name.toLowerCase() === lower);
    if (matches.length === 1) return matches[0];
    if (matches.length > 1) throw new ToolError(`"${name}" is ambiguous: ${matches.map(i => i.name).join(', ')}. Use the full name.`);
    const near = l.u.instances.filter(i => i.name.toLowerCase().includes(lower) || i.component.toLowerCase().includes(lower)).slice(0, 8);
    throw new ToolError(`There is no component instance "${name}".${near.length ? ` Close: ${near.map(i => i.name).join(', ')}.` : ' Use list_components to see the names.'}`);
  };

  const group = (l: Loaded, name: string): Group => {
    const lower = name.toLowerCase();
    const all = [...l.tree.byId.values()].filter(g => g.kind !== 'root');
    const matches = all.filter(g => g.label.toLowerCase() === lower || g.id.toLowerCase() === lower || g.topology?.toLowerCase() === lower);
    if (matches.length >= 1) return matches[0];
    throw new ToolError(`There is no group "${name}". Groups: ${all.map(g => g.label).join(', ')}.`);
  };

  // ---------------------------------------------------------------------------
  // Tools
  // ---------------------------------------------------------------------------

  const overview = async (a: Target): Promise<string> => {
    const l = await load(a);
    const outline = (g: Group, depth: number): string[] => [
      `${'  '.repeat(depth)}- ${g.label} (${g.kind === 'subtopology' ? 'subtopology' : 'group'}, ${allInstances(g).length} components)`,
      ...g.children.flatMap(c => outline(c, depth + 1)),
    ];
    const root = l.tree.root;
    return [
      `Topology ${l.u.name}: ${l.u.instances.length} component instances, ${l.u.connections.length} connections.`,
      `Deployment folder: ${l.dir}`,
      '',
      'Groups (subtopologies come from the model, other groups from the groups file or worked out automatically):',
      ...root.children.flatMap(c => outline(c, 0)),
      root.instances.length ? `- (not in a group: ${root.instances.length} components)` : '',
      '',
      'Connection graphs (shown by default):',
      ...l.u.layers.filter(x => !l.hidden.has(x.name)).map(x => `- ${x.name}: ${x.count} connections`),
      '',
      'Infrastructure layers (hidden by default; switch on with show_layers):',
      ...l.u.layers.filter(x => l.hidden.has(x.name)).map(x => `- ${x.name}: ${x.count} connections`),
    ].filter(line => line !== '').join('\n').replace(/\n(Groups|Connection graphs|Infrastructure layers)/g, '\n\n$1');
  };

  const listComponents = async (a: Target & { filter?: string; group?: string }): Promise<string> => {
    const l = await load(a);
    let list = l.u.instances;
    if (a.group) {
      const members = new Set(allInstances(group(l, a.group)));
      list = list.filter(i => members.has(i.name));
    }
    if (a.filter) {
      const q = a.filter.toLowerCase();
      list = list.filter(i => i.name.toLowerCase().includes(q) || i.component.toLowerCase().includes(q));
    }
    if (!list.length) return 'No component instance matches.';
    return [
      `${list.length} component instance${list.length === 1 ? '' : 's'} (name | component type | kind | group):`,
      ...[...list].sort((x, y) => x.name.localeCompare(y.name))
        .map(i => `${i.name} | ${i.component} | ${i.kind} | ${groupPath(l.tree.groupOf.get(i.name)) || '-'}`),
    ].join('\n');
  };

  const describe = async (a: Target & { name?: string; include_infrastructure?: boolean }): Promise<string> => {
    const l = await load(a);
    if (!a.name) throw new ToolError('Give the instance name.');
    const i = instance(l, a.name);
    const cur = (i.after ?? i.before)!;
    const conns = l.u.connections.filter(c => c.from.instance === i.name || c.to.instance === i.name);
    const shown = a.include_infrastructure ? conns : conns.filter(c => !l.hidden.has(c.layer));
    const rest = conns.filter(c => !shown.includes(c));
    const byLayer = new Map<string, number>();
    for (const c of rest) byLayer.set(c.layer, (byLayer.get(c.layer) ?? 0) + 1);
    const lines = [
      `${i.name}: ${i.kind} component of type ${i.component}`,
      `Group: ${groupPath(l.tree.groupOf.get(i.name)) || 'none'}`,
      cur.loc?.file ? `Declared at: ${cur.loc.file}${cur.loc.line ? `:${cur.loc.line}` : ''}` : '',
      cur.annotation ?? i.componentAnnotation ?? '',
      `Dictionary: ${i.commands.length} commands, ${i.telemetry.length} telemetry channels, ${i.events.length} events, ${i.params.length} parameters`,
      '',
      `Connected ports (${a.include_infrastructure ? 'all layers' : 'connection graphs only'}):`,
    ].filter((line, k) => line !== '' || k === 5);
    for (const p of i.ports) {
      const mine = shown.filter(c => (c.from.instance === i.name && c.from.port === p.name) || (c.to.instance === i.name && c.to.port === p.name));
      if (!mine.length) continue;
      lines.push(`- ${p.name}${p.size > 1 ? `[${p.size}]` : ''} (${[p.kind === p.direction ? '' : p.kind, p.direction, p.type].filter(Boolean).join(' ')})`);
      for (const c of mine) {
        const out = c.from.instance === i.name && c.from.port === p.name;
        lines.push(`    ${out ? '->' : '<-'} ${endpoint(out ? c.to : c.from)}  [${c.graph}]`);
      }
    }
    if (!shown.length) lines.push('(none)');
    if (rest.length) {
      lines.push('', `Infrastructure connections not listed: ${[...byLayer.entries()].map(([name, n]) => `${name} ${n}`).join(', ')}.`);
    }
    return lines.join('\n');
  };

  /** VS Code windows running the fprime-viz extension, which listen for diagrams to show */
  const editors = (dir: string | undefined): { port: number; token: string }[] => {
    const folder = join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'fprime-viz', 'editors');
    if (!existsSync(folder)) return [];
    let real = dir;
    try { if (dir) real = realpathSync(dir); } catch { /* keep the name given */ }
    const found: { port: number; token: string; depth: number }[] = [];
    for (const name of readdirSync(folder)) {
      try {
        const e = JSON.parse(readFileSync(join(folder, name), 'utf8')) as { pid: number; port: number; token: string; folders: string[] };
        try { process.kill(e.pid, 0); } catch { rmSync(join(folder, name), { force: true }); continue; }
        // Only a window that has the project open; with no folder given, every window
        const holds = real === undefined ? [''] : e.folders.filter(f => real === f || real!.startsWith(f.endsWith(sep) ? f : f + sep));
        if (holds.length) found.push({ port: e.port, token: e.token, depth: Math.max(...holds.map(f => f.length)) });
      } catch { /* not a record of a window */ }
    }
    return found.sort((x, y) => y.depth - x.depth);
  };

  /** What the VS Code windows say is on screen, most recent first */
  const editorStates = async (): Promise<ScreenState[]> => {
    const all = await Promise.all(editors(undefined).map(e => new Promise<ScreenState[]>(done => {
      const req = request({ host: '127.0.0.1', port: e.port, path: '/state', method: 'GET', timeout: 5000, headers: { 'x-fprime-viz-token': e.token } }, res => {
        let text = '';
        res.on('data', d => { text += String(d); });
        res.on('end', () => { try { done(res.statusCode === 200 ? JSON.parse(text) as ScreenState[] : []); } catch { done([]); } });
      });
      req.on('timeout', () => { req.destroy(); done([]); });
      req.on('error', () => done([]));
      req.end();
    })));
    return all.flat().map(s => ({ ...s, where: 'the fprime-viz panel in VS Code' }));
  };

  const currentView = async (): Promise<string> => {
    const states = await editorStates();
    for (const l of loaded.values()) {
      const s = l.viewer?.state();
      if (s) states.push({ ...s, folder: l.dir, where: 'the browser window' });
    }
    if (!states.length) {
      return 'No topology diagram is open that this server can see. Diagrams it can see: the fprime-viz panel in a VS Code window, and a browser window opened by show_topology. Use show_topology to open one.';
    }
    states.sort((x, y) => (y.at ?? 0) - (x.at ?? 0));
    // A report may come from an older page that says less
    const s = { ...states[0], drawn: states[0].drawn ?? [], collapsed: states[0].collapsed ?? [], layersOn: states[0].layersOn ?? [], layersOff: states[0].layersOff ?? [], detail: states[0].detail ?? 'auto' };
    const lines = [
      `Diagram: ${s.topology}, in ${s.where}.`,
      s.folder ? `Deployment folder: ${s.folder} (pass it as deployment_dir to the other tools)` : '',
      s.compare ? `It is a comparison: ${s.compare.before} -> ${s.compare.after}, showing ${s.compare.side === 'unified' ? 'both with changes marked' : `the ${s.compare.side} side`}${s.compare.onlyChanges ? ', only the changed parts' : ''}.` : '',
      s.view
        ? `Custom view of ${s.view.length} components (everything else is hidden): ${s.view.join(', ')}`
        : 'No custom view: the whole topology is in the diagram.',
      `Detail level: ${s.detail}.`,
      !s.view && s.drawn.length ? `Components drawn individually (their groups are open): ${s.drawn.join(', ')}` : '',
      s.collapsed.length ? `Groups drawn closed: ${s.collapsed.map(g => `${g.group} (${g.components})`).join(', ')}` : '',
      `Connection layers on: ${s.layersOn.join(', ') || 'none'}`,
      s.layersOff.length ? `Layers off: ${s.layersOff.join(', ')}` : '',
    ];
    const sel = s.selection;
    if (!sel) lines.push('Nothing is selected.');
    else if (sel.kind === 'component') lines.push(`Selected: component ${sel.name}`);
    else if (sel.kind === 'group') lines.push(`Selected: group ${sel.label} (${sel.components.length} components: ${sel.components.join(', ')})`);
    else if (sel.kind === 'several') lines.push(`Selected: ${sel.items.length} items (${sel.items.join(', ')}), covering components ${sel.components.join(', ')}`);
    else lines.push(`Selected: a line carrying ${sel.connections.length} connection${sel.connections.length === 1 ? '' : 's'}:`, ...sel.connections.map(c => `  ${c}`));
    if (states.length > 1) lines.push('', `(${states.length - 1} other diagram${states.length === 2 ? ' is' : 's are'} open; this is the one used most recently.)`);
    return lines.filter(line => line !== '').join('\n');
  };

  const askEditor = (e: { port: number; token: string }, body: object): Promise<boolean> => new Promise(done => {
    const text = JSON.stringify(body);
    const req = request({
      host: '127.0.0.1', port: e.port, path: '/show', method: 'POST', timeout: 20000,
      headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text), 'x-fprime-viz-token': e.token },
    }, res => { res.resume(); res.on('end', () => done(res.statusCode === 200)); });
    req.on('timeout', () => { req.destroy(); done(false); });
    req.on('error', () => done(false));
    req.end(text);
  });

  const show = async (a: Target & {
    components?: string[]; groups?: string[]; include_neighbours?: boolean; detail?: string;
    select?: string; show_layers?: string[]; where?: string;
  }): Promise<string> => {
    const l = await load(a);
    const names = new Set<string>();
    for (const n of a.components ?? []) names.add(instance(l, n).name);
    for (const g of a.groups ?? []) for (const n of allInstances(group(l, g))) names.add(n);
    const layers = (a.show_layers ?? []).map(name => {
      const layer = l.u.layers.find(x => x.name.toLowerCase() === name.toLowerCase());
      if (!layer) throw new ToolError(`There is no layer "${name}". Layers: ${l.u.layers.map(x => x.name).join(', ')}.`);
      return layer.name;
    });
    const select = a.select ? instance(l, a.select).name : undefined;
    if (select && names.size) names.add(select);
    const chosen = names.size;
    if (a.include_neighbours && names.size) {
      const visible = (layer: string) => !l.hidden.has(layer) || layers.includes(layer);
      const start = new Set(names);
      for (const c of l.u.connections) {
        if (!visible(c.layer)) continue;
        if (start.has(c.from.instance)) names.add(c.to.instance);
        if (start.has(c.to.instance)) names.add(c.from.instance);
      }
    }
    const detail = a.detail && ['auto', 'groups', 'components', 'ports'].includes(a.detail) ? a.detail
      : names.size ? (names.size <= 12 ? 'ports' : 'components') : 'auto';
    const command = { view: names.size ? [...names].sort() : null, detail, showLayers: layers, select };

    let where = '';
    if (a.where !== 'browser') {
      for (const e of editors(l.dir)) {
        if (await askEditor(e, { folder: l.dir, deployment: l.session.after.topology, sessionFile: l.sessionFile, command })) {
          where = 'the fprime-viz panel in VS Code';
          break;
        }
      }
    }
    if (!where) {
      const fresh = !l.viewer;
      l.viewer ??= ctx.startViewer(l.session);
      let url: string;
      try { url = await l.viewer.url; } catch (e) {
        l.viewer = undefined;
        throw new ToolError(`The local viewer could not start: ${(e as Error).message}`);
      }
      if (!fresh && l.viewer.push(command) > 0) {
        where = `the browser window already open at ${url}`;
      } else {
        // Nothing is listening: open a window, and hand it the view once the page is up
        ctx.openBrowser(url);
        const up = await l.viewer.connected(15000);
        if (up) l.viewer.push(command);
        where = up ? `a browser window at ${url}` : `a browser window at ${url} (the page did not report back; if no window opened, open that address and ask again)`;
      }
    }
    const what = names.size
      ? `${names.size} of ${l.u.instances.length} components${a.include_neighbours ? ` (${chosen} chosen, ${names.size - chosen} neighbours)` : ''}: ${[...names].sort().join(', ')}`
      : `the whole topology (${l.u.instances.length} components)`;
    return [
      `Shown in ${where}.`,
      `View: ${what}.`,
      `Detail: ${detail}.${layers.length ? ` Extra layers on: ${layers.join(', ')}.` : ''}${select ? ` Selected: ${select}.` : ''}`,
      names.size ? 'A dashed mark on a component counts its connections to components left out of this view.' : '',
    ].filter(Boolean).join('\n');
  };

  const tools: Record<string, (args: never) => Promise<string>> = {
    topology_overview: overview, list_components: listComponents, describe_component: describe, show_topology: show,
    current_view: currentView,
  };

  // ---------------------------------------------------------------------------
  // Protocol
  // ---------------------------------------------------------------------------

  const send = (message: object) => { process.stdout.write(`${JSON.stringify(message)}\n`); };

  const handle = async (m: { id?: number | string; method?: string; params?: Record<string, unknown> }): Promise<void> => {
    const reply = (result: object) => { if (m.id !== undefined) send({ jsonrpc: '2.0', id: m.id, result }); };
    switch (m.method) {
      case 'initialize':
        reply({
          protocolVersion: typeof m.params?.protocolVersion === 'string' ? m.params.protocolVersion : '2025-06-18',
          capabilities: { tools: {} },
          serverInfo: { name: 'fprime-viz', version: ctx.version },
          instructions: 'Reads F Prime (F´) deployment topologies and shows them as a diagram. Use topology_overview, list_components and describe_component to answer questions about components and connections, and show_topology to put the relevant components on the user\'s screen.',
        });
        return;
      case 'ping':
        reply({});
        return;
      case 'tools/list':
        reply({ tools: TOOLS });
        return;
      case 'tools/call': {
        const name = String(m.params?.name ?? '');
        const tool = tools[name];
        if (!tool) {
          if (m.id !== undefined) send({ jsonrpc: '2.0', id: m.id, error: { code: -32602, message: `Unknown tool: ${name}` } });
          return;
        }
        try {
          const text = await tool((m.params?.arguments ?? {}) as never);
          reply({ content: [{ type: 'text', text }] });
        } catch (e) {
          const text = e instanceof ToolError ? e.message : `fprime-viz failed: ${(e as Error).stack ?? String(e)}`;
          reply({ content: [{ type: 'text', text }], isError: true });
        }
        return;
      }
      default:
        // Notifications need no answer; anything else is not something this server does
        if (m.id !== undefined && m.method) send({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: `Method not found: ${m.method}` } });
    }
  };

  // Requests are answered in the order they arrive
  let queue = Promise.resolve();
  const lines = createInterface({ input: process.stdin });
  lines.on('line', line => {
    if (!line.trim()) return;
    let message: { id?: number | string; method?: string; params?: Record<string, unknown> };
    try { message = JSON.parse(line); } catch {
      send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
      return;
    }
    queue = queue.then(() => handle(message)).catch(e => { process.stderr.write(`fprime-viz mcp: ${String(e)}\n`); });
  });
  lines.on('close', () => {
    for (const l of loaded.values()) rmSync(l.sessionFile, { force: true });
    process.exit(0);
  });
}
