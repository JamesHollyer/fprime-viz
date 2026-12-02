// Where the viewer is running: a browser tab served by the fprime-viz command, or a
// panel inside VS Code. In VS Code the page can ask the editor to open source files.

import type { Loc } from './core/model.ts';

interface VsCodeApi {
  postMessage(message: unknown): void;
}
declare function acquireVsCodeApi(): VsCodeApi;

/** Set when the page is a VS Code panel */
export const vscode: VsCodeApi | undefined = typeof acquireVsCodeApi === 'function' ? acquireVsCodeApi() : undefined;

export const canOpenSource = vscode !== undefined;

/** Asks the editor to open a source location. `side` says which model it came from. */
export function openSource(loc: Loc | undefined, side: 'before' | 'after' = 'after'): void {
  if (loc?.file) vscode?.postMessage({ type: 'open', file: loc.file, line: loc.line, col: loc.col, side });
}

/** True inside an editor panel, where the diagram can also be handed to a browser window */
export const canOpenInBrowser = vscode !== undefined;

/** Asks the editor to show this diagram in a browser window */
export function openInBrowser(): void {
  vscode?.postMessage({ type: 'browser' });
}

/** Tells the editor which custom view is showing, so that a browser window opens on the same one */
export function reportView(query: string): void {
  vscode?.postMessage({ type: 'view', query });
}

let liveChannel = false;

/** Called when the command serving this page listens for what the page shows */
export function useLiveChannel(): void {
  liveChannel = true;
}

/** Tells whoever hosts the page (the editor, or the fprime-viz command) what is on screen,
 *  so that a coding agent can be asked about "what I am looking at" */
export function reportState(state: object): void {
  if (vscode) vscode.postMessage({ type: 'state', state });
  else if (liveChannel) void fetch('state', { method: 'POST', body: JSON.stringify(state), keepalive: true }).catch(() => { /* nobody listening */ });
}

/** Keeps the page's light or dark colours in step with the VS Code colour theme */
export function followEditorTheme(): void {
  if (!vscode) return;
  const apply = () => {
    const dark = document.body.classList.contains('vscode-dark') || document.body.classList.contains('vscode-high-contrast');
    document.documentElement.dataset.theme = dark && !document.body.classList.contains('vscode-high-contrast-light') ? 'dark' : 'light';
  };
  apply();
  new MutationObserver(apply).observe(document.body, { attributes: true, attributeFilter: ['class'] });
}
