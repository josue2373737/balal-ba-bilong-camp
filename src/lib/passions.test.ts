import { test } from "node:test";
import assert from "node:assert/strict";
import { formatDuration, validatePassionFile } from "./passions";
import { activeAnnouncements, type Announcement } from "./announcements";

test("vidéos : type déduit de l'extension, poids limité à 50 Mo", () => {
  assert.equal(validatePassionFile({ type: "video/mp4", size: 10 }).ext, "mp4");
  assert.equal(validatePassionFile({ type: "", size: 10, name: "danse.MOV" }).ext, "mov");
  assert.throws(() => validatePassionFile({ type: "image/png", size: 10 }));
  assert.throws(() => validatePassionFile({ type: "video/mp4", size: 51 * 1024 * 1024 }));
  assert.throws(() => validatePassionFile({ type: "video/mp4", size: 0 }));
});

test("durée affichée en minutes:secondes", () => {
  assert.equal(formatDuration(59.6), "1:00");
  assert.equal(formatDuration(7.2), "0:07");
});

test("annonces : celles dont la date de fin est passée disparaissent", () => {
  const a = (id: string, ends_on: string | null): Announcement => ({
    id,
    message: id,
    ends_on,
    author_name: "",
    created_at: "",
  });
  const now = new Date(2026, 11, 5, 18);
  const ids = activeAnnouncements(
    [a("sans", null), a("hier", "2026-12-04"), a("auj", "2026-12-05"), a("demain", "2026-12-06")],
    now,
  ).map((x) => x.id);
  assert.deepEqual(ids, ["sans", "auj", "demain"]);
});
