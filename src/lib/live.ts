// Lives des encadreurs : état « en direct » (table lives, script 0013) et appels à la
// fonction serveur « live » (jetons LiveKit, intervenants). La vidéo passe par LiveKit.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { deviceId } from "@/lib/teachings";

// La table est récente : elle n'est pas encore dans les types générés.
const db = supabase as unknown as SupabaseClient;

export const MAX_SPEAKERS = 4;
export const MAX_LIVE_CHAT = 300;

export type Live = {
  id: string;
  title: string;
  host_id: string;
  host_name: string;
  status: "live" | "ended";
  started_at: string;
};

export type LiveRole = "host" | "moderator" | "viewer";

export type JoinInfo = {
  live: Live;
  token: string;
  url: string;
  identity: string;
  role: LiveRole;
};

export const ROLE_LABEL: Record<LiveRole, string | null> = {
  host: "Animateur",
  moderator: "Encadreur",
  viewer: null,
};

export async function currentLive(): Promise<Live | null> {
  const { data, error } = await db
    .from("lives")
    .select("id, title, host_id, host_name, status, started_at")
    .eq("status", "live")
    .maybeSingle();
  if (error) throw new Error("Impossible de savoir s'il y a un live en cours.");
  return (data as Live | null) ?? null;
}

/** Prévient quand un live commence ou se termine. Renvoie la fonction pour arrêter. */
export function subscribeLives(onChange: () => void): () => void {
  const channel = db
    .channel("lives")
    .on("postgres_changes", { event: "*", schema: "public", table: "lives" }, () => onChange())
    .subscribe();
  return () => {
    void db.removeChannel(channel);
  };
}

/** Appelle la fonction serveur et transforme ses erreurs en messages lisibles. */
async function callLive<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.functions.invoke("live", { body });
  if (error) {
    let message = "Le service de live ne répond pas. Vérifie ta connexion.";
    const ctx = (error as { context?: unknown }).context;
    if (ctx instanceof Response && ctx.status === 401) {
      message = "Ta connexion a expiré : recharge la page et reconnecte-toi.";
    } else if (ctx instanceof Response) {
      try {
        const j = (await ctx.json()) as { error?: string };
        if (j.error) message = j.error;
      } catch {
        /* réponse illisible : message générique */
      }
    }
    throw new Error(message);
  }
  return data as T;
}

export const startLive = (title: string, name?: string) =>
  callLive<JoinInfo>({ action: "start", title, name, device: deviceId() });

export const joinLive = (liveId: string, name?: string) =>
  callLive<JoinInfo>({ action: "join", liveId, name, device: deviceId() });

export const endLive = (liveId: string) => callLive<{ ok: true }>({ action: "end", liveId });

export const promote = (liveId: string, identity: string) =>
  callLive<{ ok: true }>({ action: "promote", liveId, identity });

export const demote = (liveId: string, identity: string) =>
  callLive<{ ok: true }>({ action: "demote", liveId, identity, device: deviceId() });

export const lowerHand = (liveId: string, identity: string) =>
  callLive<{ ok: true }>({ action: "lower", liveId, identity });

// --- Outils sans réseau (testés) ---------------------------------------------

export function roleOf(metadata: string | undefined): LiveRole {
  try {
    const r = (JSON.parse(metadata || "{}") as { role?: unknown }).role;
    return r === "host" || r === "moderator" ? r : "viewer";
  } catch {
    return "viewer";
  }
}

export type ChatLine = { id: string; name: string; body: string; at: number; mine: boolean };

/** Message du chat du live, envoyé à tous par LiveKit (rien n'est enregistré). */
export function encodeChat(
  name: string,
  body: string,
  at = Date.now(),
): Uint8Array<ArrayBuffer> | null {
  const text = body.replace(/\s+/g, " ").trim();
  if (!text || text.length > MAX_LIVE_CHAT) return null;
  return new TextEncoder().encode(
    JSON.stringify({ t: "chat", name: name.slice(0, 40), body: text, at }),
  );
}

export function decodeChat(bytes: Uint8Array): { name: string; body: string; at: number } | null {
  try {
    const v = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
    if (v["t"] !== "chat" || typeof v["body"] !== "string" || typeof v["name"] !== "string")
      return null;
    const body = v["body"].trim().slice(0, MAX_LIVE_CHAT);
    if (!body) return null;
    return {
      name: v["name"].slice(0, 40) || "Quelqu'un",
      body,
      at: typeof v["at"] === "number" ? v["at"] : Date.now(),
    };
  } catch {
    return null;
  }
}

/** Ordre d'affichage sur scène : animateur, encadreurs, puis intervenants. */
export function stageOrder<T extends { role: LiveRole; name: string }>(people: T[]): T[] {
  const rank = { host: 0, moderator: 1, viewer: 2 } as const;
  return [...people].sort(
    (a, b) => rank[a.role] - rank[b.role] || a.name.localeCompare(b.name, "fr"),
  );
}

export function liveDuration(startedAt: string, now = new Date()): string {
  const s = Math.max(0, Math.floor((now.getTime() - new Date(startedAt).getTime()) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h} h ${String(m).padStart(2, "0")}` : `${m} min`;
}
