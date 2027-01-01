# Trójkino

Co grają w kinach Trójmiasta — w jednym miejscu. Agregat repertuaru **Heliosa Gdynia**
(Centrum Riviera) i **Gdyńskiego Centrum Filmowego** z ocenami z **Filmwebu**, **Metacritic**
i **Rotten Tomatoes**.

<img src="docs/screenshot-dark.png" alt="Trójkino – tryb ciemny" width="375">

<details>
<summary>Tryb jasny</summary>

<img src="docs/screenshot-light.png" alt="Trójkino – tryb jasny" width="375">

</details>

## Co potrafi

- **Repertuar** — na górze kafelki wyboru kina (wszystkie, Helios Gdynia, GCF), pod nimi dni w jednym
  przewijanym rzędzie i filmy z godzinami; seanse zapisane w Biletach są wyróżnione kolorem, a pozostałe
  kafelki w układzie plakatów mają neutralne wypełnienie i biletową perforację. Logotypy kin
  można włączyć w Ustawieniach; logotyp Heliosa dopasowuje się do jasnego lub ciemnego motywu i jest widoczny
  także przy grupach seansów.
  Godziny pokazują format i wersję językową, a karta filmu dodatkowo salę. Wyszukiwarka po tytule,
  reżyserze i obsadzie, sortowanie oraz układ listy albo plakatów.
- **Filtry** — panel z dolnego menu: pora dnia, wersja językowa, format (2D/3D/IMAX/Dream/Atmos),
  minimalna ocena, rodzaj, ulubione, gatunek.
- **Premiery** — lista albo kalendarz miesięczny z plakatami, logotypami kin przy ich nazwach i liczbą osób, które chcą zobaczyć film.
- **Karta filmu** — oceny Filmweb, Metacritic i Rotten Tomatoes z odnośnikami oraz logotypami Filmwebu i Metacritic;
  skrócony wariant (użytkownicy/widzowie albo krytycy) wybiera się w Ustawieniach, a sekcja „Oceny” pokazuje
  oba wyniki. Rotten Tomatoes pokazuje
  odpowiedni Tomatometer lub Popcornmeter z oryginalną ikoną; szczegóły seansów pokazują format, wersję
  językową i nazwę sali, gdy jest dostępna (Helios udostępnia typ sali bez numeru), a lista seansów
  i wybór godziny do kalendarza respektują wybrane kino;
  opis, zwiastun, polska premiera kinowa z Filmwebu
  (oraz osobno informacyjna premiera światowa), liczba dni i tygodni wyświetlania oraz pełna data ostatnich seansów.
- **Dodaj do kalendarza** — wybór dnia, godziny i kina, zapis seansu w Biletach oraz plik `.ics` z tytułem,
  adresem kina i czasem trwania, który można otworzyć w Kalendarzu na iPhonie.
- **Dodaj do Biletów** — zapisuje wybrany seans w aplikacji bez tworzenia wydarzenia w kalendarzu.
- **Bilety** — widok listy, kalendarza lub miesięcy; można oznaczać seanse jako obejrzane. Kalendarz pokazuje
  okładki i bilet wybranego dnia nad siatką miesiąca. Bilet zawiera też format i wersję językową seansu oraz
  salę, jeśli kino udostępnia jej nazwę. Okładki zapisanych filmów są zachowywane na urządzeniu,
  także gdy film zniknie z repertuaru. W Ustawieniach można wyeksportować bilety do pliku JSON i zaimportować
  je na innym urządzeniu; import pozwala dopisać bilety lub zastąpić nimi lokalne dane i nie wymaga serwera.
  Opcjonalne statystyki pokazują liczbę obejrzanych seansów oraz najczęstszy dzień tygodnia, godzinę i kino.
- **Ustawienia** — odświeżanie repertuaru oraz data, liczby tytułów i seansów i źródła danych; sześć motywów:
  jasny, ciemny, AMOLED, zgodny z systemem, wysoki kontrast i sepia. Motywy wybiera się na kafelkach z ikonami.
  Dostępne są też kolor przycisków, szklane menu, duże kafelki polecanych filmów, wybór rodzaju i widocznych źródeł ocen oraz logotypów. Kategorie
  ustawień można zwijać, a ich stan jest zapamiętywany. Wyłączony rodzaj etykiety (np. Kino Kobiet) ukrywa
  swoje seanse w repertuarze.
- Wygląd dopasowany do iPhone'a, ulubione i ustawienia zapamiętywane na urządzeniu.

## Uruchomienie

Wymagany tylko **Node 20+**. Strona nie ma zależności ani kroku budowania.

```bash
npm start        # uruchom w katalogu projektu; http://localhost:4173
# inny port: PORT=8080 npm start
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
Serwer pobiera dane najwyżej raz na 5 minut, a oceny i daty premier Filmwebu oraz oceny Metacritic i Rotten Tomatoes
raz dziennie.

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
i wykonuje dalsze etapy. W Ustawieniach widać datę danych i status pobierania. Na GitHub Actions, gdzie nie ma
lokalnych danych, poprzedni repertuar i plakaty pochodzą z opublikowanej strony (`https://<właściciel>.github.io/<repo>/`,
inny adres: zmienna `SITE_URL`). Skrypt kończy się błędem tylko wtedy, gdy poprzednich danych nie da się odczytać lub nie ma ich wcale.

## Skąd są dane

| Źródło  | Jak                                                                  | Plik                      |
|---------|----------------------------------------------------------------------|---------------------------|
| Helios  | API `api.helios.pl/api/v1` — to samo, z którego korzysta helios.pl   | `scripts/lib/helios.js` |
| GCF     | parsowanie stron `gcf.org.pl/kino-studyjne` (lista, strony filmów, dni) | `scripts/lib/gcf.js` |
| Filmweb | `filmweb.pl/api/v1` — wyszukanie i oceny; strona filmu — daty premier | `scripts/lib/filmweb.js` |
| Metacritic | `backend.metacritic.com` — tytuł międzynarodowy i rok, potem oceny | `scripts/lib/metacritic.js` |
| Rotten Tomatoes | wyszukiwanie i publiczna karta filmu — Tomatometer i Popcornmeter | `scripts/lib/rottentomatoes.js` |

Scalanie (`scripts/lib/build.js`): ten sam film z różnych kin łączony jest po tytule i reżyserze,
ukraińskie wersje Heliosa trafiają pod film główny, a dopiski GCF w tytule („| NAPISY”, „| BALET W KINIE”)
stają się wersją językową albo etykietą cyklu. Dopasowania i oceny serwisów są zapamiętywane w
`data/filmweb-cache.json`, `data/metacritic-cache.json` i `data/rottentomatoes-cache.json`;
`data/history.json` pamięta, od kiedy tytuł jest na afiszu.

Dwie rzeczy, o których warto wiedzieć:

- **„Do kiedy grane”** to data ostatniego ogłoszonego seansu, a nie koniec wyświetlania —
  kina publikują repertuar z mniej więcej tygodniowym wyprzedzeniem.
- Etykiety „Premiera” i „Nowość” są wyliczane względem polskiej premiery kinowej i daty danego seansu.
- **„Od kiedy grane”** liczy się od polskiej premiery kinowej, jeśli już minęła; w pozostałych przypadkach
  od pierwszego seansu, który zobaczył scraper.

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
Filmwebem, Metacritic ani Rotten Tomatoes. Korzysta z nieoficjalnych, nieudokumentowanych interfejsów tych serwisów, które mogą się
zmienić albo przestać działać. Repertuar, opisy, plakaty i oceny należą do ich właścicieli — dlatego
nie ma ich w repozytorium. Serwer pobiera repertuar najwyżej raz na 5 minut; nie zwiększaj tej częstotliwości.

Kod na licencji [MIT](LICENSE).
