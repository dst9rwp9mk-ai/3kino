import assert from 'node:assert/strict';
import test from 'node:test';
import { filterBySelectedCinemas } from '../../public/assets/screenings.js';

const screenings = [
  { c: 'helios-gdynia', t: '2027-01-01T17:00' },
  { c: 'gcf', t: '2027-01-01T17:10' },
];

test('filters screenings to the selected cinema', () => {
  assert.deepEqual(filterBySelectedCinemas(screenings, new Set(['gcf'])), [screenings[1]]);
});

test('keeps screenings from all cinemas when none is selected', () => {
  assert.deepEqual(filterBySelectedCinemas(screenings, new Set()), screenings);
});

test('returns no screenings when the selected cinema has no matches', () => {
  assert.deepEqual(filterBySelectedCinemas(screenings, new Set(['other-cinema'])), []);
});
