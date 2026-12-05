// Formulaires et validations des rubriques Association, Rencontres, Annonces,
// Art et passion, Membres et Souvenirs.
import { describe, expect, test } from "vitest";
import { memberSchema, normalizeUsername, memberEmail, FAMILY_EMAIL } from "./access";
import { meditationDay, meditationSchema, projectSchema, summarizeFinance } from "./association";
import { announcementSchema, formatEndsOn } from "./announcements";
import { passionSchema, validatePassionFile } from "./passions";
import {
  MAX_PHOTO_BYTES,
  MAX_VIDEO_BYTES,
  receptionSchema,
  validateReceptionMedia,
} from "./receptions";
import { detailsSchema } from "./memories";

describe("membres", () => {
  const member = {
    username: "Ngo.Bilong",
    full_name: "Ngo Bilong Sara",
    family_id: 3,
    title: "Encadreur",
    roles: ["encadreur"],
    face_person_id: null,
  };

  test("un membre valide est accepté, identifiant mis en minuscules", () => {
    expect(memberSchema.parse(member).username).toBe("ngo.bilong");
  });

  test("l'identifiant « famille » est réservé au compte familial", () => {
    expect(memberSchema.safeParse({ ...member, username: "famille" }).success).toBe(false);
    expect(FAMILY_EMAIL.startsWith("famille@")).toBe(true);
  });

  test("un rôle inconnu (ex. admin) ne peut pas être donné", () => {
    expect(memberSchema.safeParse({ ...member, roles: ["admin"] }).success).toBe(false);
  });

  test("le nom est obligatoire et la famille va de 1 à 50", () => {
    expect(memberSchema.safeParse({ ...member, full_name: " " }).success).toBe(false);
    expect(memberSchema.safeParse({ ...member, family_id: 0 }).success).toBe(false);
    expect(memberSchema.safeParse({ ...member, family_id: null }).success).toBe(true);
  });

  test("l'identifiant saisi avec espaces et majuscules donne le même compte", () => {
    expect(normalizeUsername("  Josue ")).toBe("josue");
    expect(memberEmail(" Josue")).toBe(memberEmail("josue"));
  });
});

describe("méditations", () => {
  test("la référence du verset est obligatoire", () => {
    const base = { verse_ref: "Psaume 23:1", verse_text: "", message: "", author_name: "" };
    expect(meditationSchema.safeParse(base).success).toBe(true);
    expect(meditationSchema.safeParse({ ...base, verse_ref: "  " }).success).toBe(false);
  });

  test("au-delà d'hier, la date est écrite en toutes lettres", () => {
    const now = new Date(2026, 11, 5, 9);
    expect(meditationDay(new Date(2026, 11, 1, 9).toISOString(), now)).toBe("le 1 décembre");
  });

  test("juste après minuit, une méditation de la veille au soir est « hier »", () => {
    const now = new Date(2026, 11, 5, 0, 10);
    expect(meditationDay(new Date(2026, 11, 4, 23, 50).toISOString(), now)).toBe("hier");
  });
});

describe("projets et finances", () => {
  const project = {
    title: "Forage",
    description: "",
    status: "en_cours",
    progress: 40,
    budget: null,
  };

  test("l'avancement va de 0 à 100 %", () => {
    expect(projectSchema.safeParse(project).success).toBe(true);
    expect(projectSchema.safeParse({ ...project, progress: 101 }).success).toBe(false);
    expect(projectSchema.safeParse({ ...project, progress: -1 }).success).toBe(false);
  });

  test("un statut inconnu est refusé", () => {
    expect(projectSchema.safeParse({ ...project, status: "abandonne" }).success).toBe(false);
  });

  test("sans écriture, tous les totaux valent zéro", () => {
    const s = summarizeFinance([]);
    expect([s.solde, s.totalInterets, s.dettesEnCours, s.dettesOuvertes]).toEqual([0, 0, 0, 0]);
  });
});

describe("rencontres", () => {
  const reception = {
    host_name: "Famille Bilong",
    reception_date: "2026-12-20",
    start_time: "15:00",
    place: "Mbalmayo",
    notes: "",
  };

  test("une rencontre valide est acceptée, heure facultative", () => {
    expect(receptionSchema.safeParse(reception).success).toBe(true);
    expect(receptionSchema.safeParse({ ...reception, start_time: null }).success).toBe(true);
  });

  test("qui reçoit et la date sont obligatoires", () => {
    expect(receptionSchema.safeParse({ ...reception, host_name: "" }).success).toBe(false);
    expect(receptionSchema.safeParse({ ...reception, reception_date: "20/12/2026" }).success).toBe(
      false,
    );
  });

  test("souvenirs : photo 10 Mo max, vidéo 50 Mo max", () => {
    expect(validateReceptionMedia({ type: "image/jpeg", size: MAX_PHOTO_BYTES }).kind).toBe(
      "photo",
    );
    expect(() => validateReceptionMedia({ type: "image/jpeg", size: MAX_PHOTO_BYTES + 1 })).toThrow(
      /10 Mo/,
    );
    expect(validateReceptionMedia({ type: "video/mp4", size: MAX_VIDEO_BYTES }).kind).toBe("video");
    expect(() => validateReceptionMedia({ type: "video/mp4", size: MAX_VIDEO_BYTES + 1 })).toThrow(
      /50 Mo/,
    );
  });

  test("souvenirs : fichier vide ou d'un autre type refusé", () => {
    expect(() => validateReceptionMedia({ type: "image/png", size: 0 })).toThrow();
    expect(() => validateReceptionMedia({ type: "application/pdf", size: 10 })).toThrow();
  });
});

describe("annonces", () => {
  test("300 caractères maximum, message obligatoire", () => {
    const base = { message: "Rencontre dimanche", ends_on: null, author_name: "" };
    expect(announcementSchema.safeParse(base).success).toBe(true);
    expect(announcementSchema.safeParse({ ...base, message: "a".repeat(301) }).success).toBe(false);
    expect(announcementSchema.safeParse({ ...base, message: "  " }).success).toBe(false);
  });

  test("la date de fin doit être une vraie date AAAA-MM-JJ", () => {
    const base = { message: "x", author_name: "" };
    expect(announcementSchema.safeParse({ ...base, ends_on: "2026-12-24" }).success).toBe(true);
    expect(announcementSchema.safeParse({ ...base, ends_on: "24/12" }).success).toBe(false);
  });

  test("la date de fin s'affiche en français, sans décalage de jour", () => {
    expect(formatEndsOn("2026-12-24")).toBe("24 décembre");
  });
});

describe("Art et passion", () => {
  test("prénom et titre obligatoires", () => {
    const base = { author_name: "Tabita", title: "Danse", description: "" };
    expect(passionSchema.safeParse(base).success).toBe(true);
    expect(passionSchema.safeParse({ ...base, author_name: " " }).success).toBe(false);
    expect(passionSchema.safeParse({ ...base, title: "" }).success).toBe(false);
  });

  test("vidéo avec codec ou en .m4v reconnue", () => {
    expect(validatePassionFile({ type: "video/webm;codecs=vp9", size: 10 }).ext).toBe("webm");
    expect(validatePassionFile({ type: "", size: 10, name: "chant.m4v" }).ext).toBe("mp4");
  });

  test("sans type ni extension connue, la vidéo est refusée", () => {
    expect(() => validatePassionFile({ type: "", size: 10, name: "fichier" })).toThrow(/MP4/);
  });
});

describe("souvenirs photo", () => {
  test("champs facultatifs remplis par défaut", () => {
    const r = detailsSchema.parse({ caption: "" });
    expect(r).toMatchObject({ caption: "Souvenir du camp", date: "", year: "", location: "" });
  });

  test("l'année doit avoir 4 chiffres et rester plausible", () => {
    expect(detailsSchema.safeParse({ caption: "", year: "1998" }).success).toBe(true);
    expect(detailsSchema.safeParse({ caption: "", year: "98" }).success).toBe(false);
    expect(detailsSchema.safeParse({ caption: "", year: "1700" }).success).toBe(false);
  });
});
