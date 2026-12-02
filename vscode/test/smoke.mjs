// Runs the built extension outside VS Code against a stand-in for the `vscode` module,
// to check the parts that do not need the editor's interface: running the bundled tool,
// building the panel's page, answering its messages and finding source files.
//
//   node test/smoke.mjs <deployment folder> [<folder in a git repository with a deployment>
//                       [<revision that the quick comparison cannot handle>]]
//
// Needs the extension built and packaged once (tools/package-vscode.sh), for out/ and tool/.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const [deployment, gitDeployment, needsFull] = process.argv.slice(2);
assert.ok(deployment, 'usage: node test/smoke.mjs <deployment folder> [<deployment folder in git>]');

// Records that the extension keeps (where a coding agent finds this window, kept
// checkouts) go to a folder of the test's own
process.env.XDG_CACHE_HOME = mkdtempSync(join(tmpdir(), 'fprime-viz-smoke-'));
const seen = { errors: [], warnings: [], infos: [], opened: [], panels: [], picks: [], external: [] };
let nextPick, nextChoice;
const commands = new Map();
class Position { constructor(line, character) { this.line = line; this.character = character; } }
class Range { constructor(start, end) { this.start = start; this.end = end; } }
const vscode = {
  Position, Range,
  ViewColumn: { Active: -1, Beside: -2 },
  ProgressLocation: { Notification: 15 },
  QuickPickItemKind: { Separator: -1, Default: 0 },
  Uri: { file: p => ({ scheme: 'file', fsPath: p }), parse: s => ({ scheme: 'http', toString: () => s }) },
  env: { asExternalUri: async uri => uri, openExternal: async uri => { seen.external.push(uri.toString()); return true; } },
  commands: { registerCommand: (id, fn) => { commands.set(id, fn); return { dispose() {} }; } },
  workspace: {
    workspaceFolders: [{ uri: { scheme: 'file', fsPath: dirname(deployment ?? here) } }],
    onDidChangeWorkspaceFolders: () => ({ dispose() {} }),
    getConfiguration: () => ({ get: () => '' }),
    openTextDocument: async uri => ({ uri }),
  },
  window: {
    activeTextEditor: undefined,
    createOutputChannel: () => ({ appendLine() {}, show() {}, dispose() {} }),
    withProgress: (_o, task) => task({ report() {} }, { onCancellationRequested() {} }),
    showErrorMessage: async (m, ...buttons) => { seen.errors.push(m); return nextChoice?.(buttons); },
    showWarningMessage: async m => { seen.warnings.push(m); },
    showInformationMessage: async m => { seen.infos.push(m); },
    showQuickPick: async items => { seen.picks.push(items); return nextPick?.(items); },
    showInputBox: async () => undefined,
    showTextDocument: async (doc, options) => { seen.opened.push({ file: doc.uri.fsPath, line: options.selection.start.line + 1 }); },
    createWebviewPanel: (type, title, show) => {
      const panel = {
        type, title, show, active: true, visible: true, revealed: 0, reveal() { panel.revealed++; }, posted: [], html: '',
        webview: {
          cspSource: 'https://resource.test',
          asWebviewUri: uri => ({ toString: () => `https://resource.test${uri.fsPath}` }),
          onDidReceiveMessage: fn => { panel.receive = fn; },
          postMessage: async m => { panel.posted.push(m); return true; },
          set html(v) { panel.html = v; }, get html() { return panel.html; },
        },
        onDidDispose() {}, dispose() {},
      };
      seen.panels.push(panel);
      return panel;
    },
  },
};

// Hand the stand-in to the extension when it asks for 'vscode'
const require = createRequire(import.meta.url);
const Module = require('node:module');
const load = Module._load;
Module._load = (request, ...rest) => (request === 'vscode' ? vscode : load(request, ...rest));
const extension = require(join(here, '../out/extension.js'));
extension.activate({ extensionPath: join(here, '..'), subscriptions: [] });
assert.deepEqual([...commands.keys()].sort(), ['fprimeViz.clean', 'fprimeViz.compare', 'fprimeViz.openInBrowser', 'fprimeViz.refresh', 'fprimeViz.visualize']);

// Visualize
await commands.get('fprimeViz.visualize')(vscode.Uri.file(deployment));
assert.deepEqual(seen.errors, []);
const panel = seen.panels[0];
assert.ok(panel, 'a panel opens');
assert.match(panel.html, /<base href="https:\/\/resource\.test.*\/tool\/lib\/viewer\/">/);
assert.match(panel.html, /Content-Security-Policy/);
panel.receive({ type: 'ready' });
const session = panel.posted[0].session;
assert.equal(panel.posted[0].type, 'session');
assert.ok(session.after.instances.length > 0, 'the model reaches the page');
console.log(`visualize: "${panel.title}", ${session.after.instances.length} instances`);

// Open source for the first instance
const loc = session.after.instances[0].loc;
panel.receive({ type: 'open', file: loc.file, line: loc.line, col: loc.col, side: 'after' });
await new Promise(r => setTimeout(r, 200));
assert.equal(seen.opened.length, 1, `opens ${loc.file}; warnings: ${seen.warnings}`);
assert.ok(existsSync(seen.opened[0].file));
assert.equal(seen.opened[0].line, loc.line);
console.log(`open source: ${seen.opened[0].file}:${seen.opened[0].line}`);

// Open in browser: the same diagram, served locally
panel.receive({ type: 'browser' });
for (let i = 0; i < 50 && !seen.external.length; i++) await new Promise(r => setTimeout(r, 100));
assert.equal(seen.external.length, 1, `the browser is asked to open; errors: ${seen.errors}`);
assert.match(seen.external[0], /^http:\/\/127\.0\.0\.1:\d+\/$/);
const served = await (await fetch(`${seen.external[0]}session.json`)).json();
assert.equal(served.after.instances.length, session.after.instances.length, 'the browser gets the same model');
assert.equal((await fetch(seen.external[0])).status, 200);
await commands.get('fprimeViz.openInBrowser')();
assert.equal(seen.external[1], seen.external[0], 'asking again reuses the same viewer');
// A custom view in the panel carries over to the browser window
panel.receive({ type: 'view', query: 'view=Gnc' });
await commands.get('fprimeViz.openInBrowser')();
assert.equal(seen.external[2], `${seen.external[0]}?view=Gnc`, 'the browser opens on the custom view');
panel.receive({ type: 'view', query: '' });
console.log(`open in browser: ${seen.external[0]}`);

// Refresh reloads the page
const before = panel.html;
await commands.get('fprimeViz.refresh')();
assert.notEqual(panel.html, before, 'a refresh changes the page so that it reloads');
console.log('refresh: page reloaded');

// A folder that is not an F Prime project gives a plain explanation
await commands.get('fprimeViz.visualize')(vscode.Uri.file(here));
assert.equal(seen.errors.length, 1);
console.log(`not a project: "${seen.errors[0]}"`);

// Compare against a git revision
if (gitDeployment) {
  seen.errors.length = 0;
  nextPick = items => items.find(i => i.ref === 'HEAD');
  await commands.get('fprimeViz.compare')(vscode.Uri.file(gitDeployment));
  assert.deepEqual(seen.errors, []);
  const cmp = seen.panels.at(-1);
  cmp.receive({ type: 'ready' });
  assert.ok(cmp.posted[0].session.before, 'the older model reaches the page');
  const labels = seen.picks.at(-1).filter(i => i.label).map(i => i.label);
  console.log(`compare: "${cmp.title}"; offered: ${labels.slice(0, 6).join(' | ')}`);
}

// A revision the quick comparison cannot handle: the offer to generate it, taken up
if (gitDeployment && needsFull) {
  seen.errors.length = 0;
  nextPick = items => items.find(i => i.ref === needsFull);
  nextChoice = buttons => buttons.find(b => /Generate/.test(b));
  await commands.get('fprimeViz.compare')(vscode.Uri.file(gitDeployment));
  nextChoice = undefined;
  assert.equal(seen.errors.length, 1, `one offer to generate; got: ${seen.errors}`);
  const full = seen.panels.at(-1);
  full.receive({ type: 'ready' });
  assert.ok(full.posted[0].session.before, 'the generated revision reaches the page');
  assert.match(full.title, new RegExp(needsFull.replace(/[/.]/g, '.')));
  console.log(`generate that revision: "${full.title}"`);

  // The checkout that was kept can be removed again
  await commands.get('fprimeViz.clean')();
  assert.match(seen.infos.at(-1) ?? '', /removed/, `clean reports what it removed; errors: ${seen.errors}`);
  await commands.get('fprimeViz.clean')();
  assert.match(seen.infos.at(-1) ?? '', /no generated checkout/);
  console.log(`clean: "${seen.infos.at(-2)}"`);
}
// A coding agent, through the "fprime-viz mcp" server, reaches this window
{
  const editors = join(process.env.XDG_CACHE_HOME, 'fprime-viz', 'editors');
  for (let i = 0; i < 50 && !(existsSync(editors) && readdirSync(editors).length); i++) await new Promise(r => setTimeout(r, 100));
  const record = JSON.parse(readFileSync(join(editors, readdirSync(editors)[0]), 'utf8'));
  const at = `http://127.0.0.1:${record.port}`;
  const headers = { 'x-fprime-viz-token': record.token, 'content-type': 'application/json' };
  assert.equal((await fetch(`${at}/state`)).status, 403, 'requests without the token are refused');

  // What the panel shows
  panel.receive({ type: 'state', state: { at: 5, topology: session.after.topology, view: null, selection: null } });
  const states = await (await fetch(`${at}/state`, { headers })).json();
  assert.equal(states.length, 1);
  assert.equal(states[0].folder, deployment);

  // A view for the topology the panel already shows goes to that panel
  const count = seen.panels.length;
  const command = { view: [session.after.instances[0].name], detail: 'ports' };
  let res = await fetch(`${at}/show`, { method: 'POST', headers, body: JSON.stringify({ folder: deployment, deployment: session.after.topology, command }) });
  assert.equal(res.status, 200);
  assert.deepEqual(panel.posted.at(-1), { type: 'command', command });
  assert.equal(seen.panels.length, count, 'no second panel');

  // Another topology gets a panel of its own, beside the chat, from the model that was sent
  const other = join(mkdtempSync(join(tmpdir(), 'fprime-viz-smoke-')), 'session.json');
  writeFileSync(other, JSON.stringify({ after: { ...session.after, topology: 'Other.Top' } }));
  res = await fetch(`${at}/show`, { method: 'POST', headers, body: JSON.stringify({ folder: dirname(other), deployment: 'Other.Top', sessionFile: other, command }) });
  assert.equal(res.status, 200);
  const fresh = seen.panels.at(-1);
  assert.equal(seen.panels.length, count + 1);
  assert.equal(fresh.show.viewColumn, vscode.ViewColumn.Beside);
  assert.equal(fresh.show.preserveFocus, true);
  fresh.receive({ type: 'ready' });
  assert.deepEqual(fresh.posted.map(m => m.type), ['session', 'command'], 'the view follows the model once the page is up');
  // A comparison is a diagram of its own, found again by its key
  const compare = { folder: deployment, deployment: session.after.topology, sessionFile: other, key: 'K|a..b', base: 'a', baseLabel: 'before a', head: 'b', command: { onlyChanges: true } };
  res = await fetch(`${at}/show`, { method: 'POST', headers, body: JSON.stringify(compare) });
  assert.equal(res.status, 200);
  assert.equal(seen.panels.length, count + 2, 'a comparison does not reuse the plain panel');
  assert.match(seen.panels.at(-1).title, /before a/);
  res = await fetch(`${at}/show`, { method: 'POST', headers, body: JSON.stringify(compare) });
  assert.equal(seen.panels.length, count + 2, 'the same comparison goes to its panel');
  console.log('agent: view shown in the open panel, and in a new one; comparison in a panel of its own');

  // The same through the real MCP server
  const mcp = spawn(process.execPath, [join(here, '../tool/lib/cli.mjs'), 'mcp', deployment, '--no-open'], { stdio: ['pipe', 'pipe', 'inherit'] });
  let buffer = '';
  const answers = new Map();
  mcp.stdout.on('data', d => {
    buffer += d;
    for (let i; (i = buffer.indexOf('\n')) >= 0; buffer = buffer.slice(i + 1)) { const m = JSON.parse(buffer.slice(0, i)); answers.get(m.id)?.(m); }
  });
  let next = 1;
  const call = (method, params) => new Promise(r => { answers.set(next, r); mcp.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: next++, method, params })}\n`); });
  const tool = async (name, args = {}) => (await call('tools/call', { name, arguments: args })).result;
  await call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'smoke', version: '0' } });
  const first = session.after.instances[0].name;
  const shown = await tool('show_topology', { components: [first] });
  assert.ok(!shown.isError, shown.content[0].text);
  assert.match(shown.content[0].text, /panel in VS Code/);
  assert.deepEqual(panel.posted.at(-1).command.view, [first]);
  const looking = await tool('current_view');
  assert.match(looking.content[0].text, new RegExp(`Diagram: ${session.after.topology.replace('.', '\\.')}, in the fprime-viz panel`));
  mcp.stdin.end();
  console.log(`agent, through the MCP server: ${shown.content[0].text.split('\n')[0]}`);
}
extension.deactivate();
assert.equal(readdirSync(join(process.env.XDG_CACHE_HOME, 'fprime-viz', 'editors')).length, 0, 'the record of this window is removed');
console.log('ok');
