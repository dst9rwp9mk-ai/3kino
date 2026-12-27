// Odświeżanie repertuaru na żądanie strony: uruchamia `scrape.mjs` w osobnym procesie, najwyżej jeden naraz.
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FRESH_MS = 5 * 60 * 1000; // świeższych danych nie pobieramy ponownie, żeby nie obciążać stron kin
const TIMEOUT_MS = 5 * 60 * 1000;

let running = false;
let failed = false;

export const refreshState = () => ({ state: running ? 'running' : failed ? 'error' : 'ok' });

export async function startRefresh() {
  const saved = await fs.stat(path.join(ROOT, 'public/data/repertoire.json')).then((s) => s.mtimeMs, () => 0);
  if (running) return refreshState();
  if (Date.now() - saved < FRESH_MS) {
    failed = false;
    return refreshState();
  }
  running = true;
  execFile(process.execPath, [path.join(ROOT, 'scripts/scrape.mjs')], { cwd: ROOT, timeout: TIMEOUT_MS }, (err, stdout, stderr) => {
    running = false;
    failed = !!err;
    console.log(`${stdout}${stderr}`.trim());
  });
  return refreshState();
}
