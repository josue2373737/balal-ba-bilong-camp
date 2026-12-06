// Live de bout en bout : la VRAIE fonction serveur (handler.ts) et un VRAI serveur LiveKit
// local (livekit-server --dev). Seule la base Supabase est simulée en mémoire.
import type { Page } from "@playwright/test";
import {
  handle,
  type Caller,
  type Deps,
  type LiveRow,
} from "../supabase/functions/live/handler.ts";
import { livekitDeps } from "../supabase/functions/live/livekit-deps.ts";

const SUPABASE = "https://bezyeghjnzgoggjuhvdx.supabase.co";
export const LIVEKIT_URL = process.env["LIVEKIT_TEST_URL"] ?? "ws://127.0.0.1:7880";

/** « Base de données » partagée par tous les téléphones d'un même test. */
export function createLiveWorld() {
  const lives: LiveRow[] = [];
  const lk = livekitDeps({ url: LIVEKIT_URL, apiKey: "devkey", apiSecret: "secret" });
  const base: Omit<Deps, "caller"> = {
    ...lk,
    currentLive: async () => lives.find((l) => l.status === "live") ?? null,
    getLive: async (id) => lives.find((l) => l.id === id) ?? null,
    insertLive: async (row) => {
      if (lives.some((l) => l.status === "live")) throw new Error("conflict");
      const live: LiveRow = {
        ...row,
        id: crypto.randomUUID(),
        status: "live",
        started_at: new Date().toISOString(),
      };
      lives.push(live);
      return live;
    },
    endLive: async (id) => {
      const l = lives.find((x) => x.id === id);
      if (l) l.status = "ended";
    },
    newId: () => crypto.randomUUID(),
    now: () => new Date(),
  };
  return { lives, base };
}

/** Branche un téléphone sur le monde du test, avec l'identité donnée. */
export async function connectPhone(
  page: Page,
  world: ReturnType<typeof createLiveWorld>,
  caller: Caller,
) {
  const calls: Record<string, unknown>[] = [];
  const deps: Deps = { ...world.base, caller: async () => caller };

  await page.route(`${SUPABASE}/functions/v1/live`, async (route, req) => {
    if (req.method() === "POST") calls.push(req.postDataJSON() as Record<string, unknown>);
    const res = await handle(
      new Request(req.url(), {
        method: req.method(),
        headers: { Authorization: "Bearer test", "Content-Type": "application/json" },
        body: req.method() === "POST" ? (req.postData() ?? "") : undefined,
      }),
      deps,
    );
    await route.fulfill({
      status: res.status,
      headers: Object.fromEntries(res.headers.entries()),
      body: await res.text(),
    });
  });

  await page.route(`${SUPABASE}/rest/v1/lives**`, async (route) => {
    const live = world.lives.find((l) => l.status === "live") ?? null;
    const accept = route.request().headers()["accept"] ?? "";
    // maybeSingle() demande un objet ; sans live, PostgREST répond 406 et supabase-js renvoie null.
    if (accept.includes("vnd.pgrst.object")) {
      if (!live)
        return route.fulfill({
          status: 406,
          contentType: "application/json",
          body: JSON.stringify({ code: "PGRST116", message: "0 rows" }),
        });
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(live),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(live ? [live] : []),
    });
  });

  // Temps réel Supabase (bandeau) : on accepte la connexion sans rien diffuser.
  await page.routeWebSocket(/supabase\.co\/realtime/, (ws) => {
    ws.onMessage((raw) => {
      const [joinRef, ref, topic] = JSON.parse(String(raw)) as [string, string, string];
      ws.send(JSON.stringify([joinRef, ref, topic, "phx_reply", { status: "ok", response: {} }]));
    });
  });

  return calls;
}
