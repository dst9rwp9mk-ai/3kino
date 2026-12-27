// Etykiety filmów: rodzaj decyduje o kolorze (.badge--<rodzaj> w styles.css) i o przełączniku w Ustawieniach.

/** [rodzaj, przykład, opis w Ustawieniach, wzorzec nazwy cyklu z kina] – wygrywa pierwszy pasujący wzorzec. */
export const LABELS = [
  ['new', 'Nowość', 'Pierwszy tydzień w kinach'],
  ['premiere', 'Premiera', 'Premiery i przedpremiery', /premier/i],
  ['women', 'Kino Kobiet', 'Seanse dla kobiet', /kobiet/i],
  ['kids', 'Helios dla Dzieci', 'Seanse dla dzieci', /dzieci|famili/i],
  ['sport', 'Helios Sport', 'Sport i góry', /sport/i],
  ['classic', 'Helios RePlay', 'Klasyka i wersje odnowione', /replay|classic|klasyk|4k|rekonstrukcj|odrestaur/i],
  ['stage', 'Helios na Scenie', 'Balet, opera i koncerty', /scenie|balet|opera|teatr|koncert/i],
  ['art', 'Kino Konesera', 'Kino artystyczne i przeglądy', /konesera|sztuka|kultur|według|retrospek|przegląd/i],
  ['special', 'Pokaz Specjalny', 'Sylwester, maratony i pokazy specjalne', /sylwest|maraton|specjaln/i],
  ['tech', 'IMAX', 'Format i sala, w szczegółach filmu'],
  ['other', 'Inne cykle', 'Pozostałe etykiety kin'],
];

export const labelKind = (name) => LABELS.find(([, , , re]) => re?.test(name))?.[0] ?? 'other';
