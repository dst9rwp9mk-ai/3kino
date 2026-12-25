// Wspólne narzędzia scrapera: HTTP z ponawianiem, limit współbieżności, normalizacja tekstu.

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Limit czasu żądania; starsze WKWebView nie mają AbortSignal.timeout. */
function timeoutSignal(ms) {
  if (typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(ms);
  const ctrl = new AbortController();
  setTimeout(() => ctrl.abort(), ms);
  return ctrl.signal;
}

export async function request(url, { as = 'text', headers = {}, retries = 3, timeout = 30000, allow404 = false } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, 'Accept-Language': 'pl-PL,pl;q=0.9', ...headers },
        signal: timeoutSignal(timeout),
        redirect: 'follow',
      });
      if (res.status === 404 && allow404) return null;
      if (res.status === 204) return null;
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status} ${url}`);
        err.status = res.status;
        // 4xx (poza 429) nie ma sensu ponawiać
        if (res.status >= 400 && res.status < 500 && res.status !== 429) throw Object.assign(err, { fatal: true });
        throw err;
      }
      if (as === 'json') return await res.json();
      if (as === 'buffer') return Buffer.from(await res.arrayBuffer());
      return await res.text();
    } catch (err) {
      lastError = err;
      if (err.fatal) break;
      await sleep(600 * (attempt + 1) ** 2);
    }
  }
  throw lastError;
}

export const getJson = (url, opts) => request(url, { ...opts, as: 'json', headers: { Accept: 'application/json', ...(opts?.headers || {}) } });
export const getText = (url, opts) => request(url, { ...opts, as: 'text' });
export const getBuffer = (url, opts) => request(url, { ...opts, as: 'buffer' });

/** Mapowanie z limitem współbieżności; błędy pojedynczych elementów nie wywracają całości. */
export async function pMap(items, fn, concurrency = 4) {
  const out = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      try {
        out[idx] = await fn(items[idx], idx);
      } catch (err) {
        out[idx] = undefined;
        console.warn(`  ! ${err.message}`);
      }
    }
  });
  await Promise.all(workers);
  return out;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', bdquo: '„', rdquo: '”', ldquo: '“', oacute: 'ó', laquo: '«', raquo: '»', reg: '®' };

export function decodeEntities(s = '') {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}

/** HTML → czysty tekst z zachowaniem akapitów. */
export function htmlToText(html = '') {
  if (!html) return '';
  const t = html
    .replace(/\s+/g, ' ') // surowe łamania wierszy w źródle to nie akapity
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h\d)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '');
  return decodeEntities(t)
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export const clean = (s) => decodeEntities(String(s ?? '')).replace(/\s+/g, ' ').trim();

/** Klucz porównawczy tytułu: bez ogonków, wielkości liter i interpunkcji. */
export function norm(s = '') {
  return String(s)
    .toLowerCase()
    .replace(/ł/g, 'l')
    .replace(/ø/g, 'o')
    .replace(/đ/g, 'd')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\u0400-\u04ff]+/g, ' ')
    .trim();
}

export function slugify(s = '') {
  return norm(s).replace(/[\u0400-\u04ff]+/g, '').trim().replace(/\s+/g, '-').slice(0, 70) || 'film';
}

/** Nazwiska (ostatnie człony) z listy osób – do porównywania reżyserów. */
export function surnames(list = []) {
  return list
    .map((p) => norm(p).split(' ').filter(Boolean).pop())
    .filter((x) => x && x.length > 2);
}

export function splitPeople(s) {
  if (!s) return [];
  return clean(s)
    .split(/\s*[,;]\s*|\s+i\s+(?=[A-ZŻŹĆĄŚĘŁÓŃ])/)
    .map((x) => x.trim())
    .filter((x) => x && x.length < 60);
}

export const uniq = (arr) => [...new Set(arr.filter(Boolean))];

/** Dzisiejsza data i godzina w strefie Europe/Warsaw jako „YYYY-MM-DDTHH:MM”. */
export function nowWarsaw() {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date())
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
