import type { Page, WebSocketRoute } from "@playwright/test";

const SUPABASE = "https://bezyeghjnzgoggjuhvdx.supabase.co";

export type FakeChatMessage = {
  id: string;
  teaching_id: string;
  author_name: string;
  author_role: "admin" | "encadreur" | null;
  body: string;
  created_at: string;
};

export const TEACHING_ID = "11111111-1111-4111-8111-111111111111";

export const chatMsg = (
  id: string,
  minutesAgo: number,
  over: Partial<FakeChatMessage> = {},
): FakeChatMessage => ({
  id,
  teaching_id: TEACHING_ID,
  author_name: "Sara",
  author_role: null,
  body: `Message ${id}`,
  created_at: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
  ...over,
});

export type ChatRecord = {
  loads: string[];
  sent: Record<string, unknown>[];
  deleted: string[];
  /** Pousse un événement « en direct » comme le ferait Supabase Realtime. */
  push: (type: "INSERT" | "DELETE", record: Partial<FakeChatMessage> & { id: string }) => void;
  realtimeJoined: () => boolean;
};

const COLUMNS = [
  { name: "id", type: "uuid" },
  { name: "teaching_id", type: "uuid" },
  { name: "author_name", type: "text" },
  { name: "author_role", type: "text" },
  { name: "body", type: "text" },
  { name: "created_at", type: "timestamptz" },
];

/**
 * Simule l'enseignement, sa discussion (REST) et le serveur « en direct » de Supabase
 * (WebSocket Realtime, protocole Phoenix v2). À appeler après mockSupabase().
 */
export async function mockChat(
  page: Page,
  opts: { messages?: FakeChatMessage[]; sendFails?: boolean; realtimeDown?: boolean } = {},
): Promise<ChatRecord> {
  const messages = [...(opts.messages ?? [])];
  let ws: WebSocketRoute | null = null;
  let topic = "";
  let joined = false;
  const ids = { INSERT: 0, DELETE: 0 };

  const rec: ChatRecord = {
    loads: [],
    sent: [],
    deleted: [],
    realtimeJoined: () => joined,
    push: (type, record) => {
      if (!ws || !joined) throw new Error("Realtime non connecté");
      const data = {
        schema: "public",
        table: "teaching_chat_messages",
        commit_timestamp: new Date().toISOString(),
        type,
        columns: COLUMNS,
        record: type === "INSERT" ? record : {},
        old_record: type === "DELETE" ? { id: record.id } : {},
        errors: null,
      };
      ws.send(JSON.stringify([null, null, topic, "postgres_changes", { ids: [ids[type]], data }]));
    },
  };

  await page.routeWebSocket(/\/realtime\/v1\/websocket/, (route) => {
    if (opts.realtimeDown) {
      void route.close();
      return;
    }
    ws = route;
    route.onMessage((raw) => {
      const [joinRef, ref, t, event, payload] = JSON.parse(String(raw)) as [
        string | null,
        string,
        string,
        string,
        Record<string, unknown>,
      ];
      const reply = (response: unknown) =>
        route.send(JSON.stringify([joinRef, ref, t, "phx_reply", { status: "ok", response }]));
      if (event === "phx_join" && t.startsWith("realtime:chat-")) {
        topic = t;
        const config = payload["config"] as {
          postgres_changes: { event: string; schema: string; table: string; filter?: string }[];
        };
        const pc = config.postgres_changes.map((f, i) => {
          ids[f.event as "INSERT" | "DELETE"] = i + 1;
          return { ...f, id: i + 1 };
        });
        reply({ postgres_changes: pc });
        joined = true;
      } else {
        reply({});
      }
    });
  });

  await page.route(`${SUPABASE}/rest/v1/**`, async (route, req) => {
    const url = new URL(req.url());
    const method = req.method();
    if (url.pathname === "/rest/v1/teachings" && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: TEACHING_ID,
          edition_year: 2026,
          day_number: 3,
          title: "La foi qui agit",
          verse_ref: "Jacques 2:17",
          verse_text: "",
          audio_path: null,
          transcript: "",
          body: "Un enseignement pour tester la discussion.",
          author_name: "Bilong Josué",
          status: "published",
          likes_count: 0,
          published_at: "2026-12-01T10:00:00Z",
          context: "camp",
        }),
      });
    }
    if (url.pathname === "/rest/v1/teaching_chat_messages") {
      if (method === "GET") {
        rec.loads.push(url.search);
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(messages),
        });
      }
      if (method === "POST") {
        if (opts.sendFails) return route.fulfill({ status: 500, body: "{}" });
        const row = req.postDataJSON() as Record<string, unknown>;
        rec.sent.push(row);
        messages.push({
          ...(row as FakeChatMessage),
          author_role: null,
          created_at: new Date().toISOString(),
        });
        return route.fulfill({ status: 201, body: "" });
      }
      if (method === "DELETE") {
        const id = url.searchParams.get("id")?.replace("eq.", "") ?? "";
        rec.deleted.push(id);
        return route.fulfill({ status: 204, body: "" });
      }
    }
    return route.fallback();
  });

  return rec;
}
