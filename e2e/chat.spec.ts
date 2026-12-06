import { expect, test, type Page } from "@playwright/test";
import { mockSupabase, type FakeAccess } from "./supabase-mock";
import { TEACHING_ID, chatMsg, mockChat } from "./chat-mock";

const URL_PAGE = `/enseignements/${TEACHING_ID}`;
const TEACHER: FakeAccess = {
  kind: "member",
  teacher: true,
  member: {
    id: "m1",
    full_name: "Ngo Bilong Sara",
    username: "sara",
    family_id: 1,
    title: "",
    roles: ["encadreur"],
  },
};
const MEMBER: FakeAccess = {
  kind: "member",
  teacher: false,
  member: {
    id: "m2",
    full_name: "Ngo Bilong Tabita",
    username: "tabita",
    family_id: 2,
    title: "",
    roles: [],
  },
};

const log = (page: Page) => page.getByRole("log", { name: "Messages de la discussion" });
const bubble = (page: Page, text: string) =>
  log(page).getByRole("listitem").filter({ hasText: text });

test.describe("Discussion des enseignements sur téléphone", () => {
  test("l'historique s'affiche par jour, avec le badge des encadreurs", async ({ page }) => {
    await mockSupabase(page);
    const chat = await mockChat(page, {
      messages: [
        chatMsg("a1", 60 * 26, { author_name: "Paul", body: "Merci pour hier" }),
        chatMsg("a2", 30, {
          author_name: "Ngo Bilong Sara",
          author_role: "encadreur",
          body: "Bienvenue à tous",
        }),
        chatMsg("a3", 5, { author_name: "Tabita", body: "Amen" }),
      ],
    });
    await page.goto(URL_PAGE);

    await expect(page.getByRole("heading", { name: "Discussion" })).toBeVisible();
    await expect(bubble(page, "Bienvenue à tous")).toContainText("Encadreur");
    await expect(bubble(page, "Amen")).not.toContainText("Encadreur");
    await expect(log(page).getByText("Aujourd'hui")).toBeVisible();
    await expect(page.getByText("Messages des 30 derniers jours.")).toBeVisible();
    // On ne demande que les 30 derniers jours de cet enseignement.
    const q = new URLSearchParams(chat.loads[0]);
    expect(q.get("teaching_id")).toBe(`eq.${TEACHING_ID}`);
    const since = new Date(q.get("created_at")!.replace("gte.", "")).getTime();
    expect(Math.round((Date.now() - since) / 86_400_000)).toBe(30);
  });

  test("« En direct » quand la connexion temps réel est établie", async ({ page }) => {
    await mockSupabase(page);
    const chat = await mockChat(page);
    await page.goto(URL_PAGE);
    await expect(page.getByText("En direct")).toBeVisible();
    expect(chat.realtimeJoined()).toBe(true);
  });

  test("aucun message : invitation à lancer la discussion", async ({ page }) => {
    await mockSupabase(page);
    await mockChat(page);
    await page.goto(URL_PAGE);
    await expect(
      page.getByText("Aucun message pour l’instant. Lance la discussion !"),
    ).toBeVisible();
  });

  test("écrire un message : il apparaît tout de suite comme « Moi », et le prénom est retenu", async ({
    page,
  }) => {
    await mockSupabase(page);
    const chat = await mockChat(page);
    await page.goto(URL_PAGE);

    const send = page.getByRole("button", { name: "Envoyer le message" });
    await expect(send).toBeDisabled();
    await page.getByLabel("Ton prénom").fill("Tabita");
    await page.getByLabel("Ton message").fill("Gloire à Dieu pour ce message !");
    await send.tap();

    await expect(bubble(page, "Gloire à Dieu pour ce message !")).toContainText("Moi");
    await expect(page.getByLabel("Ton message")).toHaveValue("");
    expect(chat.sent).toHaveLength(1);
    expect(chat.sent[0]).toMatchObject({
      teaching_id: TEACHING_ID,
      author_name: "Tabita",
      body: "Gloire à Dieu pour ce message !",
    });
    expect(String(chat.sent[0]?.["id"])).toMatch(/^[0-9a-f-]{36}$/);
    expect(chat.sent[0]).not.toHaveProperty("author_role");

    // Après rechargement : prénom pré-rempli, et le message est toujours reconnu comme le mien.
    await page.reload();
    await expect(page.getByLabel("Ton prénom")).toHaveValue("Tabita");
    await expect(bubble(page, "Gloire à Dieu pour ce message !")).toContainText("Moi");
  });

  test("le message d'un encadreur arrive en direct, sans recharger", async ({ page }) => {
    await mockSupabase(page);
    const chat = await mockChat(page, { messages: [chatMsg("a1", 10, { body: "Bonjour" })] });
    await page.goto(URL_PAGE);
    await expect(page.getByText("En direct")).toBeVisible();

    chat.push(
      "INSERT",
      chatMsg("live-1", 0, {
        author_name: "Bilong Josué",
        author_role: "encadreur",
        body: "Qui a lu Jacques 2 ?",
      }),
    );
    await expect(bubble(page, "Qui a lu Jacques 2 ?")).toContainText("Encadreur");
    await expect(bubble(page, "Qui a lu Jacques 2 ?")).toContainText("Bilong Josué");
  });

  test("un message supprimé par un encadreur disparaît en direct chez tout le monde", async ({
    page,
  }) => {
    await mockSupabase(page);
    const chat = await mockChat(page, {
      messages: [chatMsg("a1", 10, { body: "Message à retirer" })],
    });
    await page.goto(URL_PAGE);
    await expect(bubble(page, "Message à retirer")).toBeVisible();
    await expect(page.getByText("En direct")).toBeVisible();
    chat.push("DELETE", { id: "a1" });
    await expect(bubble(page, "Message à retirer")).toHaveCount(0);
  });

  test("la famille ne voit pas de bouton de suppression", async ({ page }) => {
    await mockSupabase(page);
    await mockChat(page, { messages: [chatMsg("a1", 10, { body: "Salut" })] });
    await page.goto(URL_PAGE);
    await expect(bubble(page, "Salut")).toBeVisible();
    await expect(page.getByRole("button", { name: /Supprimer le message/ })).toHaveCount(0);
  });

  test("un encadreur peut supprimer un message", async ({ page }) => {
    await mockSupabase(page, { access: TEACHER });
    const chat = await mockChat(page, {
      messages: [chatMsg("a1", 10, { author_name: "Paul", body: "Hors sujet" })],
    });
    await page.goto(URL_PAGE);
    page.once("dialog", (d) => void d.accept());
    await page.getByRole("button", { name: "Supprimer le message de Paul" }).tap();
    await expect(bubble(page, "Hors sujet")).toHaveCount(0);
    expect(chat.deleted).toEqual(["a1"]);
  });

  test("un membre connecté écrit sous son nom, sans champ prénom", async ({ page }) => {
    await mockSupabase(page, { access: MEMBER });
    const chat = await mockChat(page);
    await page.goto(URL_PAGE);
    await expect(page.getByText("Tu écris en tant que")).toContainText("Ngo Bilong Tabita");
    await expect(page.getByLabel("Ton prénom")).toHaveCount(0);
    await page.getByLabel("Ton message").fill("Bonsoir la famille");
    await page.getByRole("button", { name: "Envoyer le message" }).tap();
    await expect(bubble(page, "Bonsoir la famille")).toBeVisible();
    expect(chat.sent[0]).toMatchObject({ author_name: "Ngo Bilong Tabita" });
  });

  test("envoi raté : message d'erreur et le texte est gardé", async ({ page }) => {
    await mockSupabase(page);
    await mockChat(page, { sendFails: true });
    await page.goto(URL_PAGE);
    await page.getByLabel("Ton prénom").fill("Tabita");
    await page.getByLabel("Ton message").fill("Mon message important");
    await page.getByRole("button", { name: "Envoyer le message" }).tap();
    await expect(page.getByRole("alert")).toContainText("Vérifie ta connexion");
    await expect(page.getByLabel("Ton message")).toHaveValue("Mon message important");
  });

  test("sans connexion temps réel : la discussion marche quand même (mise à jour régulière)", async ({
    page,
  }) => {
    await mockSupabase(page);
    await mockChat(page, {
      realtimeDown: true,
      messages: [chatMsg("a1", 3, { body: "Toujours là" })],
    });
    await page.goto(URL_PAGE);
    await expect(bubble(page, "Toujours là")).toBeVisible();
    await expect(page.getByText("Hors ligne, mise à jour régulière")).toBeVisible();
  });

  test("la discussion tient dans l'écran du téléphone", async ({ page }) => {
    await mockSupabase(page);
    const long = "Un très long message ".repeat(40);
    await mockChat(page, {
      messages: Array.from({ length: 25 }, (_, i) =>
        chatMsg(`m${i}`, 60 - i, { body: i === 3 ? long : `Message ${i}` }),
      ),
    });
    await page.goto(URL_PAGE);
    await expect(bubble(page, "Message 24")).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    // Le dernier message est en bas de la zone de discussion (défilement automatique).
    await expect
      .poll(() => log(page).evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight))
      .toBeLessThan(5);
    const box = await page.getByRole("button", { name: "Envoyer le message" }).boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  });
});
