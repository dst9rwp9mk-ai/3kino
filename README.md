# Trójkino

Co grają w kinach Trójmiasta — w jednym miejscu. Agregat repertuaru **Heliosa**
(Gdańsk Forum, Gdańsk Metropolia, Gdynia Riviera) i **Gdyńskiego Centrum Filmowego**
z ocenami z **Filmwebu**.

![Trójkino – tryb ciemny](docs/screenshot-dark.jpg)

<details>
<summary>Tryb jasny</summary>

![Trójkino – tryb jasny](docs/screenshot-light.jpg)

</details>

## Co potrafi

- **Repertuar** — filmy na wybrany dzień z godzinami w podziale na kina; kliknięcie godziny otwiera zakup biletu.
  Filtry: kino, format (2D/3D/IMAX/Dream/Atmos), wersja językowa, pora dnia, gatunek, minimalna ocena, ulubione.
  Wyszukiwarka po tytule, reżyserze i obsadzie.
- **Oś dnia** — wszystkie seanse dnia na osi czasu; długość paska odpowiada czasowi trwania filmu.
- **Premiery** — zapowiedzi z datami i liczbą osób, które chcą zobaczyć film.
- **Kina** — podsumowanie każdego kina.
- **Karta filmu** — oceny użytkowników i krytyków, rozkład głosów, opis, zwiastun, data premiery,
  od kiedy film jest grany i do kiedy sięga ogłoszony plan seansów.
- Tryb jasny i ciemny, wersja na telefon, ulubione zapamiętywane w przeglądarce.

## Uruchomienie

Wymagany tylko **Node 20+**. Bez zależności i bez kroku budowania.

```bash
git clone https://github.com/DawidMazur/trojkino.git
cd trojkino
npm run scrape   # pobiera repertuar i oceny (~15 s, pierwszy raz około minuty)
npm start        # http://localhost:4173
```

Repozytorium zawiera sam kod — dane repertuaru każdy pobiera u siebie poleceniem `npm run scrape`.
Bez tego kroku strona pokaże komunikat o braku danych.

Katalog `public/` to zwykła strona statyczna, więc zamiast `npm start` można go podać dowolnym serwerem
(np. Laravel Herd, nginx).

## Odświeżanie danych

```bash
npm run scrape             # ręcznie
npm run schedule:install   # codziennie o 6:30 (inna godzina: npm run schedule:install -- 7:15)
npm run schedule:status    # stan zadania i ostatnie wpisy logu
npm run schedule:uninstall
```

Harmonogram korzysta z `launchd`, czyli działa na **macOS**. Na Linuksie wystarczy wpis w cronie
uruchamiający `npm run scrape`. Pomniejszanie plakatów używa `sips` (macOS); na innych systemach
obrazy zostają w oryginalnym rozmiarze.

Jeśli któreś kino zwróci pusty repertuar, skrypt kończy się błędem i **nie nadpisuje** poprzednich danych,
a strona pokazuje w stopce, że dane są nieaktualne.

## Skąd są dane

| Źródło  | Jak                                                                  | Plik                      |
|---------|----------------------------------------------------------------------|---------------------------|
| Helios  | API `api.helios.pl/api/v1` — to samo, z którego korzysta helios.pl   | `scripts/lib/helios.mjs`  |
| GCF     | parsowanie stron `gcf.org.pl/kino-studyjne` (lista, strony filmów, dni) | `scripts/lib/gcf.mjs`  |
| Filmweb | `filmweb.pl/api/v1` — wyszukanie tytułu, potem oceny                 | `scripts/lib/filmweb.mjs` |

Scalanie (`scripts/scrape.mjs`): ten sam film z różnych kin łączony jest po tytule i reżyserze,
ukraińskie wersje Heliosa trafiają pod film główny, a dopiski GCF w tytule („| NAPISY”, „| BALET W KINIE”)
stają się wersją językową albo etykietą cyklu. Dopasowania Filmwebu są zapamiętywane w
`data/filmweb-cache.json`, a `data/history.json` pamięta, od kiedy tytuł jest na afiszu.

Dwie rzeczy, o których warto wiedzieć:

- **„Do kiedy grane”** to data ostatniego ogłoszonego seansu, a nie koniec wyświetlania —
  kina publikują repertuar z mniej więcej tygodniowym wyprzedzeniem.
- **„Od kiedy grane”** dla tytułów bez daty premiery liczy się od pierwszego seansu, który zobaczył scraper.

## Struktura

```
public/            strona (index.html, assets/app.js, assets/styles.css)
public/data/       wygenerowane dane i obrazy (poza repozytorium)
scripts/scrape.mjs zbieranie i scalanie danych
scripts/lib/       źródła: helios, gcf, filmweb + obrazy i narzędzia
scripts/serve.mjs  prosty serwer statyczny
scripts/schedule.mjs  codzienne odświeżanie (launchd)
```

## Zastrzeżenia

Projekt hobbystyczny, do użytku prywatnego. Nie jest powiązany z Heliosem, Gdyńskim Centrum Filmowym
ani Filmwebem. Korzysta z nieoficjalnych, nieudokumentowanych interfejsów tych serwisów, które mogą się
zmienić albo przestać działać. Repertuar, opisy, plakaty i oceny należą do ich właścicieli — dlatego
nie ma ich w repozytorium. Scraper odpytuje źródła raz dziennie; nie zwiększaj tej częstotliwości.

Kod na licencji [MIT](LICENSE).
