# Trójkino

Co grają w kinach Trójmiasta — w jednym miejscu. Agregat repertuaru **Heliosa Gdynia**
(Centrum Riviera) i **Gdyńskiego Centrum Filmowego** z ocenami z **Filmwebu**.

<img src="docs/screenshot-dark.png" alt="Trójkino – tryb ciemny" width="375">

<details>
<summary>Tryb jasny</summary>

<img src="docs/screenshot-light.png" alt="Trójkino – tryb jasny" width="375">

</details>

## Co potrafi

- **Repertuar** — na górze kafelki wyboru kina (wszystkie, Helios Gdynia, GCF), pod nimi dni w jednym
  przewijanym rzędzie i filmy z godzinami; stuknięcie godziny otwiera zakup biletu.
  Wyszukiwarka po tytule, reżyserze i obsadzie, sortowanie oraz układ listy albo plakatów.
- **Filtry** — panel z dolnego menu: pora dnia, wersja językowa, format (2D/3D/IMAX/Dream/Atmos),
  minimalna ocena, rodzaj, ulubione, gatunek.
- **Premiery** — zapowiedzi z datami i liczbą osób, które chcą zobaczyć film.
- **Karta filmu** — oceny użytkowników i krytyków, rozkład głosów, opis, zwiastun, data premiery,
  od kiedy film jest grany i do kiedy sięga ogłoszony plan seansów.
- Tryb jasny i ciemny przełączany w dolnym menu, wygląd dopasowany do iPhone'a, ulubione zapamiętywane na urządzeniu.

## Uruchomienie

Wymagany tylko **Node 20+**. Strona nie ma zależności ani kroku budowania — `npm install`
potrzebny jest dopiero do aplikacji iOS (Capacitor).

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

## Aplikacja iOS

Ta sama strona działa jako natywna aplikacja iOS — projekt Xcode leży w `ios/` (Capacitor),
a repertuar odświeża się w telefonie **przy każdym uruchomieniu** oraz **co 12 h** (także po powrocie z tła).

```bash
npm install
npm run scrape      # opcjonalnie: dane startowe wbudowane w aplikację
npm run ios:sync    # kopiuje public/ do projektu Xcode
npm run ios:open    # otwiera ios/App/App.xcworkspace w Xcode
```

W Xcode wybierz symulator albo podłączony iPhone i uruchom (⌘R). Do instalacji na własnym urządzeniu
potrzebne jest konto Apple ID w Signing & Capabilities. Wymagane są macOS i Xcode; przy pierwszym
otwarciu CocoaPods doinstaluje zależności natywne (`pod install`). Aplikacja wymaga iOS 16+.

Odświeżanie: `public/assets/refresh.js` pobiera repertuar Heliosa i GCF w WebView (CapacitorHttp
omija CORS), scala go tym samym kodem co `npm run scrape` (`public/assets/lib/build.js`) i zapisuje
w pamięci urządzenia. Ekran od razu pokazuje poprzednie dane, a świeże wchodzą, gdy pobieranie się
skończy (zwykle 40 s). Gdy któreś źródło zawiedzie, aplikacja zostaje przy poprzednim repertuarze,
a stopka pokazuje „nie udało się odświeżyć”.

Pierwsze uruchomienie nie potrzebuje wbudowanych danych: aplikacja pokazuje ekran „Pobieram
repertuar…”, pobiera seanse z sieci i zapisuje je na urządzeniu. Jeśli nie ma internetu, wyświetla
komunikat z przyciskiem „Spróbuj ponownie”. Katalog `ios/App/App/public` jest generowany przez
`npm run ios:sync` i nie trafia do repozytorium, więc po sklonowaniu projektu zawsze uruchom tę
komendę przed otwarciem Xcode.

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
| Helios  | API `api.helios.pl/api/v1` — to samo, z którego korzysta helios.pl   | `public/assets/lib/helios.js`  |
| GCF     | parsowanie stron `gcf.org.pl/kino-studyjne` (lista, strony filmów, dni) | `public/assets/lib/gcf.js`  |
| Filmweb | `filmweb.pl/api/v1` — wyszukanie tytułu, potem oceny                 | `public/assets/lib/filmweb.js` |

Scalanie (`public/assets/lib/build.js`, używane przez `scripts/scrape.mjs` i aplikację iOS): ten sam film z różnych kin łączony jest po tytule i reżyserze,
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
public/assets/lib/ źródła danych: helios, gcf, filmweb + scalanie (wspólne dla CLI i aplikacji)
public/assets/refresh.js  odświeżanie danych w aplikacji iOS
public/data/       wygenerowane dane i obrazy (poza repozytorium)
scripts/scrape.mjs zbieranie i zapisywanie danych (CLI)
scripts/lib/images.mjs  lokalne kopie plakatów
scripts/serve.mjs  prosty serwer statyczny
scripts/schedule.mjs  codzienne odświeżanie (launchd)
ios/               projekt Xcode aplikacji (Capacitor)
```

## Zastrzeżenia

Projekt hobbystyczny, do użytku prywatnego. Nie jest powiązany z Heliosem, Gdyńskim Centrum Filmowym
ani Filmwebem. Korzysta z nieoficjalnych, nieudokumentowanych interfejsów tych serwisów, które mogą się
zmienić albo przestać działać. Repertuar, opisy, plakaty i oceny należą do ich właścicieli — dlatego
nie ma ich w repozytorium. Scraper odpytuje źródła raz dziennie; nie zwiększaj tej częstotliwości.

Kod na licencji [MIT](LICENSE).
