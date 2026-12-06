import { expect, test } from "@playwright/test";
import { FIXTURES, mockSupabase, passion } from "./supabase-mock";

const VIDEO_10S = `${FIXTURES}video-10s.mp4`;
const VIDEO_75S = `${FIXTURES}video-75s.mp4`;
const IMAGE = `${FIXTURES}image.png`;

test.describe("Art et passion sur téléphone", () => {
  test("la famille ne voit que les vidéos validées", async ({ page }) => {
    const rec = await mockSupabase(page, {
      passions: [
        passion("v1", { title: "Je chante Amazing Grace", author_name: "Sara", duration_s: 42 }),
        passion("v2", { title: "Danse traditionnelle", author_name: "Tabita" }),
        passion("p1", { title: "Vidéo en attente", status: "pending", approved_at: null }),
      ],
    });
    await page.goto("/art-passion");

    await expect(page.getByRole("heading", { name: /Une minute/ })).toBeVisible();
    await expect(page.getByText("Je chante Amazing Grace")).toBeVisible();
    await expect(page.getByText("Danse traditionnelle")).toBeVisible();
    await expect(page.getByText("Sara")).toBeVisible();
    await expect(page.getByText("0:42")).toBeVisible();
    await expect(page.getByText("Vidéo en attente")).toHaveCount(0);
    expect(rec.listQueries.join()).toContain("status=eq.approved");
  });

  test("une vidéo validée se lance au toucher", async ({ page }) => {
    await mockSupabase(page, { passions: [passion("v1", { title: "Mon dessin" })] });
    await page.goto("/art-passion");
    await page.getByRole("button", { name: "Lire « Mon dessin »" }).tap();
    const video = page.getByLabel("Mon dessin, par Tabita");
    await expect(video).toHaveAttribute("controls", "");
    await expect
      .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
      .toBeGreaterThan(0);
  });

  test("aucune vidéo : message d'invitation", async ({ page }) => {
    await mockSupabase(page);
    await page.goto("/art-passion");
    await expect(page.getByText("Sois le premier à partager ta passion !")).toBeVisible();
  });

  test("chargement impossible : message d'erreur", async ({ page }) => {
    await mockSupabase(page, { listFails: true });
    await page.goto("/art-passion");
    await expect(page.getByRole("alert")).toContainText("n'ont pas pu être chargées", {
      timeout: 15_000,
    });
  });

  test("sans code familial, la page n'est pas accessible", async ({ page }) => {
    await mockSupabase(page, { access: "none", passions: [passion("v1", { title: "Secret" })] });
    await page.goto("/art-passion");
    await expect(page.getByText(/code familial/i).first()).toBeVisible();
    await expect(page.getByText("Secret")).toHaveCount(0);
  });

  test("partager sa passion : du choix de la vidéo jusqu'au message de remerciement", async ({
    page,
  }) => {
    const rec = await mockSupabase(page);
    await page.goto("/art-passion");
    await page.getByRole("button", { name: "Partager ma passion" }).tap();

    const send = page.getByRole("button", { name: "Envoyer ma vidéo" });
    await expect(send).toBeDisabled(); // pas de vidéo choisie

    await page.getByLabel("Ton prénom").fill("Tabita");
    await page.getByLabel("Titre").fill("Ma danse");
    await page.getByLabel("Quelques mots (facultatif)").fill("Au camp 2026");
    await page.locator("#passion-video").setInputFiles(VIDEO_10S);

    // Durée lue par le vrai navigateur dans le fichier vidéo.
    await expect(page.getByText(/^0:10 ·/)).toBeVisible();
    await expect(page.locator("form video")).toBeVisible(); // aperçu
    await expect(send).toBeEnabled();
    await send.tap();

    await expect(page.getByRole("status")).toContainText("Ta vidéo est bien envoyée");
    await expect(page.locator("form")).toHaveCount(0);

    expect(rec.uploads).toHaveLength(1);
    expect(rec.uploads[0]?.path).toMatch(/^[0-9a-f-]{36}\.mp4$/);
    expect(rec.uploads[0]?.contentType).toBe("video/mp4");
    // C'est bien le fichier choisi qui part (Playwright ne montre pas son contenu binaire).
    expect(rec.uploads[0]?.body).toContain('filename="video-10s.mp4"');

    expect(rec.inserts).toHaveLength(1);
    const row = rec.inserts[0]!;
    expect(row).toMatchObject({
      author_name: "Tabita",
      title: "Ma danse",
      description: "Au camp 2026",
      video_path: rec.uploads[0]?.path,
    });
    expect(Number(row["duration_s"])).toBeCloseTo(10, 0);
    expect(row).not.toHaveProperty("status"); // reste « en attente » jusqu'à la validation

    // La fois suivante, le prénom est déjà rempli.
    await page.getByRole("button", { name: "Partager ma passion" }).tap();
    await expect(page.getByLabel("Ton prénom")).toHaveValue("Tabita");
  });

  test("une vidéo de plus d'une minute est refusée dès le choix", async ({ page }) => {
    const rec = await mockSupabase(page);
    await page.goto("/art-passion");
    await page.getByRole("button", { name: "Partager ma passion" }).tap();
    await page.locator("#passion-video").setInputFiles(VIDEO_75S);

    await expect(page.getByRole("alert")).toContainText("Cette vidéo dure 1:15");
    await expect(page.getByRole("button", { name: "Envoyer ma vidéo" })).toBeDisabled();
    expect(rec.uploads).toHaveLength(0);
  });

  test("un fichier qui n'est pas une vidéo est refusé", async ({ page }) => {
    await mockSupabase(page);
    await page.goto("/art-passion");
    await page.getByRole("button", { name: "Partager ma passion" }).tap();
    await page.locator("#passion-video").setInputFiles(IMAGE);
    await expect(page.getByRole("alert")).toContainText("Format non pris en charge");
  });

  test("envoi raté (pas de réseau) : message, et le formulaire reste rempli", async ({ page }) => {
    const rec = await mockSupabase(page, { uploadFails: true });
    await page.goto("/art-passion");
    await page.getByRole("button", { name: "Partager ma passion" }).tap();
    await page.getByLabel("Ton prénom").fill("Tabita");
    await page.getByLabel("Titre").fill("Ma danse");
    await page.locator("#passion-video").setInputFiles(VIDEO_10S);
    await expect(page.getByText(/^0:10 ·/)).toBeVisible();
    await page.getByRole("button", { name: "Envoyer ma vidéo" }).tap();

    await expect(page.getByRole("alert")).toContainText("L'envoi de la vidéo a échoué");
    await expect(page.getByLabel("Titre")).toHaveValue("Ma danse");
    await expect(page.getByRole("button", { name: "Envoyer ma vidéo" })).toBeEnabled();
    expect(rec.inserts).toHaveLength(0);
  });

  test("le bouton Fermer referme le formulaire", async ({ page }) => {
    await mockSupabase(page);
    await page.goto("/art-passion");
    await page.getByRole("button", { name: "Partager ma passion" }).tap();
    await page.getByRole("button", { name: "Fermer" }).tap();
    await expect(page.locator("form")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Partager ma passion" })).toBeVisible();
  });

  test("« J'admire » : le cœur s'allume puis s'éteint", async ({ page }) => {
    const rec = await mockSupabase(page, { passions: [passion("v1", { likes_count: 4 })] });
    await page.goto("/art-passion");
    const heart = page.getByRole("button", { name: /J'admire/ });
    await expect(heart).toHaveText(/4/);
    await expect(heart).toHaveAttribute("aria-pressed", "false");

    await heart.tap();
    await expect(heart).toHaveText(/5/);
    await expect(heart).toHaveAttribute("aria-pressed", "true");

    await heart.tap();
    await expect(heart).toHaveText(/4/);
    expect(rec.likes).toHaveLength(2);
    expect(rec.likes[0]).toMatchObject({ p_passion: "v1" });
    expect(rec.likes[0]?.["p_device"]).toEqual(rec.likes[1]?.["p_device"]);
  });

  test("la page tient dans l'écran du téléphone, sans défilement horizontal", async ({ page }) => {
    await mockSupabase(page, { passions: [passion("v1"), passion("v2"), passion("v3")] });
    await page.goto("/art-passion");
    await page.getByRole("button", { name: "Partager ma passion" }).tap();
    await expect(page.locator("form")).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    // Les boutons principaux sont assez grands pour un doigt (au moins 40 px de haut).
    const box = await page.getByRole("button", { name: "Envoyer ma vidéo" }).boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(40);
  });
});
