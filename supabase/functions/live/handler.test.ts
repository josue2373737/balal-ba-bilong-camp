// Fonction serveur « live » : qui peut lancer, rejoindre, faire monter, terminer.
import { beforeEach, describe, expect, test } from "vitest";
import {
  MAX_SPEAKERS,
  grantsFor,
  handle,
  roleOf,
  speakerCount,
  subFromAuthorization,
  type Caller,
  type Deps,
  type LiveRow,
  type RoomParticipant,
} from "./handler.ts";

const NOW = new Date("2026-12-06T18:00:00Z");
const TEACHER: Caller = {
  uid: "teacher-uid-1234",
  family: true,
  teacher: true,
  memberName: "Bilong Josué",
};
const TEACHER2: Caller = {
  uid: "teacher-uid-5678",
  family: true,
  teacher: true,
  memberName: "Ngo Bilong Sara",
};
const FAMILY: Caller = { uid: "family-uid-0000", family: true, teacher: false, memberName: null };
const MEMBER: Caller = {
  uid: "member-uid-9999",
  family: true,
  teacher: false,
  memberName: "Ngo Bilong Tabita",
};
const DEVICE = "device-abcdef123";

let state: {
  caller: Caller | null;
  lives: LiveRow[];
  rooms: Set<string>;
  participants: RoomParticipant[];
  tokens: Parameters<Deps["token"]>[0][];
  publish: [string, boolean][];
  hands: [string, boolean][];
  deleted: string[];
  ids: number;
};

const deps: Deps = {
  caller: async () => state.caller,
  currentLive: async () => state.lives.find((l) => l.status === "live") ?? null,
  getLive: async (id) => state.lives.find((l) => l.id === id) ?? null,
  insertLive: async (row) => {
    if (state.lives.some((l) => l.status === "live")) throw new Error("conflict");
    const live: LiveRow = {
      ...row,
      id: `live-${++state.ids}`,
      status: "live",
      started_at: NOW.toISOString(),
    };
    state.lives.push(live);
    state.rooms.add(live.room_name);
    return live;
  },
  endLive: async (id) => {
    const l = state.lives.find((x) => x.id === id);
    if (l) l.status = "ended";
  },
  token: async (o) => {
    state.tokens.push(o);
    return `jeton-${o.identity}`;
  },
  roomExists: async (room) => state.rooms.has(room),
  participants: async () => state.participants,
  setPublish: async (_r, id, v) => void state.publish.push([id, v]),
  setHand: async (_r, id, v) => void state.hands.push([id, v]),
  deleteRoom: async (room) => void state.deleted.push(room),
  newId: () => `uuid-${state.ids + 1}`,
  now: () => NOW,
  livekitUrl: "wss://mahol.livekit.cloud",
};

const call = async (body: unknown, method = "POST") => {
  const res = await handle(
    new Request("https://x/functions/v1/live", {
      method,
      headers: { Authorization: "Bearer x", "Content-Type": "application/json" },
      body: method === "POST" ? JSON.stringify(body) : undefined,
    }),
    deps,
  );
  return {
    status: res.status,
    body: (await res.json().catch(() => null)) as Record<string, unknown>,
  };
};

const live = (over: Partial<LiveRow> = {}): LiveRow => ({
  id: "L1",
  title: "Veillée",
  host_id: TEACHER.uid,
  host_name: "Bilong Josué",
  room_name: "live-room-1",
  status: "live",
  started_at: new Date(NOW.getTime() - 10 * 60_000).toISOString(),
  ...over,
});
const viewer = (identity: string, canPublish = false): RoomParticipant => ({
  identity,
  canPublish,
  metadata: JSON.stringify({ role: "viewer" }),
});

beforeEach(() => {
  state = {
    caller: FAMILY,
    lives: [],
    rooms: new Set(),
    participants: [],
    tokens: [],
    publish: [],
    hands: [],
    deleted: [],
    ids: 0,
  };
});

describe("accès", () => {
  test("sans code familial : refusé", async () => {
    state.caller = null;
    const r = await call({ action: "join", liveId: "L1" });
    expect(r.status).toBe(401);
    expect(r.body["error"]).toContain("code familial");
  });

  test("le navigateur peut interroger la fonction (CORS)", async () => {
    const res = await handle(new Request("https://x", { method: "OPTIONS" }), deps);
    expect(res.status).toBe(200);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
  });

  test("action inconnue ou corps illisible : erreur claire", async () => {
    expect((await call({ action: "pirater" })).status).toBe(400);
    const res = await handle(
      new Request("https://x", {
        method: "POST",
        headers: { Authorization: "x" },
        body: "{pas du json",
      }),
      deps,
    );
    expect(res.status).toBe(400);
  });
});

describe("contrôle de santé", () => {
  const sante = () =>
    handle(
      new Request("https://x/functions/v1/live?sante=1", { method: "POST", body: "{}" }),
      deps,
    );

  test("LiveKit accepte les clés : ok, sans rien révéler d'autre", async () => {
    state.caller = null;
    const res = await sante();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ livekit: "ok" });
  });

  test("clés refusées par LiveKit : erreur", async () => {
    const exists = deps.roomExists;
    deps.roomExists = async () => {
      throw new Error("401 unauthorized");
    };
    const res = await sante();
    deps.roomExists = exists;
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ livekit: "erreur" });
  });
});

describe("lancer un live", () => {
  test("un encadreur lance le live : il devient animateur, avec caméra et micro", async () => {
    state.caller = TEACHER;
    const r = await call({ action: "start", title: "  Veillée   de prière ", device: DEVICE });
    expect(r.status).toBe(200);
    expect((r.body["live"] as LiveRow).title).toBe("Veillée de prière");
    expect((r.body["live"] as LiveRow).host_name).toBe("Bilong Josué");
    expect(r.body["role"]).toBe("host");
    expect(r.body["url"]).toBe("wss://mahol.livekit.cloud");
    const t = state.tokens[0]!;
    expect(t.grants).toMatchObject({ canPublish: true, roomAdmin: true, room: "live-uuid-1" });
    expect(JSON.parse(t.metadata)).toEqual({ role: "host" });
    expect(t.identity).toBe(`${TEACHER.uid.slice(0, 8)}-${DEVICE}`);
  });

  test("la famille ne peut pas lancer de live", async () => {
    const r = await call({ action: "start", title: "Mon live", device: DEVICE });
    expect(r.status).toBe(403);
    expect(r.body["error"]).toBe("Seuls les encadreurs peuvent lancer un live.");
    expect(state.lives).toHaveLength(0);
  });

  test("un membre sans rôle ne peut pas non plus", async () => {
    state.caller = MEMBER;
    expect((await call({ action: "start", title: "x", device: DEVICE })).status).toBe(403);
  });

  test("titre obligatoire", async () => {
    state.caller = TEACHER;
    const r = await call({ action: "start", title: "   ", device: DEVICE });
    expect(r.status).toBe(400);
    expect(r.body["error"]).toBe("Donne un titre au live.");
  });

  test("un seul live à la fois", async () => {
    state.caller = TEACHER;
    state.lives.push(live());
    state.rooms.add("live-room-1");
    const r = await call({ action: "start", title: "Deuxième", device: DEVICE });
    expect(r.status).toBe(409);
    expect(r.body["error"]).toBe("Un live est déjà en cours.");
  });

  test("un ancien live abandonné (salle fermée) est clôturé et n'empêche pas d'en lancer un nouveau", async () => {
    state.caller = TEACHER;
    state.lives.push(live()); // salle absente de state.rooms
    const r = await call({ action: "start", title: "Nouveau", device: DEVICE });
    expect(r.status).toBe(200);
    expect(state.lives[0]!.status).toBe("ended");
  });

  test("deux lancements en même temps : le second est refusé proprement", async () => {
    state.caller = TEACHER;
    const insert = deps.insertLive;
    deps.insertLive = async () => {
      throw new Error("conflict");
    };
    const r = await call({ action: "start", title: "x", device: DEVICE });
    deps.insertLive = insert;
    expect(r.status).toBe(409);
  });
});

describe("rejoindre un live", () => {
  beforeEach(() => {
    state.lives.push(live());
    state.rooms.add("live-room-1");
  });

  test("la famille rejoint en spectateur : elle regarde, écrit dans le chat, peut lever la main", async () => {
    const r = await call({ action: "join", liveId: "L1", name: " Paul ", device: DEVICE });
    expect(r.status).toBe(200);
    expect(r.body["role"]).toBe("viewer");
    const t = state.tokens[0]!;
    expect(t.name).toBe("Paul");
    expect(t.grants).toMatchObject({
      canPublish: false,
      canSubscribe: true,
      canPublishData: true,
      canUpdateOwnMetadata: true,
      roomAdmin: false,
      room: "live-room-1",
    });
  });

  test("deux téléphones du compte familial ont chacun leur identité", async () => {
    await call({ action: "join", liveId: "L1", name: "Paul", device: "telephone-paul-1" });
    await call({ action: "join", liveId: "L1", name: "Rose", device: "telephone-rose-2" });
    expect(state.tokens[0]!.identity).not.toBe(state.tokens[1]!.identity);
  });

  test("un membre connecté apparaît sous son vrai nom", async () => {
    state.caller = MEMBER;
    await call({ action: "join", liveId: "L1", name: "Bilong Josué", device: DEVICE });
    expect(state.tokens[0]!.name).toBe("Ngo Bilong Tabita");
  });

  test("un autre encadreur rejoint comme co-animateur", async () => {
    state.caller = TEACHER2;
    const r = await call({ action: "join", liveId: "L1", device: DEVICE });
    expect(r.body["role"]).toBe("moderator");
    expect(state.tokens[0]!.grants.canPublish).toBe(true);
  });

  test("l'animateur qui revient retrouve son rôle", async () => {
    state.caller = TEACHER;
    const r = await call({ action: "join", liveId: "L1", device: DEVICE });
    expect(r.body["role"]).toBe("host");
  });

  test("prénom obligatoire pour la famille", async () => {
    const r = await call({ action: "join", liveId: "L1", name: "", device: DEVICE });
    expect(r.status).toBe(400);
    expect(r.body["error"]).toBe("Écris ton prénom.");
  });

  test("appareil non reconnu : refusé", async () => {
    expect((await call({ action: "join", liveId: "L1", name: "Paul", device: "x" })).status).toBe(
      400,
    );
  });

  test("live terminé : message clair", async () => {
    state.lives[0]!.status = "ended";
    const r = await call({ action: "join", liveId: "L1", name: "Paul", device: DEVICE });
    expect(r.status).toBe(404);
    expect(r.body["error"]).toBe("Ce live est terminé.");
  });

  test("encadreur parti sans terminer : le live est clôturé automatiquement", async () => {
    state.rooms.clear();
    const r = await call({ action: "join", liveId: "L1", name: "Paul", device: DEVICE });
    expect(r.status).toBe(404);
    expect(state.lives[0]!.status).toBe("ended");
  });

  test("live tout juste lancé : on ne le clôture pas même si la salle n'est pas encore créée", async () => {
    state.rooms.clear();
    state.lives[0]!.started_at = new Date(NOW.getTime() - 30_000).toISOString();
    expect(
      (await call({ action: "join", liveId: "L1", name: "Paul", device: DEVICE })).status,
    ).toBe(200);
  });

  test("live de plus de 6 heures : clôturé d'office", async () => {
    state.lives[0]!.started_at = new Date(NOW.getTime() - 7 * 3600_000).toISOString();
    expect(
      (await call({ action: "join", liveId: "L1", name: "Paul", device: DEVICE })).status,
    ).toBe(404);
  });
});

describe("faire monter et descendre des intervenants", () => {
  beforeEach(() => {
    state.lives.push(live());
    state.rooms.add("live-room-1");
    state.caller = TEACHER;
    state.participants = [
      { identity: "host", canPublish: true, metadata: JSON.stringify({ role: "host" }) },
      viewer("paul"),
    ];
  });

  test("l'encadreur fait monter quelqu'un : il peut parler, sa main est baissée", async () => {
    const r = await call({ action: "promote", liveId: "L1", identity: "paul" });
    expect(r.status).toBe(200);
    expect(state.publish).toEqual([["paul", true]]);
    expect(state.hands).toEqual([["paul", false]]);
  });

  test("l'encadreur le fait redescendre", async () => {
    await call({ action: "demote", liveId: "L1", identity: "paul" });
    expect(state.publish).toEqual([["paul", false]]);
  });

  test("l'encadreur refuse une main levée", async () => {
    await call({ action: "lower", liveId: "L1", identity: "paul" });
    expect(state.hands).toEqual([["paul", false]]);
    expect(state.publish).toHaveLength(0);
  });

  test(`${MAX_SPEAKERS} intervenants au maximum en même temps`, async () => {
    state.participants.push(...["a", "b", "c", "d"].map((i) => viewer(i, true)));
    const r = await call({ action: "promote", liveId: "L1", identity: "paul" });
    expect(r.status).toBe(409);
    expect(r.body["error"]).toBe("4 intervenants au maximum sur scène.");
  });

  test("la famille ne peut pas faire monter quelqu'un (ni elle-même)", async () => {
    state.caller = FAMILY;
    const r = await call({ action: "promote", liveId: "L1", identity: "paul" });
    expect(r.status).toBe(403);
    expect(state.publish).toHaveLength(0);
  });

  test("un intervenant peut quitter la scène de lui-même", async () => {
    state.caller = FAMILY;
    const me = `${FAMILY.uid.slice(0, 8)}-${DEVICE}`;
    state.participants.push(viewer(me, true));
    const r = await call({ action: "demote", liveId: "L1", identity: me, device: DEVICE });
    expect(r.status).toBe(200);
    expect(state.publish).toEqual([[me, false]]);
  });

  test("mais pas faire descendre quelqu'un d'autre", async () => {
    state.caller = FAMILY;
    const r = await call({ action: "demote", liveId: "L1", identity: "paul", device: DEVICE });
    expect(r.status).toBe(403);
  });

  test("on ne peut pas faire descendre l'animateur", async () => {
    state.caller = TEACHER2;
    const r = await call({ action: "demote", liveId: "L1", identity: "host" });
    expect(r.status).toBe(400);
  });

  test("personne déjà partie : message clair", async () => {
    const r = await call({ action: "promote", liveId: "L1", identity: "fantome" });
    expect(r.status).toBe(404);
    expect(r.body["error"]).toBe("Cette personne a quitté le live.");
  });
});

describe("terminer le live", () => {
  beforeEach(() => {
    state.lives.push(live());
    state.rooms.add("live-room-1");
  });

  test("un encadreur termine : le live est clos et la salle fermée pour tout le monde", async () => {
    state.caller = TEACHER2;
    expect((await call({ action: "end", liveId: "L1" })).status).toBe(200);
    expect(state.lives[0]!.status).toBe("ended");
    expect(state.deleted).toEqual(["live-room-1"]);
  });

  test("la famille ne peut pas terminer le live", async () => {
    expect((await call({ action: "end", liveId: "L1" })).status).toBe(403);
    expect(state.lives[0]!.status).toBe("live");
  });

  test("erreur interne : message générique sans détails techniques", async () => {
    state.caller = TEACHER;
    const end = deps.endLive;
    deps.endLive = async () => {
      throw new Error("connexion base perdue");
    };
    const r = await call({ action: "end", liveId: "L1" });
    deps.endLive = end;
    expect(r.status).toBe(500);
    expect(r.body["error"]).not.toContain("base");
  });
});

describe("lecture du jeton de connexion", () => {
  const b64url = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const jwt = (payload: object) =>
    `Bearer ${b64url({ alg: "ES256" })}.${b64url(payload)}.signature`;

  test("utilisateur connecté : son identifiant est lu dans le jeton", () => {
    expect(subFromAuthorization(jwt({ sub: "7bc00d71-a4eb", role: "authenticated" }))).toBe(
      "7bc00d71-a4eb",
    );
  });

  test("clé publique (anon), jeton sans identifiant ou illisible : refusé", () => {
    expect(subFromAuthorization(jwt({ role: "anon" }))).toBeNull();
    expect(subFromAuthorization(jwt({ sub: "x", role: "anon" }))).toBeNull();
    expect(subFromAuthorization("Bearer pas-un-jeton")).toBeNull();
    expect(subFromAuthorization(`Bearer a.${"!!"}.c`)).toBeNull();
    expect(subFromAuthorization(null)).toBeNull();
  });

  test("identifiant avec caractères base64url (- et _) bien décodé", () => {
    const sub = "ü??>>~~~é";
    expect(subFromAuthorization(jwt({ sub, role: "authenticated" }))).toBe(sub);
  });
});

describe("outils", () => {
  test("rôle lu dans les métadonnées, spectateur par défaut", () => {
    expect(roleOf(JSON.stringify({ role: "host" }))).toBe("host");
    expect(roleOf(JSON.stringify({ role: "admin" }))).toBe("viewer");
    expect(roleOf("{cassé")).toBe("viewer");
    expect(roleOf(undefined)).toBe("viewer");
  });

  test("seuls les spectateurs montés comptent comme intervenants", () => {
    expect(
      speakerCount([
        { identity: "h", canPublish: true, metadata: JSON.stringify({ role: "host" }) },
        viewer("a", true),
        viewer("b"),
      ]),
    ).toBe(1);
  });

  test("droits selon le rôle", () => {
    expect(grantsFor("viewer", "r").canPublish).toBe(false);
    expect(grantsFor("moderator", "r").roomAdmin).toBe(true);
  });
});
