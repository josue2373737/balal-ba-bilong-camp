// Discussion en direct sous chaque enseignement (table teaching_chat_messages, script 0012).
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

// La table est récente : elle n'est pas encore dans les types générés.
const db = supabase as unknown as SupabaseClient;

export const CHAT_DAYS = 30;
export const MAX_CHAT_LENGTH = 1000;

export type ChatMessage = {
  id: string;
  teaching_id: string;
  author_name: string;
  author_role: "admin" | "encadreur" | null;
  body: string;
  created_at: string;
};

export const ROLE_BADGE: Record<NonNullable<ChatMessage["author_role"]>, string> = {
  admin: "Admin",
  encadreur: "Encadreur",
};

export const chatMessageSchema = z.object({
  author: z.string().trim().min(1, "Écris ton prénom.").max(60, "Prénom trop long."),
  body: z
    .string()
    .trim()
    .min(1, "Écris un message.")
    .max(MAX_CHAT_LENGTH, `${MAX_CHAT_LENGTH} caractères au maximum.`),
});

const COLUMNS = "id, teaching_id, author_name, author_role, body, created_at";
const NAME_KEY = "bbc-chat-name";
const MINE_KEY = "bbc-chat-mine";

/** Début de la période visible (30 jours). */
export function chatSince(now = new Date()): Date {
  return new Date(now.getTime() - CHAT_DAYS * 24 * 60 * 60 * 1000);
}

export async function loadChat(teachingId: string, now = new Date()): Promise<ChatMessage[]> {
  const { data, error } = await db
    .from("teaching_chat_messages")
    .select(COLUMNS)
    .eq("teaching_id", teachingId)
    .gte("created_at", chatSince(now).toISOString())
    .order("created_at", { ascending: true })
    .limit(500);
  if (error) throw new Error("La discussion n'a pas pu être chargée.");
  return (data ?? []) as ChatMessage[];
}

/**
 * Envoie un message. L'identifiant est choisi ici pour reconnaître ses propres messages
 * (le compte familial est partagé par toute la famille). Le nom affiché et le badge
 * sont fixés par la base.
 */
export async function sendChatMessage(
  teachingId: string,
  input: { author: string; body: string },
): Promise<ChatMessage> {
  const parsed = chatMessageSchema.safeParse(input);
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Message invalide.");
  const id = crypto.randomUUID();
  const { error } = await db.from("teaching_chat_messages").insert({
    id,
    teaching_id: teachingId,
    author_name: parsed.data.author,
    body: parsed.data.body,
  });
  if (error) throw new Error("Le message n'a pas pu être envoyé. Vérifie ta connexion.");
  rememberChatName(parsed.data.author);
  rememberMine(id);
  return {
    id,
    teaching_id: teachingId,
    author_name: parsed.data.author,
    author_role: null,
    body: parsed.data.body,
    created_at: new Date().toISOString(),
  };
}

export async function deleteChatMessage(id: string): Promise<void> {
  const { error } = await db.from("teaching_chat_messages").delete().eq("id", id);
  if (error) throw new Error("Suppression impossible.");
}

/** Écoute les nouveaux messages et les suppressions. Renvoie la fonction pour arrêter. */
export function subscribeChat(
  teachingId: string,
  handlers: {
    onInsert: (m: ChatMessage) => void;
    onDelete: (id: string) => void;
    onStatus?: (live: boolean) => void;
  },
): () => void {
  const channel = db
    .channel(`chat-${teachingId}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "teaching_chat_messages",
        filter: `teaching_id=eq.${teachingId}`,
      },
      (p) => handlers.onInsert(p.new as ChatMessage),
    )
    // Les suppressions ne peuvent pas être filtrées : seul l'identifiant est transmis.
    .on(
      "postgres_changes",
      { event: "DELETE", schema: "public", table: "teaching_chat_messages" },
      (p) => {
        const id = (p.old as { id?: string }).id;
        if (id) handlers.onDelete(id);
      },
    )
    .subscribe((status) => handlers.onStatus?.(status === "SUBSCRIBED"));
  return () => {
    void db.removeChannel(channel);
  };
}

// --- Outils d'affichage (sans réseau, testés) ---------------------------------

/** Ajoute ou remplace un message, sans doublon, dans l'ordre chronologique. */
export function mergeMessage(list: ChatMessage[], m: ChatMessage): ChatMessage[] {
  const rest = list.filter((x) => x.id !== m.id);
  rest.push(m);
  return rest.sort((a, b) => a.created_at.localeCompare(b.created_at));
}

/** Fusionne une liste chargée avec les messages déjà affichés, et retire les trop anciens. */
export function mergeLists(
  current: ChatMessage[],
  loaded: ChatMessage[],
  now = new Date(),
): ChatMessage[] {
  const since = chatSince(now).toISOString();
  return loaded.reduce(mergeMessage, current).filter((m) => m.created_at > since);
}

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

export function dayLabel(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (sameDay(d, now)) return "Aujourd'hui";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, yesterday)) return "Hier";
  return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
}

export function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

/** Regroupe les messages par jour pour afficher « Aujourd'hui », « Hier », etc. */
export function groupByDay(
  messages: ChatMessage[],
  now = new Date(),
): { label: string; messages: ChatMessage[] }[] {
  const groups: { label: string; messages: ChatMessage[] }[] = [];
  for (const m of messages) {
    const label = dayLabel(m.created_at, now);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.messages.push(m);
    else groups.push({ label, messages: [m] });
  }
  return groups;
}

// --- Mémoire du téléphone ------------------------------------------------------

function readList(key: string): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function chatName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? localStorage.getItem("bbc-passion-name") ?? "";
  } catch {
    return "";
  }
}

function rememberChatName(name: string) {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    /* mémoire indisponible : sans conséquence */
  }
}

export function myMessageIds(): Set<string> {
  return new Set(readList(MINE_KEY));
}

function rememberMine(id: string) {
  try {
    const ids = [...readList(MINE_KEY), id].slice(-300);
    localStorage.setItem(MINE_KEY, JSON.stringify(ids));
  } catch {
    /* mémoire indisponible : sans conséquence */
  }
}
