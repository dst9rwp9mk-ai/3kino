// Wspólne narzędzia: DOM, tekst, pamięć urządzenia i daty.

/* ───────── Narzędzia ───────── */
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const norm = (s) => String(s ?? '').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const plural = (n, one, few, many) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many);
export const nf = new Intl.NumberFormat('pl-PL');
export const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem(`trojkino:${k}`);
      return v === null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(`trojkino:${k}`, JSON.stringify(v));
    } catch {}
  },
};
/** Podmienia zawartość tylko wtedy, gdy HTML się zmienił: bez zbędnego przerysowania i ponownego wczytywania plakatów. */
const rendered = new WeakMap();
export function setHtml(el, html) {
  if (rendered.get(el) === html) return;
  rendered.set(el, html);
  el.innerHTML = html;
}
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
/* ───────── Daty (wszystko jako napisy „YYYY-MM-DD” w czasie warszawskim) ───────── */
export const WD = ['nd', 'pon', 'wt', 'śr', 'czw', 'pt', 'sob'];
export const WD_LONG = ['Niedziela', 'Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota'];
export const MON = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
export const MON_GEN = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
export const utc = (d) => new Date(`${d}T12:00:00Z`);
export const iso = (dt) => dt.toISOString().slice(0, 10);
export const addDays = (d, n) => iso(new Date(utc(d).getTime() + n * 864e5));
export const diffDays = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
export const parts = (d) => ({ y: +d.slice(0, 4), m: +d.slice(5, 7), day: +d.slice(8, 10), wd: utc(d).getUTCDay() });
export function nowWarsaw() {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date())
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
export let NOW = nowWarsaw();
export let TODAY = NOW.slice(0, 10);
export function tick() {
  NOW = nowWarsaw();
  TODAY = NOW.slice(0, 10);
}
export const relDay = (d) => ({ 0: 'Dziś', 1: 'Jutro' })[diffDays(TODAY, d)] ?? WD[parts(d).wd];
export const dayLong = (d) => {
  const p = parts(d);
  const rel = { 0: 'Dziś', 1: 'Jutro' }[diffDays(TODAY, d)];
  return `${rel ? `${rel} · ` : ''}${WD_LONG[p.wd]}, ${p.day} ${MON_GEN[p.m - 1]}${p.y !== +TODAY.slice(0, 4) ? ` ${p.y}` : ''}`;
};
export const dayShort = (d) => {
  const p = parts(d);
  return `${p.day} ${MON[p.m - 1]}${p.y !== +TODAY.slice(0, 4) ? ` ${p.y}` : ''}`;
};
export const mins = (t) => +t.slice(11, 13) * 60 + +t.slice(14, 16);

export const img = (src, alt = '', eager = false) =>
  src ? `<img src="${esc(src)}" alt="${esc(alt)}" ${eager ? '' : 'loading="lazy"'} decoding="async" onerror="this.remove()">` : '';
