// Odświeżanie danych w aplikacji iOS. Repertuar pobierany jest w WebView (CapacitorHttp omija CORS),
// scalany tym samym kodem co scraper CLI (`public/assets/lib/build.js`) i zapisywany na urządzeniu.
import { scrapeHelios } from './lib/helios.js';
import { scrapeGcf } from './lib/gcf.js';
import { buildRepertoire } from './lib/build.js';
import { nowWarsaw } from './lib/util.js';

const DATA_KEY = 'trojkino:repertoire';
const SYNC_KEY = 'trojkino:sync';
const FW_KEY = 'trojkino:filmweb-cache';
const HIST_KEY = 'trojkino:history';

/** Dane są odświeżane przy każdym uruchomieniu aplikacji i co 12 godzin. */
export const REFRESH_EVERY_MS = 12 * 3600 * 1000;

const read = (key, fallback) => {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn(`  ! zapis ${key}: ${err.message}`);
  }
};

/** Ostatnio zapisany repertuar albo null, gdy aplikacja nie ma jeszcze danych. */
export const cached = () => read(DATA_KEY, null);

/** Czas ostatniego udanego odświeżenia (ms) albo 0. */
export const lastSync = () => read(SYNC_KEY, 0);

/** Czy dane są starsze niż 12 h (albo brakuje ich wcale). */
export const needsRefresh = (now = Date.now()) => !cached() || now - lastSync() > REFRESH_EVERY_MS;

/**
 * Pobiera oba kina, scala i zapisuje. Gdy któreś źródło zawiedzie, rzuca błąd
 * i nie rusza poprzednich danych.
 */
export async function refresh(log = () => {}) {
  const [helios, gcf] = await Promise.all([scrapeHelios(log), scrapeGcf(log)]);
  if (!helios.films.length || !gcf.films.length) {
    throw new Error(`Źródło zwróciło pusty repertuar (Helios: ${helios.films.length}, GCF: ${gcf.films.length})`);
  }
  const { out, filmwebCache, history } = await buildRepertoire({
    helios,
    gcf,
    filmwebCache: read(FW_KEY, {}),
    history: read(HIST_KEY, {}),
    today: nowWarsaw().slice(0, 10),
    log,
  });
  write(FW_KEY, filmwebCache);
  write(HIST_KEY, history);
  write(DATA_KEY, out);
  write(SYNC_KEY, Date.now());
  return out;
}

/**
 * Odświeżanie przy każdym uruchomieniu aplikacji oraz co 12 h — także po powrocie z tła.
 * `onData` dostaje nowy repertuar, `onStatus` – { state: 'syncing' | 'ok' | 'error' }.
 */
export function startRefresh({ onData, onStatus, skipInitial = false } = {}) {
  let busy = false;
  const run = async (why) => {
    if (busy) return;
    busy = true;
    onStatus?.({ state: 'syncing', why });
    try {
      onData?.(await refresh());
      onStatus?.({ state: 'ok', at: Date.now() });
    } catch (err) {
      console.warn(`Odświeżanie nie powiodło się: ${err.message}`);
      onStatus?.({ state: 'error', message: err.message });
    } finally {
      busy = false;
    }
  };
  const check = () => needsRefresh() && run('timer');
  // przy pierwszym uruchomieniu dane właśnie pobrano, więc nie pytamy źródeł drugi raz
  if (!skipInitial) run('launch');
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
  // powrót z tła w aplikacji iOS (plugin App) – po 12 h dane odświeżają się same
  window.Capacitor?.Plugins?.App?.addListener?.('appStateChange', ({ isActive }) => isActive && check());
  setInterval(check, 5 * 60 * 1000);
  return { run };
}
