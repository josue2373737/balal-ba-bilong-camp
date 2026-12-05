import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { deviceId } from "@/lib/teachings";

// Table hors types générés : client non typé.
const db = supabase as unknown as SupabaseClient;

export const MAX_PASSION_SECONDS = 60;
export const MAX_PASSION_BYTES = 50 * 1024 * 1024;
const VIDEO_EXT: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

export type Passion = {
  id: string;
  author_name: string;
  title: string;
  description: string;
  video_path: string;
  duration_s: number;
  status: "pending" | "approved";
  likes_count: number;
  created_at: string;
  approved_at: string | null;
  url: string | null;
};
const COLS =
  "id, author_name, title, description, video_path, duration_s, status, likes_count, created_at, approved_at";

export const passionSchema = z.object({
  author_name: z
    .string()
    .trim()
    .min(1, "Indiquez votre prénom.")
    .max(80, "Le prénom est trop long."),
  title: z
    .string()
    .trim()
    .min(1, "Donnez un titre à votre vidéo.")
    .max(120, "Le titre est trop long."),
  description: z.string().trim().max(600, "La description est trop longue."),
});
export type PassionInput = z.input<typeof passionSchema>;

/** Vérifie le type et le poids du fichier vidéo. */
export function validatePassionFile(file: { type: string; size: number; name?: string }) {
  // Certains téléphones ne donnent pas le type : on le déduit de l'extension.
  const byName: Record<string, string> = {
    mp4: "video/mp4",
    m4v: "video/mp4",
    webm: "video/webm",
    mov: "video/quicktime",
  };
  const fromName = byName[(file.name ?? "").split(".").pop()?.toLowerCase() ?? ""] ?? "";
  const type = (file.type.split(";")[0] ?? "") || fromName;
  const ext = VIDEO_EXT[type];
  if (!ext) throw new Error("Format non pris en charge : choisissez une vidéo MP4, WebM ou MOV.");
  if (file.size === 0) throw new Error("Cette vidéo est vide.");
  if (file.size > MAX_PASSION_BYTES)
    throw new Error(
      "La vidéo dépasse 50 Mo. Filmez en qualité plus basse (720p) ou raccourcissez-la.",
    );
  return { type, ext };
}

/** Durée d'une vidéo en secondes, lue dans le navigateur. */
export function readVideoDuration(file: Blob): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    const done = (fn: () => void) => {
      URL.revokeObjectURL(url);
      fn();
    };
    v.onloadedmetadata = () => {
      // Certains téléphones donnent Infinity tant que la vidéo n'est pas parcourue.
      if (Number.isFinite(v.duration)) return done(() => resolve(v.duration));
      v.currentTime = 1e7;
      v.ontimeupdate = () => {
        v.ontimeupdate = null;
        done(() =>
          Number.isFinite(v.duration) ? resolve(v.duration) : reject(new Error("Durée illisible.")),
        );
      };
    };
    v.onerror = () =>
      done(() => reject(new Error("Cette vidéo ne peut pas être lue sur ce téléphone.")));
    v.src = url;
  });
}

export async function submitPassion(input: PassionInput, file: File, duration: number) {
  const parsed = passionSchema.safeParse(input);
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Données invalides.");
  const { type, ext } = validatePassionFile(file);
  if (!(duration > 0)) throw new Error("La durée de la vidéo est illisible.");
  if (duration > MAX_PASSION_SECONDS + 1)
    throw new Error("La vidéo doit durer une minute au maximum.");
  const path = `${crypto.randomUUID()}.${ext}`;
  const up = await db.storage
    .from("passion-videos")
    .upload(path, file, { contentType: type, upsert: false });
  if (up.error)
    throw new Error("L'envoi de la vidéo a échoué. Vérifiez votre connexion et réessayez.");
  const { error } = await db
    .from("passions")
    .insert({ ...parsed.data, video_path: path, duration_s: Math.round(duration * 10) / 10 });
  if (error) throw new Error("La vidéo a été envoyée mais n'a pas pu être enregistrée. Réessayez.");
  try {
    localStorage.setItem("bbc-passion-name", parsed.data.author_name);
  } catch {
    /* ignoré */
  }
}

async function withUrls(rows: Omit<Passion, "url">[]): Promise<Passion[]> {
  if (!rows.length) return [];
  const { data } = await db.storage.from("passion-videos").createSignedUrls(
    rows.map((r) => r.video_path),
    7200,
  );
  return rows.map((r, i) => ({ ...r, url: data?.[i]?.signedUrl ?? null }));
}

/** Vidéos validées (et, pour l'admin, celles qui attendent : status = "pending"). */
export async function listPassions(
  status: "approved" | "pending" = "approved",
): Promise<Passion[]> {
  const q = db.from("passions").select(COLS).eq("status", status).limit(200);
  const { data, error } =
    status === "approved"
      ? await q.order("approved_at", { ascending: false })
      : await q.order("created_at", { ascending: true });
  if (error) throw error;
  return withUrls(data as Omit<Passion, "url">[]);
}

export async function approvePassion(id: string) {
  const { error } = await db
    .from("passions")
    .update({ status: "approved", approved_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error("Validation impossible.");
}

export async function deletePassion(p: Pick<Passion, "id" | "video_path">) {
  const { error } = await db.from("passions").delete().eq("id", p.id);
  if (error) throw new Error("Suppression impossible.");
  await db.storage.from("passion-videos").remove([p.video_path]);
}

// --- « J'admire » -----------------------------------------------------------
const LIKED_KEY = "bbc-liked-passions";
export function admiredIds(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(LIKED_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}
export async function toggleAdmire(id: string): Promise<{ liked: boolean; likes: number }> {
  const { data, error } = await db.rpc("toggle_passion_like", {
    p_passion: id,
    p_device: deviceId(),
  });
  if (error) throw new Error("Votre ❤ n'a pas pu être enregistré.");
  const res = data as { liked: boolean; likes: number };
  const set = admiredIds();
  if (res.liked) set.add(id);
  else set.delete(id);
  try {
    localStorage.setItem(LIKED_KEY, JSON.stringify([...set]));
  } catch {
    /* ignoré */
  }
  return res;
}

export function formatDuration(s: number) {
  const n = Math.round(s);
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
}
