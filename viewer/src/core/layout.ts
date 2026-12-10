// Lays out the visible graph with ELK (layered, hierarchy-aware).

import type { ElkExtendedEdge, ElkNode, ElkPort } from 'elkjs/lib/elk-api';
import type { Measure, VEdge, VGraph, VNode, VPort } from './view.ts';
import { approxMeasure, arrangePorts, SIZES } from './view.ts';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Layout {
  boxes: Map<string, Box>;
  /** Absolute poly-line of each edge, by edge id */
  routes: Map<string, Point[]>;
  width: number;
  height: number;
}

const PORT = 8;

/** Whatever runs ELK. The browser supplies one backed by a worker, so a long layout
 *  cannot freeze the page; elsewhere ELK runs in-process. */
export interface LayoutEngine {
  layout(graph: ElkNode): Promise<ElkNode>;
}

let engine: LayoutEngine | undefined;

export function setLayoutEngine(e: LayoutEngine): void {
  engine = e;
}

async function elk(): Promise<LayoutEngine> {
  return engine ??= new (await import('elkjs/lib/elk.bundled.js')).default();
}

/** Above this many lines the layout takes many seconds, and the most expensive step
 *  (network simplex node placement) is swapped for one about three times faster. */
export const LARGE_GRAPH_EDGES = 300;

/** Where the lines of a fan join: outside the pins, one lane per fan on a side */
const FAN_FIRST = 20, FAN_LANE = 8;

/**
 * Lines between the ports of one component and a box that shows no ports (a component
 * at a lower level of detail, or a closed group). They are laid out as one line from a
 * point beside the component to the box, and fan out to the ports from that point.
 */
interface Fan {
  id: string;
  node: VNode;
  side: 'left' | 'right';
  /** The fan's lines, each with its port on `node` */
  lines: { edge: VEdge; port: VPort }[];
  /** Where the lines join, relative to the node */
  x: number;
  y: number;
}

function toElk(n: VNode, joins: Map<string, ElkPort[]> = new Map()): ElkNode {
  if (n.kind === 'group' && !n.collapsed) {
    return {
      id: n.id,
      children: n.children.map(c => toElk(c, joins)),
      layoutOptions: {
        'elk.padding': `[top=${SIZES.groupTitle + 10},left=18,bottom=18,right=18]`,
      },
    };
  }
  const ports: ElkPort[] = n.ports.map(p => ({
    id: p.id,
    width: PORT,
    height: PORT,
    x: p.edge === 'left' ? -PORT : n.width,
    y: p.y - PORT / 2,
    layoutOptions: { 'elk.port.side': p.edge === 'left' ? 'WEST' : 'EAST' },
  }));
  ports.push(...joins.get(n.id) ?? []);
  return {
    id: n.id,
    width: n.width,
    height: n.height,
    ports,
    layoutOptions: ports.length ? { 'elk.portConstraints': 'FIXED_POS' } : {},
  };
}

/** Lays out the graph. `overrides` replaces individual ELK options, for experiments. */
export async function layoutGraph(g: VGraph, overrides: Record<string, string> = {}): Promise<Layout> {
  // A line from a left-edge port to a right-edge port runs right to left. ELK loops
  // such lines around both nodes, so give it the line reversed and flip the route back.
  const portEdge = new Map<string, 'left' | 'right'>();
  for (const n of g.nodes.values()) for (const p of n.ports) portEdge.set(p.id, p.edge);
  const reversed = new Set<string>();

  // Fans: two or more lines from one side of a component's ports to the same box
  const portAt = new Map<string, { port: VPort; node: VNode }>();
  for (const n of g.nodes.values()) for (const p of n.ports) portAt.set(p.id, { port: p, node: n });
  const fans = new Map<string, Fan>();
  for (const e of g.edges) {
    if (!e.from.port === !e.to.port) continue;
    const at = portAt.get((e.from.port ?? e.to.port)!);
    if (!at) continue;
    const box = e.from.port ? e.to.node : e.from.node;
    // Outputs and inputs are kept apart: a shared line would run both ways and look
    // as if the output fed the input
    const id = `fan:${at.node.id}|${box}|${at.port.edge}|${e.from.port ? 'out' : 'in'}`;
    let fan = fans.get(id);
    if (!fan) fans.set(id, fan = { id, node: at.node, side: at.port.edge, lines: [], x: 0, y: 0 });
    fan.lines.push({ edge: e, port: at.port });
  }
  const fanned = new Set<string>();
  const joins = new Map<string, ElkPort[]>();
  const fanEdges: ElkExtendedEdge[] = [];
  const lanes = new Map<string, number>();
  const gaps = new Map<string, Set<number>>();
  for (const fan of [...fans.values()].sort((a, b) => a.lines[0].port.y - b.lines[0].port.y)) {
    if (fan.lines.length < 2) { fans.delete(fan.id); continue; }
    fan.lines.sort((a, b) => a.port.y - b.port.y);
    for (const l of fan.lines) fanned.add(l.edge.id);
    const lane = lanes.get(`${fan.node.id}|${fan.side}`) ?? 0;
    lanes.set(`${fan.node.id}|${fan.side}`, lane + 1);
    const out = FAN_FIRST + lane * FAN_LANE;
    fan.x = fan.side === 'left' ? -out : fan.node.width + out;
    // The lines join halfway between two port rows, never on a row: a join on a row
    // reads as one port feeding the next. The nearest free gap to the fan's middle.
    const rows = fan.lines.map(l => l.port.y);
    const middle = (rows[0] + rows[rows.length - 1]) / 2;
    const taken = gaps.get(`${fan.node.id}|${fan.side}`) ?? new Set<number>();
    gaps.set(`${fan.node.id}|${fan.side}`, taken);
    const first = Math.round((middle - rows[0]) / SIZES.portRow - 0.5);
    let gap = first;
    for (let step = 1; taken.has(gap); step++) gap = first + (step % 2 ? (step + 1) / 2 : -step / 2);
    taken.add(gap);
    fan.y = rows[0] + (gap + 0.5) * SIZES.portRow;
    joins.set(fan.node.id, [...joins.get(fan.node.id) ?? [], {
      id: fan.id, width: 0, height: 0, x: fan.x, y: fan.y,
      layoutOptions: { 'elk.port.side': fan.side === 'left' ? 'WEST' : 'EAST' },
    }]);
    const box = fan.lines[0].edge.from.port ? fan.lines[0].edge.to.node : fan.lines[0].edge.from.node;
    // As below: peers of a left-edge port lie to the left, so the line runs box to port
    fanEdges.push(fan.side === 'left' ? { id: fan.id, sources: [box], targets: [fan.id] } : { id: fan.id, sources: [fan.id], targets: [box] });
  }

  const edges: ElkExtendedEdge[] = g.edges.filter(e => !fanned.has(e.id)).map(e => {
    const from = e.from.port ?? e.from.node, to = e.to.port ?? e.to.node;
    // A source port on the left edge, or a target port on the right edge, means the
    // peers are that way, whatever side the other end is on
    const backwards = (e.from.port !== undefined && portEdge.get(e.from.port) === 'left')
      || (e.to.port !== undefined && portEdge.get(e.to.port) === 'right');
    if (backwards) reversed.add(e.id);
    return backwards ? { id: e.id, sources: [to], targets: [from] } : { id: e.id, sources: [from], targets: [to] };
  });
  const graph: ElkNode = {
    ...toElk(g.root, joins),
    edges: [...edges, ...fanEdges],
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      'elk.layered.nodePlacement.strategy': g.edges.length > LARGE_GRAPH_EDGES ? 'BRANDES_KOEPF' : 'NETWORK_SIMPLEX',
      'elk.layered.compaction.postCompaction.strategy': 'EDGE_LENGTH',
      'elk.layered.spacing.nodeNodeBetweenLayers': '56',
      'elk.layered.spacing.edgeNodeBetweenLayers': '24',
      'elk.layered.spacing.edgeEdgeBetweenLayers': '12',
      'elk.spacing.nodeNode': '26',
      'elk.spacing.edgeNode': '18',
      'elk.spacing.edgeEdge': '10',
      'elk.padding': `[top=${SIZES.groupTitle + 10},left=18,bottom=18,right=18]`,
      ...overrides,
    },
  };

  const run = await elk();
  let out: ElkNode;
  try {
    out = await run.layout(graph);
  } catch {
    if (run !== engine && engine) throw new Error('layout cancelled');
    // ELK's compaction step fails on some graphs ("Invalid hitboxes for scanline
    // constraint calculation"). The layout without it is slightly wider but sound.
    graph.layoutOptions = { ...graph.layoutOptions, 'elk.layered.compaction.postCompaction.strategy': 'NONE' };
    out = await run.layout(graph);
  }

  const boxes = new Map<string, Box>();
  const visit = (n: ElkNode, ox: number, oy: number) => {
    const x = ox + (n.x ?? 0), y = oy + (n.y ?? 0);
    boxes.set(n.id, { x, y, w: n.width ?? 0, h: n.height ?? 0 });
    for (const c of n.children ?? []) visit(c, x, y);
  };
  visit(out, 0, 0);

  // Edge coordinates are relative to the edge's container node
  const routes = new Map<string, Point[]>();
  const collect = (n: ElkNode) => {
    for (const e of (n.edges ?? []) as (ElkExtendedEdge & { container?: string })[]) {
      const origin = boxes.get(e.container ?? n.id) ?? { x: 0, y: 0 };
      const pts: Point[] = [];
      for (const s of e.sections ?? []) {
        pts.push(s.startPoint, ...(s.bendPoints ?? []), s.endPoint);
      }
      const abs = pts.map(p => ({ x: p.x + origin.x, y: p.y + origin.y }));
      routes.set(e.id, reversed.has(e.id) ? abs.reverse() : abs);
    }
    for (const c of n.children ?? []) collect(c);
  };
  collect(out);

  // Each line of a fan: from its port straight out to the fan's lane, along the lane to
  // where the lines join, then the shared route to the box
  for (const fan of fans.values()) {
    const shared = routes.get(fan.id), box = boxes.get(fan.node.id);
    routes.delete(fan.id);
    if (!shared?.length || !box) continue;
    const trunk = fan.side === 'left' ? [...shared].reverse() : shared;
    const jx = box.x + fan.x;
    const pin = box.x + (fan.side === 'left' ? -PORT : fan.node.width + PORT);
    for (const { edge, port } of fan.lines) {
      const y = box.y + port.y;
      const start: Point[] = [{ x: pin, y }, { x: jx, y }, { x: jx, y: trunk[0].y }];
      const pts = [...start, ...trunk.slice(1)];
      routes.set(edge.id, edge.from.port ? pts : pts.reverse());
    }
  }

  return { boxes, routes, width: out.width ?? 0, height: out.height ?? 0 };
}

/** Lays out the graph, then moves ports whose peers are all on the far side of
 *  their component to that side and lays out again. Without this, a reply that
 *  runs right-to-left has to loop around both components.
 *  With `fixedSides`, ports stay where the convention puts them: inputs on the left,
 *  outputs on the right.
 *  Returns the layout and how many ports were moved. */
export async function layoutWithPortSides(g: VGraph, measure: Measure = approxMeasure, fixedSides = false): Promise<{ layout: Layout; moved: number }> {
  const first = await layoutGraph(g);
  if (fixedSides) return { layout: first, moved: 0 };
  const centre = (id: string) => { const b = first.boxes.get(id)!; return b.x + b.w / 2; };

  // Which way each port's peers lie
  const peers = new Map<string, { left: number; right: number }>();
  const note = (port: string | undefined, node: string, peer: string) => {
    if (!port) return;
    const tally = peers.get(port) ?? { left: 0, right: 0 };
    if (centre(peer) < centre(node)) tally.left++; else tally.right++;
    peers.set(port, tally);
  };
  for (const e of g.edges) {
    note(e.from.port, e.from.node, e.to.node);
    note(e.to.port, e.to.node, e.from.node);
  }

  let moved = 0;
  for (const n of g.nodes.values()) {
    let changed = false;
    for (const p of n.ports) {
      const tally = peers.get(p.id);
      if (!tally) continue;
      const want = tally.left > 0 && tally.right === 0 ? 'left' : tally.right > 0 && tally.left === 0 ? 'right' : p.edge;
      if (want !== p.edge) { p.edge = want; changed = true; moved++; }
    }
    if (changed) arrangePorts(n, measure);
  }
  return { layout: moved ? await layoutGraph(g) : first, moved };
}
