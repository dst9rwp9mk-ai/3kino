// Trójkino — logika strony. Bez zależności i bez kroku budowania: czyste moduły ES.

/* ───────── Narzędzia ───────── */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = (s) => String(s ?? '').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const plural = (n, one, few, many) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many);
const nf = new Intl.NumberFormat('pl-PL');
const compact = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1).replace('.', ',')} mln` : n >= 1e4 ? `${Math.round(n / 1e3)} tys.` : n >= 1e3 ? `${(n / 1e3).toFixed(1).replace('.', ',')} tys.` : String(n));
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
const transition = (fn) => (document.startViewTransition && !reduced ? document.startViewTransition(fn) : (fn(), null));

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
const hhmm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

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
};
let DATA = null;
let FILMS = [];
let DAYS = [];
let CIN = {};
const byId = new Map();

const TOD = { rano: [0, 12 * 60], popoludnie: [12 * 60, 17 * 60], wieczor: [17 * 60, 21 * 60], noc: [21 * 60, 24 * 60] };
const TOD_LABEL = { rano: 'Rano · do 12', popoludnie: 'Popołudnie · 12–17', wieczor: 'Wieczór · 17–21', noc: 'Noc · od 21' };
const LANG_LABEL = { napisy: 'Napisy', dubbing: 'Dubbing', PL: 'Film polski', lektor: 'Lektor', UA: 'Wersja ukraińska', oryginał: 'Wersja oryginalna' };
const LANG_SHORT = { napisy: 'NAP', dubbing: 'DUB', PL: 'PL', lektor: 'LEK', UA: 'UA' };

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
function visible(day = activeDay(), ignoreCinema = false) {
  const out = [];
  for (const f of FILMS) {
    if (!filmPass(f)) continue;
    const shows = f.sc.filter((s) => screeningPass(s, day, ignoreCinema));
    if (shows.length) out.push({ f, shows });
  }
  const cmp = {
    pop: (a, b) => b.shows.length - a.shows.length || (b.f.fw?.count || 0) - (a.f.fw?.count || 0),
    rate: (a, b) => (b.f.fw?.rate || 0) - (a.f.fw?.rate || 0) || b.shows.length - a.shows.length,
    next: (a, b) => (a.shows[0].t < b.shows[0].t ? -1 : a.shows[0].t > b.shows[0].t ? 1 : 0),
    new: (a, b) => (b.f.premiereDate || '0').localeCompare(a.f.premiereDate || '0') || b.shows.length - a.shows.length,
    az: (a, b) => a.f.title.localeCompare(b.f.title, 'pl'),
  }[S.sort];
  return out.sort(cmp);
}
const filterCount = () => S.fmt.size + S.lang.size + S.tod.size + S.genres.size + (S.kind !== 'all') + (S.minRate > 0) + S.favOnly;

/* ───────── Klocki HTML ───────── */
const fmtRate = (r) => r.toFixed(1).replace('.', ',');
const level = (r) => (r >= 7.5 ? 4 : r >= 6.5 ? 3 : r >= 5.5 ? 2 : 1);
const STAR = '<svg class="star" viewBox="0 0 24 24"><path d="m12 2.5 2.9 6.2 6.6.9-4.8 4.6 1.2 6.6L12 17.600 6.100 20.800l1.200-6.600L2.500 9.600l6.600-.9z"/></svg>';
const HEART = '<svg viewBox="0 0 24 24"><path d="M12 20.500s-7.500-4.600-7.500-10.200A4.300 4.300 0 0 1 12 7.600a4.300 4.300 0 0 1 7.500 2.700c0 5.600-7.500 10.200-7.500 10.200z"/></svg>';
const PLAY = '<svg viewBox="0 0 24 24"><path d="M7 4.500v15l12-7.500z" fill="currentColor" stroke="none"/></svg>';
const EXT = '<svg viewBox="0 0 24 24"><path d="M14 5h5v5M19 5l-8 8M11 7H6v11h11v-5"/></svg>';

function ring(rate, extra = '') {
  if (!rate) return '';
  return `<span class="ring rate ${extra}" data-l="${level(rate)}" style="--p:${Math.round(rate * 10)}" title="Ocena Filmweb: ${fmtRate(rate)}"><svg viewBox="0 0 36 36"><circle class="tr" cx="18" cy="18" r="15.900"/><circle class="fg" cx="18" cy="18" r="15.900" pathLength="100"/></svg>${fmtRate(rate)}</span>`;
}
const img = (src, alt = '', eager = false) =>
  src ? `<img src="${esc(src)}" alt="${esc(alt)}" ${eager ? '' : 'loading="lazy"'} decoding="async" onload="this.classList.add('is-in')" onerror="this.remove()">` : '';

function statusBadges(f, day) {
  const out = [];
  if (f.premiereDate) {
    const d = diffDays(f.premiereDate, TODAY);
    if (day && day !== 'all' && f.premiereDate === day) out.push('<span class="badge badge--hot">Premiera</span>');
    else if (d < 0) out.push('<span class="badge badge--pre">Przedpremiera</span>');
    else if (d <= 7 && f.kind === 'film' && (f.year || 0) >= +TODAY.slice(0, 4) - 1) out.push('<span class="badge badge--new">Nowość</span>');
  }
  return out.join('');
}

function timeChip(s, { withDay = false } = {}) {
  const sub = [s.fmt !== '2D' ? s.fmt : '', ...(s.tech || []), LANG_SHORT[s.lang] || ''].filter(Boolean).join(' · ');
  const tech = s.tech || [];
  const pre = (s.tags || []).includes('przedpremiera');
  const cls = ['t', sub && !withDay ? 't--x' : '', tech.includes('IMAX') ? 't--imax' : '', tech.includes('Dream') ? 't--dream' : '', pre ? 't--pre' : '', withDay ? 't--d' : ''].filter(Boolean).join(' ');
  const c = CIN[s.c];
  const tip = [c.name, dayShort(s.t.slice(0, 10)), s.t.slice(11), s.fmt, ...tech, LANG_LABEL[s.lang], s.hall && `sala ${s.hall}`, pre && 'przedpremiera', s.note].filter(Boolean).join(' · ');
  const label = withDay ? `<small>${esc(relDay(s.t.slice(0, 10)))} ${parts(s.t.slice(0, 10)).day}.${s.t.slice(5, 7)}</small>${s.t.slice(11)}` : `${s.t.slice(11)}${sub ? `<small>${esc(sub)}</small>` : ''}`;
  return `<a class="${cls}" data-c="${s.c}" href="${esc(s.url)}" target="_blank" rel="noopener" title="${esc(tip)} — kup bilet">${label}</a>`;
}

function showsByCinema(shows) {
  const groups = new Map();
  for (const s of shows) (groups.get(s.c) || groups.set(s.c, []).get(s.c)).push(s);
  return [...groups.entries()].sort((a, b) => CIN[a[0]].order - CIN[b[0]].order);
}

function filmMeta(f) {
  return [f.year, f.duration && `${f.duration} min`, (f.genres || []).slice(0, 2).join(', '), f.age ? `${f.age}+` : null]
    .filter(Boolean)
    .map((x) => `<span>${esc(x)}</span>`)
    .join('');
}

function filmCard({ f, shows }, i, day) {
  let body;
  if (day === 'all') {
    const next = shows.slice(0, 7).map((s) => timeChip(s, { withDay: true })).join('');
    const rest = shows.length - Math.min(7, shows.length);
    body = `<div class="shows"><div class="shows__t">${next}</div>${rest > 0 ? `<button class="link shows__more" data-open="${f.id}">Wszystkie seanse (${shows.length}) →</button>` : ''}</div>`;
  } else {
    body = `<div class="shows">${showsByCinema(shows)
      .map(([c, list]) => `<div class="shows__row"><div class="shows__c" data-c="${c}"><i class="dot"></i>${esc(CIN[c].name.replace('Gdyńskie Centrum Filmowe', 'GCF'))}</div><div class="shows__t">${list.map((s) => timeChip(s)).join('')}</div></div>`)
      .join('')}</div>`;
  }
  const tags = (f.tags || []).slice(0, 3).map((t) => `<span class="badge badge--line">${esc(t)}</span>`).join('');
  return `<article class="film" style="--i:${i}" data-id="${f.id}">
    <button class="film__poster" data-open="${f.id}" aria-label="${esc(f.title)} — szczegóły">${img(f.poster)}<span class="film__flags">${statusBadges(f, day)}</span>${ring(f.fw?.rate, 'ring--bg')}</button>
    <div class="film__body">
      <div class="film__head"><h3 class="film__title" data-open="${f.id}">${esc(f.title)}</h3>${favBtn(f.id)}</div>
      <div class="film__meta">${filmMeta(f)}</div>
      ${tags ? `<div class="film__tags">${tags}</div>` : ''}
      ${body}
    </div>
  </article>`;
}
function filmTile({ f, shows }, i, day) {
  return `<button class="tile" style="--i:${i}" data-open="${f.id}">
    <span class="film__poster">${img(f.poster)}<span class="film__flags">${statusBadges(f, day)}</span>${ring(f.fw?.rate, 'ring--bg')}</span>
    <h3>${esc(f.title)}</h3><p>${shows.length} ${plural(shows.length, 'seans', 'seanse', 'seansów')}${f.duration ? ` · ${f.duration} min` : ''}</p>
  </button>`;
}
const favBtn = (id) => `<button class="fav" data-fav="${id}" aria-pressed="${S.favs.has(id)}" aria-label="Dodaj do ulubionych" title="Chcę zobaczyć">${HEART}</button>`;

/* ───────── Pasek dni ───────── */
function daysHtml(selected, { all = true, source = null } = {}) {
  const counts = {};
  for (const f of source || FILMS) for (const s of f.sc) counts[s.t.slice(0, 10)] = (counts[s.t.slice(0, 10)] || 0) + 1;
  const max = Math.max(1, ...Object.values(counts));
  const list = source ? Object.keys(counts).sort() : Array.from({ length: 14 }, (_, i) => addDays(TODAY, i));
  const later = source ? [] : DAYS.filter((d) => d > list.at(-1));
  const btn = (d, showMonth) => {
    const p = parts(d);
    const n = counts[d] || 0;
    return `<button class="day${p.wd === 0 || p.wd === 6 ? ' day--we' : ''}" role="tab" data-day="${d}" aria-selected="${d === selected}" ${n ? '' : 'disabled'} title="${esc(dayLong(d))} — ${n} ${plural(n, 'seans', 'seanse', 'seansów')}">
      <span class="day__w">${esc(relDay(d))}</span><span class="day__d">${p.day}</span>${showMonth ? `<span class="day__m">${MON[p.m - 1]}</span>` : ''}<span class="day__heat"><i style="--h:${(n / max).toFixed(3)}"></i></span></button>`;
  };
  let prevM = null;
  const html = [];
  if (all) html.push(`<button class="day day--all" role="tab" data-day="all" aria-selected="${selected === 'all'}"><span class="day__d">Wszystkie<br>dni</span></button>`);
  for (const d of list) {
    const m = d.slice(5, 7);
    html.push(btn(d, m !== prevM));
    prevM = m;
  }
  if (later.length) {
    html.push('<span class="days__sep">później</span>');
    for (const d of later) html.push(btn(d, true));
  }
  return html.join('');
}
function centerSelectedDay(root) {
  if (!root) return;
  const el = $('[aria-selected="true"]', root);
  if (el) root.scrollTo({ left: el.offsetLeft - root.clientWidth / 2 + el.offsetWidth / 2, behavior: reduced ? 'auto' : 'smooth' });
}

/* ───────── Widok: repertuar ───────── */
function cinemaChipsHtml(day) {
  const counts = {};
  for (const { shows } of visible(day, true)) for (const s of shows) counts[s.c] = (counts[s.c] || 0) + 1;
  return DATA.cinemas
    .map((c) => `<button class="chip" data-cinema="${c.id}" data-c="${c.id}" aria-pressed="${S.cinemas.has(c.id)}" title="${esc(`${c.name} · ${c.place}, ${c.city}`)}"><i class="dot"></i>${esc(c.name.replace('Gdyńskie Centrum Filmowe', 'GCF Gdynia'))}<small>${counts[c.id] || 0}</small></button>`)
    .join('');
}
function filtersHtml() {
  const group = (title, key, items, wide = false) =>
    `<div class="fgroup${wide ? ' fgroup--wide' : ''}"><h4>${title}</h4><div class="chips">${items.map(([v, label]) => `<button class="chip chip--sm" data-f="${key}" data-v="${esc(v)}" aria-pressed="${S[key] instanceof Set ? S[key].has(v) : S[key] === v}">${esc(label)}</button>`).join('')}</div></div>`;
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
  return `<div class="filters__grid">
    ${group('Format i sala', 'fmt', ['2D', '3D', 'IMAX', 'Dream', 'Atmos'].filter((x) => has.fmt.has(x)).map((x) => [x, x]))}
    ${group('Wersja językowa', 'lang', ['napisy', 'dubbing', 'PL', 'lektor', 'UA'].filter((x) => has.lang.has(x)).map((x) => [x, LANG_LABEL[x]]))}
    ${group('Pora dnia', 'tod', Object.entries(TOD_LABEL))}
    ${group('Rodzaj', 'kind', [['all', 'Wszystko'], ['film', 'Filmy'], ['wydarzenie', 'Opera, balet, koncerty']])}
    <div class="fgroup"><h4>Ocena Filmweb od</h4><div class="range"><input type="range" id="min-rate" min="0" max="8.5" step="0.5" value="${S.minRate}" style="--v:${(S.minRate / 8.5) * 100}%" aria-label="Minimalna ocena Filmweb"><output id="min-rate-out">${S.minRate ? `${fmtRate(S.minRate)}+` : 'dowolna'}</output></div></div>
    <div class="fgroup"><h4>Moja lista</h4><div class="chips"><button class="chip chip--sm" data-f="favOnly" data-v="1" aria-pressed="${S.favOnly}">${HEART} Tylko ulubione (${S.favs.size})</button></div></div>
    ${group('Gatunek', 'genres', genres.map(([g, n]) => [g, `${g} ${n}`]), true)}
    <div class="filters__foot"><button class="link" id="clear-filters">Wyczyść filtry</button></div>
  </div>`;
}

function renderControls() {
  const day = activeDay();
  $('#days').innerHTML = daysHtml(S.day);
  $('#cinema-chips').innerHTML = cinemaChipsHtml(day);
  $('#filters-in').innerHTML = filtersHtml();
  $('#sort').value = S.sort;
  for (const b of $$('#layout button')) b.setAttribute('aria-pressed', b.dataset.layout === S.layout);
  const n = filterCount();
  $('#filters-n').hidden = !n;
  $('#filters-n').textContent = n;
}
function renderResults() {
  const day = activeDay();
  const list = visible(day);
  const total = list.reduce((n, x) => n + x.shows.length, 0);
  const cinemas = new Set(list.flatMap((x) => x.shows.map((s) => s.c))).size;
  const title = S.q ? `Wyniki dla „${esc(S.q)}”` : day === 'all' ? 'Wszystkie dni' : esc(dayLong(day));
  $('#summary').innerHTML = `<h2>${title}</h2><p><b>${list.length}</b> ${plural(list.length, 'tytuł', 'tytuły', 'tytułów')} · <b>${nf.format(total)}</b> ${plural(total, 'seans', 'seanse', 'seansów')} · <b>${cinemas}</b> ${plural(cinemas, 'kino', 'kina', 'kin')}${S.q ? ' · szukam we wszystkich dniach' : ''}</p>`;
  const root = $('#results');
  root.dataset.layout = S.layout;
  root.innerHTML = list.length
    ? list.map((x, i) => (S.layout === 'grid' ? filmTile(x, i, day) : filmCard(x, i, day))).join('')
    : `<div class="empty"><h3>Nic tu nie gra</h3><p>Żaden seans nie pasuje do wybranych filtrów${day !== 'all' ? ' w tym dniu' : ''}.</p><button class="btn btn--g" id="reset-all">Pokaż wszystko</button></div>`;
  $('#cinema-chips').innerHTML = cinemaChipsHtml(day);
  const n = filterCount();
  $('#filters-n').hidden = !n;
  $('#filters-n').textContent = n;
}

/* ───────── Hero ───────── */
const hero = { picks: [], i: 0, timer: 0, ms: 7500, layer: 0 };
function renderHero() {
  const root = $('#hero');
  hero.picks = FILMS.filter((f) => f.kind === 'film' && f.backdrop && f.fw?.rate)
    .map((f) => ({ f, score: Math.sqrt(f.sc.length) * (f.fw.rate / 10) ** 2 * (1 + Math.log10(1 + f.fw.count) / 8) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map((x) => x.f);
  if (!hero.picks.length) {
    root.hidden = true;
    return;
  }
  root.style.setProperty('--hero-ms', `${hero.ms}ms`);
  root.innerHTML = `<div class="hero__bg"><img class="hero__img" alt=""><img class="hero__img" alt=""></div>
    <div class="hero__in"><div class="hero__copy" id="hero-copy"></div>
    <div class="hero__rail">${hero.picks.map((f, i) => `<button class="hero__dot" data-hero="${i}">${esc(f.title)}</button>`).join('')}</div></div>`;
  showHero(0);
}
function showHero(i) {
  const root = $('#hero');
  hero.i = (i + hero.picks.length) % hero.picks.length;
  const f = hero.picks[hero.i];
  const imgs = $$('.hero__img', root);
  hero.layer ^= 1;
  const cur = imgs[hero.layer];
  cur.onload = () => {
    imgs[hero.layer ^ 1].classList.remove('is-on');
    cur.classList.remove('is-on');
    void cur.offsetWidth; // restart powolnego zoomu
    cur.classList.add('is-on');
  };
  cur.src = f.backdrop;
  const nextShow = f.sc[0];
  const cin = new Set(f.sc.map((s) => s.c)).size;
  $('#hero-copy').innerHTML = `
    <div class="hero__eyebrow">${statusBadges(f) || '<span class="badge badge--hot">Na ekranach</span>'}<span>${f.sc.length} ${plural(f.sc.length, 'seans', 'seanse', 'seansów')} w ${cin} ${plural(cin, 'kinie', 'kinach', 'kinach')}</span></div>
    <h1 class="hero__title">${esc(f.title)}</h1>
    <div class="hero__meta"><span class="rate" data-l="${level(f.fw.rate)}">${STAR}${fmtRate(f.fw.rate)} <small>Filmweb · ${compact(f.fw.count)} ocen</small></span>${[f.year, f.duration && `${f.duration} min`, (f.genres || []).slice(0, 2).join(', '), f.directors?.[0] && `reż. ${f.directors[0]}`].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('')}</div>
    <p class="hero__plot">${esc(f.plot || f.summary || '')}</p>
    <div class="hero__cta"><button class="btn btn--p" data-open="${f.id}">Seanse i bilety<span class="num">· najbliższy ${esc(relDay(nextShow.t.slice(0, 10)).toLowerCase())} ${nextShow.t.slice(11)}</span></button>${f.trailer ? `<button class="btn btn--g" data-open="${f.id}" data-trailer="1">${PLAY}Zwiastun</button>` : ''}</div>`;
  $$('.hero__dot', root).forEach((d, k) => d.classList.toggle('is-on', k === hero.i));
  scheduleHero();
}
function scheduleHero() {
  clearTimeout(hero.timer);
  const root = $('#hero');
  const paused = root.matches(':hover, :focus-within') || document.hidden || $('#sheet').open || S.view !== 'repertuar' || scrollY > root.offsetHeight;
  root.classList.toggle('is-paused', paused);
  hero.timer = setTimeout(() => (root.classList.contains('is-paused') ? scheduleHero() : showHero(hero.i + 1)), paused ? 1200 : hero.ms);
}

/* ───────── Widok: oś dnia ───────── */
function renderTimeline() {
  const root = $('#view-os');
  const day = S.day === 'all' ? DAYS[0] : S.day;
  const list = visible(day);
  const HW = innerWidth <= 760 ? 104 : 132;
  let html = `<div class="page-head"><div><h1>Oś dnia</h1><p>Każdy pasek to jeden seans — długość odpowiada czasowi trwania, kolor oznacza kino. Kliknięcie prowadzi do zakupu biletu.</p></div></div>
    <div class="days-wrap"><div class="days" id="days-os" role="tablist">${daysHtml(day, { all: false })}</div></div>
    <div class="tl-tools"><div class="chips">${cinemaChipsHtml(day)}</div></div>`;
  if (!list.length) {
    html += '<div class="empty"><h3>Brak seansów</h3><p>W tym dniu nic nie pasuje do wybranych filtrów.</p></div>';
    root.innerHTML = html;
    return;
  }
  let min = 24 * 60;
  let max = 0;
  for (const { f, shows } of list)
    for (const s of shows) {
      const m = mins(s.t);
      min = Math.min(min, m);
      max = Math.max(max, m + (f.duration || 110));
    }
  const h0 = Math.floor(min / 60);
  const h1 = Math.ceil(max / 60);
  const x = (m) => ((m - h0 * 60) / 60) * HW;
  const rows = list
    .map(({ f, shows }, i) => {
      // tory pakowane osobno dla każdego kina – seanse jednego kina leżą obok siebie
      const laneEnds = [];
      const laneOwner = [];
      const bars = shows
        .slice()
        .sort((a, b) => CIN[a.c].order - CIN[b.c].order || (a.t < b.t ? -1 : 1))
        .map((s) => {
          const start = mins(s.t);
          const end = start + (f.duration || 110);
          let lane = laneEnds.findIndex((e, k) => laneOwner[k] === s.c && e <= start);
          if (lane < 0) {
            lane = laneEnds.push(0) - 1;
            laneOwner[lane] = s.c;
          }
          laneEnds[lane] = end + 4;
          const sub = [s.fmt !== '2D' ? s.fmt : '', ...(s.tech || []), LANG_SHORT[s.lang] || ''].filter(Boolean).join(' ');
          return `<a class="tl__bar${s.t < NOW ? ' is-past' : ''}" data-c="${s.c}" href="${esc(s.url)}" target="_blank" rel="noopener" style="left:${x(start).toFixed(1)}px;width:${Math.max(46, x(end) - x(start) - 3).toFixed(1)}px;top:${7 + lane * 28}px"
            data-tip="${esc(JSON.stringify({ t: f.title, c: CIN[s.c].name, a: s.t.slice(11), b: hhmm(end), x: [s.fmt, ...(s.tech || []), LANG_LABEL[s.lang], s.hall && `sala ${s.hall}`, s.note].filter(Boolean).join(' · '), e: !f.duration }))}">${s.t.slice(11)}${sub ? `<small>${esc(sub)}</small>` : ''}</a>`;
        })
        .join('');
      const lanes = laneEnds;
      return `<div class="tl__row" style="--i:${i}"><button class="tl__label" data-open="${f.id}">${f.poster ? `<img src="${esc(f.poster)}" alt="" loading="lazy">` : ''}<span><b>${esc(f.title)}</b><small>${f.duration ? `${f.duration} min` : 'czas nieznany'}${f.fw?.rate ? ` · ★ ${fmtRate(f.fw.rate)}` : ''}</small></span></button>
        <div class="tl__lane" style="width:${(h1 - h0) * HW}px;height:${14 + lanes.length * 28}px">${bars}</div></div>`;
    })
    .join('');
  const hours = Array.from({ length: h1 - h0 }, (_, i) => `<div class="tl__h">${String((h0 + i) % 24).padStart(2, '0')}:00</div>`).join('');
  const nowLine = day === TODAY && mins(NOW) >= h0 * 60 && mins(NOW) <= h1 * 60 ? `<i class="tl__now" style="left:calc(var(--lw) + ${x(mins(NOW)).toFixed(1)}px)"></i>` : '';
  html += `<div class="tl" id="tl"><div class="tl__grid" style="--hw:${HW}px"><div class="tl__axis"><div class="tl__corner">${esc(dayShort(day))} · ${list.length} ${plural(list.length, 'tytuł', 'tytuły', 'tytułów')}</div>${hours}</div>${rows}${nowLine}</div></div>`;
  root.innerHTML = html;
  centerSelectedDay($('#days-os'));
}

/* ───────── Widok: premiery ───────── */
function renderPremieres() {
  const root = $('#view-premiery');
  const list = DATA.upcoming.filter((u) => u.premiereDate > TODAY);
  const maxWant = Math.max(1, ...list.map((u) => u.fw?.wantToSee || 0));
  const groups = new Map();
  for (const u of list) (groups.get(u.premiereDate) || groups.set(u.premiereDate, []).get(u.premiereDate)).push(u);
  const html = [...groups.entries()]
    .map(([date, items], i) => {
      const p = parts(date);
      const d = diffDays(TODAY, date);
      const cards = items
        .sort((a, b) => (b.fw?.wantToSee || 0) - (a.fw?.wantToSee || 0))
        .map((u) => {
          const f = u.filmId ? byId.get(u.filmId) : null;
          const early = f?.sc?.filter((s) => s.t.slice(0, 10) < u.premiereDate).length || 0;
          const pre = early
            ? `<span class="badge badge--pre">Przedpremiery · ${early} ${plural(early, 'seans', 'seanse', 'seansów')}</span>`
            : f?.sc?.length
              ? `<span class="badge badge--new">Bilety w sprzedaży · ${f.sc.length} ${plural(f.sc.length, 'seans', 'seanse', 'seansów')}</span>`
              : '';
          const want = u.fw?.wantToSee || 0;
          return `<button class="pcard" data-open="${u.filmId || u.id}">
            <span class="film__poster">${img(u.poster)}${ring(u.fw?.rate, 'ring--bg')}</span>
            <span class="pcard__b"><h3>${esc(u.title)}</h3>
              <span class="pcard__meta">${esc([(u.genres || []).slice(0, 2).join(', '), u.directors?.[0] && `reż. ${u.directors[0]}`].filter(Boolean).join(' · '))}</span>
              <span class="pcard__where">${u.where.map((c) => `<span data-c="${c}"><i class="dot"></i>${esc(CIN[c].name.replace('Gdyńskie Centrum Filmowe', 'GCF').replace('Helios ', ''))}</span>`).join('')}</span>
              ${pre}
              ${want ? `<span class="want"><span class="want__l"><span>Chce zobaczyć</span><b>${nf.format(want)}</b></span><span class="want__bar"><i style="--p:${Math.max(0.03, want / maxWant).toFixed(3)}"></i></span></span>` : ''}
            </span></button>`;
        })
        .join('');
      return `<section class="prem__group" style="--i:${i}"><div class="prem__date"><b>${p.day}</b><span>${MON_GEN[p.m - 1]}</span><small>${d === 1 ? 'jutro' : `za ${d} dni`} · ${WD[p.wd]}</small></div><div class="prem__list">${cards}</div></section>`;
    })
    .join('');
  root.innerHTML = `<div class="page-head"><div><h1>Premiery</h1><p>Co wchodzi na ekrany Trójmiasta w najbliższych tygodniach — według zapowiedzi Heliosa i GCF. Pasek pokazuje, ilu użytkowników Filmwebu czeka na film.</p></div></div><div class="prem">${html || '<div class="empty"><h3>Brak zapowiedzi</h3></div>'}</div>`;
}

/* ───────── Widok: kina ───────── */
function renderCinemas() {
  const root = $('#view-kina');
  const cards = DATA.cinemas
    .map((c, i) => {
      const films = FILMS.map((f) => ({ f, n: f.sc.filter((s) => s.c === c.id).length })).filter((x) => x.n).sort((a, b) => b.n - a.n);
      const total = films.reduce((n, x) => n + x.n, 0);
      const today = FILMS.reduce((n, f) => n + f.sc.filter((s) => s.c === c.id && s.t.startsWith(DAYS[0])).length, 0);
      return `<article class="cin" data-c="${c.id}" style="--i:${i}">
        <div><h3>${esc(c.name)}</h3><p class="cin__sub">${esc(c.place)} · ${esc(c.address || c.city)}</p></div>
        <div class="chips">${(c.features || []).map((x) => `<span class="badge badge--line">${esc(x)}</span>`).join('')}${c.screens ? `<span class="badge badge--line">${c.screens} ${plural(c.screens, 'sala', 'sale', 'sal')}</span>` : ''}</div>
        <div class="cin__stats"><div><b>${films.length}</b><span>${plural(films.length, 'tytuł', 'tytuły', 'tytułów')}</span></div><div><b>${nf.format(total)}</b><span>seansów</span></div><div><b>${today}</b><span>${esc(relDay(DAYS[0]).toLowerCase())}</span></div></div>
        <div class="cin__top">${films.slice(0, 5).map(({ f, n }) => `<button data-open="${f.id}"><span>${esc(f.title)}</span><small>${n}×</small></button>`).join('')}</div>
        <div class="cin__foot"><button class="btn btn--p btn--s" data-only="${c.id}">Repertuar tego kina</button>${c.lat ? `<a class="btn btn--g btn--s" href="https://www.google.com/maps/search/?api=1&query=${c.lat},${c.lng}" target="_blank" rel="noopener">Mapa${EXT}</a>` : ''}<a class="btn btn--g btn--s" href="${esc(c.url)}" target="_blank" rel="noopener">Strona${EXT}</a></div>
      </article>`;
    })
    .join('');
  root.innerHTML = `<div class="page-head"><div><h1>Kina</h1><p>Dwa kina, jeden repertuar: Helios Gdynia oraz studyjne kino Gdyńskiego Centrum Filmowego.</p></div></div><div class="cinemas">${cards}</div>`;
}

/* ───────── Stopka ───────── */
function renderFoot() {
  const g = DATA.generatedAt;
  const ageH = (new Date(`${NOW}:00Z`) - new Date(`${g}:00Z`)) / 36e5;
  const st = DATA.stats;
  const syncState = SYNC.state === 'syncing' ? ' · <b>odświeżam…</b>' : SYNC.state === 'error' ? ' · <span class="stale">nie udało się odświeżyć — zostają poprzednie dane</span>' : '';
  $('#foot').innerHTML = `<div class="foot__in">
    <span>Dane z <b>${esc(dayShort(g.slice(0, 10)))}, ${g.slice(11)}</b> · ${NATIVE ? 'odświeżane przy starcie i co 12 h' : 'odświeżane raz dziennie'}${syncState}${ageH > 36 ? ` · <span class="stale">dane mogą być nieaktualne (ostatnie odświeżenie ${Math.round(ageH / 24)} dni temu)</span>` : ''}</span>
    <span><b>${st.films}</b> tytułów · <b>${nf.format(st.screenings)}</b> seansów · oceny Filmweb dla <b>${st.filmweb.matched}</b> pozycji</span>
    <span>Źródła: <a href="https://helios.pl" target="_blank" rel="noopener">helios.pl</a>, <a href="https://gcf.org.pl/kino-studyjne/" target="_blank" rel="noopener">gcf.org.pl</a>, <a href="https://www.filmweb.pl" target="_blank" rel="noopener">filmweb.pl</a>. Godziny mogą się zmienić — przed wyjściem sprawdź stronę kina.</span></div>`;
}

/* ───────── Karta filmu ───────── */
const sheet = $('#sheet');
let sheetDay = null;
function avgColor(image) {
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 12;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, 12, 12);
    const d = ctx.getImageData(0, 0, 12, 12).data;
    let r = 0, g = 0, b = 0, w = 0;
    for (let i = 0; i < d.length; i += 4) {
      const mx = Math.max(d[i], d[i + 1], d[i + 2]);
      const mn = Math.min(d[i], d[i + 1], d[i + 2]);
      const k = 0.15 + (mx - mn) / 255; // mocniej liczą się nasycone piksele
      r += d[i] * k; g += d[i + 1] * k; b += d[i + 2] * k; w += k;
    }
    const boost = (v) => Math.round(Math.min(255, (v / w) * 1.25 + 18));
    return `${boost(r)} ${boost(g)} ${boost(b)}`;
  } catch {
    return null;
  }
}

function scoresHtml(f) {
  const fw = f.fw;
  if (!fw) return f.kind === 'wydarzenie' ? '' : '<div class="nofw">Nie znaleziono tego tytułu w Filmwebie — brak ocen.</div>';
  const l = fw.rate ? level(fw.rate) : 0;
  const votes = fw.votes;
  const maxV = votes ? Math.max(...votes) : 0;
  const hist = votes
    ? `<div class="hist rate" data-l="${l}" aria-label="Rozkład ocen">${votes.map((v, i) => `<div class="hist__c${v === maxV ? ' is-max' : ''}" title="${i + 1}/10 — ${nf.format(v)} ${plural(v, 'głos', 'głosy', 'głosów')}"><i style="--h:${(v / maxV).toFixed(3)};--n:${i}"></i>${i + 1}</div>`).join('')}</div>`
    : '';
  return `<div class="scores">
    <div class="scores__main">${fw.rate ? ring(fw.rate) : '<span class="ring" style="--s:78px">—</span>'}<div><div class="scores__l">Filmweb</div><div class="scores__v">${fw.rate ? `${fmtRate(fw.rate)} / 10` : 'Brak ocen'}</div><div class="scores__s">${fw.count ? `${nf.format(fw.count)} ${plural(fw.count, 'ocena', 'oceny', 'ocen')}` : 'film jeszcze nieoceniany'}</div></div></div>
    <div class="scores__grid">
      <div><div class="scores__l">Krytycy</div><div class="scores__v rate" data-l="${fw.criticsRate ? level(fw.criticsRate) : 0}">${fw.criticsRate ? fmtRate(fw.criticsRate) : '—'}</div><div class="scores__s">${fw.criticsCount ? `${fw.criticsCount} ${plural(fw.criticsCount, 'recenzja', 'recenzje', 'recenzji')}` : 'brak ocen krytyków'}</div></div>
      <div><div class="scores__l">Chce zobaczyć</div><div class="scores__v">${fw.wantToSee ? nf.format(fw.wantToSee) : '—'}</div><div class="scores__s">użytkowników Filmwebu</div></div>
      <div><a class="btn btn--g btn--s" href="${esc(fw.url)}" target="_blank" rel="noopener">Filmweb${EXT}</a></div>
    </div>${hist}</div>`;
}

function scheduleHtml(f) {
  const groups = showsByCinema(f.sc.filter((s) => s.t.startsWith(sheetDay)));
  const notes = [...new Set(f.sc.filter((s) => s.t.startsWith(sheetDay) && s.note).map((s) => s.note))];
  return `${groups
    .map(([c, list], i) => `<div class="sched__c" data-c="${c}" style="--i:${i}"><header>${esc(CIN[c].name)}<small>${esc(CIN[c].place)}, ${esc(CIN[c].city)}</small></header><div class="shows__t">${list.map((s) => timeChip(s)).join('')}</div></div>`)
    .join('')}${notes.length ? `<p class="sched__note">W tym dniu także w ramach: ${notes.map(esc).join(', ')}.</p>` : ''}`;
}

function sheetHtml(f) {
  const hasShows = !!f.sc?.length;
  const cinemas = hasShows ? new Set(f.sc.map((s) => s.c)).size : 0;
  const weeks = f.firstShow && f.firstShow <= TODAY ? Math.floor(diffDays(f.firstShow, TODAY) / 7) + 1 : 0;
  const facts = [f.duration && `${f.duration} min`, ...(f.genres || []).slice(0, 4), f.age ? `od ${f.age} lat` : null, f.country].filter(Boolean);
  const langs = hasShows ? [...new Set(f.sc.map((s) => s.lang).filter(Boolean))].map((l) => LANG_LABEL[l]) : [];
  const techs = hasShows ? [...new Set(f.sc.flatMap((s) => [s.fmt === '3D' ? '3D' : null, ...(s.tech || [])]).filter(Boolean))] : [];
  const desc = f.description && f.description !== f.plot ? f.description : '';
  const run = [];
  if (f.premiereDate) run.push(['Premiera', dayShort(f.premiereDate), f.premiereDate > TODAY ? `za ${diffDays(TODAY, f.premiereDate)} ${plural(diffDays(TODAY, f.premiereDate), 'dzień', 'dni', 'dni')}` : WD_LONG[parts(f.premiereDate).wd].toLowerCase()]);
  if (hasShows) {
    if (f.firstShow && f.firstShow <= TODAY) run.push(['Na ekranach od', dayShort(f.firstShow), `${weeks}. tydzień wyświetlania`]);
    else run.push(['Pierwszy seans', dayShort(f.sc[0].t.slice(0, 10)), relDay(f.sc[0].t.slice(0, 10)).toLowerCase()]);
    run.push(['Seanse zaplanowane do', dayShort(f.lastShow), 'dalszy plan kina ogłaszają co tydzień']);
    run.push(['W planie', `${f.sc.length} ${plural(f.sc.length, 'seans', 'seanse', 'seansów')}`, `${cinemas} ${plural(cinemas, 'kino', 'kina', 'kin')}`]);
  }
  const days = hasShows ? daysHtml(sheetDay, { all: false, source: [f] }) : '';
  return `<button class="sheet__close" data-close aria-label="Zamknij">✕</button>
  <div class="sheet__scroll">
    <div class="sheet__hero" id="sheet-hero">${img(f.backdrop, '', true)}</div>
    <div class="sheet__main">
      <aside class="sheet__poster"><div class="film__poster">${f.poster ? `<img id="sheet-poster" src="${esc(f.poster)}" alt="Plakat: ${esc(f.title)}">` : ''}</div>
        <div class="sheet__side">${f.trailer ? `<button class="btn btn--p" data-trailer-play="${esc(f.trailer)}">${PLAY}Zwiastun</button>` : ''}${byId.get(f.id)?.sc ? `<button class="btn btn--g fav-wide" data-fav="${f.id}" aria-pressed="${S.favs.has(f.id)}">${HEART}<span>${S.favs.has(f.id) ? 'Na mojej liście' : 'Chcę zobaczyć'}</span></button>` : ''}</div></aside>
      <div class="sheet__body">
        <div class="sheet__badges">${statusBadges(f)}${(f.tags || []).map((t) => `<span class="badge badge--line">${esc(t)}</span>`).join('')}${techs.map((t) => `<span class="badge">${esc(t)}</span>`).join('')}</div>
        <h2 class="sheet__title">${esc(f.title)}</h2>
        ${f.originalTitle || f.year ? `<p class="sheet__orig">${esc([f.originalTitle, f.year].filter(Boolean).join(' · '))}</p>` : ''}
        <div class="sheet__facts">${facts.map((x) => `<span class="fact">${esc(x)}</span>`).join('')}</div>
        ${scoresHtml(f)}
        ${f.plot || desc ? `<section class="sec">${f.plot ? `<p class="plot">${esc(f.plot)}</p>` : ''}${desc ? `<p class="desc" id="desc">${esc(desc)}</p><button class="link" id="desc-more">Rozwiń opis kina</button>` : ''}</section>` : ''}
        ${f.parts ? `<section class="sec"><h2>W programie</h2><div class="links">${f.parts.map((p) => `<span class="fact">${esc(p)}</span>`).join('')}</div></section>` : ''}
        <dl class="people">${f.directors?.length ? `<dt>Reżyseria</dt><dd>${esc(f.directors.join(', '))}</dd>` : ''}${f.cast?.length ? `<dt>Obsada</dt><dd>${esc(f.cast.join(', '))}</dd>` : ''}${langs.length ? `<dt>Wersje</dt><dd>${esc(langs.join(', '))}</dd>` : ''}</dl>
        ${run.length ? `<section class="sec"><h2>W kinach</h2><div class="run">${run.map(([a, b, c]) => `<div><span>${a}</span><b>${esc(b)}</b><small>${esc(c)}</small></div>`).join('')}</div></section>` : ''}
        ${hasShows ? `<section class="sec"><h2>Seanse <small>kliknij godzinę, żeby kupić bilet</small></h2><div class="sched__days" id="sched-days" role="tablist">${days}</div><div class="sched__list" id="sched-list">${scheduleHtml(f)}</div></section>` : '<section class="sec"><div class="nofw">Seanse nie są jeszcze w sprzedaży — repertuar pojawi się bliżej premiery.</div></section>'}
        <section class="sec"><h2>Więcej</h2><div class="links">${(f.links || []).map((l) => `<a class="btn btn--g btn--s" data-c="${l.c}" href="${esc(l.url)}" target="_blank" rel="noopener"><i class="dot"></i>${esc(l.label)}${EXT}</a>`).join('')}${f.fw ? `<a class="btn btn--g btn--s" href="${esc(f.fw.url)}" target="_blank" rel="noopener">Filmweb${EXT}</a>` : ''}</div></section>
      </div>
    </div>
  </div>`;
}

function showFilm(id, { trailer = false } = {}) {
  const f = byId.get(id);
  if (!f) return false;
  const days = f.sc?.length ? [...new Set(f.sc.map((s) => s.t.slice(0, 10)))] : [];
  sheetDay = days.includes(S.day) ? S.day : days[0] || null;
  sheet.dataset.id = id;
  sheet.classList.remove('is-closing');
  sheet.style.removeProperty('--amb');
  sheet.innerHTML = sheetHtml(f);
  const poster = $('#sheet-poster');
  if (poster) {
    const paint = () => {
      const c = avgColor(poster);
      if (c) sheet.style.setProperty('--amb', c);
    };
    poster.complete && poster.naturalWidth ? paint() : poster.addEventListener('load', paint, { once: true });
  }
  if (!sheet.open) sheet.showModal();
  $('.sheet__scroll', sheet).scrollTop = 0;
  if ($('#sched-days')) centerSelectedDay($('#sched-days'));
  if (trailer && f.trailer) playTrailer(f.trailer);
  document.title = `${f.title} — Trójkino`;
  return true;
}
function hideFilm() {
  if (!sheet.open || sheet.classList.contains('is-closing')) return;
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

/* ───────── Widoki i nawigacja ───────── */
const RENDER = { repertuar: () => (renderControls(), renderResults()), os: renderTimeline, premiery: renderPremieres, kina: renderCinemas };
function moveInk() {
  const cur = $('.nav__b[aria-current="page"]');
  const ink = $('.nav__ink');
  if (!cur) return;
  ink.style.width = `${cur.offsetWidth}px`;
  ink.style.transform = `translateX(${cur.offsetLeft}px)`;
}
function setView(v, { scroll = true } = {}) {
  if (!RENDER[v]) v = 'repertuar';
  const apply = () => {
    S.view = v;
    for (const b of $$('.nav__b')) b.toggleAttribute('aria-current', false), b.dataset.view === v && b.setAttribute('aria-current', 'page');
    for (const s of $$('.view')) s.hidden = s.id !== `view-${v}`;
    $('#hero').hidden = v !== 'repertuar' || !hero.picks.length;
    RENDER[v]();
    moveInk();
    if (scroll) scrollTo({ top: 0, behavior: 'auto' });
    if (v === 'repertuar') centerSelectedDay($('#days'));
  };
  S.view === v ? apply() : transition(apply);
  store.set('view', v);
}
const rerender = () => RENDER[S.view]();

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
    const t = e.target.closest('[data-view],[data-day],[data-cinema],[data-f],[data-open],[data-fav],[data-hero],[data-layout],[data-only],[data-close],[data-trailer-play],#filters-toggle,#clear-filters,#reset-all,#desc-more,#theme');
    if (!t) return;
    const d = t.dataset;
    if (t.id === 'theme') return toggleTheme(e);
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
    if (d.view) {
      e.preventDefault();
      return setView(d.view);
    }
    if (d.hero) return showHero(+d.hero);
    if (d.day) {
      if (t.closest('#sched-days')) {
        sheetDay = d.day;
        for (const b of $$('#sched-days .day')) b.setAttribute('aria-selected', b.dataset.day === sheetDay);
        $('#sched-list').innerHTML = scheduleHtml(byId.get(sheet.dataset.id));
        return;
      }
      S.day = d.day;
      if (S.q) {
        S.q = '';
        $('#q').value = '';
      }
      rerender(); // przycisk `t` właśnie zniknął z DOM – centrujemy świeżo wyrenderowany pasek
      centerSelectedDay($(S.view === 'os' ? '#days-os' : '#days'));
      return;
    }
    if (d.cinema) {
      S.cinemas.has(d.cinema) ? S.cinemas.delete(d.cinema) : S.cinemas.add(d.cinema);
      if (S.cinemas.size === DATA.cinemas.length) S.cinemas.clear();
      store.set('cinemas', [...S.cinemas]);
      return S.view === 'repertuar' ? renderResults() : rerender();
    }
    if (d.only) {
      S.cinemas = new Set([d.only]);
      store.set('cinemas', [d.only]);
      return setView('repertuar');
    }
    if (d.f) {
      const k = d.f;
      if (S[k] instanceof Set) S[k].has(d.v) ? S[k].delete(d.v) : S[k].add(d.v);
      else if (k === 'favOnly') S.favOnly = !S.favOnly;
      else S[k] = d.v;
      $('#filters-in').innerHTML = filtersHtml();
      return renderResults();
    }
    if (d.layout) {
      S.layout = d.layout;
      store.set('layout', S.layout);
      for (const b of $$('#layout button')) b.setAttribute('aria-pressed', b.dataset.layout === S.layout);
      return transition(renderResults);
    }
    if (t.id === 'filters-toggle') {
      const open = $('#filters').classList.toggle('is-open');
      t.setAttribute('aria-expanded', open);
      return;
    }
    if (t.id === 'clear-filters' || t.id === 'reset-all') {
      resetFilters(t.id === 'reset-all');
      if (t.id === 'reset-all' && activeDay() !== 'all' && !visible().length) S.day = 'all';
      return rerender();
    }
  });

  document.addEventListener('input', (e) => {
    if (e.target.id === 'min-rate') {
      S.minRate = +e.target.value;
      e.target.style.setProperty('--v', `${(S.minRate / 8.5) * 100}%`);
      $('#min-rate-out').textContent = S.minRate ? `${fmtRate(S.minRate)}+` : 'dowolna';
      renderResults();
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
      if (S.view !== 'repertuar') setView('repertuar', { scroll: false });
      else renderResults();
      if (S.q && scrollY < $('#controls').offsetTop - 80) $('#controls').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 140);
  });
  document.addEventListener('keydown', (e) => {
    if ((e.key === '/' || (e.key === 'k' && (e.metaKey || e.ctrlKey))) && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) {
      e.preventDefault();
      $('#q').focus();
    } else if (e.key === 'Escape' && document.activeElement === $('#q')) {
      $('#q').value = '';
      $('#q').dispatchEvent(new Event('input'));
      $('#q').blur();
    } else if (e.key === 'Enter' && e.target.matches?.('.film__title')) e.target.click();
  });

  sheet.addEventListener('cancel', (e) => {
    e.preventDefault();
    closeFilm();
  });
  sheet.addEventListener('click', (e) => e.target === sheet && closeFilm());
  addEventListener('popstate', syncFromHash);

  // poświata podążająca za kursorem na kartach
  let raf = 0;
  $('#results').addEventListener('pointermove', (e) => {
    if (raf || e.pointerType === 'touch') return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const card = e.target.closest('.film');
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - r.left}px`);
      card.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  });

  // podpowiedź na osi dnia
  const tip = $('#tip');
  document.addEventListener('pointerover', (e) => {
    const bar = e.target.closest?.('.tl__bar');
    if (!bar) return (tip.hidden = true);
    const d = JSON.parse(bar.dataset.tip);
    const r = bar.getBoundingClientRect();
    tip.innerHTML = `<b>${esc(d.t)}</b>${esc(d.c)} · ${d.a}–${d.b}${d.e ? ' (szac.)' : ''}<br>${esc(d.x)}`;
    tip.hidden = false;
    tip.style.left = `${Math.min(innerWidth - 150, Math.max(150, r.left + r.width / 2))}px`;
    tip.style.top = `${r.top}px`;
  });
  addEventListener('scroll', () => (tip.hidden = true), { passive: true, capture: true });

  let rz;
  addEventListener('resize', () => {
    clearTimeout(rz);
    rz = setTimeout(() => {
      moveInk();
      if (S.view === 'os') renderTimeline();
    }, 150);
  });
  document.fonts?.ready.then(moveInk);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && nowWarsaw().slice(0, 13) !== NOW.slice(0, 13)) refresh(); // po powrocie do karty odśwież „teraz”
  });
}

function toggleTheme(e) {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  const r = e.target.closest('#theme').getBoundingClientRect();
  const root = document.documentElement;
  root.style.setProperty('--vx', `${r.left + r.width / 2}px`);
  root.style.setProperty('--vy', `${r.top + r.height / 2}px`);
  root.classList.add('vt-theme');
  const apply = () => {
    root.dataset.theme = next;
    try {
      localStorage.setItem('trojkino:theme', next);
    } catch {}
  };
  const vt = transition(apply);
  vt ? vt.finished.finally(() => root.classList.remove('vt-theme')) : root.classList.remove('vt-theme');
}

/* ───────── Start ───────── */
const NATIVE = !!window.Capacitor?.isNativePlatform?.();
let SYNC = { state: 'idle' }; // stan odświeżania danych w aplikacji iOS

async function load() {
  if (NATIVE) {
    // w aplikacji iOS repertuar leży w pamięci urządzenia (odświeżany przy starcie i co 12 h)
    const local = (await import('./refresh.js')).cached();
    if (local) return local;
  }
  try {
    const res = await fetch('data/repertoire.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  } catch (err) {
    if (!NATIVE) throw err;
    return null; // brak wbudowanych danych — aplikacja pobierze repertuar z sieci
  }
}
async function refresh() {
  try {
    prepare(await load());
    renderHero();
    renderFoot();
    rerender();
  } catch {}
}
/** Ekran startowy bez danych: strona odsyła do `npm run scrape`, aplikacja proponuje ponowienie. */
function bootError(err) {
  $('#hero').hidden = true;
  $('#view-repertuar').innerHTML = NATIVE
    ? `<div class="boot"><h2>Brak danych repertuaru</h2><p>Nie udało się pobrać repertuaru.<br>Sprawdź połączenie z internetem i spróbuj ponownie.</p><button class="btn btn--p" id="boot-retry">Spróbuj ponownie</button></div>`
    : `<div class="boot"><h2>Brak danych repertuaru</h2><p>Nie udało się wczytać pliku <b>data/repertoire.json</b> (${esc(err.message)}).<br>Uruchom zbieranie danych i odśwież stronę:</p><code>npm run scrape</code></div>`;
  $('#boot-retry')?.addEventListener('click', () => location.reload());
}

/** Pierwsze uruchomienie aplikacji: pobiera repertuar z sieci i pokazuje postęp. */
async function fetchFirst() {
  const { refresh: fetchAll } = await import('./refresh.js');
  $('#hero').hidden = true;
  $('#summary').textContent = '';
  $('#results').innerHTML = '<div class="boot"><h2>Pobieram repertuar…</h2><p id="boot-step">Seanse Heliosa Gdynia i GCF oraz oceny Filmwebu. To może potrwać do minuty.</p></div>';
  try {
    const data = await fetchAll((step) => {
      const el = $('#boot-step');
      if (el && step) el.textContent = step.trim();
    });
    $('#results').innerHTML = '';
    $('#hero').hidden = false;
    return data;
  } catch (err) {
    bootError(err);
    return null;
  }
}

async function boot() {
  $('#hero').innerHTML = '<div class="shimmer"></div>';
  let data = null;
  let fetched = false;
  try {
    data = await load();
  } catch (err) {
    bootError(err);
    return;
  }
  if (!data) {
    data = await fetchFirst();
    if (!data) return;
    fetched = true;
  }
  prepare(data);
  bind();
  renderHero();
  renderFoot();
  setView(store.get('view', 'repertuar'), { scroll: false });
  syncFromHash();
  addEventListener('scroll', () => S.view === 'repertuar' && $('#hero').classList.contains('is-paused') === false && scrollY > $('#hero').offsetHeight && scheduleHero(), { passive: true });
  if (NATIVE) startInAppRefresh(fetched);
}

/** Aplikacja iOS: świeże dane przy każdym uruchomieniu i co 12 h, w tle — stary repertuar zostaje na ekranie. */
async function startInAppRefresh(skipInitial = false) {
  try {
    const { startRefresh } = await import('./refresh.js');
    startRefresh({
      skipInitial,
      onData: (data) => {
        prepare(data);
        renderHero();
        renderFoot();
        rerender();
      },
      onStatus: (state) => {
        SYNC = state;
        renderFoot();
      },
    });
  } catch (err) {
    console.warn(`Odświeżanie w aplikacji: ${err.message}`);
  }
}
boot();
