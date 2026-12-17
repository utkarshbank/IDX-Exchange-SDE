import { parsePhotos } from "./photos";

test("returns the URLs from a JSON string array", () => {
  expect(parsePhotos('["https://a.jpg","https://b.jpg"]')).toEqual(["https://a.jpg", "https://b.jpg"]);
});

test("accepts an array that is already parsed", () => {
  expect(parsePhotos(["https://a.jpg"])).toEqual(["https://a.jpg"]);
});

test("pulls the URL out of photo objects and skips unreadable entries", () => {
  expect(
    parsePhotos([{ url: "https://a.jpg" }, { MediaURL: "https://b.jpg" }, { nothing: true }, null])
  ).toEqual(["https://a.jpg", "https://b.jpg"]);
});

test("returns an empty array for null, empty, invalid JSON and non-arrays", () => {
  for (const bad of [null, undefined, "", "not json{{", "{}", "42", 7]) {
    expect(parsePhotos(bad)).toEqual([]);
  }
});