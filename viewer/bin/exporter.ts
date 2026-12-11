import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const here = dirname(fileURLToPath(import.meta.url));
// Two layouts: the source tree (this file in viewer/bin), and a packaged release
// (this file bundled into lib/ beside the jars; see tools/package.sh)
export const packaged = existsSync(resolve(here, '../VERSION'));
export const repo = resolve(here, '../..');
export const dist = packaged ? join(here, 'viewer') : resolve(here, '../dist');
export const exporterTool = packaged ? resolve(here, '../bin/fpp-to-model') : join(repo, 'tools/bin/fpp-to-model');
export const fppVersionFile = packaged ? join(here, 'fpp.version') : join(repo, 'tools/bin/fpp.version');

/** The version of this tool: VERSION in a packaged release, the viewer's package otherwise */
export function toolVersion(): string {
  try {
    if (packaged) return readFileSync(resolve(here, '../VERSION'), 'utf8').trim();
    return (JSON.parse(readFileSync(resolve(here, '../package.json'), 'utf8')) as { version: string }).version;
  } catch {
    return 'unknown';
  }
}

export function exporterFppVersion(): string {
  try { return readFileSync(fppVersionFile, 'utf8').trim(); } catch { return 'unknown'; }
}
