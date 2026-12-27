// Trójkino — logika strony. Bez zależności i bez kroku budowania: czyste moduły ES.
import { LABELS, labelKind } from './labels.js';

/* ───────── Narzędzia ───────── */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = (s) => String(s ?? '').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const plural = (n, one, few, many) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many);
const nf = new Intl.NumberFormat('pl-PL');
const store = {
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
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
/* ───────── Daty (wszystko jako napisy „YYYY-MM-DD” w czasie warszawskim) ───────── */
const WD = ['nd', 'pon', 'wt', 'śr', 'czw', 'pt', 'sob'];
const WD_LONG = ['Niedziela', 'Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota'];
const MON = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
const MON_GEN = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
const utc = (d) => new Date(`${d}T12:00:00Z`);
const iso = (dt) => dt.toISOString().slice(0, 10);
const addDays = (d, n) => iso(new Date(utc(d).getTime() + n * 864e5));
const diffDays = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
const parts = (d) => ({ y: +d.slice(0, 4), m: +d.slice(5, 7), day: +d.slice(8, 10), wd: utc(d).getUTCDay() });
function nowWarsaw() {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date())
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
let NOW = nowWarsaw();
let TODAY = NOW.slice(0, 10);
const relDay = (d) => ({ 0: 'Dziś', 1: 'Jutro' })[diffDays(TODAY, d)] ?? WD[parts(d).wd];
const dayLong = (d) => {
  const p = parts(d);
  const rel = { 0: 'Dziś', 1: 'Jutro' }[diffDays(TODAY, d)];
  return `${rel ? `${rel} · ` : ''}${WD_LONG[p.wd]}, ${p.day} ${MON_GEN[p.m - 1]}${p.y !== +TODAY.slice(0, 4) ? ` ${p.y}` : ''}`;
};
const dayShort = (d) => {
  const p = parts(d);
  return `${p.day} ${MON[p.m - 1]}${p.y !== +TODAY.slice(0, 4) ? ` ${p.y}` : ''}`;
};
const mins = (t) => +t.slice(11, 13) * 60 + +t.slice(14, 16);
/* ───────── Stan ───────── */
const S = {
  view: 'repertuar',
  day: null, // 'all' albo data
  cinemas: new Set(store.get('cinemas', [])),
  fmt: new Set(),
  lang: new Set(),
  tod: new Set(),
  genres: new Set(),
  kind: 'all',
  minRate: 0,
  favOnly: false,
  sort: store.get('sort', 'pop'),
  layout: store.get('layout', 'list'),
  q: '',
  favs: new Set(store.get('favs', [])),
  hidden: new Set(store.get('hidden', [])), // wyłączone w Ustawieniach: fw, mc, labels (wszystkie) albo label:<rodzaj>
};
const shown = (key) => !S.hidden.has(key);
const labelShown = (kind) => shown('labels') && shown(`label:${kind}`);
let DATA = null;
let FILMS = [];
let DAYS = [];
let CIN = {};
const byId = new Map();

const TOD = { rano: [0, 12 * 60], popoludnie: [12 * 60, 17 * 60], wieczor: [17 * 60, 21 * 60], noc: [21 * 60, 24 * 60] };
const TOD_LABEL = { rano: ['Rano', 'do 12'], popoludnie: ['Popołudnie', '12–17'], wieczor: ['Wieczór', '17–21'], noc: ['Noc', 'od 21'] };
const SORT_LABEL = { pop: 'Najwięcej seansów', rate: 'Najwyżej oceniane', next: 'Najbliższy seans', new: 'Najnowsze premiery', az: 'Tytuł A–Z' };
const LANG_LABEL = { napisy: 'Napisy', dubbing: 'Dubbing', PL: 'Film polski', lektor: 'Lektor', UA: 'Wersja ukraińska', oryginał: 'Wersja oryginalna' };
const LANG_SHORT = { napisy: 'NAP', dubbing: 'DUB', PL: 'PL', lektor: 'LEK', UA: 'UA' };
const shortCinema = (id) => (id === 'gcf' ? 'GCF Gdynia' : CIN[id].name);
const showCount = (n) => `${nf.format(n)} ${plural(n, 'seans', 'seanse', 'seansów')}`;
const titles = (n) => `${n} ${plural(n, 'tytuł', 'tytuły', 'tytułów')}`;

/* ───────── Przygotowanie danych ───────── */
function prepare(data) {
  DATA = data;
  NOW = nowWarsaw();
  TODAY = NOW.slice(0, 10);
  CIN = Object.fromEntries(data.cinemas.map((c, i) => [c.id, { ...c, order: i }]));
  for (const id of [...S.cinemas]) if (!CIN[id]) S.cinemas.delete(id);
  byId.clear();
  FILMS = [];
  const days = new Set();
  for (const f of data.films) {
    f.sc = f.screenings.filter((s) => s.t >= NOW);
    f._q = norm([f.title, f.originalTitle, ...(f.directors || []), ...(f.cast || []), ...(f.tags || []), ...(f.genres || [])].join(' '));
    byId.set(f.id, f);
    if (!f.sc.length) continue;
    FILMS.push(f);
    for (const s of f.sc) days.add(s.t.slice(0, 10));
  }
  for (const u of data.upcoming) if (!u.filmId) byId.set(u.id, u);
  DAYS = [...days].sort();
  if (!S.day || (S.day !== 'all' && !days.has(S.day))) S.day = DAYS[0] || 'all';
}

/* ───────── Filtrowanie ───────── */
const activeDay = () => (S.q ? 'all' : S.day);
function screeningPass(s, day, ignoreCinema = false) {
  if (day !== 'all' && !s.t.startsWith(day)) return false;
  if (!ignoreCinema && S.cinemas.size && !S.cinemas.has(s.c)) return false;
  if (S.fmt.size && !(S.fmt.has(s.fmt) || (s.tech || []).some((x) => S.fmt.has(x)))) return false;
  if (S.lang.size && !S.lang.has(s.lang)) return false;
  if (S.tod.size) {
    const m = mins(s.t);
    if (![...S.tod].some((k) => m >= TOD[k][0] && m < TOD[k][1])) return false;
  }
  return true;
}
function filmPass(f) {
  if (S.kind !== 'all' && f.kind !== S.kind) return false;
  if (S.favOnly && !S.favs.has(f.id)) return false;
  if (S.minRate > 0 && !(f.fw?.rate >= S.minRate)) return false;
  if (S.genres.size && !(f.genres || []).some((g) => S.genres.has(g))) return false;
  if (S.q && !norm(S.q).split(/\s+/).every((w) => f._q.includes(w))) return false;
  return true;
}
/** Ocena do sortowania: Filmweb, a gdy jest wyłączony w Ustawieniach – Metacritic. */
const sortRate = (f) => (shown('fw') ? f.fw?.rate : f.mc?.score) || 0;
function visible(day = activeDay(), ignoreCinema = false) {
  const out = [];
  for (const f of FILMS) {
    if (!filmPass(f)) continue;
    const shows = f.sc.filter((s) => screeningPass(s, day, ignoreCinema));
    if (shows.length) out.push({ f, shows });
  }
  const cmp = {
    pop: (a, b) => b.shows.length - a.shows.length || (b.f.fw?.count || 0) - (a.f.fw?.count || 0),
    rate: (a, b) => sortRate(b.f) - sortRate(a.f) || b.shows.length - a.shows.length,
    next: (a, b) => (a.shows[0].t < b.shows[0].t ? -1 : a.shows[0].t > b.shows[0].t ? 1 : 0),
    new: (a, b) => (b.f.premiereDate || '0').localeCompare(a.f.premiereDate || '0') || b.shows.length - a.shows.length,
    az: (a, b) => a.f.title.localeCompare(b.f.title, 'pl'),
  }[S.sort];
  return out.sort(cmp);
}
const filterCount = () => S.fmt.size + S.lang.size + S.tod.size + S.genres.size + (S.kind !== 'all') + (S.minRate > 0) + S.favOnly;

/* ───────── Klocki HTML ───────── */
const fmtRate = (r) => r.toFixed(1).replace('.', ',');
const HEART = '<svg viewBox="0 0 24 24"><path d="M12 20.500s-7.500-4.600-7.500-10.200A4.300 4.300 0 0 1 12 7.600a4.300 4.300 0 0 1 7.500 2.700c0 5.600-7.500 10.200-7.500 10.200z"/></svg>';
const CALENDAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5M12 12.500v5M9.500 15h5"/></svg>';
const CLOSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const EXT = '<svg viewBox="0 0 24 24"><path d="M14 5h5v5M19 5l-8 8M11 7H6v11h11v-5"/></svg>';

const img = (src, alt = '', eager = false) =>
  src ? `<img src="${esc(src)}" alt="${esc(alt)}" ${eager ? '' : 'loading="lazy"'} decoding="async" onerror="this.remove()">` : '';

const badge = (kind, name) => (labelShown(kind) ? `<span class="badge badge--${kind}">${esc(name)}</span>` : '');
const tagBadges = (tags) => tags.map((t) => badge(labelKind(t), t)).filter(Boolean);
function statusBadge(f, day) {
  if (!f.premiereDate) return '';
  const d = diffDays(f.premiereDate, TODAY);
  if (day && day !== 'all' && f.premiereDate === day) return badge('premiere', 'Premiera');
  if (d < 0) return badge('premiere', 'Przedpremiera');
  if (d <= 7 && f.kind === 'film' && (f.year || 0) >= +TODAY.slice(0, 4) - 1) return badge('new', 'Nowość');
  return '';
}

function timeChip(s, { withDay = false } = {}) {
  const tech = s.tech || [];
  const day = s.t.slice(0, 10);
  const pre = (s.tags || []).includes('przedpremiera');
  const sub = [s.fmt !== '2D' ? s.fmt : '', ...tech, LANG_SHORT[s.lang] || ''].filter(Boolean).join(' ') || s.fmt;
  const tip = [CIN[s.c].name, dayShort(day), s.t.slice(11), s.fmt, ...tech, LANG_LABEL[s.lang], s.hall && `sala ${s.hall}`, pre && 'przedpremiera', s.note].filter(Boolean).join(' · ');
  return `<a class="t" href="${esc(s.url)}" target="_blank" rel="noopener" title="${esc(tip)} — kup bilet">${withDay ? `<small>${esc(relDay(day))} ${parts(day).day}.${day.slice(5, 7)}</small>` : ''}${s.t.slice(11)}<small>${esc(sub)}</small></a>`;
}

function showsByCinema(shows) {
  const groups = new Map();
  for (const s of shows) (groups.get(s.c) || groups.set(s.c, []).get(s.c)).push(s);
  return [...groups.entries()].sort((a, b) => CIN[a[0]].order - CIN[b[0]].order);
}

const filmMeta = (f) => esc([f.year, f.duration && `${f.duration} min`, (f.genres || []).slice(0, 2).join(', '), f.age ? `${f.age}+` : null].filter(Boolean).join(', '));
const rateLine = (f) => {
  const rates = [shown('fw') && f.fw?.rate && [fmtRate(f.fw.rate), 'Filmweb'], shown('mc') && f.mc?.score && [f.mc.score, 'Metacritic']].filter(Boolean);
  return rates.length ? `<p class="rate">${rates.map(([v, name]) => `<span>${v} <small>${name}</small></span>`).join('')}</p>` : '';
};

const PER_CINEMA = 3; // tyle najbliższych godzin na kino pokazuje karta, gdy wybrane są wszystkie dni
function filmCard({ f, shows: list }, day) {
  const all = day === 'all';
  const groups = showsByCinema(list);
  const times = groups
    .map(([c, items]) => `<h4 class="ticket__cinema">${esc(shortCinema(c))}</h4><div class="times">${(all ? items.slice(0, PER_CINEMA) : items).map((s) => timeChip(s, { withDay: all })).join('')}</div>`)
    .join('');
  const more = all && groups.some(([, items]) => items.length > PER_CINEMA) ? `<button class="btn btn--wide" data-open="${f.id}">Wszystkie seanse (${list.length})</button>` : '';
  const badges = statusBadge(f, day) + tagBadges(f.tags || []).slice(0, 3).join('');
  return `<article class="ticket" data-id="${f.id}">
    <div class="ticket__top film" data-open="${f.id}">
      <div class="poster">${img(f.poster)}</div>
      <div class="film__body">
        <h3><button data-open="${f.id}">${esc(f.title)}</button></h3>
        <p class="meta">${filmMeta(f)}</p>
        ${rateLine(f)}
        ${badges ? `<div class="badges">${badges}</div>` : ''}
      </div>
      ${favBtn(f.id)}
    </div>
    <div class="ticket__bottom">${times}${more}</div>
  </article>`;
}
const filmTile = ({ f, shows: list }) => `<button class="tile" data-open="${f.id}">
    <span class="poster">${img(f.poster)}</span>
    <h3>${esc(f.title)}</h3>${rateLine(f)}<p class="meta">${showCount(list.length)}</p>
  </button>`;
const favBtn = (id) => `<button class="fav" data-fav="${id}" aria-pressed="${S.favs.has(id)}" aria-label="Dodaj do ulubionych" title="Chcę zobaczyć">${HEART}</button>`;

/* ───────── Pasek dni ───────── */
function daysHtml(selected, { all = true, source = null } = {}) {
  const counts = {};
  for (const f of source || FILMS) for (const s of f.sc) counts[s.t.slice(0, 10)] = (counts[s.t.slice(0, 10)] || 0) + 1;
  const near = source ? [] : Array.from({ length: 14 }, (_, i) => addDays(TODAY, i));
  const list = [...new Set([...near, ...Object.keys(counts)])].sort();
  const btn = (d) => {
    const p = parts(d);
    const n = counts[d] || 0;
    return `<button class="day" role="tab" data-day="${d}" aria-selected="${d === selected}" ${n ? '' : 'disabled'} aria-label="${esc(dayLong(d))}, ${showCount(n)}"><small>${esc(relDay(d))}</small>${p.day}<small>${MON[p.m - 1]}</small></button>`;
  };
  return `${all ? `<button class="day day--all" role="tab" data-day="all" aria-selected="${selected === 'all'}">Wszystkie dni</button>` : ''}${list.map(btn).join('')}`;
}
function centerSelectedDay(root) {
  if (!root) return;
  const el = $('[aria-selected="true"]', root);
  if (el) root.scrollTo({ left: el.offsetLeft - root.clientWidth / 2 + el.offsetWidth / 2, behavior: reduced ? 'auto' : 'smooth' });
}

/* ───────── Widok: repertuar ───────── */
function cinemaTilesHtml(day) {
  const counts = {};
  let total = 0;
  for (const { shows: list } of visible(day, true))
    for (const s of list) {
      counts[s.c] = (counts[s.c] || 0) + 1;
      total++;
    }
  const tile = (id, label, n, on) =>
    `<button class="cinema" data-cinema="${id}" aria-pressed="${on}"><span>${esc(label)}</span><b>${n}<small>${plural(n, 'seans', 'seanse', 'seansów')}</small></b></button>`;
  return tile('all', 'Wszystkie kina', total, !S.cinemas.size) + DATA.cinemas.map((c) => tile(c.id, shortCinema(c.id), counts[c.id] || 0, S.cinemas.has(c.id))).join('');
}
const isOn = (key, v) => (S[key] instanceof Set ? S[key].has(v) : String(S[key]) === v);
function filtersHtml() {
  const group = (title, key, items) =>
    `<section class="fgroup"><h3>${title}</h3><div class="options">${items.map(([v, label, sub]) => `<button class="option" data-f="${key}" data-v="${esc(v)}" aria-pressed="${isOn(key, v)}"><span>${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ''}</span></button>`).join('')}</div></section>`;
  const has = { fmt: new Set(), lang: new Set() };
  const genreCount = {};
  for (const f of FILMS) {
    for (const s of f.sc) {
      has.fmt.add(s.fmt);
      (s.tech || []).forEach((x) => has.fmt.add(x));
      if (s.lang) has.lang.add(s.lang);
    }
    for (const g of f.genres || []) genreCount[g] = (genreCount[g] || 0) + 1;
  }
  const genres = Object.entries(genreCount).sort((a, b) => b[1] - a[1]).slice(0, 22);
  return [
    group('Pora dnia', 'tod', Object.entries(TOD_LABEL).map(([k, [label, sub]]) => [k, label, sub])),
    group('Wersja językowa', 'lang', ['napisy', 'dubbing', 'PL', 'lektor', 'UA'].filter((x) => has.lang.has(x)).map((x) => [x, LANG_LABEL[x]])),
    group('Format i sala', 'fmt', ['2D', '3D', 'IMAX', 'Dream', 'Atmos'].filter((x) => has.fmt.has(x)).map((x) => [x, x])),
    shown('fw') ? group('Ocena Filmweb', 'minRate', [['0', 'Dowolna'], ['6', 'Od 6'], ['7', 'Od 7'], ['8', 'Od 8']]) : '',
    group('Rodzaj', 'kind', [['all', 'Wszystko'], ['film', 'Filmy'], ['wydarzenie', 'Opera, balet, koncerty']]),
    group('Moja lista', 'favOnly', [['true', 'Tylko ulubione', titles(S.favs.size)]]),
    group('Gatunek', 'genres', genres.map(([g, n]) => [g, g, titles(n)])),
  ].join('');
}

function renderControls() {
  $('#days').innerHTML = daysHtml(S.day);
  $('#sort [value="rate"]').disabled = !shown('fw') && !shown('mc');
  $('#sort').value = S.sort;
}
function renderResults() {
  const day = activeDay();
  const list = visible(day);
  const total = list.reduce((n, x) => n + x.shows.length, 0);
  const n = filterCount();
  $('#cinemas').innerHTML = cinemaTilesHtml(day);
  $('#sort-label').textContent = SORT_LABEL[S.sort];
  $('#layout-label').textContent = S.layout === 'grid' ? 'Plakaty' : 'Lista';
  $('#filters-n').hidden = !n;
  $('#filters-n').textContent = n;
  $('#filters-show').textContent = list.length ? `Pokaż ${titles(list.length)}` : 'Brak pasujących tytułów';
  renderHero(S.q || n ? [] : list);
  $('#summary').innerHTML = `<h2>${S.q ? `Wyniki dla „${esc(S.q)}”` : day === 'all' ? 'Wszystkie dni' : esc(dayLong(day))}</h2><p>${titles(list.length)}, ${showCount(total)}${S.q ? ' we wszystkich dniach' : ''}</p>`;
  const root = $('#results');
  root.dataset.layout = S.layout;
  root.innerHTML = list.length
    ? list.map((x) => (S.layout === 'grid' ? filmTile(x) : filmCard(x, day))).join('')
    : `<div class="empty"><h3>Nic tu nie gra</h3><p>Żaden seans nie pasuje do wybranych filtrów${day !== 'all' ? ' w tym dniu' : ''}.</p><button class="btn btn--p btn--wide" id="reset-all">Pokaż wszystko</button></div>`;
}

/* ───────── Polecane: przewijany w bok rząd biletów ───────── */
function renderHero(list) {
  const picks = list
    .filter(({ f }) => f.kind === 'film' && f.backdrop && f.fw?.rate)
    .map((x) => ({ ...x, score: Math.sqrt(x.shows.length) * (x.f.fw.rate / 10) ** 2 * (1 + Math.log10(1 + x.f.fw.count) / 8) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  const root = $('#hero');
  root.hidden = !picks.length;
  root.innerHTML = picks
    .map(({ f, shows: [next] }) => `<article class="ticket">
      <div class="ticket__top" data-open="${f.id}"><div class="hero__img">${img(f.backdrop)}</div><h3>${esc(f.title)}</h3><p class="meta">${filmMeta(f)}</p>${rateLine(f)}</div>
      <div class="ticket__bottom hero__cta"><button class="btn btn--p" data-open="${f.id}"><span>Seanse i bilety<small>najbliższy ${esc(relDay(next.t.slice(0, 10)).toLowerCase())} ${next.t.slice(11)}</small></span></button>${f.trailer ? `<button class="btn" data-open="${f.id}" data-trailer="1">Zwiastun</button>` : ''}</div>
    </article>`)
    .join('');
}

/* ───────── Widok: premiery ───────── */
function premiereCard(u) {
  const f = u.filmId ? byId.get(u.filmId) : null;
  const early = f?.sc?.filter((s) => s.t.slice(0, 10) < u.premiereDate).length || 0;
  const sale = early ? `Przedpremiery: ${showCount(early)}` : f?.sc?.length ? `Bilety w sprzedaży: ${showCount(f.sc.length)}` : '';
  const want = u.fw?.wantToSee || 0;
  return `<button class="ticket premiere" data-open="${u.filmId || u.id}">
    <span class="ticket__top film"><span class="poster">${img(u.poster)}</span>
      <span class="film__body"><h3>${esc(u.title)}</h3>
        <span class="meta">${esc([(u.genres || []).slice(0, 2).join(', '), u.directors?.[0] && `reż. ${u.directors[0]}`].filter(Boolean).join(', '))}</span>
        ${sale ? `<span class="badges"><span class="badge badge--on">${sale}</span></span>` : ''}</span></span>
    <span class="ticket__bottom premiere__foot"><b>${esc(u.where.map(shortCinema).join(', '))}</b>${want ? `<span class="meta">Chce zobaczyć: ${nf.format(want)}</span>` : ''}</span></button>`;
}
function renderPremieres() {
  const groups = new Map();
  for (const u of DATA.upcoming.filter((x) => x.premiereDate > TODAY)) (groups.get(u.premiereDate) || groups.set(u.premiereDate, []).get(u.premiereDate)).push(u);
  const html = [...groups.entries()]
    .map(([date, items]) => {
      const p = parts(date);
      const d = diffDays(TODAY, date);
      const cards = items.sort((a, b) => (b.fw?.wantToSee || 0) - (a.fw?.wantToSee || 0)).map(premiereCard).join('');
      return `<section><div class="summary"><h2>${p.day} ${MON_GEN[p.m - 1]}</h2><p>${WD_LONG[p.wd]}, ${d === 1 ? 'jutro' : `za ${d} dni`}</p></div><div class="results">${cards}</div></section>`;
    })
    .join('');
  $('#view-premiery').innerHTML = `<h1>Premiery</h1>${html || '<div class="empty"><h3>Brak zapowiedzi</h3></div>'}`;
}

/* ───────── Widok: ustawienia ───────── */
function renderSettings() {
  const theme = document.documentElement.dataset.theme;
  const mode = (v, label) => `<button class="option" data-mode="${v}" aria-pressed="${v === theme}">${label}</button>`;
  const toggle = (key, label) => `<button class="switch" role="switch" data-toggle="${key}" aria-checked="${shown(key)}"><span>${label}</span><i></i></button>`;
  $('#view-ustawienia').innerHTML = `<h1>Ustawienia</h1>
    <section class="sec"><h2>Wygląd</h2><div class="options">${mode('light', 'Tryb jasny')}${mode('dark', 'Tryb ciemny')}</div></section>
    <section class="sec"><h2>Oceny</h2><div class="card switches">${toggle('fw', 'Filmweb')}${toggle('mc', 'Metacritic')}</div></section>
    <section class="sec"><h2>Etykiety filmów</h2><div class="card switches">${toggle('labels', 'Pokazuj etykiety')}</div>
      <div class="card switches" id="label-kinds" ${shown('labels') ? '' : 'hidden'}>${LABELS.map(([kind, name, about]) => toggle(`label:${kind}`, `<span class="badge badge--${kind}">${name}</span><small>${about}</small>`)).join('')}</div></section>`;
}
function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem('trojkino:theme', theme); // bez JSON-a: czyta to też skrypt w index.html
  } catch {}
  for (const b of $$('[data-mode]')) b.setAttribute('aria-pressed', b.dataset.mode === theme);
}
function toggleSetting(btn) {
  const key = btn.dataset.toggle;
  shown(key) ? S.hidden.add(key) : S.hidden.delete(key);
  store.set('hidden', [...S.hidden]);
  btn.setAttribute('aria-checked', shown(key));
  $('#label-kinds').hidden = !shown('labels');
  // filtr i sortowanie nie mogą działać według ocen, których nie widać
  if (!shown('fw')) S.minRate = 0;
  if (!shown('fw') && !shown('mc') && S.sort === 'rate') store.set('sort', (S.sort = 'pop'));
}

/* ───────── Stopka ───────── */
function renderFoot() {
  const g = DATA.generatedAt;
  const ageH = (new Date(`${NOW}:00Z`) - new Date(`${g}:00Z`)) / 36e5;
  const st = DATA.stats;
  const failed = SYNC === 'error' ? ' · <span class="stale">nie udało się odświeżyć, zostają poprzednie dane</span>' : SYNC === 'ok' ? ' · dane są aktualne' : '';
  $('#foot').innerHTML = `<div class="foot__in">
    <button class="btn btn--wide" id="sync" ${SYNC === 'syncing' ? 'disabled' : ''}>${SYNC === 'syncing' ? 'Pobieram dane z kin…' : 'Odśwież dane z kin'}</button>
    <span role="status">Dane z <b>${esc(dayShort(g.slice(0, 10)))}, ${g.slice(11)}</b> · odświeżane przy każdym otwarciu${failed}${ageH > 36 ? ` · <span class="stale">dane mogą być nieaktualne (ostatnie odświeżenie ${Math.round(ageH / 24)} dni temu)</span>` : ''}</span>
    <span><b>${st.films}</b> tytułów · <b>${nf.format(st.screenings)}</b> seansów · oceny Filmweb dla <b>${st.filmweb.matched}</b>, Metacritic dla <b>${st.metacritic?.matched || 0}</b> pozycji</span>
    <span>Źródła: <a href="https://helios.pl" target="_blank" rel="noopener">helios.pl</a>, <a href="https://gcf.org.pl/kino-studyjne/" target="_blank" rel="noopener">gcf.org.pl</a>, <a href="https://www.filmweb.pl" target="_blank" rel="noopener">filmweb.pl</a>, <a href="https://www.metacritic.com" target="_blank" rel="noopener">metacritic.com</a>. Godziny mogą się zmienić — przed wyjściem sprawdź stronę kina.</span></div>`;
}

/* ───────── Karta filmu ───────── */
const sheet = $('#sheet');
let sheetDay = null;
let sheetFilm = null; // film z otwartej karty; zostaje nawet, gdy odświeżone dane już go nie mają
const factCell = (label, value, sub) => `<div><span>${label}</span><b>${value}</b><small>${sub}</small></div>`;
function histHtml(label, bars) {
  const max = Math.max(...bars.map(([, v]) => v), 1);
  return `<div class="hist" style="--n:${bars.length}" aria-label="${label}">${bars.map(([name, v]) => `<div class="${v === max ? 'is-max' : ''}" title="${name}: ${nf.format(v)}"><i style="--h:${(v / max).toFixed(3)}"></i>${name}</div>`).join('')}</div>`;
}
function filmwebHtml(fw) {
  if (!fw) return '<p class="note">Nie znaleziono tego tytułu w Filmwebie.</p>';
  return `<div class="facts">
      ${factCell('Użytkownicy', fw.rate ? fmtRate(fw.rate) : 'Brak', fw.count ? `${nf.format(fw.count)} ${plural(fw.count, 'ocena', 'oceny', 'ocen')}` : 'jeszcze bez ocen')}
      ${factCell('Krytycy', fw.criticsRate ? fmtRate(fw.criticsRate) : 'Brak', fw.criticsCount ? `${fw.criticsCount} ${plural(fw.criticsCount, 'recenzja', 'recenzje', 'recenzji')}` : 'jeszcze bez ocen')}
      ${fw.wantToSee ? factCell('Chce zobaczyć', nf.format(fw.wantToSee), 'użytkowników Filmwebu') : ''}
    </div>${fw.votes ? histHtml('Rozkład ocen', fw.votes.map((v, i) => [i + 1, v])) : ''}`;
}
function metacriticHtml(mc) {
  if (!mc) return '<p class="note">Nie znaleziono tego tytułu w Metacritic.</p>';
  return `<div class="facts">
      ${factCell('Metascore', mc.score || 'Brak', mc.score ? `na 100, ${mc.count} ${plural(mc.count, 'recenzja', 'recenzje', 'recenzji')}` : 'za mało recenzji')}
      ${factCell('Użytkownicy', mc.user ? fmtRate(mc.user) : 'Brak', mc.user ? `${nf.format(mc.userCount)} ${plural(mc.userCount, 'ocena', 'oceny', 'ocen')}` : 'jeszcze bez ocen')}
    </div>${mc.split ? histHtml('Recenzje krytyków', ['Pozytywne', 'Mieszane', 'Negatywne'].map((name, i) => [`${name} ${mc.split[i]}`, mc.split[i]])) : ''}`;
}
function scoresHtml(f) {
  const sources = [['fw', 'Filmweb', filmwebHtml], ['mc', 'Metacritic', metacriticHtml]].filter(([key]) => shown(key));
  const found = sources.some(([key]) => f[key]);
  if (!sources.length || (!found && f.kind === 'wydarzenie')) return '';
  if (!found && sources.length > 1) return '<section class="sec"><h2>Oceny</h2><p class="note">Nie znaleziono tego tytułu w Filmwebie ani w Metacritic.</p></section>';
  const tabs = sources.map(([, name], i) => `<button class="option" data-rates="${i}" aria-pressed="${!i}">${name}</button>`).join('');
  return `<section class="sec"><h2>${sources.length > 1 ? 'Oceny' : `Oceny ${sources[0][1]}`}</h2>${sources.length > 1 ? `<div class="options">${tabs}</div>` : ''}
    <div class="rates" id="rates">${sources.map(([key, , html]) => `<div class="card">${html(f[key])}</div>`).join('')}</div></section>`;
}
const showRates = (i) => $('#rates').scrollTo({ left: $('#rates').children[i].offsetLeft, behavior: reduced ? 'auto' : 'smooth' });
function markRates() {
  const root = $('#rates');
  const i = Math.round(root.scrollLeft / root.clientWidth);
  for (const b of $$('[data-rates]')) b.setAttribute('aria-pressed', +b.dataset.rates === i);
}

function scheduleHtml(f) {
  const list = f.sc.filter((s) => s.t.startsWith(sheetDay));
  const noted = list.filter((s) => s.note && (!s.tags?.length || s.tags.some((t) => labelShown(labelKind(t)))));
  const notes = [...new Set(noted.map((s) => s.note))];
  return `${showsByCinema(list)
    .map(([c, items]) => `<div class="card"><h4>${esc(CIN[c].name)}<small>${esc(CIN[c].place)}, ${esc(CIN[c].city)}</small></h4><div class="times">${items.map((s) => timeChip(s)).join('')}</div></div>`)
    .join('')}${notes.length ? `<p class="note">W tym dniu także w ramach: ${notes.map(esc).join(', ')}.</p>` : ''}`;
}

function sheetHtml(f) {
  const hasShows = !!f.sc?.length;
  const cinemas = hasShows ? new Set(f.sc.map((s) => s.c)).size : 0;
  const weeks = f.firstShow && f.firstShow <= TODAY ? Math.floor(diffDays(f.firstShow, TODAY) / 7) + 1 : 0;
  const facts = [f.year, f.duration && `${f.duration} min`, ...(f.genres || []).slice(0, 4), f.age ? `od ${f.age} lat` : null, f.country].filter(Boolean);
  const langs = hasShows ? [...new Set(f.sc.map((s) => s.lang).filter(Boolean))].map((l) => LANG_LABEL[l]) : [];
  const techs = hasShows ? [...new Set(f.sc.flatMap((s) => [s.fmt === '3D' ? '3D' : null, ...(s.tech || [])]).filter(Boolean))] : [];
  const desc = f.description && f.description !== f.plot ? f.description : '';
  const badges = statusBadge(f) + tagBadges(f.tags || []).join('') + techs.map((t) => badge('tech', t)).join('');
  const run = [];
  if (f.premiereDate) run.push(['Premiera', dayShort(f.premiereDate), f.premiereDate > TODAY ? `za ${diffDays(TODAY, f.premiereDate)} ${plural(diffDays(TODAY, f.premiereDate), 'dzień', 'dni', 'dni')}` : WD_LONG[parts(f.premiereDate).wd].toLowerCase()]);
  if (hasShows) {
    if (f.firstShow && f.firstShow <= TODAY) run.push(['Na ekranach od', dayShort(f.firstShow), `${weeks}. tydzień wyświetlania`]);
    else run.push(['Pierwszy seans', dayShort(f.sc[0].t.slice(0, 10)), relDay(f.sc[0].t.slice(0, 10)).toLowerCase()]);
    run.push(['Seanse do', dayShort(f.lastShow), 'dalszy plan kina ogłaszają co tydzień']);
    run.push(['W planie', showCount(f.sc.length), `${cinemas} ${plural(cinemas, 'kino', 'kina', 'kin')}`]);
  }
  const people = [['Reżyseria', f.directors], ['Obsada', f.cast], ['Wersje', langs]].filter(([, v]) => v?.length);
  const links = (f.links || []).map((l) => [l.url, l.label]).concat(f.fw ? [[f.fw.url, 'Filmweb']] : [], f.mc ? [[f.mc.url, 'Metacritic']] : []);
  return `<button class="close" data-close aria-label="Zamknij">${CLOSE}</button>
  <div class="sheet__scroll">
    <div class="sheet__hero" id="sheet-hero">${img(f.backdrop, '', true)}</div>
    <div class="sheet__main">
      <div class="film"><div class="poster">${img(f.poster, `Plakat: ${f.title}`, true)}</div>
        <div class="film__body"><h2 class="sheet__title">${esc(f.title)}</h2>${f.originalTitle ? `<p class="meta">${esc(f.originalTitle)}</p>` : ''}<p class="meta">${esc(facts.join(', '))}</p>${rateLine(f)}</div></div>
      ${badges ? `<div class="badges">${badges}</div>` : ''}
      <div class="actions">${f.trailer ? `<button class="btn btn--p" data-trailer-play="${esc(f.trailer)}">Zwiastun</button>` : ''}${byId.get(f.id)?.sc ? `<button class="btn" data-fav="${f.id}" aria-pressed="${S.favs.has(f.id)}">${HEART}<span>${S.favs.has(f.id) ? 'Na mojej liście' : 'Chcę zobaczyć'}</span></button>` : ''}</div>
      <section class="sec"><h2>Seanse</h2>${hasShows ? `<div class="days" id="sched-days" role="tablist" aria-label="Dzień">${daysHtml(sheetDay, { all: false, source: [f] })}</div><div class="sched" id="sched-list">${scheduleHtml(f)}</div><button class="btn btn--wide" id="cal-open">${CALENDAR}Dodaj do kalendarza</button>` : '<p class="note">Seanse nie są jeszcze w sprzedaży. Repertuar pojawi się bliżej premiery.</p>'}</section>
      ${f.plot || desc ? `<section class="sec"><h2>O filmie</h2>${f.plot ? `<p>${esc(f.plot)}</p>` : ''}${desc ? `<p class="desc" id="desc">${esc(desc)}</p><button class="btn btn--wide" id="desc-more">Rozwiń opis kina</button>` : ''}</section>` : ''}
      ${f.parts ? `<section class="sec"><h2>W programie</h2><p>${esc(f.parts.join(', '))}</p></section>` : ''}
      ${people.length ? `<section class="sec"><h2>Twórcy i wersje</h2><dl class="card people">${people.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v.join(', '))}</dd>`).join('')}</dl></section>` : ''}
      ${scoresHtml(f)}
      ${run.length ? `<section class="sec"><h2>W kinach</h2><div class="card facts">${run.map(([a, b, c]) => `<div><span>${a}</span><b>${esc(b)}</b><small>${esc(c)}</small></div>`).join('')}</div></section>` : ''}
      ${links.length ? `<section class="sec"><h2>Więcej</h2><div class="actions">${links.map(([url, label]) => `<a class="btn" href="${esc(url)}" target="_blank" rel="noopener"><span>${esc(label)}</span>${EXT}</a>`).join('')}</div></section>` : ''}
    </div>
  </div>`;
}

function showFilm(id, { trailer = false } = {}) {
  const f = byId.get(id);
  if (!f) return false;
  const days = f.sc?.length ? [...new Set(f.sc.map((s) => s.t.slice(0, 10)))] : [];
  sheetDay = days.includes(S.day) ? S.day : days[0] || null;
  sheetFilm = f;
  sheet.classList.remove('is-closing');
  sheet.innerHTML = sheetHtml(f);
  $('#rates')?.addEventListener('scroll', markRates, { passive: true });
  if (!sheet.open) sheet.showModal();
  $('.sheet__scroll', sheet).scrollTop = 0;
  if ($('#sched-days')) centerSelectedDay($('#sched-days'));
  if (trailer && f.trailer) playTrailer(f.trailer);
  document.title = `${f.title} — Trójkino`;
  return true;
}
function hideFilm() {
  if (!sheet.open || sheet.classList.contains('is-closing')) return;
  $('#calendar').close();
  const done = () => {
    sheet.classList.remove('is-closing');
    sheet.close();
    sheet.innerHTML = '';
    document.title = 'Trójkino — repertuar kin Trójmiasta';
  };
  if (reduced) return done();
  sheet.classList.add('is-closing');
  sheet.addEventListener('animationend', done, { once: true });
}
function openFilm(id, opts) {
  if (!byId.has(id)) return;
  history.pushState({ tk: 1 }, '', `#film=${encodeURIComponent(id)}`);
  showFilm(id, opts);
}
function closeFilm() {
  if (history.state?.tk) history.back();
  else {
    history.replaceState(null, '', location.pathname + location.search);
    hideFilm();
  }
}
function syncFromHash() {
  const id = /^#film=(.+)$/.exec(location.hash)?.[1];
  if (id && showFilm(decodeURIComponent(id))) return;
  hideFilm();
}
function playTrailer(code) {
  const box = $('#sheet-hero');
  if (!box || !/^[\w-]{6,20}$/.test(code)) return;
  box.classList.add('has-video');
  box.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${code}?autoplay=1&rel=0" title="Zwiastun" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
  $('.sheet__scroll', sheet).scrollTo({ top: 0, behavior: 'smooth' });
}

/* ───────── Dodawanie seansu do kalendarza ───────── */
const DEFAULT_MINUTES = 120; // ta sama wartość co w scripts/lib/calendar.js
const CAL = { day: null, t: null, c: null };
const endTime = (t) => {
  const m = mins(t) + (sheetFilm.duration || DEFAULT_MINUTES);
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
function renderCalendar() {
  const f = sheetFilm;
  $('#cal-film').textContent = `${f.title}. Wybierz dzień i godzinę seansu.${f.duration ? '' : ' Kino nie podaje czasu trwania, więc koniec jest szacowany.'}`;
  $('#cal-list').innerHTML = showsByCinema(f.sc.filter((s) => s.t.startsWith(CAL.day)))
    .map(([c, items]) => `<div class="card"><h4>${esc(CIN[c].name)}<small>${esc(CIN[c].address || CIN[c].city)}</small></h4><div class="times">${items
      .map((s) => `<button class="t" data-cal="${s.t}" data-c="${s.c}" aria-pressed="false">${s.t.slice(11)}<small>do ${endTime(s.t)}</small></button>`)
      .join('')}</div></div>`)
    .join('');
  renderCalendarPick();
}
/** Sam wybór godziny: lista zostaje, żeby przewinięty rząd nie wracał na początek. */
function renderCalendarPick() {
  const f = sheetFilm;
  for (const b of $$('[data-cal]')) b.setAttribute('aria-pressed', b.dataset.cal === CAL.t && b.dataset.c === CAL.c);
  $('#cal-foot').innerHTML = CAL.t
    ? `<a class="btn btn--p btn--wide" href="api/calendar.ics?${esc(new URLSearchParams({ film: f.id, c: CAL.c, t: CAL.t }))}"><span>Dodaj do kalendarza<small>${esc(`${shortCinema(CAL.c)}, ${dayShort(CAL.day)}, ${CAL.t.slice(11)}–${endTime(CAL.t)}`)}</small></span></a>`
    : '<button class="btn btn--wide" disabled>Wybierz godzinę seansu</button>';
}
function pickCalendarDay(day) {
  Object.assign(CAL, { day, t: null, c: null });
  $('#cal-days').innerHTML = daysHtml(day, { all: false, source: [sheetFilm] });
  renderCalendar();
}
function openCalendar() {
  pickCalendarDay(sheetDay);
  $('#calendar').showModal();
  centerSelectedDay($('#cal-days'));
}

/* ───────── Widoki i nawigacja ───────── */
const RENDER = { repertuar: () => (renderControls(), renderResults()), premiery: renderPremieres, ustawienia: renderSettings };
function setView(v) {
  if (!RENDER[v]) v = 'repertuar';
  S.view = v;
  for (const b of $$('.tab[data-view]')) b.dataset.view === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  for (const el of $$('.view')) el.hidden = el.id !== `view-${v}`;
  RENDER[v]();
  scrollTo(0, 0);
  if (v === 'repertuar') centerSelectedDay($('#days'));
  if (v !== 'ustawienia') store.set('view', v); // strona ma się otwierać na filmach, nie na ustawieniach
}
const rerender = () => RENDER[S.view]();

/** Filtry dotyczą repertuaru, więc z innego widoku najpierw do niego wracamy. */
function openFilters() {
  if (S.view !== 'repertuar') setView('repertuar');
  $('#filters-in').innerHTML = filtersHtml();
  $('#filters').showModal();
  $('#filters-in').scrollTop = 0;
}

function resetFilters(all = false) {
  S.fmt.clear();
  S.lang.clear();
  S.tod.clear();
  S.genres.clear();
  S.kind = 'all';
  S.minRate = 0;
  S.favOnly = false;
  if (all) {
    S.cinemas.clear();
    store.set('cinemas', []);
    S.q = '';
    $('#q').value = '';
  }
}

/* ───────── Zdarzenia ───────── */
function bind() {
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-view],[data-day],[data-cinema],[data-f],[data-open],[data-fav],[data-close],[data-trailer-play],[data-rates],[data-cal],#sync,#cal-open,#cal-close,#layout,#filters-open,#filters-show,#clear-filters,#reset-all,#desc-more,[data-mode],[data-toggle]');
    if (!t) return;
    const d = t.dataset;
    if (d.mode) return setTheme(d.mode);
    if (d.toggle) return toggleSetting(t);
    if (t.id === 'filters-open') return openFilters();
    if (t.id === 'filters-show') return $('#filters').close();
    if (t.id === 'sync') return sync();
    if (t.id === 'cal-open') return openCalendar();
    if (t.id === 'cal-close') return $('#calendar').close();
    if (d.rates) return showRates(+d.rates);
    if (d.cal) {
      Object.assign(CAL, { t: d.cal, c: d.c });
      return renderCalendarPick();
    }
    if (d.close !== undefined) return closeFilm();
    if (d.trailerPlay) return playTrailer(d.trailerPlay);
    if (t.id === 'desc-more') {
      const open = $('#desc').classList.toggle('is-open');
      t.textContent = open ? 'Zwiń' : 'Rozwiń opis kina';
      return;
    }
    if (d.fav) {
      e.stopPropagation();
      S.favs.has(d.fav) ? S.favs.delete(d.fav) : S.favs.add(d.fav);
      store.set('favs', [...S.favs]);
      for (const b of $$(`[data-fav="${CSS.escape(d.fav)}"]`)) {
        b.setAttribute('aria-pressed', S.favs.has(d.fav));
        const label = $('span', b);
        if (label) label.textContent = S.favs.has(d.fav) ? 'Na mojej liście' : 'Chcę zobaczyć';
      }
      if (S.favOnly && S.view === 'repertuar') renderResults();
      return;
    }
    if (d.open) return openFilm(d.open, { trailer: !!d.trailer });
    if (d.view) return setView(d.view);
    if (d.day) {
      if (t.closest('#cal-days')) return pickCalendarDay(d.day);
      if (t.closest('#sched-days')) {
        sheetDay = d.day;
        for (const b of $$('#sched-days .day')) b.setAttribute('aria-selected', b.dataset.day === sheetDay);
        $('#sched-list').innerHTML = scheduleHtml(sheetFilm);
        return;
      }
      S.day = d.day;
      if (S.q) {
        S.q = '';
        $('#q').value = '';
      }
      rerender();
      centerSelectedDay($('#days'));
      return;
    }
    if (d.cinema) {
      S.cinemas = new Set(d.cinema === 'all' ? [] : [d.cinema]);
      store.set('cinemas', [...S.cinemas]);
      return renderResults();
    }
    if (d.f) {
      const k = d.f;
      if (S[k] instanceof Set) S[k].has(d.v) ? S[k].delete(d.v) : S[k].add(d.v);
      else if (k === 'favOnly') S.favOnly = !S.favOnly;
      else S[k] = k === 'minRate' ? +d.v : d.v;
      for (const b of $$(`[data-f="${k}"]`)) b.setAttribute('aria-pressed', isOn(k, b.dataset.v));
      return renderResults();
    }
    if (t.id === 'layout') {
      S.layout = S.layout === 'grid' ? 'list' : 'grid';
      store.set('layout', S.layout);
      return renderResults();
    }
    if (t.id === 'clear-filters' || t.id === 'reset-all') {
      resetFilters(t.id === 'reset-all');
      if (t.id === 'reset-all' && activeDay() !== 'all' && !visible().length) S.day = 'all';
      $('#filters-in').innerHTML = filtersHtml();
      return rerender();
    }
  });

  $('#sort').addEventListener('change', (e) => {
    S.sort = e.target.value;
    store.set('sort', S.sort);
    renderResults();
  });

  let qTimer;
  $('#q').addEventListener('input', (e) => {
    clearTimeout(qTimer);
    qTimer = setTimeout(() => {
      S.q = e.target.value.trim();
      renderResults();
    }, 140);
  });
  document.addEventListener('keydown', (e) => {
    if ((e.key === '/' || (e.key === 'k' && (e.metaKey || e.ctrlKey))) && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) {
      e.preventDefault();
      if (S.view !== 'repertuar') setView('repertuar');
      $('#q').focus();
    } else if (e.key === 'Escape' && document.activeElement === $('#q')) {
      $('#q').value = '';
      $('#q').dispatchEvent(new Event('input'));
      $('#q').blur();
    }
  });

  sheet.addEventListener('cancel', (e) => {
    e.preventDefault();
    closeFilm();
  });
  sheet.addEventListener('click', (e) => e.target === sheet && closeFilm());
  for (const panel of [$('#filters'), $('#calendar')]) panel.addEventListener('click', (e) => e.target === panel && panel.close());
  addEventListener('popstate', syncFromHash);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (nowWarsaw().slice(0, 13) !== NOW.slice(0, 13)) show(DATA); // ukryj seanse, które już się zaczęły
    sync(); // skrót na iPhonie zwykle wraca do otwartej strony, zamiast ładować ją od nowa
  });
}

/* ───────── Dane: wczytanie i odświeżanie na serwerze ───────── */
let SYNC = 'idle'; // idle | syncing | ok | error

async function load() {
  const res = await fetch('data/repertoire.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
function show(data) {
  prepare(data);
  renderFoot();
  rerender();
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(method) {
  const res = await fetch('api/refresh', { method, cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()).state;
}
/** Prosi serwer o świeży repertuar i czeka, aż go pobierze. */
async function serverRefresh() {
  let state = await api('POST');
  for (let misses = 0; state === 'running'; ) {
    await wait(2000);
    try {
      state = await api('GET');
      misses = 0;
    } catch (err) {
      if (++misses > 3) throw err; // pojedyncze zerwanie połączenia nie przerywa czekania
    }
  }
  if (state !== 'ok') throw new Error('serwer nie pobrał repertuaru');
}
/** Świeże dane w tle: poprzedni repertuar cały czas zostaje na ekranie. */
async function sync() {
  if (SYNC === 'syncing') return;
  SYNC = 'syncing';
  renderFoot();
  try {
    await serverRefresh();
    const data = await load();
    SYNC = 'ok';
    if (data.generatedAt !== DATA.generatedAt) return show(data);
  } catch (err) {
    console.warn(`Odświeżanie danych: ${err.message}`);
    SYNC = 'error';
  }
  renderFoot();
}

/* ───────── Start ───────── */
/** Pierwsze uruchomienie na serwerze: nie ma jeszcze żadnych danych, więc czekamy na pobranie. */
async function loadFirst() {
  $('#results').innerHTML = '<div class="boot"><h2>Pobieram repertuar…</h2><p>Seanse Heliosa Gdynia i GCF oraz oceny filmów. To może potrwać kilka minut.</p></div>';
  await serverRefresh();
  return load();
}
async function boot() {
  let data = await load().catch(() => null);
  const first = !data;
  try {
    data ||= await loadFirst();
  } catch {
    $('#results').innerHTML = '<div class="boot"><h2>Brak danych repertuaru</h2><p>Nie udało się pobrać repertuaru. Spróbuj ponownie za chwilę.</p><button class="btn btn--p" id="boot-retry">Spróbuj ponownie</button></div>';
    $('#boot-retry').addEventListener('click', () => location.reload());
    return;
  }
  $('#results').innerHTML = '';
  prepare(data);
  bind();
  $('#controls').hidden = false;
  $('#tabs').hidden = false;
  renderFoot();
  setView(store.get('view', 'repertuar'));
  syncFromHash();
  if (!first) sync();
}
boot();
