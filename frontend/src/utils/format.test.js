import { money, num, formatTime, formatDate } from "./format";

test("money formats dollars and handles missing values", () => {
  expect(money(500000)).toBe(`$${(500000).toLocaleString()}`);
  expect(money(null)).toBe("Price unavailable");
  expect(money("")).toBe("Price unavailable");
});

test("num formats numbers and shows a dash when missing", () => {
  expect(num(1800)).toBe((1800).toLocaleString());
  expect(num(undefined)).toBe("–");
});

test("formatTime converts 24-hour times to 12-hour", () => {
  expect(formatTime("13:00:00")).toBe("1:00 PM");
  expect(formatTime("00:30:00")).toBe("12:30 AM");
  expect(formatTime("09:05:00")).toBe("9:05 AM");
  expect(formatTime("12:00:00")).toBe("12:00 PM");
  expect(formatTime(null)).toBe("");
  expect(formatTime("soon")).toBe("soon");
});

test("formatDate writes a YYYY-MM-DD date out in words", () => {
  const text = formatDate("2026-09-19");
  expect(text).toContain("2026");
  expect(text).toContain("19");
  expect(formatDate("not a date")).toBe("not a date");
});