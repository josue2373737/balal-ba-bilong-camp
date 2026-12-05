import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

// Table hors types générés : client non typé.
const db = supabase as unknown as SupabaseClient;

export type Announcement = {
  id: string;
  message: string;
  ends_on: string | null;
  author_name: string;
  created_at: string;
};

export const announcementSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Écrivez l'annonce.")
    .max(300, "L'annonce doit tenir en 300 caractères."),
  ends_on: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  author_name: z.string().trim().max(120, "Le nom est trop long."),
});
export type AnnouncementInput = z.input<typeof announcementSchema>;

const COLS = "id, message, ends_on, author_name, created_at";

export async function listAnnouncements(): Promise<Announcement[]> {
  const { data, error } = await db
    .from("announcements")
    .select(COLS)
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) throw error;
  return data as Announcement[];
}

/** Annonces encore valables aujourd'hui (sans date de fin, ou date de fin pas encore passée). */
export function activeAnnouncements(items: Announcement[], now = new Date()) {
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
  return items.filter((a) => !a.ends_on || a.ends_on >= today);
}

export async function publishAnnouncement(input: AnnouncementInput) {
  const parsed = announcementSchema.safeParse(input);
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Données invalides.");
  const { data: u } = await db.auth.getUser();
  if (!u.user) throw new Error("Connectez-vous d'abord.");
  const { error } = await db.from("announcements").insert({ ...parsed.data, author_id: u.user.id });
  if (error) throw new Error("L'annonce n'a pas pu être publiée.");
}

export async function deleteAnnouncement(id: string) {
  const { error } = await db.from("announcements").delete().eq("id", id);
  if (error) throw new Error("Suppression impossible.");
}

export function formatEndsOn(d: string) {
  return new Date(`${d}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
}
