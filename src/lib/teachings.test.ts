import { describe, expect, test } from "vitest";
import {
  CONTEXT_LABEL,
  MAX_AUDIO_BYTES,
  excerpt,
  formatDate,
  teachingCommentSchema,
  teachingSchema,
  validateTeachingAudio,
} from "./teachings";

const valid = {
  edition_year: 2026,
  day_number: 3,
  title: "  La foi qui agit  ",
  verse_ref: "Jacques 2:17",
  verse_text: "",
  author_name: "Bilong Josué",
  body: "",
  transcript: "",
  context: "camp" as const,
};

describe("enseignements : formulaire", () => {
  test("un enseignement complet est accepté et le titre est nettoyé", () => {
    const r = teachingSchema.parse(valid);
    expect(r.title).toBe("La foi qui agit");
  });

  test("le titre est obligatoire", () => {
    expect(teachingSchema.safeParse({ ...valid, title: "   " }).success).toBe(false);
  });

  test("le jour du camp va de 1 à 7", () => {
    expect(teachingSchema.safeParse({ ...valid, day_number: 0 }).success).toBe(false);
    expect(teachingSchema.safeParse({ ...valid, day_number: 8 }).success).toBe(false);
    expect(teachingSchema.safeParse({ ...valid, day_number: 7 }).success).toBe(true);
  });

  test("seuls les contextes « au camp » et « hors camp » existent", () => {
    expect(teachingSchema.safeParse({ ...valid, context: "hors_camp" }).success).toBe(true);
    expect(teachingSchema.safeParse({ ...valid, context: "ailleurs" }).success).toBe(false);
    expect(CONTEXT_LABEL.camp).toBe("Au camp biblique");
    expect(CONTEXT_LABEL.hors_camp).toBe("Hors camp biblique");
  });
});

describe("enseignements : audio", () => {
  test("le type est lu même avec un codec (audio/webm;codecs=opus)", () => {
    expect(validateTeachingAudio({ type: "audio/webm;codecs=opus", size: 1000 })).toEqual({
      ext: "webm",
      type: "audio/webm",
    });
  });

  test("12 Mo maximum, fichier vide refusé", () => {
    expect(() =>
      validateTeachingAudio({ type: "audio/mpeg", size: MAX_AUDIO_BYTES }),
    ).not.toThrow();
    expect(() => validateTeachingAudio({ type: "audio/mpeg", size: MAX_AUDIO_BYTES + 1 })).toThrow(
      /12 Mo/,
    );
    expect(() => validateTeachingAudio({ type: "audio/mpeg", size: 0 })).toThrow();
  });

  test("un format inconnu est refusé", () => {
    expect(() => validateTeachingAudio({ type: "video/mp4", size: 10 })).toThrow(/Format audio/);
  });
});

describe("enseignements : commentaires et affichage", () => {
  test("sans nom, le commentaire est signé « Un proche »", () => {
    expect(teachingCommentSchema.parse({ author: "  ", body: "Amen" }).author).toBe("Un proche");
  });

  test("un commentaire vide ou trop long est refusé", () => {
    expect(teachingCommentSchema.safeParse({ author: "", body: "   " }).success).toBe(false);
    expect(teachingCommentSchema.safeParse({ author: "", body: "a".repeat(1001) }).success).toBe(
      false,
    );
  });

  test("l'extrait resserre les espaces et coupe avec des points de suspension", () => {
    expect(excerpt("  un   texte\n court ")).toBe("un texte court");
    expect(excerpt("abcde fghij", 6)).toBe("abcde…");
  });

  test("la date est en français, vide si absente", () => {
    expect(formatDate(null)).toBe("");
    expect(formatDate("2026-12-05T10:00:00Z")).toMatch(/5 décembre 2026/);
  });
});
