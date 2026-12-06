// Un vrai live entre deux téléphones : vraie fonction serveur, vrai serveur LiveKit local,
// vraie caméra et vrai micro (simulés par Chrome). Nécessite `livekit-server --dev`.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { devices } from "@playwright/test";
import { mockSupabase, type FakeAccess } from "./supabase-mock";
import { connectPhone, createLiveWorld, LIVEKIT_URL } from "./live-mock";

const TEACHER_ACCESS: FakeAccess = {
  kind: "member",
  teacher: true,
  member: {
    id: "m1",
    full_name: "Bilong Josué",
    username: "josue",
    family_id: 1,
    title: "",
    roles: ["encadreur"],
  },
};
const TEACHER = {
  uid: "teacher-0001-aaaa",
  family: true,
  teacher: true,
  memberName: "Bilong Josué",
};
const FAMILY = { uid: "family-0002-bbbb", family: true, teacher: false, memberName: null };

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  const ok = await fetch(LIVEKIT_URL.replace(/^ws/, "http"))
    .then((r) => r.ok)
    .catch(() => false);
  test.skip(
    !ok,
    `Serveur LiveKit de test absent (${LIVEKIT_URL}) : lancer « livekit-server --dev ».`,
  );
});

// Un seul jeu de deux téléphones suffit : on ne répète pas ce test sur le second format d'écran.
// eslint-disable-next-line no-empty-pattern -- Playwright impose ce premier argument
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "Android (Pixel 7)", "Un seul format d'écran");
});

async function phone(browser: Browser) {
  const ctx = await browser.newContext({
    ...devices["Pixel 7"],
    permissions: ["camera", "microphone"],
  });
  return ctx.newPage();
}

const videoPlaying = (page: Page, tileName: RegExp) =>
  page
    .getByTestId("stage-tile")
    .filter({ hasText: tileName })
    .locator("video")
    .evaluate((v: HTMLVideoElement) => v.videoWidth > 0 && !v.paused)
    .catch(() => false);

test("live complet : lancer, rejoindre, lever la main, monter sur scène, chatter, terminer", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const world = createLiveWorld();

  // --- L'encadreur lance le live depuis la page Enseignements
  const host = await phone(browser);
  await mockSupabase(host, { access: TEACHER_ACCESS });
  await connectPhone(host, world, TEACHER);
  await host.goto("/enseignements");
  await host.getByRole("button", { name: "Lancer un live pour la famille" }).tap();
  await host.getByLabel("Titre du live").fill("Veillée de prière");
  await host.getByRole("button", { name: "Lancer le live" }).tap();
  await expect(host).toHaveURL(/\/live\//);
  await expect(host.getByText("Tu entres en tant que")).toContainText("Bilong Josué");
  await host.getByRole("button", { name: "Rejoindre le live" }).tap();

  // Sa caméra et son micro démarrent tout seuls.
  await expect(host.getByRole("heading", { name: "Veillée de prière" })).toBeVisible();
  await expect.poll(() => videoPlaying(host, /Bilong Josué/), { timeout: 20_000 }).toBe(true);
  await expect(host.getByRole("button", { name: "Couper le micro" })).toBeVisible();

  // --- Un proche voit « En direct » sur l'accueil et rejoint
  const viewer = await phone(browser);
  await mockSupabase(viewer);
  await connectPhone(viewer, world, FAMILY);
  await viewer.goto("/");
  await viewer.getByRole("link", { name: /En direct : Veillée de prière/ }).tap();
  await viewer.getByLabel("Ton prénom").fill("Paul");
  await viewer.getByRole("button", { name: "Rejoindre le live" }).tap();

  // Il voit et reçoit la vidéo de l'encadreur (vrai flux vidéo via LiveKit).
  await expect.poll(() => videoPlaying(viewer, /Bilong Josué/), { timeout: 20_000 }).toBe(true);
  await expect(viewer.getByTestId("stage-tile").filter({ hasText: "Bilong Josué" })).toContainText(
    "Animateur",
  );
  await expect(viewer.getByLabel("2 personnes")).toBeVisible();
  // Un spectateur n'a ni micro ni caméra, seulement « Lever la main ».
  await expect(viewer.getByRole("button", { name: "Activer le micro" })).toHaveCount(0);

  // --- Chat du live
  await viewer.getByLabel("Message pour le chat du live").fill("Bonsoir la famille !");
  await viewer.getByRole("button", { name: "Envoyer dans le chat" }).tap();
  await expect(host.getByRole("log", { name: "Chat du live" })).toContainText(
    "Paul Bonsoir la famille !",
  );
  await expect(viewer.getByRole("log", { name: "Chat du live" })).toContainText(
    "Moi Bonsoir la famille !",
  );

  // --- Paul lève la main, l'encadreur le fait monter
  await viewer.getByRole("button", { name: "Lever la main" }).tap();
  await host.getByRole("tab", { name: /Participants/ }).tap();
  const handRow = host.getByRole("listitem").filter({ hasText: "Paul" });
  await expect(handRow.getByRole("button", { name: "Faire monter" })).toBeVisible({
    timeout: 10_000,
  });
  await handRow.getByRole("button", { name: "Faire monter" }).tap();

  await expect(viewer.getByText("Tu es sur scène ! Active ton micro pour parler.")).toBeVisible({
    timeout: 10_000,
  });
  await viewer.getByRole("button", { name: "Activer le micro" }).tap();
  await viewer.getByRole("button", { name: "Activer la caméra" }).tap();

  // L'encadreur voit Paul sur scène, micro ouvert, avec sa vidéo.
  const paulTile = host.getByTestId("stage-tile").filter({ hasText: "Paul" });
  await expect(paulTile).toBeVisible({ timeout: 10_000 });
  await expect(paulTile.getByLabel("micro ouvert")).toBeVisible({ timeout: 10_000 });
  await expect.poll(() => videoPlaying(host, /Paul/), { timeout: 20_000 }).toBe(true);

  // --- Mode « son seulement » chez Paul : il ne télécharge plus la vidéo de l'encadreur
  await viewer.getByRole("button", { name: "Son seulement (économise les données)" }).tap();
  await expect(
    viewer.getByTestId("stage-tile").filter({ hasText: "Bilong Josué" }).locator("video"),
  ).toHaveCount(0);
  await viewer.getByRole("button", { name: "Revoir la vidéo" }).tap();
  await expect.poll(() => videoPlaying(viewer, /Bilong Josué/), { timeout: 20_000 }).toBe(true);

  // --- L'encadreur fait redescendre Paul
  await host
    .getByRole("listitem")
    .filter({ hasText: "Paul" })
    .getByRole("button", { name: "Faire descendre" })
    .tap();
  await expect(viewer.getByText("Tu es redescendu de la scène.")).toBeVisible({ timeout: 10_000 });
  await expect(host.getByTestId("stage-tile").filter({ hasText: "Paul" })).toHaveCount(0, {
    timeout: 10_000,
  });

  // --- L'encadreur termine : tout le monde est prévenu
  host.once("dialog", (d) => void d.accept());
  await host.getByRole("button", { name: "Terminer" }).tap();
  await expect(viewer.getByText("Le live est terminé")).toBeVisible({ timeout: 15_000 });
  expect(world.lives[0]?.status).toBe("ended");

  await host.context().close();
  await viewer.context().close();
});

test("la famille ne voit pas « Lancer un live », et un live terminé ne peut plus être rejoint", async ({
  browser,
}) => {
  const world = createLiveWorld();
  world.lives.push({
    id: "11111111-0000-4000-8000-000000000000",
    title: "Ancien live",
    host_id: TEACHER.uid,
    host_name: "Bilong Josué",
    room_name: "live-ancien",
    status: "ended",
    started_at: new Date(Date.now() - 3600_000).toISOString(),
  });
  const page = await phone(browser);
  await mockSupabase(page);
  await connectPhone(page, world, FAMILY);

  await page.goto("/enseignements");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Lancer un live pour la famille" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /En direct/ })).toHaveCount(0);

  await page.goto("/live/11111111-0000-4000-8000-000000000000");
  await expect(page.getByText("Ce live est terminé ou n'a pas encore commencé.")).toBeVisible();
  await page.getByLabel("Ton prénom").fill("Paul");
  await page.getByRole("button", { name: "Rejoindre le live" }).tap();
  await expect(page.getByRole("alert")).toContainText("Ce live est terminé.");
  await page.context().close();
});
