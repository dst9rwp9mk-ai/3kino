// Etykiety filmów: rodzaj decyduje o kolorze (.badge--<rodzaj> w styles.css) i o przełączniku w Ustawieniach.

/** [rodzaj, przykład, opis w Ustawieniach, wzorzec nazwy cyklu z kina, kino] – wygrywa pierwszy pasujący wzorzec. */
export const LABELS = [
  ['new', 'Nowość', 'Pierwszy tydzień w kinach'],
  ['premiere', 'Premiera', 'Premiery i przedpremiery', /przedpremier|premier/i],
  ['gcf', 'GCF', 'Etykiety Gdyńskiego Centrum Filmowego', /apokalipsa|balet w (centrum|kinie)|sztuka w centrum|salon kultury/i, 'gcf'],
  ['women', 'Kino Kobiet', 'Seanse dla kobiet', /kobiet/i, 'helios'],
  ['kids', 'Helios dla Dzieci', 'Seanse dla dzieci', /dzieci|famili/i, 'helios'],
  ['sport', 'Helios Sport', 'Sport i góry', /sport/i, 'helios'],
  ['classic', 'Helios RePlay', 'Klasyka i wersje odnowione', /replay|classic|klasyk|4k|rekonstrukcj|odrestaur/i, 'helios'],
  ['stage', 'Helios na Scenie', 'Balet, opera i koncerty', /scenie|balet|opera|teatr|koncert/i, 'helios'],
  ['art', 'Kino Konesera', 'Kino artystyczne i przeglądy', /konesera|sztuka|kultur|według|retrospek|przegląd/i, 'helios'],
  ['special', 'Pokaz Specjalny', 'Sylwester, maratony i pokazy specjalne', /sylwest|maraton|specjaln/i],
  ['tech', 'IMAX', 'Format i sala, w szczegółach filmu', /imax|dream|atmos/i, 'helios'],
  ['other', 'Inne cykle', 'Pozostałe etykiety kin'],
];

export const labelKind = (name) => LABELS.find(([, , , re]) => re?.test(name))?.[0] ?? 'other';

export const EXACT_LABELS = [
  'Apokalipsa według Béli Tarra',
  'Balet w centrum',
  'Balet w kinie',
  'Helios Sport',
  'Helios dla Dzieci',
  'Helios na Scenie',
  'Hollywood classics reloaded',
  'Kino Kobiet',
  'Kino Konesera',
  'Maraton Filmowy',
  'Odrestaurowana wersja 4K',
  'Pokaz Specjalny',
  'Salon Kultury Helios',
  'Sylwester w kinie',
  'przedpremiera',
  'rekonstrukcja 4K',
];

export const exactLabelKey = (name) => `tag:${name}`;
