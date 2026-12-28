// Lokalna kopia plakatów i kadrów: szybciej, bez hotlinkowania, z pomniejszaniem przez `sips` (macOS).
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { getBuffer, pMap } from './util.js';

const run = promisify(execFile);
let sipsOk = process.platform === 'darwin';

const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 8);

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function fetchOne(url, dir, name, width) {
  const base = `${name}-${hash(url)}`;
  const jpg = path.join(dir, `${base}.jpg`);
  if (await exists(jpg)) return `${base}.jpg`;
  const ext = (/\.(jpe?g|png|webp|avif)(?:$|\?)/i.exec(url)?.[1] || 'jpg').toLowerCase();
  const rawName = `${base}.orig.${ext}`;
  const raw = path.join(dir, rawName);
  if (await exists(raw)) return rawName;

  const buf = await getBuffer(url, { retries: 2, headers: { Referer: new URL(url).origin + '/' } });
  if (buf.length < 800) throw new Error(`pusty obraz ${url}`);
  await fs.writeFile(raw, buf);
  if (sipsOk) {
    try {
      const { stdout } = await run('sips', ['-g', 'pixelWidth', raw]);
      const w = +(/pixelWidth: (\d+)/.exec(stdout)?.[1] || 0);
      const args = ['-s', 'format', 'jpeg', '-s', 'formatOptions', '78'];
      if (w > width) args.push('--resampleWidth', String(width));
      await run('sips', [...args, raw, '--out', jpg]);
      await fs.rm(raw);
      return `${base}.jpg`;
    } catch (err) {
      if (err.code === 'ENOENT') sipsOk = false;
      await fs.rm(jpg, { force: true });
    }
  }
  return rawName; // bez sips zostaje oryginał
}

/**
 * Pobiera obrazy dla listy pozycji. Każda pozycja: { id, poster, backdrop } (adresy źródłowe).
 * Podmienia je na ścieżki lokalne (względem public/), a w razie błędu zostawia adres zdalny.
 */
export async function localizeImages(items, publicDir, log = console.log) {
  const dirs = { poster: path.join(publicDir, 'data/img/p'), backdrop: path.join(publicDir, 'data/img/b') };
  await Promise.all(Object.values(dirs).map((d) => fs.mkdir(d, { recursive: true })));
  const keep = { poster: new Set(), backdrop: new Set() };
  let fetched = 0;

  const jobs = items.flatMap((it) => [
    it.poster && { it, kind: 'poster', width: 520 },
    it.backdrop && { it, kind: 'backdrop', width: 1600 },
  ]).filter(Boolean);

  await pMap(
    jobs,
    async ({ it, kind, width }) => {
      const url = it[kind];
      if (!/^https?:/.test(url)) {
        keep[kind].add(path.basename(url)); // plik z poprzedniego repertuaru
        return;
      }
      try {
        const file = await fetchOne(url, dirs[kind], it.id, width);
        keep[kind].add(file);
        it[kind] = `data/img/${kind === 'poster' ? 'p' : 'b'}/${file}`;
        fetched++;
      } catch (err) {
        console.warn(`  ! obraz ${it.title}: ${err.message}`);
      }
    },
    6,
  );

  // usuwanie plików po filmach, które zeszły z afisza
  for (const kind of ['poster', 'backdrop']) {
    for (const f of await fs.readdir(dirs[kind])) {
      if (!keep[kind].has(f)) await fs.rm(path.join(dirs[kind], f), { force: true });
    }
  }
  log(`  Obrazy: ${fetched} plików lokalnie`);
}
