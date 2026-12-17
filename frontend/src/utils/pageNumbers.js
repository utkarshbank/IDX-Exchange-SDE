// Builds the list of page buttons, e.g. [1, "…", 4, 5, 6, "…", 24]. The first and last page are
// always shown. Each case below builds the WHOLE list in one go, which is what prevents the
// "last page appears twice" bug you get from appending `total` to a range that already ends
// at the last page.
export function getPageNumbers(current, total) {
  // 7 or fewer pages: nothing to abbreviate (7 = first + last + 5 neighbours).
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  // Near the start (pages 1-4): the first five pages, then an ellipsis and the last page.
  if (current <= 4) {
    return [1, 2, 3, 4, 5, "…", total];
  }
  // Near the end (the last four pages): the first page, an ellipsis, then the last five pages.
  if (current >= total - 3) {
    return [1, "…", total - 4, total - 3, total - 2, total - 1, total];
  }
  // Middle: first page, the current page with one neighbour each side, last page.
  return [1, "…", current - 1, current, current + 1, "…", total];
}