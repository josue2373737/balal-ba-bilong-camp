// Logique de la fonction serveur « live », sans dépendance à Deno, Supabase ou LiveKit :
// tout passe par `deps`, ce qui permet de la tester (Vitest) et de l'utiliser en test réel.

export const MAX_SPEAKERS = 4;
/** Un live dont la salle vidéo n'existe plus depuis ce délai est considéré comme terminé. */
export const STALE_AFTER_MS = 2 * 60 * 1000;
/** Au-delà, un live est terminé d'office (encadreur parti sans cliquer sur « Terminer »). */
export const MAX_LIVE_MS = 6 * 60 * 60 * 1000;

export type Role = "host" | "moderator" | "viewer";

export type Caller = {
  uid: string;
  family: boolean;
  teacher: boolean;
  /** Nom du membre connecté (null pour le compte familial partagé). */
  memberName: string | null;
};

export type LiveRow = {
  id: string;
  title: string;
  host_id: string;
  host_name: string;
  room_name: string;
  status: "live" | "ended";
  started_at: string;
};

export type Grants = {
  roomJoin: true;
  room: string;
  canSubscribe: true;
  canPublish: boolean;
  canPublishData: true;
  canUpdateOwnMetadata: true;
  roomAdmin: boolean;
};

export type RoomParticipant = {
  identity: string;
  canPublish: boolean;
  metadata: string;
};

export interface Deps {
  caller(authorization: string | null): Promise<Caller | null>;
  currentLive(): Promise<LiveRow | null>;
  getLive(id: string): Promise<LiveRow | null>;
  /** Doit lever une erreur « conflict » si un live est déjà en cours (index unique). */
  insertLive(row: Omit<LiveRow, "id" | "status" | "started_at">): Promise<LiveRow>;
  endLive(id: string): Promise<void>;
  token(o: { identity: string; name: string; metadata: string; grants: Grants }): Promise<string>;
  roomExists(room: string): Promise<boolean>;
  participants(room: string): Promise<RoomParticipant[]>;
  setPublish(room: string, identity: string, canPublish: boolean): Promise<void>;
  setHand(room: string, identity: string, raised: boolean): Promise<void>;
  deleteRoom(room: string): Promise<void>;
  newId(): string;
  now(): Date;
  livekitUrl: string;
}

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });

export function grantsFor(role: Role, room: string): Grants {
  const staff = role !== "viewer";
  return {
    roomJoin: true,
    room,
    canSubscribe: true,
    canPublish: staff,
    canPublishData: true,
    canUpdateOwnMetadata: true,
    roomAdmin: staff,
  };
}

export function roleOf(metadata: string | undefined): Role {
  try {
    const r = (JSON.parse(metadata || "{}") as { role?: unknown }).role;
    return r === "host" || r === "moderator" ? r : "viewer";
  } catch {
    return "viewer";
  }
}

export function roleFor(caller: Caller, live: LiveRow): Role {
  if (caller.teacher && caller.uid === live.host_id) return "host";
  return caller.teacher ? "moderator" : "viewer";
}

/** Nombre d'intervenants montés sur scène (hors animateur et encadreurs). */
export function speakerCount(list: RoomParticipant[]): number {
  return list.filter((p) => p.canPublish && roleOf(p.metadata) === "viewer").length;
}

function cleanName(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const s = v.replace(/\s+/g, " ").trim();
  return s.length >= 1 && s.length <= max ? s : null;
}

const DEVICE_RE = /^[A-Za-z0-9-]{8,64}$/;

async function isStale(deps: Deps, live: LiveRow): Promise<boolean> {
  const age = deps.now().getTime() - new Date(live.started_at).getTime();
  if (age > MAX_LIVE_MS) return true;
  if (age < STALE_AFTER_MS) return false;
  return !(await deps.roomExists(live.room_name));
}

async function requireLive(deps: Deps, id: unknown): Promise<LiveRow> {
  if (typeof id !== "string" || !id) throw new HttpError(400, "Live introuvable.");
  const live = await deps.getLive(id);
  if (!live || live.status !== "live") throw new HttpError(404, "Ce live est terminé.");
  if (await isStale(deps, live)) {
    await deps.endLive(live.id);
    throw new HttpError(404, "Ce live est terminé.");
  }
  return live;
}

function requireTeacher(c: Caller, msg = "Réservé aux encadreurs.") {
  if (!c.teacher) throw new HttpError(403, msg);
}

/**
 * Identifiant de l'utilisateur lu dans son jeton (« sub »). Le jeton est vérifié deux fois :
 * par la passerelle Supabase (verify_jwt) puis par la base quand on appelle my_access avec lui.
 * On ne passe pas par auth.getUser(), qui échoue si la session a été fermée ailleurs
 * (déconnexion dans un autre onglet) alors que le jeton est encore valable.
 */
export function subFromAuthorization(authorization: string | null): string | null {
  const m = /^Bearer\s+([^.\s]+)\.([^.\s]+)\.[^.\s]+$/.exec(authorization ?? "");
  if (!m) return null;
  try {
    const b64 = m[2]!.replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const bytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
    const payload = JSON.parse(new TextDecoder().decode(bytes)) as {
      sub?: unknown;
      role?: unknown;
    };
    return typeof payload.sub === "string" && payload.sub && payload.role === "authenticated"
      ? payload.sub
      : null;
  } catch {
    return null;
  }
}

export const identityOf = (caller: Caller, device: string) => `${caller.uid.slice(0, 8)}-${device}`;

async function tokenFor(deps: Deps, caller: Caller, live: LiveRow, name: string, device: string) {
  const role = roleFor(caller, live);
  const identity = identityOf(caller, device);
  const token = await deps.token({
    identity,
    name,
    metadata: JSON.stringify({ role }),
    grants: grantsFor(role, live.room_name),
  });
  return { token, identity, role, url: deps.livekitUrl };
}

export async function handle(req: Request, deps: Deps): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée." }, 405);
  try {
    // Contrôle de santé : dit seulement si LiveKit accepte les clés (aucune donnée renvoyée).
    if (new URL(req.url).searchParams.get("sante") === "1") {
      try {
        await deps.roomExists("controle-sante");
        return json({ livekit: "ok" });
      } catch (e) {
        console.error("Contrôle de santé LiveKit :", e);
        return json({ livekit: "erreur" }, 502);
      }
    }
    const caller = await deps.caller(req.headers.get("Authorization"));
    if (!caller || !caller.family) throw new HttpError(401, "Entre d'abord avec le code familial.");

    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      throw new HttpError(400, "Requête invalide.");
    }

    const device = typeof body["device"] === "string" ? body["device"] : "";
    const name = caller.memberName ?? cleanName(body["name"], 40);

    switch (body["action"]) {
      case "start": {
        requireTeacher(caller, "Seuls les encadreurs peuvent lancer un live.");
        const title = cleanName(body["title"], 120);
        if (!title) throw new HttpError(400, "Donne un titre au live.");
        if (!DEVICE_RE.test(device)) throw new HttpError(400, "Appareil non reconnu.");
        const current = await deps.currentLive();
        if (current) {
          if (await isStale(deps, current)) await deps.endLive(current.id);
          else throw new HttpError(409, "Un live est déjà en cours.");
        }
        let live: LiveRow;
        try {
          live = await deps.insertLive({
            title,
            host_id: caller.uid,
            host_name: name ?? "Encadreur",
            room_name: `live-${deps.newId()}`,
          });
        } catch (e) {
          if ((e as Error).message === "conflict")
            throw new HttpError(409, "Un live est déjà en cours.");
          throw e;
        }
        return json({ live, ...(await tokenFor(deps, caller, live, name ?? "Encadreur", device)) });
      }

      case "join": {
        const live = await requireLive(deps, body["liveId"]);
        if (!name) throw new HttpError(400, "Écris ton prénom.");
        if (!DEVICE_RE.test(device)) throw new HttpError(400, "Appareil non reconnu.");
        return json({ live, ...(await tokenFor(deps, caller, live, name, device)) });
      }

      case "promote":
      case "demote":
      case "lower": {
        const identity = body["identity"];
        if (typeof identity !== "string" || !identity)
          throw new HttpError(400, "Participant introuvable.");
        // Un intervenant peut quitter la scène de lui-même ; le reste est réservé aux encadreurs.
        const self = DEVICE_RE.test(device) && identity === identityOf(caller, device);
        if (!(body["action"] === "demote" && self)) requireTeacher(caller);
        const live = await requireLive(deps, body["liveId"]);
        const list = await deps.participants(live.room_name);
        const target = list.find((p) => p.identity === identity);
        if (!target) throw new HttpError(404, "Cette personne a quitté le live.");
        if (roleOf(target.metadata) !== "viewer")
          throw new HttpError(400, "Les encadreurs sont déjà sur scène.");
        if (body["action"] === "promote") {
          if (!target.canPublish && speakerCount(list) >= MAX_SPEAKERS)
            throw new HttpError(409, `${MAX_SPEAKERS} intervenants au maximum sur scène.`);
          await deps.setPublish(live.room_name, identity, true);
          await deps.setHand(live.room_name, identity, false);
        } else if (body["action"] === "demote") {
          await deps.setPublish(live.room_name, identity, false);
        } else {
          await deps.setHand(live.room_name, identity, false);
        }
        return json({ ok: true });
      }

      case "end": {
        requireTeacher(caller);
        const id = body["liveId"];
        const live = typeof id === "string" ? await deps.getLive(id) : null;
        if (!live) throw new HttpError(404, "Live introuvable.");
        if (live.status === "live") await deps.endLive(live.id);
        try {
          await deps.deleteRoom(live.room_name);
        } catch {
          /* salle déjà fermée */
        }
        return json({ ok: true });
      }

      default:
        throw new HttpError(400, "Action inconnue.");
    }
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Le service de live ne répond pas. Réessaie dans un instant." }, 500);
  }
}
