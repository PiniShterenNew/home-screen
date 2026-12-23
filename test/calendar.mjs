import assert from "node:assert/strict";
import test from "node:test";
import { parseCalendar } from "../api/feeds.js";
const ics = (...events) => ["BEGIN:VCALENDAR", "VERSION:2.0", ...events.map((e, i) => `BEGIN:VEVENT\r\nUID:${i}\r\n${e}\r\nEND:VEVENT`), "END:VCALENDAR"].join("\r\n");
test("what the calendar card lists", () => {
  const titles = parseCalendar(ics(
    "DTSTART;VALUE=DATE:20261223\r\nSUMMARY:today", "DTSTART;VALUE=DATE:20261222\r\nSUMMARY:yesterday",
    "DTSTART:20261223T180000Z\r\nSUMMARY:tonight", "DTSTART:20261223T080000Z\r\nSUMMARY:this morning",
    "DTSTART:20261201T070000Z\r\nRRULE:FREQ=WEEKLY\r\nSUMMARY:weekly", "DTSTART:20270301T070000Z\r\nSUMMARY:far",
  ), new Date("2026-12-23T12:00:00Z")).map((e) => e.title);
  assert.deepEqual(titles, ["today", "tonight", "weekly", "weekly"]);
});
