# Trójkino

Co grają w kinach Trójmiasta — w jednym miejscu. Agregat repertuaru **Heliosa Gdynia**
(Centrum Riviera) i **Gdyńskiego Centrum Filmowego** z ocenami z **Filmwebu** i **Metacritic**.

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
- **Premiery** — lista albo kalendarz miesięczny z plakatami, z liczbą osób, które chcą zobaczyć film.
- **Karta filmu** — oceny do wyboru: Filmweb albo Metacritic, opis, zwiastun, data premiery,
  od kiedy film jest grany i do kiedy sięga ogłoszony plan seansów.
- **Dodaj do kalendarza** — wybór dnia, godziny i kina, a potem plik `.ics` z tytułem, adresem kina
  i czasem trwania seansu, który otwiera Kalendarz na iPhonie.
- **Bilety** — seanse dodane do kalendarza, zapamiętane na urządzeniu. Można je usunąć albo ukryć jako
  obejrzane; w repertuarze są wyróżnione kolorem.
- **Ustawienia** — odświeżanie danych, tryb jasny albo ciemny, kolor przycisków z koła kolorów, szklane menu,
  duże kafelki polecanych filmów, oceny Filmwebu i Metacritic oraz etykiety. Wyłączony rodzaj etykiety
  (np. Kino Kobiet) ukrywa swoje seanse w repertuarze, a nad listą widać, ile ich ukryto.
- Wygląd dopasowany do iPhone'a, ulubione i ustawienia zapamiętywane na urządzeniu.

## Uruchomienie

Wymagany tylko **Node 20+**. Strona nie ma zależności ani kroku budowania.

```bash
git clone https://github.com/DawidMazur/trojkino.git
cd trojkino
npm start        # http://localhost:4173 (inny port: PORT=8080 npm start)
```

Repozytorium zawiera sam kod. Przy pierwszym otwarciu strony serwer sam pobiera repertuar
(od pół minuty do kilku minut) i zapisuje go w `public/data/` oraz `data/`.

## Na serwerze i na iPhonie

Uruchom `npm start` jako stałą usługę (systemd, pm2, Docker) za serwerem z HTTPS (np. nginx, Caddy).
Katalogi `public/data/` i `data/` muszą być zapisywalne i trwałe. Samo podanie `public/` jako plików
statycznych nie wystarczy: odświeżanie i pliki kalendarza obsługuje `scripts/serve.mjs`.

Skrót na iPhonie: otwórz adres strony w Safari, stuknij Udostępnij, potem „Do ekranu początkowego”.

## Odświeżanie danych

Strona prosi serwer o świeży repertuar przy każdym otwarciu i po powrocie do niej; w Ustawieniach jest też
przycisk „Odśwież dane z kin”. Poprzedni repertuar zostaje na ekranie, aż nowy będzie gotowy (zwykle około pół minuty).
Serwer pobiera dane najwyżej raz na 5 minut, a oceny Filmwebu i Metacritic raz dziennie.

Dane można też pobierać bez otwierania strony:

```bash
npm run scrape             # ręcznie
npm run schedule:install   # codziennie o 6:30 (inna godzina: npm run schedule:install -- 7:15)
npm run schedule:status    # stan zadania i ostatnie wpisy logu
npm run schedule:uninstall
```

Harmonogram korzysta z `launchd`, czyli działa na **macOS**. Na Linuksie wystarczy wpis w cronie
uruchamiający `npm run scrape`. Pomniejszanie plakatów używa `sips` (macOS); na innych systemach
obrazy zostają w oryginalnym rozmiarze.

Jeśli pobranie danych kina się nie uda albo kino zwróci pusty repertuar, skrypt **zostawia jego poprzednie seanse**
i wykonuje dalsze etapy, a stopka strony podaje, z kiedy jest ten repertuar. Na GitHub Actions, gdzie nie ma
lokalnych danych, poprzedni repertuar i plakaty pochodzą z opublikowanej strony (`https://<właściciel>.github.io/<repo>/`,
inny adres: zmienna `SITE_URL`). Skrypt kończy się błędem tylko wtedy, gdy poprzednich danych nie da się odczytać lub nie ma ich wcale.

## Skąd są dane

| Źródło  | Jak                                                                  | Plik                      |
|---------|----------------------------------------------------------------------|---------------------------|
| Helios  | API `api.helios.pl/api/v1` — to samo, z którego korzysta helios.pl   | `scripts/lib/helios.js` |
| GCF     | parsowanie stron `gcf.org.pl/kino-studyjne` (lista, strony filmów, dni) | `scripts/lib/gcf.js` |
| Filmweb | `filmweb.pl/api/v1` — wyszukanie tytułu, potem oceny                 | `scripts/lib/filmweb.js` |
| Metacritic | `backend.metacritic.com` — tytuł międzynarodowy i rok, potem oceny | `scripts/lib/metacritic.js` |

Scalanie (`scripts/lib/build.js`): ten sam film z różnych kin łączony jest po tytule i reżyserze,
ukraińskie wersje Heliosa trafiają pod film główny, a dopiski GCF w tytule („| NAPISY”, „| BALET W KINIE”)
stają się wersją językową albo etykietą cyklu. Dopasowania Filmwebu są zapamiętywane w
`data/filmweb-cache.json`, a `data/history.json` pamięta, od kiedy tytuł jest na afiszu.

Dwie rzeczy, o których warto wiedzieć:

- **„Do kiedy grane”** to data ostatniego ogłoszonego seansu, a nie koniec wyświetlania —
  kina publikują repertuar z mniej więcej tygodniowym wyprzedzeniem.
- **„Od kiedy grane”** dla tytułów bez daty premiery liczy się od pierwszego seansu, który zobaczył scraper.

## Struktura

```
public/            strona (index.html, assets/*.js, assets/styles.css)
public/data/       wygenerowane dane i obrazy (poza repozytorium)
scripts/scrape.mjs zbieranie i zapisywanie danych (CLI)
scripts/lib/       źródła danych, scalanie, plakaty, odświeżanie i pliki kalendarza
scripts/serve.mjs  serwer strony
scripts/schedule.mjs  codzienne odświeżanie (launchd)
```

## Zastrzeżenia

Projekt hobbystyczny, do użytku prywatnego. Nie jest powiązany z Heliosem, Gdyńskim Centrum Filmowym,
Filmwebem ani Metacritic. Korzysta z nieoficjalnych, nieudokumentowanych interfejsów tych serwisów, które mogą się
zmienić albo przestać działać. Repertuar, opisy, plakaty i oceny należą do ich właścicieli — dlatego
nie ma ich w repozytorium. Serwer pobiera repertuar najwyżej raz na 5 minut; nie zwiększaj tej częstotliwości.

Kod na licencji [MIT](LICENSE).
