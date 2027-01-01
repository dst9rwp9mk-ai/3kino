import assert from 'node:assert/strict';
import test from 'node:test';
import { buildRepertoire } from './build.js';

test('carries cached Rotten Tomatoes scores into the repertoire', async () => {
  const today = '2027-01-01';
  const film = {
    title: 'Club kid',
    year: 2026,
    duration: 122,
    directors: ['Jordan Firstman'],
    flags: [],
    screenings: [{ c: 'gcf', t: `${today}T16:15`, url: 'https://example.org/show' }],
  };
  const emptyCinemaData = { films: [], upcoming: [], cinemas: [] };
  const result = await buildRepertoire({
    helios: { ...emptyCinemaData, films: [film], events: [] },
    gcf: emptyCinemaData,
    filmwebCache: { match: { 'club kid|2026|firstman': { id: null, at: today } } },
    metacriticCache: { 'club kid|2026': { slug: null, at: today } },
    rottenTomatoesCache: {
      match: { 'club kid|2026': { slug: 'club_kid', at: today } },
      rating: {
        club_kid: {
          tomatometer: 98,
          criticsCount: 191,
          popcornmeter: 96,
          audienceCount: 500,
          audienceCountPlus: true,
          at: today,
        },
      },
    },
    today,
    log: () => {},
  });

  assert.equal(result.out.films[0].rt.url, 'https://www.rottentomatoes.com/m/club_kid');
  assert.equal(result.out.films[0].rt.tomatometer, 98);
  assert.equal(result.out.films[0].rt.popcornmeter, 96);
  assert.deepEqual(result.out.stats.rottenTomatoes, { matched: 1, total: 1 });
});
