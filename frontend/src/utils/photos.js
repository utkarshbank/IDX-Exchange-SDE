// L_Photos arrives from the database as a JSON *string* (a longtext column), not an array, and
// the data is inconsistent: it can be null, empty, invalid JSON, plain URL strings in some rows
// and objects like { url: "..." } in others. This helper accepts all of those and always
// returns a plain array of URL strings, so components never have to guard against bad data.
export function parsePhotos(raw) {
  if (!raw) return [];
  let data = raw;
  if (typeof raw === "string") {
    try {
      data = JSON.parse(raw);
    } catch {
      return []; // invalid JSON: treat it as "no photos" instead of crashing the card
    }
  }
  if (!Array.isArray(data)) return [];
  return data
    .map((item) => {
      if (typeof item === "string") return item;
      if (item && typeof item === "object") {
        // different feeds name the field differently
        return item.url || item.uri || item.MediaURL || item.src || null;
      }
      return null;
    })
    .filter(Boolean); // drop entries we could not read a URL from
}