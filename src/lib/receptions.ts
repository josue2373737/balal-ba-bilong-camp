import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

// La table des réceptions n'est pas dans les types générés : client non typé.
const db = supabase as unknown as SupabaseClient;

export type { Reception } from "./reception-dates";
import type { Reception } from "./reception-dates";

const COLS = "id, host_name, reception_date, start_time, place, notes, summary";

export const receptionSchema = z.object({
  host_name: z.string().trim().min(1, "Indiquez qui reçoit.").max(120, "Le nom est trop long."),
  reception_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choisissez une date."),
  start_time: z
    .string()
    .regex(/^\d{2}:\d{2}(:\d{2})?$/)
    .nullable(),
  place: z.string().trim().max(200, "Le lieu est trop long."),
  notes: z.string().trim().max(2000, "La note est trop longue."),
});
export type ReceptionInput = z.input<typeof receptionSchema>;

export async function listReceptions(): Promise<Reception[]> {
  const { data, error } = await db
    .from("association_receptions")
    .select(COLS)
    .order("reception_date")
    .order("start_time", { nullsFirst: true })
    .limit(500);
  if (error) throw error;
  return data as Reception[];
}

export async function addReception(input: ReceptionInput) {
  const row = receptionSchema.parse(input);
  const { error } = await db.from("association_receptions").insert(row);
  if (error) throw new Error("Enregistrement impossible. Vérifiez que vous êtes administrateur.");
}

export async function deleteReception(id: string) {
  // Les fichiers des souvenirs ne sont pas supprimés par la cascade : on les retire d'abord.
  const { data: media } = await db.from("reception_media").select("path").eq("reception_id", id);
  const { error } = await db.from("association_receptions").delete().eq("id", id);
  if (error) throw new Error("Suppression impossible.");
  const paths = ((media ?? []) as { path: string }[]).map((m) => m.path);
  if (paths.length) await db.storage.from("reception-media").remove(paths);
}

export async function saveReceptionSummary(id: string, summary: string) {
  const parsed = z
    .string()
    .max(8000, "Le bilan est trop long (8000 caractères maximum).")
    .safeParse(summary.trim());
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Bilan invalide.");
  const { error } = await db
    .from("association_receptions")
    .update({ summary: parsed.data })
    .eq("id", id);
  if (error) throw new Error("Le bilan n'a pas pu être enregistré.");
}

// --- Souvenirs des rencontres (photos et vidéos courtes) --------------------
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const mediaTypes: Record<string, { ext: string; kind: "photo" | "video" }> = {
  "image/jpeg": { ext: "jpg", kind: "photo" },
  "image/png": { ext: "png", kind: "photo" },
  "image/webp": { ext: "webp", kind: "photo" },
  "video/mp4": { ext: "mp4", kind: "video" },
  "video/webm": { ext: "webm", kind: "video" },
  "video/quicktime": { ext: "mov", kind: "video" },
};

export type ReceptionMedia = {
  id: string;
  reception_id: string;
  kind: "photo" | "video";
  caption: string;
  url: string;
};

export function validateReceptionMedia(file: { type: string; size: number }) {
  const t = mediaTypes[file.type];
  if (!t) throw new Error("Choisissez une photo (JPG, PNG, WebP) ou une vidéo (MP4, WebM, MOV).");
  const max = t.kind === "photo" ? MAX_PHOTO_BYTES : MAX_VIDEO_BYTES;
  if (file.size === 0 || file.size > max)
    throw new Error(
      t.kind === "photo"
        ? "Une photo doit peser au maximum 10 Mo."
        : "Une vidéo doit peser au maximum 50 Mo : gardez-la courte.",
    );
  return t;
}

/** Souvenirs groupés par rencontre, avec des liens temporaires (2 h). */
export async function listReceptionMedia(): Promise<Map<string, ReceptionMedia[]>> {
  const { data, error } = await db
    .from("reception_media")
    .select("id, reception_id, path, kind, caption")
    .order("created_at")
    .limit(2000);
  if (error) throw error;
  const rows = data as {
    id: string;
    reception_id: string;
    path: string;
    kind: "photo" | "video";
    caption: string;
  }[];
  const byReception = new Map<string, ReceptionMedia[]>();
  if (!rows.length) return byReception;
  const { data: signed, error: se } = await db.storage.from("reception-media").createSignedUrls(
    rows.map((r) => r.path),
    7200,
  );
  if (se) throw se;
  rows.forEach((r, i) => {
    const url = signed[i]?.signedUrl;
    if (!url) return;
    const list = byReception.get(r.reception_id) ?? [];
    list.push({ id: r.id, reception_id: r.reception_id, kind: r.kind, caption: r.caption, url });
    byReception.set(r.reception_id, list);
  });
  return byReception;
}

export async function uploadReceptionMedia(receptionId: string, file: File, caption = "") {
  const { ext, kind } = validateReceptionMedia(file);
  const path = `${receptionId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await db.storage
    .from("reception-media")
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(`L'envoi de « ${file.name} » a échoué.`);
  const { error: e2 } = await db
    .from("reception_media")
    .insert({ reception_id: receptionId, path, kind, caption: caption.trim().slice(0, 200) });
  if (e2) {
    await db.storage.from("reception-media").remove([path]);
    throw new Error(`« ${file.name} » n'a pas pu être enregistré.`);
  }
}

export async function deleteReceptionMedia(id: string) {
  const { data, error } = await db
    .from("reception_media")
    .delete()
    .eq("id", id)
    .select("path")
    .single();
  if (error) throw new Error("Suppression impossible.");
  await db.storage.from("reception-media").remove([(data as { path: string }).path]);
}

export { formatReceptionDate, formatTime, splitReceptions, todayIso } from "./reception-dates";
