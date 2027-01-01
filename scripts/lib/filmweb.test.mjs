import assert from 'node:assert/strict';
import test from 'node:test';
import { parseFilmReleaseDates } from './filmweb.js';

test('uses Poland public release date and keeps world premiere separate', () => {
  const page = `window.IRI.setSource('filmDates', {
    countryPublicReleaseDate: { country: "PL", dateInt: 20270101 },
    worldReleaseDate: { country: "FR", dateInt: 20260515 },
    worldPublicReleaseDate: { country: "BR", dateInt: 20261011 }
  });`;

  assert.deepEqual(parseFilmReleaseDates(page), {
    polishPremiereDate: '2027-01-01',
    worldPremiereDate: '2026-05-15',
  });
});

test('does not treat another country release or invalid dates as a Polish premiere', () => {
  const page = `IRI.setSource('filmDates', {
    countryPublicReleaseDate: { country: "FR", dateInt: 20260515 },
    worldReleaseDate: { country: "FR", dateInt: 20260230 }
  });`;

  assert.deepEqual(parseFilmReleaseDates(page), {
    polishPremiereDate: null,
    worldPremiereDate: null,
  });
});

test('reports when the Filmweb page has no release-date source', () => {
  assert.equal(parseFilmReleaseDates('<html></html>'), null);
});
