// Bilety: wybrane seanse zapamiętane na urządzeniu razem z danymi potrzebnymi po zniknięciu filmu z repertuaru.
import { NOW, TODAY, MON_GEN, WD_LONG, addDays, dayLong, esc, parts, plural, store, utc } from './util.js';

let tickets = store.get('tickets', []);
if (!Array.isArray(tickets)) tickets = [];
const save = () => store.set('tickets', tickets);

const VIEWS = ['months', 'posters', 'calendar'];
let ticketView = store.get('ticketView', 'months');
let calendarMonth = store.get('ticketCalendarMonth', '');
let calendarDay = store.get('ticketCalendarDay', '');
let statsVisible = store.get('ticketStatsVisible', true);
if (!VIEWS.includes(ticketView)) ticketView = 'months';
if (typeof calendarMonth !== 'string') calendarMonth = '';
if (typeof calendarDay !== 'string') calendarDay = '';
statsVisible = statsVisible !== false;

const POSTER_DB = 'trojkino-ticket-history';
const POSTER_STORE = 'posters';
function openPosterDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(POSTER_DB, 2);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(POSTER_STORE)) request.result.createObjectStore(POSTER_STORE, { keyPath: 'filmId' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Nie udało się otworzyć historii okładek.'));
  });
}
function readPosterRecord(db, filmId) {
  return new Promise((resolve, reject) => {
    const request = db.transaction(POSTER_STORE, 'readonly').objectStore(POSTER_STORE).get(filmId);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error || new Error('Nie udało się odczytać historii okładek.'));
  });
}
export async function getTicketPoster(filmId) {
  const db = await openPosterDb();
  try {
    return (await readPosterRecord(db, filmId))?.blob || null;
  } finally {
    db.close();
  }
}
async function archivePoster(filmId, source) {
  if (!filmId || !source) return;
  let db;
  try {
    if (await getTicketPoster(filmId)) return;
    const response = await fetch(source);
    if (!response.ok) throw new Error(`HTTP ${response.status} przy pobieraniu okładki.`);
    const blob = await response.blob();
    if (!blob.type.startsWith('image/') || !blob.size) throw new Error('Pobrany plik nie jest poprawną okładką.');
    db = await openPosterDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(POSTER_STORE, 'readwrite');
      tx.objectStore(POSTER_STORE).put({ filmId, source, blob });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error || new Error('Nie udało się zapisać okładki.'));
      tx.onabort = () => reject(tx.error || new Error('Zapis okładki został przerwany.'));
    });
  } catch (error) {
    console.warn(`Nie udało się zachować okładki filmu ${filmId} w historii biletów.`, error);
  } finally {
    db?.close();
  }
}
for (const ticket of tickets) if (ticket?.filmId && ticket.poster) void archivePoster(ticket.filmId, ticket.poster);

export const ticketKey = (filmId, cinemaId, t) => `${filmId}|${cinemaId}|${t}`;
export const hasTicket = (key) => tickets.some((x) => x.key === key && !x.watched);
export function exportTickets() {
  return JSON.stringify({
    format: 'trojkino-tickets',
    version: 1,
    exportedAt: new Date().toISOString(),
    tickets,
  }, null, 2);
}
function validateImportedTicket(ticket) {
  if (!ticket || typeof ticket !== 'object' || Array.isArray(ticket)) return false;
  if (typeof ticket.key !== 'string' || ticket.key.length > 1024 || typeof ticket.filmId !== 'string' || !ticket.filmId || ticket.filmId.length > 256) return false;
  const keyParts = ticket.key.split('|');
  if (keyParts.length !== 3 || keyParts[0] !== ticket.filmId || !keyParts[1] || keyParts[2] !== ticket.t) return false;
  if (typeof ticket.t !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(ticket.t)) return false;
  const timestamp = new Date(`${ticket.t}:00Z`);
  if (!Number.isFinite(timestamp.getTime()) || timestamp.toISOString().slice(0, 16) !== ticket.t) return false;
  if (typeof ticket.title !== 'string' || ticket.title.length > 500 || typeof ticket.cinema !== 'string' || ticket.cinema.length > 300) return false;
  if (typeof ticket.address !== 'string' || ticket.address.length > 1000) return false;
  if (!Number.isInteger(ticket.minutes) || ticket.minutes < 1 || ticket.minutes > 600 || typeof ticket.watched !== 'boolean') return false;
  if (ticket.poster !== undefined && ticket.poster !== null && (typeof ticket.poster !== 'string' || ticket.poster.length > 2048)) return false;
  if (ticket.showInfo !== undefined && (typeof ticket.showInfo !== 'string' || ticket.showInfo.length > 300)) return false;
  return true;
}
export function importTickets(backup, mode = 'merge') {
  if (!['merge', 'replace'].includes(mode)) throw new Error('Nieznany tryb importu biletów.');
  if (!backup || typeof backup !== 'object' || backup.format !== 'trojkino-tickets' || backup.version !== 1 || !Array.isArray(backup.tickets)) {
    throw new Error('Plik nie jest kopią biletów Trójkino w obsługiwanym formacie.');
  }
  if (!backup.tickets.every(validateImportedTicket)) {
    throw new Error('Kopia zawiera bilet z nieprawidłowymi danymi. Nie zaimportowano żadnych biletów.');
  }
  const imported = new Map();
  for (const ticket of backup.tickets) {
    const previous = imported.get(ticket.key);
    imported.set(ticket.key, previous ? { ...previous, ...ticket, watched: previous.watched || ticket.watched } : ticket);
  }
  const merged = mode === 'replace' ? new Map() : new Map(tickets.map((ticket) => [ticket.key, ticket]));
  let added = 0;
  let updated = 0;
  for (const ticket of imported.values()) {
    const previous = merged.get(ticket.key);
    if (previous) {
      merged.set(ticket.key, { ...previous, ...ticket, watched: previous.watched || ticket.watched });
      updated++;
    } else {
      merged.set(ticket.key, ticket);
      added++;
    }
    if (ticket.poster) void archivePoster(ticket.filmId, ticket.poster);
  }
  tickets = [...merged.values()].sort((a, b) => b.t.localeCompare(a.t));
  save();
  return { added, updated };
}
export function addTicket(ticket) {
  tickets = [...tickets.filter((x) => x.key !== ticket.key), { ...ticket, watched: false }].sort((a, b) => b.t.localeCompare(a.t));
  save();
  if (ticket.poster) void archivePoster(ticket.filmId, ticket.poster);
}
export function removeTicket(key) {
  tickets = tickets.filter((x) => x.key !== key);
  save();
}
export function setWatched(key, watched) {
  tickets = tickets.map((x) => (x.key === key ? { ...x, watched } : x));
  save();
}
export function setTicketView(view) {
  if (!VIEWS.includes(view)) return;
  ticketView = view;
  store.set('ticketView', view);
}
export function setTicketMonth(month) {
  if (!/^\d{4}-\d{2}$/.test(month)) return;
  calendarMonth = month;
  store.set('ticketCalendarMonth', month);
}
export function setTicketDay(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
  calendarDay = day;
  store.set('ticketCalendarDay', day);
}
export function toggleTicketStats() {
  statsVisible = !statsVisible;
  store.set('ticketStatsVisible', statsVisible);
}

const ended = (x) => new Date(Date.parse(`${x.t}:00Z`) + x.minutes * 6e4).toISOString().slice(0, 16) < NOW;
function ticketCard(x, isListed, showInfoFor) {
  const open = isListed(x.filmId) ? `data-open="${esc(x.filmId)}"` : '';
  const key = esc(x.key);
  const date = parts(x.t.slice(0, 10));
  const fullDate = `${date.day} ${MON_GEN[date.m - 1]} ${date.y}`;
  const showInfo = x.showInfo || showInfoFor?.(x) || '';
  const cinemaKey = x.key.split('|')[1] === 'gcf' ? 'gcf' : 'helios';
  const cinemaLogo = cinemaKey === 'helios'
    ? '<i class="ticket-cinema-logo ticket-cinema-logo--helios" aria-hidden="true"></i>'
    : '<img class="ticket-cinema-logo ticket-cinema-logo--gcf" src="assets/gcf-mark.svg" alt="">';
  return `<article class="ticket ${x.watched ? 'ticket--watched' : ''}">
    <div class="ticket__top film" ${open}>
      <div class="poster">${ticketPoster(x.poster, x.filmId)}</div>
      <div class="film__body">
        <h3>${open ? `<button ${open}>${esc(x.title)}</button>` : esc(x.title)}</h3>
        <p class="when"><small>${esc(WD_LONG[date.wd])}</small><b>${x.t.slice(11)}</b><span>${esc(fullDate)}</span>${showInfo ? `<small class="ticket-screening">${esc(showInfo)}</small>` : ''}</p>
        <p class="ticket-cinema"><span>${cinemaLogo}</span><span><b>${esc(x.cinema)}</b><small>${esc(x.address)}</small></span></p>
        ${ended(x) && !x.watched ? '<div class="badges"><span class="badge">Po seansie</span></div>' : ''}
      </div>
    </div>
    <div class="ticket__bottom hero__cta">
      <button class="btn" data-watched="${key}">${x.watched ? 'Przywróć' : 'Obejrzane'}</button>
      <button class="btn btn--danger" data-drop="${key}">Usuń</button>
    </div>
  </article>`;
}

const cards = (list, isListed, showInfoFor, posters = false) => `<div class="results${posters ? ' ticket-posters' : ''}">${list.map((x) => ticketCard(x, isListed, showInfoFor)).join('')}</div>`;
const monthName = (month) => utc(`${month}-01`).toLocaleDateString('pl-PL', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const monthNumber = (month) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7));
const validDate = (x) => typeof x.t === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(x.t);
const ticketPoster = (src, filmId) => src ? `<img src="${esc(src)}" data-poster-history="${esc(filmId)}" alt="" loading="lazy" decoding="async">` : '';

const sortedTickets = (list) => [...list].sort((a, b) => b.t.localeCompare(a.t));

function topCount(map, format = (key) => key) {
  return [...map.entries()].sort((a, b) => b[1] - a[1] || format(a[0]).localeCompare(format(b[0]), 'pl'))[0];
}

function statsSummary(list) {
  const weekdays = new Map();
  const times = new Map();
  const cinemas = new Map();
  for (const x of list) {
    const date = x.t.slice(0, 10);
    const weekday = parts(date).wd;
    const time = x.t.slice(11, 16);
    weekdays.set(weekday, (weekdays.get(weekday) || 0) + 1);
    times.set(time, (times.get(time) || 0) + 1);
    cinemas.set(x.cinema || 'Nieznane kino', (cinemas.get(x.cinema || 'Nieznane kino') || 0) + 1);
  }
  const [favoriteDay, favoriteDayCount] = topCount(weekdays, (day) => WD_LONG[day]);
  const [favoriteTime, favoriteTimeCount] = topCount(times);
  const [favoriteCinema, favoriteCinemaCount] = topCount(cinemas);
  const total = list.length;
  return `<div class="ticket-stats__summary">
    <div class="ticket-stats__metrics">
      <div class="ticket-stats__metric"><small>Obejrzane seanse</small><strong>${total}</strong></div>
      <div class="ticket-stats__metric"><small>Ulubiony dzień tygodnia</small><strong>${esc(WD_LONG[favoriteDay])}</strong><small>${favoriteDayCount} ${plural(favoriteDayCount, 'seans', 'seanse', 'seansów')}</small></div>
      <div class="ticket-stats__metric"><small>Najczęstsza godzina</small><strong>${esc(favoriteTime)}</strong><small>${favoriteTimeCount} ${plural(favoriteTimeCount, 'seans', 'seanse', 'seansów')}</small></div>
      <div class="ticket-stats__metric"><small>Ulubione kino</small><strong>${esc(favoriteCinema)}</strong><small>${favoriteCinemaCount} ${plural(favoriteCinemaCount, 'seans', 'seanse', 'seansów')}</small></div>
    </div>
  </div>`;
}

function statistics(watched) {
  if (!statsVisible) return '';
  const realHistory = watched.filter(validDate);
  return `<div class="ticket-stats">
    <h2>Statystyki seansów</h2>
    <p class="meta">Podsumowanie liczy tylko seanse oznaczone jako obejrzane.</p>
    ${realHistory.length ? statsSummary(realHistory) : '<p class="ticket-stats__empty">Nie ma jeszcze obejrzanych seansów. Oznacz bilet jako obejrzany, aby zacząć budować swoje podsumowanie.</p>'}
  </div>`;
}

function viewControls(showWatched, watchedCount) {
  const modes = [
    ['months', 'Miesiące', 'M3 5h18v16H3zM3 9h18M7 3v4M17 3v4M7 12h2M12 12h2M17 12h.01M7 16h2M12 16h2M17 16h.01'],
    ['posters', 'Plakaty', 'M4 5h5v5H4zM4 14h5v5H4zM13 7h7M13 16h7'],
    ['calendar', 'Kalendarz', 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5M12 12.5v5M9.5 15h5'],
  ];
  return `<section class="sec ticket-controls ticket-controls--sticky">
    <div class="options tools ticket-view-tools" role="group" aria-label="Widok biletów">${modes.map(([mode, label, icon]) => `<button class="option" data-ticket-view="${mode}" aria-pressed="${ticketView === mode}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icon}"/></svg><span>${label}</span></button>`).join('')}</div>
    ${watchedCount ? `<button class="btn btn--wide" id="watched-toggle" aria-expanded="${showWatched}">${showWatched ? 'Ukryj' : 'Pokaż'} obejrzane (${watchedCount})</button>` : ''}
  </section>`;
}

function statsControls(watched) {
  return `<section class="ticket-stats-area">
    <button class="btn ticket-stats__toggle" id="ticket-stats-toggle" aria-expanded="${statsVisible}">${statsVisible ? 'Ukryj statystyki' : 'Pokaż statystyki'}</button>
    ${statistics(watched)}
  </section>`;
}

function calendarView(list, isListed, showInfoFor) {
  const months = [...new Set(list.map((x) => x.t.slice(0, 7)))].sort((a, b) => b.localeCompare(a));
  if (!months.length) return '<div class="empty"><h3>Brak seansów do wyświetlenia</h3></div>';
  const currentMonth = TODAY.slice(0, 7);
  const nearMonth = months.reduce((best, month) => Math.abs(monthNumber(month) - monthNumber(currentMonth)) < Math.abs(monthNumber(best) - monthNumber(currentMonth)) ? month : best);
  const month = months.includes(calendarMonth) ? calendarMonth : nearMonth;
  const monthIndex = months.indexOf(month);
  const byDay = new Map();
  for (const x of list) {
    const day = x.t.slice(0, 10);
    if (!day.startsWith(month)) continue;
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(x);
  }
  const selectedDay = calendarDay.startsWith(month) && byDay.has(calendarDay)
    ? calendarDay
    : [...byDay.keys()].sort((a, b) => b.localeCompare(a))[0];
  const first = `${month}-01`;
  const cells = [];
  for (let day = first; day.startsWith(month); day = addDays(day, 1)) {
    const { day: number, m, wd } = parts(day);
    const shows = byDay.get(day) || [];
    const count = shows.length;
    const start = day === first ? ` style="grid-column-start:${((wd + 6) % 7) + 1}"` : '';
    cells.push(count
      ? `<button class="month__day" data-ticket-day="${day}" aria-pressed="${day === selectedDay}" aria-label="${number} ${MON_GEN[m - 1]}, ${count} ${plural(count, 'seans', 'seanse', 'seansów')}"${start}><span class="ticket-calendar__covers">${shows.slice(0, 3).map((x) => ticketPoster(x.poster, x.filmId)).join('')}</span><b>${number}</b><i>${count}</i></button>`
      : `<span class="month__day"${start}><b>${number}</b></span>`);
  }
  const arrow = (target, label, path) => `<button class="btn" ${target ? `data-ticket-month="${target}"` : 'disabled'} aria-label="${label}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg></button>`;
  const selected = list.filter((x) => x.t.startsWith(`${selectedDay}T`));
  return `<section class="ticket-calendar">
    <section class="sec"><h2>${esc(dayLong(selectedDay))}</h2>${cards(sortedTickets(selected), isListed, showInfoFor)}</section>
    <div class="card month">
      <div class="month__head">${arrow(months[monthIndex + 1], 'Poprzedni miesiąc', 'm15 5-7 7 7 7')}<h2>${esc(monthName(month))}</h2>${arrow(months[monthIndex - 1], 'Następny miesiąc', 'm9 5 7 7-7 7')}</div>
      <div class="month__grid">${['pon', 'wt', 'śr', 'czw', 'pt', 'sob', 'nd'].map((x) => `<small>${x}</small>`).join('')}${cells.join('')}</div>
    </div>
  </section>`;
}

function monthsView(list, isListed, showInfoFor) {
  const months = new Map();
  for (const x of sortedTickets(list)) {
    const month = x.t.slice(0, 7);
    if (!months.has(month)) months.set(month, []);
    months.get(month).push(x);
  }
  return `<div class="ticket-months" id="ticket-months">
    ${[...months].sort(([a], [b]) => b.localeCompare(a)).map(([month, entries]) => `
      <section class="sec ticket-month-group" data-ticket-month="${month}">
        <h2>${esc(monthName(month))}<small>${entries.length} ${plural(entries.length, 'seans', 'seanse', 'seansów')}</small></h2>
        ${cards(entries, isListed, showInfoFor)}
      </section>`).join('')}
  </div>`;
}

export function setupTicketMonthsSticky() {
  const sticky = document.querySelector('#ticket-month-sticky');
  const root = document.querySelector('#ticket-months');
  if (!sticky || !root) return;
  const update = () => {
    const controls = document.querySelector('.ticket-controls--sticky');
    if (controls) sticky.style.top = `${Math.ceil(controls.getBoundingClientRect().height)}px`;
    const threshold = controls ? controls.getBoundingClientRect().bottom : 100;
    const sections = [...root.querySelectorAll('[data-ticket-month]')];
    let current = null;
    for (const section of sections) {
      if (section.getBoundingClientRect().top <= threshold) current = section;
    }
    if (!current) {
      sticky.hidden = true;
      return;
    }
    sticky.hidden = false;
    const title = current.querySelector('h2');
    if (!title) return;
    const name = title.childNodes[0].textContent.trim();
    const count = title.querySelector('small')?.textContent.trim() || '';
    sticky.innerHTML = `<b>${name}</b><span>${count}</span>`;
  };
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  update();
}

export function ticketsHtml({ showWatched, isListed, showInfoFor }) {
  const watched = tickets.filter((x) => x.watched);
  const visible = tickets.filter((x) => !x.watched || showWatched);
  let content = '';
  if (ticketView === 'calendar') content = calendarView(sortedTickets(visible), isListed, showInfoFor);
  else if (ticketView === 'months') content = monthsView(visible, isListed, showInfoFor) || '<div class="empty"><h3>Brak seansów do wyświetlenia</h3></div>';
  else if (ticketView === 'posters') content = visible.length ? cards(sortedTickets(visible), isListed, showInfoFor, true) : '<div class="empty"><h3>Brak seansów do wyświetlenia</h3></div>';
  else content = visible.length ? cards(sortedTickets(visible), isListed, showInfoFor) : '<div class="empty"><h3>Brak seansów do wyświetlenia</h3></div>';
  return `<h1>Bilety</h1>
    ${tickets.length ? viewControls(showWatched, watched.length) : ''}
    ${ticketView === 'months' && tickets.length ? '<div class="ticket-month-sticky" id="ticket-month-sticky" hidden></div>' : ''}
    ${tickets.length ? content : `<section class="sec"><div class="empty"><h3>Brak biletów</h3><p>Otwórz film i dodaj seans do Biletów lub kalendarza, a pojawi się tutaj.</p><button class="btn btn--p btn--wide" data-view="repertuar">Przejdź do repertuaru</button></div></section>`}
    ${statsControls(watched)}
    ${tickets.length ? '<p class="note ticket-removal-note">Usunięcie biletu nie usuwa wydarzenia z kalendarza w telefonie.</p>' : ''}`;
}
