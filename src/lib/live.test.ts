// Lives : appels à la fonction serveur, chat du live, ordre de la scène (faux Supabase).
import { beforeEach, describe, expect, test, vi } from "vitest";

const sb = vi.hoisted(() => {
  const state = {
    invoked: [] as { name: string; body: Record<string, unknown> }[],
    result: { data: null as unknown, error: null as unknown },
    row: null as unknown,
    rowError: null as unknown,
  };
  const client = {
    functions: {
      invoke: async (name: string, opts: { body: Record<string, unknown> }) => {
        state.invoked.push({ name, body: opts.body });
        return state.result;
      },
    },
    from: () => {
      const b: Record<string, unknown> = {
        select: () => b,
        eq: () => b,
        maybeSingle: async () => ({ data: state.row, error: state.rowError }),
      };
      return b;
    },
    channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
    removeChannel: async () => {},
  };
  return { state, client };
});

vi.mock("@/integrations/supabase/client", () => ({ supabase: sb.client }));
const store = new Map<string, string>([["bbc-device", "11111111-2222-3333-4444-555555555555"]]);
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
});

const live = await import("./live");

beforeEach(() => {
  Object.assign(sb.state, {
    invoked: [],
    result: { data: { ok: true }, error: null },
    row: null,
    rowError: null,
  });
});

describe("appels à la fonction serveur", () => {
  test("rejoindre envoie le live, le prénom et l'identifiant du téléphone", async () => {
    await live.joinLive("L1", "Paul");
    expect(sb.state.invoked[0]).toEqual({
      name: "live",
      body: {
        action: "join",
        liveId: "L1",
        name: "Paul",
        device: "11111111-2222-3333-4444-555555555555",
      },
    });
  });

  test("lancer, faire monter, faire descendre, refuser, terminer", async () => {
    await live.startLive("Veillée");
    await live.promote("L1", "paul");
    await live.demote("L1", "paul");
    await live.lowerHand("L1", "rose");
    await live.endLive("L1");
    expect(sb.state.invoked.map((c) => c.body["action"])).toEqual([
      "start",
      "promote",
      "demote",
      "lower",
      "end",
    ]);
    expect(sb.state.invoked[2]?.body["device"]).toBeDefined(); // pour « Quitter la scène » soi-même
  });

  test("le message d'erreur du serveur est affiché tel quel", async () => {
    sb.state.result = {
      data: null,
      error: {
        context: new Response(JSON.stringify({ error: "Un live est déjà en cours." }), {
          status: 409,
        }),
      },
    };
    await expect(live.startLive("x")).rejects.toThrow("Un live est déjà en cours.");
  });

  test("connexion fermée ailleurs (401) : on demande de recharger et se reconnecter", async () => {
    sb.state.result = {
      data: null,
      error: { context: new Response(JSON.stringify({ error: "x" }), { status: 401 }) },
    };
    await expect(live.endLive("L1")).rejects.toThrow("Ta connexion a expiré");
  });

  test("serveur injoignable : message générique", async () => {
    sb.state.result = { data: null, error: new Error("Failed to fetch") };
    await expect(live.joinLive("L1", "Paul")).rejects.toThrow("Vérifie ta connexion");
  });

  test("live en cours : renvoyé tel quel ; aucun : null", async () => {
    expect(await live.currentLive()).toBeNull();
    sb.state.row = { id: "L1", title: "Veillée" };
    expect((await live.currentLive())?.id).toBe("L1");
  });

  test("erreur en cherchant le live : message clair", async () => {
    sb.state.rowError = { message: "x" };
    await expect(live.currentLive()).rejects.toThrow("Impossible de savoir");
  });
});

describe("chat du live", () => {
  test("un message part et revient à l'identique", () => {
    const bytes = live.encodeChat("Paul", "  Gloire   à Dieu ", 1000)!;
    expect(live.decodeChat(bytes)).toEqual({ name: "Paul", body: "Gloire à Dieu", at: 1000 });
  });

  test("message vide ou de plus de 300 caractères : pas envoyé", () => {
    expect(live.encodeChat("Paul", "   ")).toBeNull();
    expect(live.encodeChat("Paul", "a".repeat(301))).toBeNull();
    expect(live.encodeChat("Paul", "a".repeat(300))).not.toBeNull();
  });

  test("données reçues invalides ou d'un autre type : ignorées", () => {
    const enc = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));
    expect(live.decodeChat(new TextEncoder().encode("{cassé"))).toBeNull();
    expect(live.decodeChat(enc({ t: "autre", name: "x", body: "y" }))).toBeNull();
    expect(live.decodeChat(enc({ t: "chat", name: "x", body: "   " }))).toBeNull();
    expect(
      live.decodeChat(enc({ t: "chat", name: "x", body: "a".repeat(500) }))?.body,
    ).toHaveLength(300);
  });
});

describe("affichage", () => {
  test("sur scène : animateur, puis encadreurs, puis intervenants par ordre alphabétique", () => {
    const people = [
      { role: "viewer" as const, name: "Zoé" },
      { role: "moderator" as const, name: "Sara" },
      { role: "viewer" as const, name: "Élie" },
      { role: "host" as const, name: "Josué" },
    ];
    expect(live.stageOrder(people).map((p) => p.name)).toEqual(["Josué", "Sara", "Élie", "Zoé"]);
  });

  test("rôle lu dans les métadonnées, spectateur par défaut", () => {
    expect(live.roleOf('{"role":"moderator"}')).toBe("moderator");
    expect(live.roleOf("n'importe quoi")).toBe("viewer");
  });

  test("durée du live", () => {
    const now = new Date("2026-12-06T18:00:00Z");
    expect(live.liveDuration("2026-12-06T17:48:00Z", now)).toBe("12 min");
    expect(live.liveDuration("2026-12-06T16:55:00Z", now)).toBe("1 h 05");
    expect(live.liveDuration("2026-12-06T18:05:00Z", now)).toBe("0 min");
  });

  test("badges : Animateur, Encadreur, rien pour la famille", () => {
    expect(live.ROLE_LABEL).toEqual({ host: "Animateur", moderator: "Encadreur", viewer: null });
  });
});
