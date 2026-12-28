// Kalendarz premier: jeden miesiąc z plakatami w dniach premier.
import { MON_GEN, TODAY, addDays, esc, img, parts, plural, utc } from './util.js';

const ARROW = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

/** groups: data → premiery tego dnia (najbardziej wyczekiwana pierwsza); selected: jedna z tych dat. */
export function premiereCalendar(groups, selected) {
  const month = selected.slice(0, 7);
  const dates = [...groups.keys()].sort();
  const firstOf = (m) => dates.find((d) => d.startsWith(m));
  const months = [...new Set(dates.map((d) => d.slice(0, 7)))];
  const i = months.indexOf(month);
  const arrow = (m, label, path) => `<button class="btn" ${m ? `data-prem="${firstOf(m)}"` : 'disabled'} aria-label="${label}">${ARROW(path)}</button>`;

  const first = `${month}-01`;
  const cells = [];
  for (let d = first; d.startsWith(month); d = addDays(d, 1)) {
    const { day, m, wd } = parts(d);
    const items = groups.get(d);
    const start = d === first ? ` style="grid-column-start:${((wd + 6) % 7) + 1}"` : '';
    const today = d === TODAY ? ' is-today' : '';
    cells.push(
      items
        ? `<button class="month__day"${start} data-prem="${d}" aria-pressed="${d === selected}" aria-label="${day} ${MON_GEN[m - 1]}, ${items.length} ${plural(items.length, 'premiera', 'premiery', 'premier')}">${img(items[0].poster)}<b>${day}</b>${items.length > 1 ? `<i>+${items.length - 1}</i>` : ''}</button>`
        : `<span class="month__day${today}"${start}><b>${day}</b></span>`,
    );
  }
  const name = utc(first).toLocaleDateString('pl-PL', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return `<div class="card month">
    <div class="month__head">${arrow(months[i - 1], 'Poprzedni miesiąc', 'm15 5-7 7 7 7')}<h2>${esc(name)}</h2>${arrow(months[i + 1], 'Następny miesiąc', 'm9 5 7 7-7 7')}</div>
    <div class="month__grid">${['pon', 'wt', 'śr', 'czw', 'pt', 'sob', 'nd'].map((x) => `<small>${x}</small>`).join('')}${cells.join('')}</div>
  </div>`;
}
