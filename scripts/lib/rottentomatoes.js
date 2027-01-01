// Rotten Tomatoes – wyszukiwanie filmu i pobieranie Tomatometer oraz Popcornmeter.
import { getText, pMap, norm, uniq, clean } from './util.js';

const RT = 'https://www.rottentomatoes.com';
const RETRY_MISS_DAYS = 3;
const MAX_FAILURES = 4;
const HTTP = { retries: 1, timeout: 15000 };
const days = (from, to) => (Date.parse(to) - Date.parse(from)) / 864e5;

function attribute(source, name) {
  return new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, 'i').exec(source)?.[1] || '';
}

export function parseSearchResults(html) {
  return [...html.matchAll(/<search-page-media-row\b([^>]*)>([\s\S]*?)<\/search-page-media-row>/gi)]
    .flatMap(([, attrs, body]) => {
      const anchor = /<a\b([^>]*\bdata-qa=["']info-name["'][^>]*)>([\s\S]*?)<\/a>/i.exec(body);
      if (!anchor) return [];
      const href = attribute(anchor[1], 'href');
      let path;
      try {
        const url = new URL(href, RT);
        if (url.hostname !== 'www.rottentomatoes.com') return [];
        path = url.pathname;
      } catch {
        return [];
      }
      const slug = /^\/m\/([a-z0-9_-]+)\/?$/i.exec(path)?.[1];
      const yearText = attribute(attrs, 'release-year');
      const year = /^\d{4}$/.test(yearText) ? Number(yearText) : null;
      const title = clean(anchor[2].replace(/<[^>]*>/g, ''));
      return slug && title ? [{ slug, title, year }] : [];
    });
}

function slotText(html, tag, slot) {
  const match = new RegExp(`<${tag}\\b(?=[^>]*\\bslot=["']${slot}["'])[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i').exec(html);
  return match ? clean(match[1].replace(/<[^>]*>/g, '')) : '';
}

function scoreValue(text) {
  const match = /^(\d{1,3})%$/.exec(text);
  if (!match) return null;
  const score = Number(match[1]);
  return score <= 100 ? score : null;
}

function countValue(text) {
  const match = /([\d,]+)(\+)?/.exec(text);
  const count = match ? Number(match[1].replace(/,/g, '')) : null;
  return {
    count: Number.isSafeInteger(count) ? count : null,
    plus: !!match?.[2],
  };
}

export function parseRatingsPage(html) {
  if (!/\bslot=["'](?:critics|audience)-score["']/.test(html)) return null;
  const critics = countValue(slotText(html, 'rt-link', 'critics-reviews'));
  const audience = countValue(slotText(html, 'rt-link', 'audience-reviews'));
  return {
    tomatometer: scoreValue(slotText(html, 'rt-text', 'critics-score')),
    criticsCount: critics.count,
    popcornmeter: scoreValue(slotText(html, 'rt-text', 'audience-score')),
    audienceCount: audience.count,
    audienceCountPlus: audience.plus,
  };
}

function movieUrl(slug) {
  return `${RT}/m/${slug}`;
}

async function findMatch(item) {
  const meta = item.fwMeta || {};
  const year = Number(meta.year || item.year);
  if (!year) return null;

  const titles = uniq([meta.internationalTitle, item.originalTitle, meta.originalTitle, meta.title, item.title]);
  const wanted = new Set(titles.map(norm));
  let best = null;
  for (const title of titles) {
    const html = await getText(`${RT}/search?search=${encodeURIComponent(title)}`, HTTP);
    if (!/<search-page-manager\b/i.test(html)) throw new Error('brak strony wyników wyszukiwania');
    for (const hit of parseSearchResults(html)) {
      if (!wanted.has(norm(hit.title)) || !hit.year || Math.abs(hit.year - year) > 1) continue;
      const candidate = { slug: hit.slug, year: hit.year, score: hit.year === year ? 100 : 90 };
      if (!best || candidate.score > best.score) best = candidate;
    }
    if (best?.score === 100) break;
  }
  return best;
}

async function fetchRatings(slug) {
  const html = await getText(movieUrl(slug), HTTP);
  const rating = parseRatingsPage(html);
  if (!rating) throw new Error('brak danych scorecard na stronie filmu');
  return rating;
}

/** Dokleja Tomatometer i Popcornmeter; wyszukiwanie i oceny odświeża nie częściej niż raz dziennie. */
export async function enrichWithRottenTomatoes(items, cache, today, log = console.log) {
  cache.match ||= {};
  cache.rating ||= {};
  let matched = 0;
  let failures = 0;

  await pMap(
    items,
    async (item) => {
      const year = item.fwMeta?.year || item.year || '';
      const key = [norm(item.title), year].join('|');
      let match = cache.match[key];
      const retryMiss = match && !match.slug && (!match.at || days(match.at, today) >= RETRY_MISS_DAYS);
      if (!match || retryMiss) {
        if (failures >= MAX_FAILURES) return;
        try {
          const found = await findMatch(item);
          match = cache.match[key] = { slug: found?.slug || null, at: today, title: item.title };
        } catch (error) {
          failures++;
          console.warn(`  ! Rotten Tomatoes wyszukiwanie ${item.title}: ${error.message}`);
          return;
        }
      }
      if (!match?.slug) return;

      let rating = cache.rating[match.slug];
      if (rating?.at !== today && failures < MAX_FAILURES) {
        try {
          rating = cache.rating[match.slug] = { ...(await fetchRatings(match.slug)), at: today };
        } catch (error) {
          failures++;
          console.warn(`  ! Rotten Tomatoes oceny ${item.title}: ${error.message} (zostają poprzednie)`);
          rating = cache.rating[match.slug];
        }
      }
      if (!rating) return;
      const { at, ...scores } = rating;
      item.rt = { url: movieUrl(match.slug), ...scores };
      matched++;
    },
    4,
  );

  log(`  Rotten Tomatoes: dopasowano ${matched} z ${items.length}`);
  return { matched, total: items.length };
}
