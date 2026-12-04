import { test } from "node:test";
import assert from "node:assert/strict";
import { formatTime, splitReceptions, todayIso, type Reception } from "./reception-dates.ts";

const r = (id: string, reception_date: string): Reception => ({
  id,
  host_name: id,
  reception_date,
  start_time: null,
  place: "",
  notes: "",
  summary: "",
});

test("sépare les réceptions à venir (dont aujourd'hui) et passées, les plus récentes d'abord", () => {
  const { upcoming, past } = splitReceptions(
    [r("a", "2026-11-01"), r("b", "2026-11-20"), r("c", "2026-12-04"), r("d", "2027-01-10")],
    "2026-12-04",
  );
  assert.deepEqual(
    upcoming.map((x) => x.id),
    ["c", "d"],
  );
  assert.deepEqual(
    past.map((x) => x.id),
    ["b", "a"],
  );
});

test("formate l'heure", () => {
  assert.equal(formatTime("15:00:00"), "15 h");
  assert.equal(formatTime("09:30:00"), "9 h 30");
  assert.equal(formatTime(null), "");
});

test("donne la date locale", () => {
  assert.equal(todayIso(new Date(2026, 0, 5)), "2026-01-05");
});
