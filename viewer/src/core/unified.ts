// The unified model: one model (plain view) or the union of two (comparison view).
// Every element carries a status so the same rendering code serves both.

import type {
  Loc, MComponent, MConnection, MEndpoint, MInstance, MPort, MTopology, MTopologyPort, Model,
} from './model.ts';
import { endpointText, shortName } from './model.ts';

export type Status = 'same' | 'added' | 'removed' | 'changed';
export type Side = 'unified' | 'before' | 'after';

export interface UPort extends MPort {
  status: Status;
  changes: string[];
}

export interface UInstance {
  name: string;
  short: string;
  component: string;
  kind: 'active' | 'passive' | 'queued';
  /** Owning topology (from the after side when the instance exists there) */
  topology: string;
  status: Status;
  /** Human-readable differences; empty unless status is "changed" */
  changes: string[];
  ports: UPort[];
  before?: MInstance;
  after?: MInstance;
  componentAnnotation?: string;
  commands: string[];
  telemetry: string[];
  events: string[];
  params: string[];
}

export interface UConnection {
  id: number;
  graph: string;
  /** Layer used for show/hide: a pattern graph, "Scheduling", or the graph name */
  layer: string;
  pattern: boolean;
  from: MEndpoint;
  to: MEndpoint;
  portType?: string;
  status: Status;
  /** For changed connections: what changed */
  note?: string;
  /** True for changes that are usually side effects (port index shifts) */
  quiet?: boolean;
  /** Links the removed and added halves of a rewired connection */
  rewire?: number;
  definedIn?: string;
  loc: Loc;
}

export interface UTopology {
  name: string;
  isDeployment: boolean;
  depth: number;
  parent?: string;
  annotation?: string;
  ports: (MTopologyPort & { status: Status })[];
  status: Status;
}

export type ChangeKind = 'added' | 'removed' | 'changed' | 'rewired' | 'renumbered';

export interface Change {
  id: number;
  category: 'instance' | 'component' | 'connection' | 'topology';
  kind: ChangeKind;
  title: string;
  detail: string[];
  instances: string[];
  connections: number[];
  quiet?: boolean;
}

export interface Layer {
  name: string;
  kind: 'pattern' | 'scheduling' | 'graph';
  count: number;
  changed: number;
}

export interface Unified {
  name: string;
  isDiff: boolean;
  topologies: UTopology[];
  instances: UInstance[];
  connections: UConnection[];
  changes: Change[];
  layers: Layer[];
}

export const SCHEDULING_LAYER = 'Scheduling';
const SCHEDULING_TYPES = new Set(['Svc.Sched', 'Svc.Cycle']);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function portKey(p: MPort): string {
  return [p.direction ?? '', p.kind, p.special ?? '', p.type ?? '', p.size].join('|');
}

function describePort(p: MPort): string {
  const size = p.size > 1 ? `[${p.size}] ` : '';
  const kind = p.kind === 'special' ? p.special : p.kind === 'output' ? 'output' : `${p.kind} input`;
  return `${kind} ${size}${p.type ?? ''}`.trim();
}

function parentOf(t: MTopology, all: MTopology[]): string | undefined {
  let best: MTopology | undefined;
  for (const c of all) {
    if (c.imports.includes(t.name) && (!best || c.depth > best.depth)) best = c;
  }
  return best?.name;
}

function hex(n: number): string {
  return '0x' + n.toString(16).toUpperCase();
}

function exactKey(c: MConnection): string {
  return `${endpointText(c.from)}>${endpointText(c.to)}`;
}

function looseKey(c: MConnection): string {
  return `${endpointText(c.from, false)}>${endpointText(c.to, false)}`;
}

function listDiff(label: string, before: string[], after: string[]): string[] {
  const b = new Set(before), a = new Set(after);
  const out: string[] = [];
  const added = after.filter(x => !b.has(x)), removed = before.filter(x => !a.has(x));
  if (added.length) out.push(`${label} added: ${added.join(', ')}`);
  if (removed.length) out.push(`${label} removed: ${removed.join(', ')}`);
  return out;
}

// ---------------------------------------------------------------------------
// Build
// ---------------------------------------------------------------------------

/** Builds the unified model. With one model everything is "same". */
export function unify(after: Model, before?: Model): Unified {
  const isDiff = before !== undefined;
  const changes: Change[] = [];
  const addChange = (c: Omit<Change, 'id'>) => { changes.push({ ...c, id: changes.length }); };

  const compB = new Map((before?.components ?? []).map(c => [c.name, c]));
  const compA = new Map(after.components.map(c => [c.name, c]));
  const instB = new Map((before?.instances ?? []).map(i => [i.name, i]));
  const instA = new Map(after.instances.map(i => [i.name, i]));

  // -- Components: definition changes, reported once and applied to every instance
  const componentChanges = new Map<string, string[]>();
  const portStatus = new Map<string, Map<string, { status: Status; changes: string[] }>>();
  if (isDiff) {
    for (const [name, a] of compA) {
      const b = compB.get(name);
      if (!b) continue;
      const detail: string[] = [];
      const ports = new Map<string, { status: Status; changes: string[] }>();
      const bPorts = new Map(b.ports.map(p => [p.name, p]));
      const aPorts = new Map(a.ports.map(p => [p.name, p]));
      for (const p of a.ports) {
        const old = bPorts.get(p.name);
        if (!old) {
          ports.set(p.name, { status: 'added', changes: [] });
          detail.push(`port added: ${p.name} (${describePort(p)})`);
        } else if (portKey(old) !== portKey(p)) {
          const what = `${describePort(old)} → ${describePort(p)}`;
          ports.set(p.name, { status: 'changed', changes: [what] });
          detail.push(`port changed: ${p.name} (${what})`);
        }
      }
      for (const p of b.ports) {
        if (!aPorts.has(p.name)) {
          ports.set(p.name, { status: 'removed', changes: [] });
          detail.push(`port removed: ${p.name} (${describePort(p)})`);
        }
      }
      if (a.kind !== b.kind) detail.push(`kind: ${b.kind} → ${a.kind}`);
      detail.push(...listDiff('commands', b.commands, a.commands));
      detail.push(...listDiff('telemetry', b.telemetry, a.telemetry));
      detail.push(...listDiff('events', b.events, a.events));
      detail.push(...listDiff('parameters', b.params, a.params));
      if (detail.length) {
        componentChanges.set(name, detail);
        portStatus.set(name, ports);
      }
    }
  }

  // -- Instances
  const instances: UInstance[] = [];
  const names = [...new Set([...instA.keys(), ...instB.keys()])].sort();
  for (const name of names) {
    const a = instA.get(name), b = instB.get(name);
    const cur = (a ?? b)!;
    const comp = (a ? compA.get(a.component) : compB.get(b!.component)) as MComponent;
    let status: Status = 'same';
    const diffs: string[] = [];
    if (isDiff && !b) status = 'added';
    else if (isDiff && !a) status = 'removed';
    else if (isDiff && a && b) {
      if (a.component !== b.component) diffs.push(`component: ${b.component} → ${a.component}`);
      if (a.topology !== b.topology) diffs.push(`moved: ${b.topology} → ${a.topology}`);
      if (a.baseId !== b.baseId) diffs.push(`base id: ${hex(b.baseId)} → ${hex(a.baseId)}`);
      const prop = (label: string, x?: number, y?: number) => {
        if (x !== y) diffs.push(`${label}: ${x ?? 'none'} → ${y ?? 'none'}`);
      };
      prop('queue size', b.queueSize, a.queueSize);
      prop('stack size', b.stackSize, a.stackSize);
      prop('priority', b.priority, a.priority);
      prop('cpu', b.cpu, a.cpu);
      if (diffs.length) {
        addChange({
          category: 'instance', kind: 'changed', title: name, detail: [...diffs],
          instances: [name], connections: [],
        });
      }
      if (a.component === b.component) {
        for (const d of componentChanges.get(a.component) ?? []) diffs.push(`${shortName(a.component)}: ${d}`);
      }
      if (diffs.length) status = 'changed';
    }

    // Ports: union of both sides when the component is the same
    const statuses = a && b && a.component === b.component ? portStatus.get(a.component) : undefined;
    const ports: UPort[] = comp.ports.map(p => ({
      ...p,
      status: statuses?.get(p.name)?.status ?? 'same',
      changes: statuses?.get(p.name)?.changes ?? [],
    }));
    if (statuses && b) {
      for (const p of compB.get(b.component)!.ports) {
        if (statuses.get(p.name)?.status === 'removed') ports.push({ ...p, status: 'removed', changes: [] });
      }
    }

    instances.push({
      name, short: shortName(name), component: cur.component, kind: comp.kind,
      topology: cur.topology, status, changes: diffs, ports, before: b, after: a,
      componentAnnotation: comp.annotation,
      commands: comp.commands, telemetry: comp.telemetry, events: comp.events, params: comp.params,
    });
    if (status === 'added' || status === 'removed') {
      addChange({
        category: 'instance', kind: status, title: name, detail: [cur.component],
        instances: [name], connections: [],
      });
    }
  }
  for (const [name, detail] of componentChanges) {
    const using = instances.filter(i => i.component === name && i.status !== 'added' && i.status !== 'removed');
    if (using.length) {
      addChange({
        category: 'component', kind: 'changed', title: name, detail,
        instances: using.map(i => i.name), connections: [],
      });
    }
  }

  // -- Connections
  const portTypes = new Map<string, string | undefined>();
  for (const i of instances) for (const p of i.ports) portTypes.set(`${i.name}.${p.name}`, p.type);
  const connections: UConnection[] = [];
  const push = (c: MConnection, status: Status, extra: Partial<UConnection> = {}): UConnection => {
    const portType = portTypes.get(`${c.from.instance}.${c.from.port}`) ?? portTypes.get(`${c.to.instance}.${c.to.port}`);
    const pattern = c.pattern === true;
    const layer = pattern ? c.graph : portType && SCHEDULING_TYPES.has(portType) ? SCHEDULING_LAYER : c.graph;
    const u: UConnection = {
      id: connections.length, graph: c.graph, layer, pattern, from: c.from, to: c.to, portType,
      status, definedIn: c.definedIn, loc: c.loc, ...extra,
    };
    connections.push(u);
    return u;
  };

  if (!isDiff) {
    for (const c of after.connections) push(c, 'same');
  } else {
    const beforeLeft = new Map<string, MConnection[]>();
    for (const c of before.connections) {
      const k = exactKey(c);
      beforeLeft.set(k, [...(beforeLeft.get(k) ?? []), c]);
    }
    let afterOnly: MConnection[] = [];
    // 1. Exact matches
    for (const c of after.connections) {
      const list = beforeLeft.get(exactKey(c));
      const b = list?.shift();
      if (!b) { afterOnly.push(c); continue; }
      if (b.graph !== c.graph) {
        const u = push(c, 'changed', { note: `graph: ${b.graph} → ${c.graph}`, quiet: true });
        addChange({
          category: 'connection', kind: 'changed', quiet: true,
          title: `${endpointText(c.from)} → ${endpointText(c.to)}`,
          detail: [u.note!], instances: [c.from.instance, c.to.instance], connections: [u.id],
        });
      } else push(c, 'same');
    }
    let beforeOnly = [...beforeLeft.values()].flat();

    // 2. Same ports, different indices: renumbered
    const loose = new Map<string, MConnection[]>();
    for (const c of beforeOnly) loose.set(looseKey(c), [...(loose.get(looseKey(c)) ?? []), c]);
    const matchedBefore = new Set<MConnection>();
    afterOnly = afterOnly.filter(c => {
      const b = loose.get(looseKey(c))?.shift();
      if (!b) return true;
      matchedBefore.add(b);
      const parts: string[] = [];
      if (b.from.index !== c.from.index) parts.push(`${c.from.port}[${b.from.index}] → [${c.from.index}]`);
      if (b.to.index !== c.to.index) parts.push(`${c.to.port}[${b.to.index}] → [${c.to.index}]`);
      const u = push(c, 'changed', { note: `port index: ${parts.join(', ')}`, quiet: true });
      addChange({
        category: 'connection', kind: 'renumbered', quiet: true,
        title: `${endpointText(c.from, false)} → ${endpointText(c.to, false)}`,
        detail: [u.note!], instances: [c.from.instance, c.to.instance], connections: [u.id],
      });
      return false;
    });
    beforeOnly = beforeOnly.filter(c => !matchedBefore.has(c));

    // 3. Same endpoint on one side, different on the other: rewired
    const rewire = (same: 'from' | 'to') => {
      const other = same === 'from' ? 'to' : 'from';
      const index = new Map<string, MConnection[]>();
      for (const c of beforeOnly) {
        const k = endpointText(c[same]);
        index.set(k, [...(index.get(k) ?? []), c]);
      }
      const used = new Set<MConnection>();
      afterOnly = afterOnly.filter(c => {
        // Only pair when the choice is unambiguous
        const candidates = (index.get(endpointText(c[same])) ?? []).filter(b => !used.has(b));
        const sameAfter = afterOnly.filter(x => endpointText(x[same]) === endpointText(c[same]));
        if (c.pattern || candidates.length !== 1 || sameAfter.length !== 1) return true;
        const b = candidates[0];
        // The shared end must exist on both sides; the other end may be new or gone
        // (moving a device to a newly added bus is still a rewire)
        if (b.pattern || !instA.has(c[same].instance) || !instB.has(c[same].instance)) return true;
        used.add(b);
        const removed = push(b, 'removed');
        const added = push(c, 'added', { rewire: removed.id });
        removed.rewire = added.id;
        const what = same === 'from'
          ? `${endpointText(c.from)}: ${endpointText(b.to)} → ${endpointText(c.to)}`
          : `${endpointText(c.to)}: from ${endpointText(b.from)} → from ${endpointText(c.from)}`;
        addChange({
          category: 'connection', kind: 'rewired', title: what, detail: [`graph ${c.graph}`],
          instances: [c[same].instance, b[other].instance, c[other].instance],
          connections: [removed.id, added.id],
        });
        return false;
      });
      beforeOnly = beforeOnly.filter(c => !used.has(c));
    };
    rewire('from');
    rewire('to');

    // 4. Whatever is left was added or removed
    for (const [list, status] of [[afterOnly, 'added'], [beforeOnly, 'removed']] as const) {
      for (const c of list) {
        const u = push(c, status);
        // Pattern connections that follow from an added or removed instance are noise
        const other = status === 'added' ? instB : instA;
        const implied = !other.has(c.from.instance) || !other.has(c.to.instance);
        addChange({
          category: 'connection', kind: status, quiet: (implied && c.pattern === true) || undefined,
          title: `${endpointText(c.from)} → ${endpointText(c.to)}`,
          detail: [`graph ${c.graph}`],
          instances: [c.from.instance, c.to.instance], connections: [u.id],
        });
      }
    }
  }

  // -- Topologies
  const topB = new Map((before?.topologies ?? []).map(t => [t.name, t]));
  const topA = new Map(after.topologies.map(t => [t.name, t]));
  const topologies: UTopology[] = [];
  for (const name of new Set([...topA.keys(), ...topB.keys()])) {
    const a = topA.get(name), b = topB.get(name);
    const cur = (a ?? b)!;
    const all = a ? after.topologies : before!.topologies;
    let status: Status = !isDiff ? 'same' : !b ? 'added' : !a ? 'removed' : 'same';
    const bPorts = new Map((b?.ports ?? []).map(p => [p.name, p]));
    const aPorts = new Map((a?.ports ?? []).map(p => [p.name, p]));
    const ports: UTopology['ports'] = [];
    const detail: string[] = [];
    for (const p of a?.ports ?? []) {
      const old = bPorts.get(p.name);
      let s: Status = 'same';
      if (isDiff && b && !old) { s = 'added'; detail.push(`port added: ${p.name}`); }
      else if (old && (old.instance !== p.instance || old.port !== p.port)) {
        s = 'changed';
        detail.push(`port ${p.name}: ${old.instance}.${old.port} → ${p.instance}.${p.port}`);
      }
      ports.push({ ...p, status: s });
    }
    for (const p of b?.ports ?? []) {
      if (a && !aPorts.has(p.name)) { ports.push({ ...p, status: 'removed' }); detail.push(`port removed: ${p.name}`); }
      else if (!a) ports.push({ ...p, status: 'removed' });
    }
    if (detail.length) status = 'changed';
    if (status !== 'same') {
      addChange({
        category: 'topology', kind: status === 'changed' ? 'changed' : status, title: name, detail,
        instances: [], connections: [],
      });
    }
    topologies.push({
      name, isDeployment: cur.isDeployment, depth: cur.depth, parent: parentOf(cur, all),
      annotation: cur.annotation, ports, status,
    });
  }
  topologies.sort((x, y) => x.depth - y.depth || x.name.localeCompare(y.name));

  // -- Layers
  const layerMap = new Map<string, Layer>();
  for (const c of connections) {
    let l = layerMap.get(c.layer);
    if (!l) {
      l = { name: c.layer, kind: c.pattern ? 'pattern' : c.layer === SCHEDULING_LAYER ? 'scheduling' : 'graph', count: 0, changed: 0 };
      layerMap.set(c.layer, l);
    }
    l.count++;
    if (c.status !== 'same' && !c.quiet) l.changed++;
  }
  const order = { graph: 0, scheduling: 1, pattern: 2 };
  const layers = [...layerMap.values()].sort((x, y) => order[x.kind] - order[y.kind] || x.name.localeCompare(y.name));

  return { name: after.topology, isDiff, topologies, instances, connections, changes, layers };
}

/** Whether an element with this status exists on the given side of a comparison */
export function onSide(status: Status, side: Side): boolean {
  if (side === 'before') return status !== 'added';
  if (side === 'after') return status !== 'removed';
  return true;
}
