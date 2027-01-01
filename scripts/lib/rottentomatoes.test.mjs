import assert from 'node:assert/strict';
import test from 'node:test';
import { parseRatingsPage, parseSearchResults } from './rottentomatoes.js';

test('parses critic and audience scores with review counts', () => {
  const page = `
    <rt-text slot="critics-score">98%</rt-text>
    <rt-link slot="critics-reviews">191 Reviews</rt-link>
    <rt-text slot="audience-score">96%</rt-text>
    <rt-link slot="audience-reviews">500+ Verified Ratings</rt-link>`;

  assert.deepEqual(parseRatingsPage(page), {
    tomatometer: 98,
    criticsCount: 191,
    popcornmeter: 96,
    audienceCount: 500,
    audienceCountPlus: true,
  });
});

test('parses movie search results and excludes TV entries', () => {
  const html = `
    <search-page-media-row release-year="2026">
      <a data-qa="info-name" href="https://www.rottentomatoes.com/m/club_kid">Club Kid</a>
    </search-page-media-row>
    <search-page-media-row release-year="2026">
      <a data-qa="info-name" href="/tv/club_kid">Club Kid</a>
    </search-page-media-row>`;

  assert.deepEqual(parseSearchResults(html), [{ slug: 'club_kid', title: 'Club Kid', year: 2026 }]);
});

test('reports missing scorecard markup', () => {
  assert.equal(parseRatingsPage('<html></html>'), null);
});
