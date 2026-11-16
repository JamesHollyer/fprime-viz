// Markdown summary of a comparison, for pull request descriptions and comments.

import type { Change, Unified } from './unified.ts';

export function summarise(u: Unified, labels?: { before?: string; after?: string }): string {
  const loud = u.changes.filter(c => !c.quiet);
  const quiet = u.changes.filter(c => c.quiet);
  const out: string[] = [];
  const range = labels ? ` (${labels.before ?? 'before'} → ${labels.after ?? 'after'})` : '';
  out.push(`## Topology changes: ${u.name}${range}`, '');
  if (!u.changes.length) {
    out.push('No topology changes.', '');
    return out.join('\n');
  }
  const n = (pred: (c: Change) => boolean) => loud.filter(pred).length;
  out.push(
    `**${n(c => c.category === 'instance' && c.kind === 'added')}** components added, `
    + `**${n(c => c.category === 'instance' && c.kind === 'removed')}** removed, `
    + `**${n(c => c.category === 'instance' && c.kind === 'changed')}** changed; `
    + `**${n(c => c.category === 'component')}** component definitions changed; `
    + `**${n(c => c.category === 'connection')}** connection changes.`, '');

  const section = (title: string, list: Change[], line: (c: Change) => string) => {
    if (!list.length) return;
    out.push(`### ${title}`, '', ...list.map(line), '');
  };
  const detail = (c: Change) => c.detail.length ? ` — ${c.detail.join('; ')}` : '';
  const pick = (category: Change['category'], kind: Change['kind']) =>
    loud.filter(c => c.category === category && c.kind === kind).sort((x, y) => x.title.localeCompare(y.title));

  section('Components added', pick('instance', 'added'), c => `- \`${c.title}\` (${c.detail[0]})`);
  section('Components removed', pick('instance', 'removed'), c => `- \`${c.title}\` (${c.detail[0]})`);
  section('Components changed', pick('instance', 'changed'), c => `- \`${c.title}\`${detail(c)}`);
  section('Component definitions changed', pick('component', 'changed'),
    c => `- \`${c.title}\`${detail(c)} (used by ${c.instances.map(i => `\`${i.split('.').pop()}\``).join(', ')})`);
  section('Connections rewired', pick('connection', 'rewired'), c => `- ${c.title}`);
  section('Connections added', pick('connection', 'added'), c => `- \`${c.title}\`${detail(c)}`);
  section('Connections removed', pick('connection', 'removed'), c => `- \`${c.title}\`${detail(c)}`);
  section('Connections changed', pick('connection', 'changed'), c => `- \`${c.title}\`${detail(c)}`);
  section('Topologies', loud.filter(c => c.category === 'topology'), c => `- \`${c.title}\` ${c.kind}${detail(c)}`);
  if (quiet.length) {
    out.push(`_${quiet.length} minor changes not listed: port index shifts and pattern connections implied by the changes above._`, '');
  }
  return out.join('\n');
}
