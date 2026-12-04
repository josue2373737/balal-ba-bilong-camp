import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

// La table des réceptions n'est pas dans les types générés : client non typé.
const db = supabase as unknown as SupabaseClient;

export type { Reception } from "./reception-dates";
import type { Reception } from "./reception-dates";

const COLS = "id, host_name, reception_date, start_time, place, notes";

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
  const { error } = await db.from("association_receptions").delete().eq("id", id);
  if (error) throw new Error("Suppression impossible.");
}

export { formatReceptionDate, formatTime, splitReceptions, todayIso } from "./reception-dates";
