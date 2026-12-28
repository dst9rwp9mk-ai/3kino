// Bilety: seanse dodane do kalendarza, zapamiętane na urządzeniu razem z danymi potrzebnymi po zniknięciu filmu z repertuaru.
import { NOW, dayLong, esc, img, store } from './util.js';

let tickets = store.get('tickets', []);
const save = () => store.set('tickets', tickets);

export const ticketKey = (filmId, cinemaId, t) => `${filmId}|${cinemaId}|${t}`;
export const hasTicket = (key) => tickets.some((x) => x.key === key && !x.watched);
export function addTicket(ticket) {
  tickets = [...tickets.filter((x) => x.key !== ticket.key), { ...ticket, watched: false }].sort((a, b) => (a.t < b.t ? -1 : 1));
  save();
}
export function removeTicket(key) {
  tickets = tickets.filter((x) => x.key !== key);
  save();
}
export function setWatched(key, watched) {
  tickets = tickets.map((x) => (x.key === key ? { ...x, watched } : x));
  save();
}

const ended = (x) => new Date(Date.parse(`${x.t}:00Z`) + x.minutes * 6e4).toISOString().slice(0, 16) < NOW;
function ticketCard(x, isListed) {
  const open = isListed(x.filmId) ? `data-open="${esc(x.filmId)}"` : '';
  const key = esc(x.key);
  return `<article class="ticket">
    <div class="ticket__top film" ${open}>
      <div class="poster">${img(x.poster)}</div>
      <div class="film__body">
        <h3>${open ? `<button ${open}>${esc(x.title)}</button>` : esc(x.title)}</h3>
        <p class="when"><b>${x.t.slice(11)}</b>${esc(dayLong(x.t.slice(0, 10)))}</p>
        <p class="meta">${esc(x.cinema)}<br>${esc(x.address)}</p>
        ${ended(x) && !x.watched ? '<div class="badges"><span class="badge">Po seansie</span></div>' : ''}
      </div>
    </div>
    <div class="ticket__bottom hero__cta">
      <button class="btn" data-watched="${key}">${x.watched ? 'Przywróć' : 'Obejrzane'}</button>
      <button class="btn btn--danger" data-drop="${key}">Usuń</button>
    </div>
  </article>`;
}

export function ticketsHtml({ showWatched, isListed }) {
  const cards = (list) => `<div class="results">${list.map((x) => ticketCard(x, isListed)).join('')}</div>`;
  const active = tickets.filter((x) => !x.watched);
  const watched = tickets.filter((x) => x.watched);
  return `<h1>Bilety</h1>
    <section class="sec">${active.length ? cards(active) : `<div class="empty"><h3>Brak biletów</h3><p>Otwórz film i dodaj seans do kalendarza, a pojawi się tutaj.</p><button class="btn btn--p btn--wide" data-view="repertuar">Przejdź do repertuaru</button></div>`}</section>
    ${watched.length ? `<section class="sec"><button class="btn btn--wide" id="watched-toggle" aria-expanded="${showWatched}">${showWatched ? 'Ukryj' : 'Pokaż'} obejrzane (${watched.length})</button>${showWatched ? `<div class="sec">${cards(watched.toReversed ? watched.toReversed() : [...watched].reverse())}</div>` : ''}</section>` : ''}
    ${tickets.length ? '<p class="note sec">Usunięcie biletu nie usuwa wydarzenia z kalendarza w telefonie.</p>' : ''}`;
}
