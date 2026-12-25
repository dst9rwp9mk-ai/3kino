#!/usr/bin/env node
// Zbiera repertuar Heliosa (Gdańsk Forum, Gdańsk Metropolia, Gdynia) i GCF, dokleja oceny z Filmwebu
// i zapisuje wszystko do public/data/repertoire.json. Uruchamiane raz dziennie (patrz scripts/schedule.mjs).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scrapeHelios } from './lib/helios.mjs';
import { scrapeGcf } from './lib/gcf.mjs';
import { enrichWithFilmweb } from './lib/filmweb.mjs';
import { localizeImages } from './lib/images.mjs';
import { norm, slugify, surnames, uniq, nowWarsaw } from './lib/util.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const OUT = path.join(PUBLIC, 'data/repertoire.json');
const CACHE_DIR = path.join(ROOT, 'data');
const FW_CACHE = path.join(CACHE_DIR, 'filmweb-cache.json');
const HISTORY = path.join(CACHE_DIR, 'history.json');

const log = (...a) => console.log(...a);
const readJson = async (p, fallback) => {
  try {
    return JSON.parse(await fs.readFile(p, 'utf8'));
  } catch {
    return fallback;
  }
};
const writeJson = async (p, data, pretty = false) => {
  await fs.mkdir(path.dirname(p), { recursive: true });
  const tmp = `${p}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, pretty ? 1 : 0));
  await fs.rename(tmp, p); // podmiana atomowa – strona nigdy nie zobaczy połowy pliku
};

const GENRE_ALIASES = { 'sci-fi': 'science fiction', 'animacja': 'animowany', 'familiny': 'familijny', 'dokument': 'dokumentalny', 'film-noir': 'noir', 'muzyczny': 'musical', 'kryminalny': 'kryminał', 'komedia rom.': 'komedia romantyczna', 'biografia': 'biograficzny' };
const normGenres = (list) => uniq((list || []).map((g) => g.trim().toLowerCase()).map((g) => GENRE_ALIASES[g] || g)).filter((g) => g && g !== 'różne');

const DROP_TAGS = new Set(['premiera', 'familijny']);
const STAGE_RE = /balet|opera|koncert|royal ballet|live viewing|helios na scenie|sztuka w centrum|andr[eé] rieu|world tour/i;

const dirsCompatible = (a = [], b = []) => {
  const x = surnames(a);
  const y = surnames(b);
  return !x.length || !y.length || x.some((s) => y.includes(s));
};

function unify(h, g) {
  // 1. Wersje ukraińskie Heliosa to osobne „filmy” – podpinamy ich seanse pod wersję główną.
  const baseFilms = h.films.filter((f) => !f.flags.includes('Wersja językowa UA'));
  for (const ua of h.films.filter((f) => f.flags.includes('Wersja językowa UA'))) {
    const target = baseFilms.find((b) => b.originalTitle && norm(b.originalTitle) === norm(ua.originalTitle));
    if (target) target.screenings.push(...ua.screenings);
    else baseFilms.push(ua);
  }

  const films = [];
  const byKey = new Map();
  const find = (title, directors) => (byKey.get(norm(title)) || []).find((f) => dirsCompatible(f.directors, directors));
  const register = (f) => {
    films.push(f);
    const k = norm(f.title);
    byKey.set(k, [...(byKey.get(k) || []), f]);
    return f;
  };
  const cinemaName = Object.fromEntries([...h.cinemas, ...g.cinemas].map((c) => [c.id, c.name]));

  for (const m of [...baseFilms, ...h.events]) {
    register({
      title: m.title,
      originalTitle: m.originalTitle && norm(m.originalTitle) !== norm(m.title) ? m.originalTitle : null,
      year: m.year || null,
      duration: m.duration || null,
      age: m.age ?? null,
      genres: normGenres(m.genres),
      directors: m.directors || [],
      cast: m.cast || [],
      country: m.country || null,
      description: m.description || null,
      summary: m.summary || null,
      poster: m.poster || null,
      backdrop: m.backdrop || null,
      trailer: m.trailer || null,
      premiereDate: m.premiereDate || null,
      isEvent: !!m.isEvent,
      parts: m.parts || null,
      polish: (m.flags || []).includes('Film polski'),
      links: Object.entries(m.cinemaUrls || {}).map(([c, url]) => ({ label: cinemaName[c], url, c })),
      screenings: [...m.screenings],
    });
  }

  for (const m of g.films) {
    let f = find(m.title, m.directors);
    if (!f) {
      f = register({
        title: m.title, originalTitle: null, year: m.year, duration: m.duration, age: m.age, genres: normGenres(m.genres),
        directors: m.directors, cast: m.cast, country: m.country, description: m.description, summary: null,
        poster: m.posterLarge || m.poster, backdrop: null, trailer: m.trailer, premiereDate: m.premiereDate,
        isEvent: false, parts: null, polish: /^polska$/i.test(m.country || ''), links: [], screenings: [],
      });
    } else {
      f.year ||= m.year;
      f.duration ||= m.duration;
      f.age ??= m.age;
      if (!f.genres.length) f.genres = normGenres(m.genres);
      if (!f.directors.length) f.directors = m.directors;
      if (!f.cast.length) f.cast = m.cast;
      f.country ||= m.country;
      // opisy GCF bywają pełniejsze, ale zaczynają się od opisu cyklu – bierzemy je tylko, gdy nie ma innego
      f.description ||= m.description;
      f.poster ||= m.posterLarge || m.poster;
      f.trailer ||= m.trailer;
      f.premiereDate ||= m.premiereDate;
    }
    if (!f.links.some((l) => l.url === m.url)) f.links.push({ label: 'GCF', url: m.url, c: 'gcf' });
    f.screenings.push(...m.screenings);
  }

  // Zapowiedzi
  const upcoming = [];
  const upKey = new Map();
  for (const m of [...h.upcoming.map((x) => ({ ...x, src: 'helios' })), ...g.upcoming.map((x) => ({ ...x, src: 'gcf' }))]) {
    if (!m.premiereDate) continue;
    const k = norm(m.title);
    let u = upKey.get(k);
    if (!u) {
      u = {
        title: m.title, originalTitle: m.originalTitle && norm(m.originalTitle) !== k ? m.originalTitle : null,
        year: m.year || null, duration: m.duration || null, age: m.age ?? null, genres: normGenres(m.genres),
        directors: m.directors || [], cast: m.cast || [], country: m.country || null,
        description: m.description || m.summary || null, summary: m.summary || null,
        poster: m.posterLarge || m.poster || null, backdrop: m.backdrop || null, trailer: m.trailer || null,
        premiereDate: m.premiereDate, where: [], links: [],
      };
      upKey.set(k, u);
      upcoming.push(u);
    } else {
      u.duration ||= m.duration;
      if (!u.directors.length) u.directors = m.directors || [];
      if (!u.genres.length) u.genres = normGenres(m.genres);
      u.description ||= m.description || m.summary || null;
      u.trailer ||= m.trailer;
      u.poster ||= m.posterLarge || m.poster;
      if (m.premiereDate < u.premiereDate) u.premiereDate = m.premiereDate;
    }
    if (m.src === 'helios') {
      for (const [c, url] of Object.entries(m.cinemaUrls || {})) {
        u.where.push(c);
        u.links.push({ label: cinemaName[c], url, c });
      }
    } else {
      u.where.push('gcf');
      u.links.push({ label: 'GCF', url: m.url, c: 'gcf' });
    }
  }
  for (const u of upcoming) u.where = uniq(u.where);
  return { films, upcoming };
}

function finalizeFilm(f, today, history) {
  const fm = f.fwMeta;
  if (fm) {
    if (fm.plot) f.plot = fm.plot; // krótki, neutralny opis fabuły (opisy kin bywają reklamowe)
    f.originalTitle ||= fm.originalTitle && norm(fm.originalTitle) !== norm(f.title) ? fm.originalTitle : null;
    f.year ||= fm.year;
    f.duration ||= fm.duration;
    if (!f.directors.length) f.directors = fm.directors;
    if (!f.cast.length) f.cast = fm.cast;
    if (!f.genres.length) f.genres = normGenres(fm.genres);
    f.country ||= fm.countries.join(', ') || null;
    f.description ||= fm.plot || null;
    f.summary ||= fm.plot || null;
    f.poster ||= fm.poster;
    f.backdrop ||= fm.backdrop;
  }
  delete f.fwMeta;
  f.cast = (f.cast || []).slice(0, 8);

  if (f.screenings) {
    const seen = new Set();
    f.screenings = f.screenings
      .filter((s) => {
        const k = `${s.c}|${s.t}|${s.url}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .map((s) => {
        const tags = uniq((s.tags || []).filter((t) => !DROP_TAGS.has(t)));
        const o = { c: s.c, t: s.t, fmt: s.fmt || '2D', url: s.url };
        if (s.tech?.length) o.tech = s.tech;
        if (s.lang) o.lang = s.lang;
        if (s.hall) o.hall = s.hall.replace(/^Sala\s+/i, '');
        if (tags.length) o.tags = tags;
        if (s.note) o.note = s.note;
        return o;
      })
      .sort((a, b) => (a.t < b.t ? -1 : a.t > b.t ? 1 : a.c < b.c ? -1 : 1));

    f.tags = uniq(f.screenings.flatMap((s) => s.tags || []).filter((t) => t !== 'przedpremiera'));
    f.kind = f.isEvent || STAGE_RE.test([f.title, ...f.tags, ...f.genres].join(' ')) ? 'wydarzenie' : 'film';
    f.lastShow = f.screenings.at(-1).t.slice(0, 10);
    const firstScheduled = f.screenings[0].t.slice(0, 10);
    const hist = (history[f.id] ||= { firstSeen: today, firstShow: firstScheduled });
    if (firstScheduled < hist.firstShow) hist.firstShow = firstScheduled;
    hist.lastSeen = today;
    // „grane od”: data premiery, jeśli już minęła; inaczej najwcześniejszy seans, jaki kiedykolwiek widzieliśmy
    f.firstShow = f.premiereDate && f.premiereDate <= hist.firstShow ? f.premiereDate : hist.firstShow;
  }
  delete f.isEvent;
  if (!f.parts) delete f.parts;
  return f;
}

async function main() {
  const started = Date.now();
  const now = nowWarsaw();
  const today = now.slice(0, 10);
  log(`▶ Trójkino – zbieranie repertuaru (${now.replace('T', ' ')})`);

  const [h, g] = await Promise.all([scrapeHelios(log), scrapeGcf(log)]);
  if (!h.films.length || !g.films.length) {
    throw new Error(`Źródło zwróciło pusty repertuar (Helios: ${h.films.length}, GCF: ${g.films.length}) – zostawiam poprzednie dane.`);
  }

  const { films, upcoming } = unify(h, g);

  // identyfikatory
  const ids = new Set();
  for (const f of films) {
    let id = slugify(f.title);
    for (let n = 2; ids.has(id); n++) id = `${slugify(f.title)}-${n}`;
    ids.add(id);
    f.id = id;
  }
  const filmByKey = new Map(films.map((f) => [norm(f.title), f]));
  const freshUpcoming = [];
  for (const u of upcoming) {
    if (u.premiereDate <= today) continue;
    const f = filmByKey.get(norm(u.title));
    if (f) {
      u.filmId = f.id;
      f.premiereDate ||= u.premiereDate;
    }
    u.id = `u-${slugify(u.title)}`;
    freshUpcoming.push(u);
  }
  // filmy z pokazami przedpremierowymi też należą do zapowiedzi
  for (const f of films) {
    if (f.premiereDate && f.premiereDate > today && !f.isEvent && !freshUpcoming.some((u) => u.filmId === f.id)) {
      freshUpcoming.push({ id: `u-${f.id}`, filmId: f.id, title: f.title, premiereDate: f.premiereDate, where: uniq(f.screenings.map((s) => s.c)), links: f.links, _ref: f });
    }
  }

  // Filmweb
  const cache = await readJson(FW_CACHE, {});
  const standalone = freshUpcoming.filter((u) => !u.filmId);
  let fwStats = { matched: 0, total: 0 };
  try {
    fwStats = await enrichWithFilmweb([...films.filter((f) => !f.isEvent), ...standalone], cache, today, log);
    await writeJson(FW_CACHE, cache, true);
  } catch (err) {
    console.warn(`  ! Filmweb niedostępny: ${err.message}`);
  }

  const history = await readJson(HISTORY, {});
  for (const f of films) finalizeFilm(f, today, history);
  for (const u of standalone) finalizeFilm(u, today, history);
  for (const k of Object.keys(history)) {
    if ((Date.parse(today) - Date.parse(history[k].lastSeen || today)) / 864e5 > 120) delete history[k];
  }
  await writeJson(HISTORY, history, true);

  await localizeImages([...films, ...standalone], PUBLIC, log);

  const filmById = new Map(films.map((f) => [f.id, f]));
  const thisYear = +today.slice(0, 4);
  const upcomingOut = freshUpcoming
    // transmisje, powtórki klasyki i pokazy specjalne to nie premiery
    .filter((u) => {
      const f = u.filmId && filmById.get(u.filmId);
      return !f || (f.kind === 'film' && f.year && f.year >= thisYear - 1);
    })
    .map((u) => {
      if (!u.filmId) return u;
      const f = filmById.get(u.filmId);
      return { id: u.id, filmId: u.filmId, title: f.title, premiereDate: u.premiereDate, where: uniq([...u.where, ...f.screenings.map((s) => s.c)]), poster: f.poster, genres: f.genres, directors: f.directors, fw: f.fw || null, links: u.links };
    })
    .sort((a, b) => (a.premiereDate < b.premiereDate ? -1 : a.premiereDate > b.premiereDate ? 1 : a.title.localeCompare(b.title, 'pl')));

  const screenings = films.reduce((n, f) => n + f.screenings.length, 0);
  const out = {
    generatedAt: now,
    stats: {
      films: films.length,
      screenings,
      upcoming: upcomingOut.length,
      filmweb: fwStats,
      perCinema: Object.fromEntries([...h.cinemas, ...g.cinemas].map((c) => [c.id, films.reduce((n, f) => n + f.screenings.filter((s) => s.c === c.id).length, 0)])),
    },
    cinemas: [...h.cinemas, ...g.cinemas],
    films: films.sort((a, b) => b.screenings.length - a.screenings.length),
    upcoming: upcomingOut,
  };
  await writeJson(OUT, out);
  log(`✔ Zapisano ${films.length} tytułów, ${screenings} seansów, ${upcomingOut.length} zapowiedzi → ${path.relative(ROOT, OUT)} (${((Date.now() - started) / 1000).toFixed(1)} s)`);
}

main().catch((err) => {
  console.error(`✖ ${err.stack || err.message}`);
  process.exit(1);
});
