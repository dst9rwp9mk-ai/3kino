export function filterBySelectedCinemas(screenings, selectedCinemas) {
  return selectedCinemas.size
    ? screenings.filter((screening) => selectedCinemas.has(screening.c))
    : screenings;
}
