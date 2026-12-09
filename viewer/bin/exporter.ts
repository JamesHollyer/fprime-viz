import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const here = dirname(fileURLToPath(import.meta.url));
// Two layouts: the source tree (this file in viewer/bin), and a packaged release
// (this file bundled into lib/ beside the jars; see tools/package.sh)
export const packaged = existsSync(join(here, 'fpp-to-model.jar'));
export const repo = resolve(here, '../..');
export const dist = packaged ? join(here, 'viewer') : resolve(here, '../dist');
export const exporterTool = packaged ? resolve(here, '../bin/fpp-to-model') : join(repo, 'tools/bin/fpp-to-model');
export const fppVersionFile = packaged ? join(here, 'fpp.version') : join(repo, 'tools/bin/fpp.version');
export const packScript = packaged ? join(here, 'pack.py') : join(repo, 'tools/pack.py');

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

export type ExportResult = { models: string[] } | { error: string };

export function runExporter(inputs: { files: string[]; roots: string[] }, outDir: string, timeoutMs = 0): Promise<ExportResult> {
  if (!existsSync(exporterTool)) return Promise.resolve({ error: `exporter not found at ${exporterTool}` });
  mkdirSync(outDir, { recursive: true });
  const listDir = mkdtempSync(join(tmpdir(), 'fprime-viz-files-'));
  const listFile = join(listDir, 'files.txt');
  writeFileSync(listFile, inputs.files.join('\n'));
  return new Promise(done => {
    execFile(exporterTool, ['-d', outDir, ...inputs.roots.flatMap(r => ['-r', r]), '-f', listFile],
      { maxBuffer: 1 << 26, timeout: timeoutMs, killSignal: 'SIGKILL' }, (err, _out, stderr) => {
        rmSync(listDir, { recursive: true, force: true });
        if (err) {
          const killed = (err as { killed?: boolean }).killed;
          done({ error: killed ? `the exporter took longer than ${Math.round(timeoutMs / 1000)} s and was stopped` : String(stderr || err.message) });
          return;
        }
        done({ models: readdirSync(outDir).filter(f => f.endsWith('.model.json')).map(f => join(outDir, f)) });
      });
  });
}
