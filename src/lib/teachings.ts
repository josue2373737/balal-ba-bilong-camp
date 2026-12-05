import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

// Les tables d'enseignements ne sont pas dans les types générés : client non typé.
const db = supabase as unknown as SupabaseClient;

export const MAX_AUDIO_BYTES = 12 * 1024 * 1024;
export const MAX_RECORD_SECONDS = 600;
export const DAY_NUMBERS = [1, 2, 3, 4, 5, 6, 7] as const;
const audioExtensions: Record<string, string> = { "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "mp4", "audio/mpeg": "mp3", "audio/wav": "wav", "audio/x-m4a": "m4a", "audio/aac": "aac" };

export type Teaching = {
  id: string; edition_year: number; day_number: number; title: string; verse_ref: string; verse_text: string;
  audio_path: string | null; transcript: string; body: string; author_name: string;
  status: "draft" | "published"; likes_count: number; created_at: string; published_at: string | null;
  context: TeachingContext;
};
/** Enseignement donné pendant le camp biblique, ou en dehors (le reste de l'année). */
export type TeachingContext = "camp" | "hors_camp";
export const CONTEXT_LABEL: Record<TeachingContext, string> = { camp: "Au camp biblique", hors_camp: "Hors camp biblique" };
const COLS = "id, edition_year, day_number, title, verse_ref, verse_text, audio_path, transcript, body, author_name, status, likes_count, created_at, published_at, context";

export const teachingSchema = z.object({
  edition_year: z.number().int().min(2000).max(2200),
  day_number: z.number().int().min(1).max(7),
  title: z.string().trim().min(1, "Donnez un titre à l’enseignement.").max(200, "Le titre est trop long (200 caractères maximum)."),
  verse_ref: z.string().trim().max(200, "La référence est trop longue."),
  verse_text: z.string().trim().max(3000, "Le verset est trop long."),
  author_name: z.string().trim().max(120, "Le nom est trop long."),
  body: z.string().max(30000, "Le texte est trop long."),
  transcript: z.string().max(60000),
  context: z.enum(["camp", "hors_camp"]),
});
export type TeachingInput = z.input<typeof teachingSchema>;

export function audioUrl(path: string | null | undefined) {
  return path ? db.storage.from("teaching-audio").getPublicUrl(path).data.publicUrl : null;
}

export function validateTeachingAudio(file: { type: string; size: number }) {
  const base = file.type.split(";")[0] ?? "";
  const ext = audioExtensions[base];
  if (!ext) throw new Error("Format audio non pris en charge.");
  if (file.size === 0 || file.size > MAX_AUDIO_BYTES) throw new Error("L’audio doit peser au maximum 12 Mo.");
  return { ext, type: base };
}

export async function listPublished(): Promise<Teaching[]> {
  const { data, error } = await db.from("teachings").select(COLS).eq("status", "published")
    .order("edition_year", { ascending: false }).order("day_number").order("published_at").limit(500);
  if (error) throw error;
  return data as Teaching[];
}

export async function getPublished(id: string): Promise<Teaching | null> {
  const { data, error } = await db.from("teachings").select(COLS).eq("id", id).maybeSingle();
  if (error) throw error;
  return (data as Teaching | null) ?? null;
}

export async function listAllForTeachers(): Promise<Teaching[]> {
  const { data, error } = await db.from("teachings").select(COLS)
    .order("edition_year", { ascending: false }).order("day_number").order("created_at", { ascending: false }).limit(500);
  if (error) throw error;
  return data as Teaching[];
}

export async function isTeacher(): Promise<boolean> {
  const { data, error } = await db.rpc("is_teacher");
  if (error) return false;
  return data === true;
}

export async function uploadTeachingAudio(blob: Blob): Promise<string> {
  const { ext, type } = validateTeachingAudio(blob);
  const path = `${crypto.randomUUID()}.${ext}`;
  const { error } = await db.storage.from("teaching-audio").upload(path, blob, { contentType: type, upsert: false });
  if (error) throw new Error("L’envoi de l’audio a échoué. Réessayez.");
  return path;
}

/** Crée (sans id) ou met à jour un enseignement ; renvoie son id. */
export async function saveTeaching(input: TeachingInput, opts: { id?: string | null; audioPath?: string | null }): Promise<string> {
  const parsed = teachingSchema.safeParse(input);
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Données invalides.");
  const row = { ...parsed.data, ...(opts.audioPath !== undefined ? { audio_path: opts.audioPath } : {}) };
  if (opts.id) {
    const { error } = await db.from("teachings").update(row).eq("id", opts.id);
    if (error) throw new Error("L’enregistrement a échoué. Réessayez.");
    return opts.id;
  }
  const { data: u } = await db.auth.getUser();
  if (!u.user) throw new Error("Connectez-vous d’abord.");
  const { data, error } = await db.from("teachings").insert({ ...row, author_id: u.user.id, status: "draft" }).select("id").single();
  if (error) throw new Error("La création a échoué. Réessayez.");
  return (data as { id: string }).id;
}

export async function setStatus(id: string, status: "draft" | "published") {
  const { error } = await db.from("teachings").update({ status }).eq("id", id);
  if (error) throw new Error("Le changement de statut a échoué.");
}

export async function deleteTeaching(id: string) {
  const { error } = await db.from("teachings").delete().eq("id", id);
  if (error) throw new Error("La suppression a échoué.");
}

// --- Appareil, j'aime, commentaires -----------------------------------------
function storageGet(key: string): string | null { try { return localStorage.getItem(key); } catch { return null; } }
function storageSet(key: string, value: string) { try { localStorage.setItem(key, value); } catch { /* ignoré */ } }

export function deviceId(): string {
  let id = storageGet("bbc-device");
  if (!id) { id = crypto.randomUUID(); storageSet("bbc-device", id); }
  return id;
}
export function likedIds(): Set<string> {
  try { return new Set(JSON.parse(storageGet("bbc-liked-teachings") ?? "[]") as string[]); } catch { return new Set(); }
}
export async function toggleLike(id: string): Promise<{ liked: boolean; likes: number }> {
  const { data, error } = await db.rpc("toggle_teaching_like", { p_teaching: id, p_device: deviceId() });
  if (error) throw new Error("Votre ❤ n’a pas pu être enregistré.");
  const res = data as { liked: boolean; likes: number };
  const set = likedIds();
  if (res.liked) set.add(id); else set.delete(id);
  storageSet("bbc-liked-teachings", JSON.stringify([...set]));
  return res;
}

export const teachingCommentSchema = z.object({
  author: z.string().trim().max(80, "Le nom doit contenir au maximum 80 caractères.").transform((v) => v || "Un proche"),
  body: z.string().trim().min(1, "Écrivez quelques mots.").max(1000, "Le commentaire doit contenir au maximum 1000 caractères."),
});
export type TeachingComment = { id: string; author: string; body: string; created_at: string };

export async function loadTeachingComments(id: string): Promise<TeachingComment[]> {
  const { data, error } = await db.from("teaching_comments").select("id, author, body, created_at").eq("teaching_id", id).order("created_at").limit(300);
  if (error) throw error;
  return data as TeachingComment[];
}
export async function addTeachingComment(id: string, input: { author: string; body: string }) {
  const parsed = teachingCommentSchema.safeParse(input);
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Données invalides.");
  const { error } = await db.from("teaching_comments").insert({ teaching_id: id, ...parsed.data });
  if (error) throw new Error("Votre commentaire n’a pas pu être envoyé.");
}
export async function deleteTeachingComment(id: string) {
  const { error } = await db.from("teaching_comments").delete().eq("id", id);
  if (error) throw new Error("Suppression impossible.");
}

// --- Encadreurs (admin) -----------------------------------------------------
export async function listTeachers(): Promise<{ user_id: string; email: string }[]> {
  const { data, error } = await db.rpc("list_teachers");
  if (error) throw error;
  return data as { user_id: string; email: string }[];
}
export async function addTeacher(email: string) {
  const { error } = await db.rpc("add_teacher", { p_email: email });
  if (error) throw new Error(error.message || "Ajout impossible.");
}
export async function removeTeacher(userId: string) {
  const { error } = await db.rpc("remove_teacher", { p_user: userId });
  if (error) throw new Error("Retrait impossible.");
}

export function formatDate(iso: string | null) {
  return iso ? new Date(iso).toLocaleDateString("fr-FR", { dateStyle: "long" }) : "";
}
export function excerpt(text: string, max = 170) {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max).trimEnd()}…` : t;
}
