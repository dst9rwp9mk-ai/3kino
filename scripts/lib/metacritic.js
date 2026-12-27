// Metacritic – dopasowanie filmu po tytule i roku, potem Metascore i ocena użytkowników
// (publiczne API używane przez metacritic.com).
import { getJson, pMap, norm, uniq } from './util.js';

const MC = 'https://backend.metacritic.com';
const RETRY_MISS_DAYS = 3;
const MAX_DURATION_DIFF = 20;
const MAX_FAILURES = 4; // po tylu błędach uznajemy serwis za niedostępny, żeby nie wstrzymywał repertuaru
const HTTP = { allow404: true, retries: 1, timeout: 10000 };

const days = (from, to) => (Date.parse(to) - Date.parse(from)) / 864e5;

/** Strona filmu: czas trwania i obie oceny za jednym zapytaniem. */
async function moviePage(slug) {
  const page = await getJson(`${MC}/composer/metacritic/pages/movies/${slug}/web`, { ...HTTP });
  const part = (name) => page?.components?.find((c) => c.meta?.componentName === name)?.data?.item;
  const critics = part('critic-score-summary');
  const users = part('user-score-summary');
  return {
    duration: part('product')?.duration || null,
    rating: {
      score: critics?.score || null,
      count: critics?.reviewCount || 0,
      split: critics?.score ? [critics.positiveCount || 0, critics.neutralCount || 0, critics.negativeCount || 0] : null,
      user: users?.score || null,
      userCount: users?.reviewCount || 0,
    },
  };
}

/** Wymaga zgodnego tytułu i roku (±1); przy kilku takich filmach rozstrzyga czas trwania. */
async function findMatch(item) {
  const meta = item.fwMeta || {};
  const year = meta.year || item.year;
  const duration = item.duration || meta.duration;
  if (!year) return null;
  const titles = uniq([meta.internationalTitle, item.originalTitle, meta.originalTitle, item.title]);
  const wanted = new Set(titles.map(norm));
  for (const title of titles) {
    const res = await getJson(`${MC}/finder/metacritic/search/${encodeURIComponent(title)}/web?limit=10&mcoTypeId=2`, { ...HTTP });
    const hits = (res?.data?.items || []).filter((x) => x.type === 'movie' && wanted.has(norm(x.title)) && Math.abs(x.premiereYear - year) <= 1);
    if (!hits.length) continue;
    const pages = await Promise.all(hits.map(async (x) => ({ slug: x.slug, ...(await moviePage(x.slug)) })));
    const diff = (p) => (duration && p.duration ? Math.abs(p.duration - duration) : null);
    const fits = pages.filter((p) => diff(p) === null || diff(p) <= MAX_DURATION_DIFF).sort((a, b) => (diff(a) ?? 99) - (diff(b) ?? 99));
    if (fits.length === 1 || (fits.length > 1 && diff(fits[0]) !== null && diff(fits[0]) !== diff(fits[1]))) return fits[0];
  }
  return null;
}

/** Dokleja `mc` (Metascore 0–100, ocena użytkowników 0–10). Oceny są pobierane najwyżej raz dziennie. */
export async function enrichWithMetacritic(items, cache, today, log = console.log) {
  let matched = 0;
  let failures = 0;
  await pMap(
    items,
    async (item) => {
      const key = [norm(item.title), item.year || ''].join('|');
      let m = cache[key];
      const search = !m || (!m.slug && days(m.at, today) >= RETRY_MISS_DAYS);
      if ((search || (m.slug && m.at !== today)) && failures < MAX_FAILURES) {
        try {
          const found = search ? await findMatch(item) : { slug: m.slug, ...(await moviePage(m.slug)) };
          m = cache[key] = { slug: found?.slug || null, at: today, rating: found?.rating };
        } catch (err) {
          failures++;
          console.warn(`  ! Metacritic ${item.title}: ${err.message}`);
        }
      }
      if (!m?.slug) return;
      matched++;
      item.mc = { url: `https://www.metacritic.com/movie/${m.slug}/`, ...m.rating };
    },
    4,
  );
  log(`  Metacritic: dopasowano ${matched} z ${items.length}`);
  return { matched, total: items.length };
}
