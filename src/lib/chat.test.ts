// Discussion sous les enseignements : affichage, envoi, suppression, temps réel (faux Supabase).
import { beforeEach, describe, expect, test, vi } from "vitest";

const sb = vi.hoisted(() => {
  const state = {
    calls: [] as { op: string; args: unknown[] }[],
    rows: [] as unknown[],
    error: null as { message: string } | null,
    handlers: [] as { filter: Record<string, string>; cb: (p: unknown) => void }[],
    statusCb: null as ((s: string) => void) | null,
    removed: 0,
  };
  const chain = (table: string) => {
    const record =
      (op: string) =>
      (...args: unknown[]) => {
        state.calls.push({ op: `${table}.${op}`, args });
        return builder;
      };
    const builder: Record<string, unknown> = {
      select: record("select"),
      insert: record("insert"),
      delete: record("delete"),
      eq: record("eq"),
      gte: record("gte"),
      order: record("order"),
      limit: record("limit"),
      then: (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) =>
        Promise.resolve({ data: state.rows, error: state.error }).then(ok, ko),
    };
    return builder;
  };
  const channel = {
    on: (_t: string, filter: Record<string, string>, cb: (p: unknown) => void) => {
      state.handlers.push({ filter, cb });
      return channel;
    },
    subscribe: (cb: (s: string) => void) => {
      state.statusCb = cb;
      return channel;
    },
  };
  const client = {
    from: (t: string) => chain(t),
    channel: (name: string) => {
      state.calls.push({ op: "channel", args: [name] });
      return channel;
    },
    removeChannel: async () => {
      state.removed++;
    },
  };
  return { state, client };
});

vi.mock("@/integrations/supabase/client", () => ({ supabase: sb.client }));

const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
});

const chat = await import("./chat");
const {
  CHAT_DAYS,
  chatMessageSchema,
  chatName,
  chatSince,
  dayLabel,
  deleteChatMessage,
  groupByDay,
  loadChat,
  mergeLists,
  mergeMessage,
  myMessageIds,
  sendChatMessage,
  subscribeChat,
} = chat;
type ChatMessage = import("./chat").ChatMessage;

const argsOf = (op: string) => sb.state.calls.find((c) => c.op === op)?.args;
const msg = (id: string, created_at: string, over: Partial<ChatMessage> = {}): ChatMessage => ({
  id,
  teaching_id: "t1",
  author_name: "Sara",
  author_role: null,
  body: "Amen",
  created_at,
  ...over,
});

beforeEach(() => {
  Object.assign(sb.state, { calls: [], rows: [], error: null, handlers: [], statusCb: null, removed: 0 });
  store.clear();
});

describe("formulaire de message", () => {
  test("prénom et message obligatoires", () => {
    expect(chatMessageSchema.safeParse({ author: "Sara", body: "Amen" }).success).toBe(true);
    expect(chatMessageSchema.safeParse({ author: "  ", body: "Amen" }).success).toBe(false);
    expect(chatMessageSchema.safeParse({ author: "Sara", body: "   " }).success).toBe(false);
  });

  test("1000 caractères maximum, prénom de 60 maximum", () => {
    expect(chatMessageSchema.safeParse({ author: "S", body: "a".repeat(1000) }).success).toBe(true);
    expect(chatMessageSchema.safeParse({ author: "S", body: "a".repeat(1001) }).success).toBe(false);
    expect(chatMessageSchema.safeParse({ author: "a".repeat(61), body: "x" }).success).toBe(false);
  });
});

describe("historique du mois", () => {
  test("la période visible est de 30 jours", () => {
    expect(CHAT_DAYS).toBe(30);
    const now = new Date("2026-12-31T12:00:00Z");
    expect(chatSince(now).toISOString()).toBe("2026-12-01T12:00:00.000Z");
  });

  test("on charge les messages de cet enseignement, des 30 derniers jours, du plus ancien au plus récent", async () => {
    sb.state.rows = [msg("a", "2026-12-05T10:00:00Z")];
    const list = await loadChat("t1", new Date("2026-12-06T10:00:00Z"));
    expect(list).toHaveLength(1);
    expect(argsOf("teaching_chat_messages.eq")).toEqual(["teaching_id", "t1"]);
    expect(argsOf("teaching_chat_messages.gte")).toEqual(["created_at", "2026-11-06T10:00:00.000Z"]);
    expect(argsOf("teaching_chat_messages.order")).toEqual(["created_at", { ascending: true }]);
  });

  test("erreur de chargement : message clair", async () => {
    sb.state.error = { message: "x" };
    await expect(loadChat("t1")).rejects.toThrow("La discussion n'a pas pu être chargée.");
  });

  test("les messages trop anciens disparaissent de l'écran", () => {
    const now = new Date("2026-12-31T12:00:00Z");
    const list = mergeLists([], [msg("vieux", "2026-11-30T12:00:00Z"), msg("récent", "2026-12-20T12:00:00Z")], now);
    expect(list.map((m) => m.id)).toEqual(["récent"]);
  });
});

describe("envoi d'un message", () => {
  test("le message est envoyé avec un identifiant choisi par le téléphone, et retenu comme « le mien »", async () => {
    const m = await sendChatMessage("t1", { author: " Sara ", body: " Gloire à Dieu " });
    const row = argsOf("teaching_chat_messages.insert")?.[0] as Record<string, unknown>;
    expect(row).toEqual({ id: m.id, teaching_id: "t1", author_name: "Sara", body: "Gloire à Dieu" });
    expect(row).not.toHaveProperty("author_role"); // le badge est fixé par la base
    expect(m.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(myMessageIds().has(m.id)).toBe(true);
    expect(chatName()).toBe("Sara");
  });

  test("message vide : rien n'est envoyé", async () => {
    await expect(sendChatMessage("t1", { author: "Sara", body: "" })).rejects.toThrow("Écris un message.");
    expect(argsOf("teaching_chat_messages.insert")).toBeUndefined();
  });

  test("sans prénom : on le demande", async () => {
    await expect(sendChatMessage("t1", { author: "", body: "Salut" })).rejects.toThrow("Écris ton prénom.");
  });

  test("pas de réseau : message clair, rien n'est retenu", async () => {
    sb.state.error = { message: "Failed to fetch" };
    await expect(sendChatMessage("t1", { author: "Sara", body: "Salut" })).rejects.toThrow("Vérifie ta connexion");
    expect(myMessageIds().size).toBe(0);
  });

  test("le prénom déjà donné pour Art et passion est repris", () => {
    store.set("bbc-passion-name", "Tabita");
    expect(chatName()).toBe("Tabita");
  });

  test("mémoire abîmée : on repart de zéro sans planter", () => {
    store.set("bbc-chat-mine", "{pas du json");
    expect(myMessageIds().size).toBe(0);
  });
});

describe("modération", () => {
  test("suppression d'un message par son identifiant", async () => {
    await deleteChatMessage("m1");
    expect(argsOf("teaching_chat_messages.eq")).toEqual(["id", "m1"]);
  });

  test("refus de la base (pas encadreur) : message clair", async () => {
    sb.state.error = { message: "permission denied" };
    await expect(deleteChatMessage("m1")).rejects.toThrow("Suppression impossible.");
  });
});

describe("temps réel", () => {
  test("on n'écoute que les nouveaux messages de cet enseignement", () => {
    subscribeChat("t1", { onInsert: () => {}, onDelete: () => {} });
    expect(argsOf("channel")).toEqual(["chat-t1"]);
    expect(sb.state.handlers[0]?.filter).toMatchObject({
      event: "INSERT",
      table: "teaching_chat_messages",
      filter: "teaching_id=eq.t1",
    });
  });

  test("nouveau message et suppression sont transmis à l'écran", () => {
    const inserted: ChatMessage[] = [];
    const deleted: string[] = [];
    subscribeChat("t1", { onInsert: (m) => inserted.push(m), onDelete: (id) => deleted.push(id) });
    sb.state.handlers[0]?.cb({ new: msg("n1", "2026-12-06T10:00:00Z") });
    sb.state.handlers[1]?.cb({ old: { id: "n1" } });
    sb.state.handlers[1]?.cb({ old: {} }); // suppression sans identifiant : ignorée
    expect(inserted.map((m) => m.id)).toEqual(["n1"]);
    expect(deleted).toEqual(["n1"]);
  });

  test("l'indicateur « En direct » suit l'état de la connexion", () => {
    const states: boolean[] = [];
    subscribeChat("t1", { onInsert: () => {}, onDelete: () => {}, onStatus: (l) => states.push(l) });
    sb.state.statusCb?.("SUBSCRIBED");
    sb.state.statusCb?.("CHANNEL_ERROR");
    expect(states).toEqual([true, false]);
  });

  test("quitter la page arrête l'écoute", () => {
    const stop = subscribeChat("t1", { onInsert: () => {}, onDelete: () => {} });
    stop();
    expect(sb.state.removed).toBe(1);
  });
});

describe("affichage", () => {
  test("un message reçu deux fois (envoi + temps réel) n'apparaît qu'une fois, dans l'ordre", () => {
    let list: ChatMessage[] = [msg("b", "2026-12-06T10:05:00Z")];
    list = mergeMessage(list, msg("a", "2026-12-06T10:00:00Z"));
    list = mergeMessage(list, msg("b", "2026-12-06T10:05:00Z", { author_role: "encadreur" }));
    expect(list.map((m) => m.id)).toEqual(["a", "b"]);
    expect(list[1]?.author_role).toBe("encadreur"); // la version de la base remplace la version locale
  });

  test("les jours s'affichent « Aujourd'hui », « Hier », puis la date", () => {
    const now = new Date(2026, 11, 6, 10);
    expect(dayLabel(new Date(2026, 11, 6, 8).toISOString(), now)).toBe("Aujourd'hui");
    expect(dayLabel(new Date(2026, 11, 5, 23).toISOString(), now)).toBe("Hier");
    expect(dayLabel(new Date(2026, 11, 1, 9).toISOString(), now)).toBe("mardi 1 décembre");
  });

  test("les messages sont regroupés par jour", () => {
    const now = new Date(2026, 11, 6, 10);
    const groups = groupByDay(
      [
        msg("a", new Date(2026, 11, 5, 9).toISOString()),
        msg("b", new Date(2026, 11, 5, 21).toISOString()),
        msg("c", new Date(2026, 11, 6, 8).toISOString()),
      ],
      now,
    );
    expect(groups.map((g) => [g.label, g.messages.length])).toEqual([
      ["Hier", 2],
      ["Aujourd'hui", 1],
    ]);
  });
});
