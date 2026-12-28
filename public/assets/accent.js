// Kolor przycisków: odcień z koła kolorów, a jasność dobierana tak, żeby tekst był zawsze czytelny.
import { $, $$, store } from './util.js';

const DEFAULT_HUE = 215; // niebieski ze styles.css, używany, gdy nic nie wybrano
const DARK = [17, 17, 20];
const WHITE = [255, 255, 255];
const PRESETS = [[null, 'Niebieski'], [265, 'Fioletowy'], [300, 'Purpurowy'], [335, 'Różowy'], [4, 'Czerwony'], [26, 'Pomarańczowy'], [48, 'Żółty'], [140, 'Zielony'], [182, 'Turkusowy']];

let hue = store.get('accent', null);

const rgb = (h, l, s = 0.9) => {
  const a = s * Math.min(l, 1 - l);
  return [0, 8, 4].map((n) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  });
};
const lum = (c) => {
  const [r, g, b] = c.map((x) => (x / 255 <= 0.03928 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
/** Pierwsza jasność (od l, co step), przy której kolor ma wobec tła wystarczający kontrast. */
function readable(h, bg, l, step) {
  while (contrast(rgb(h, l), bg) < 4.6 && l > 0.05 && l < 0.95) l += step;
  return rgb(h, l);
}
const css = (c) => `rgb(${c.join(' ')})`;
/** Tło przycisku i kolor tekstu na nim: jasne barwy (np. żółta) dostają ciemny tekst. */
function fill(h) {
  const vivid = rgb(h, 0.5);
  return lum(vivid) > 0.28 ? [css(vivid), css(DARK)] : [css(readable(h, WHITE, 0.5, -0.01)), css(WHITE)];
}

export function applyAccent() {
  const { style } = document.documentElement;
  const [blue, on] = hue === null ? ['', ''] : fill(hue);
  const vars = {
    '--blue': blue,
    '--on': on,
    '--accent-l': hue === null ? '' : css(readable(hue, [240, 240, 245], 0.5, -0.01)),
    '--accent-d': hue === null ? '' : css(readable(hue, [44, 44, 46], 0.6, 0.01)),
  };
  for (const [name, value] of Object.entries(vars)) value ? style.setProperty(name, value) : style.removeProperty(name);
}

export function setAccent(h) {
  hue = h;
  store.set('accent', hue);
  applyAccent();
  const wheel = $('.wheel');
  wheel.style.setProperty('--h', hue ?? DEFAULT_HUE);
  wheel.setAttribute('aria-valuenow', hue ?? DEFAULT_HUE);
  for (const b of $$('[data-accent]')) b.setAttribute('aria-pressed', b.dataset.accent === String(hue ?? ''));
}

export const accentHtml = () => `<div class="card accent">
    <div class="wheel" role="slider" tabindex="0" aria-label="Odcień przycisków" aria-valuemin="0" aria-valuemax="359" aria-valuenow="${hue ?? DEFAULT_HUE}" style="--h:${hue ?? DEFAULT_HUE}"><i></i></div>
    <div class="swatches">${PRESETS.map(([h, name]) => `<button class="swatch" data-accent="${h ?? ''}" aria-pressed="${h === hue}" aria-label="${name}" title="${name}" style="--c:${h === null ? '#0a6cff' : fill(h)[0]}"></button>`).join('')}</div>
  </div>`;

/** Koło jest rysowane od nowa z widokiem ustawień, więc zdarzenia łapie jego stały kontener. */
export function bindWheel(root) {
  const pick = (wheel, e) => {
    const r = wheel.getBoundingClientRect();
    const deg = (Math.atan2(e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY) * 180) / Math.PI;
    setAccent(Math.round(deg + 360) % 360);
  };
  root.addEventListener('pointerdown', (e) => {
    const wheel = e.target.closest('.wheel');
    if (!wheel) return;
    pick(wheel, e);
    wheel.setPointerCapture(e.pointerId);
  });
  root.addEventListener('pointermove', (e) => {
    if (e.target.matches('.wheel') && e.target.hasPointerCapture(e.pointerId)) pick(e.target, e);
  });
  root.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key];
    if (!step || !e.target.matches('.wheel')) return;
    e.preventDefault();
    setAccent(((hue ?? DEFAULT_HUE) + step + 360) % 360);
  });
}
