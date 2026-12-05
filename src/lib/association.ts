import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { uploadTeachingAudio } from "@/lib/teachings";

// Ces tables ne sont pas dans les types générés : client non typé.
const db = supabase as unknown as SupabaseClient;

// --- Espace de partage et de méditation ------------------------------------
export type Meditation = {
  id: string;
  verse_ref: string;
  verse_text: string;
  message: string;
  audio_path: string | null;
  author_name: string;
  author_id: string;
  created_at: string;
};
const MED_COLS =
  "id, verse_ref, verse_text, message, audio_path, author_name, author_id, created_at";

export const meditationSchema = z.object({
  verse_ref: z
    .string()
    .trim()
    .min(1, "Indiquez la référence du verset.")
    .max(200, "La référence est trop longue."),
  verse_text: z.string().trim().max(3000, "Le verset est trop long."),
  message: z.string().trim().max(4000, "Le message est trop long."),
  author_name: z.string().trim().max(120, "Le nom est trop long."),
});
export type MeditationInput = z.input<typeof meditationSchema>;

/** Deux espaces distincts : l'Association (membres) et la page Enseignements (toute la famille). */
export type MeditationKind = "association" | "camp";
const MED_TABLE: Record<MeditationKind, string> = {
  association: "association_meditations",
  camp: "camp_meditations",
};

export async function listMeditations(
  limit = 12,
  kind: MeditationKind = "association",
): Promise<Meditation[]> {
  const { data, error } = await db
    .from(MED_TABLE[kind])
    .select(MED_COLS)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data as Meditation[];
}

export async function publishMeditation(
  input: MeditationInput,
  audio: Blob | null,
  kind: MeditationKind = "association",
) {
  const parsed = meditationSchema.safeParse(input);
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Données invalides.");
  if (!audio && !parsed.data.verse_text && !parsed.data.message)
    throw new Error("Ajoutez votre voix, le texte du verset ou un petit message.");
  const audio_path = audio ? await uploadTeachingAudio(audio) : null;
  const { data: u } = await db.auth.getUser();
  if (!u.user) throw new Error("Connectez-vous d'abord.");
  const { error } = await db
    .from(MED_TABLE[kind])
    .insert({ ...parsed.data, audio_path, author_id: u.user.id });
  if (error) throw new Error("La publication a échoué. Réessayez.");
}

export async function deleteMeditation(id: string, kind: MeditationKind = "association") {
  const { error } = await db.from(MED_TABLE[kind]).delete().eq("id", id);
  if (error) throw new Error("Suppression impossible.");
}

/** « aujourd'hui », « hier » ou la date. */
export function meditationDay(iso: string, now = new Date()) {
  const d = new Date(iso);
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  if (diff === 0) return "aujourd'hui";
  if (diff === 1) return "hier";
  return `le ${d.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}`;
}

// --- Projets ----------------------------------------------------------------
export type ProjectStatus = "idee" | "en_cours" | "realise";
export type Project = {
  id: string;
  title: string;
  description: string;
  status: ProjectStatus;
  progress: number;
  budget: number | null;
  created_at: string;
};
export const PROJECT_STATUS: Record<ProjectStatus, string> = {
  idee: "En réflexion",
  en_cours: "En cours",
  realise: "Réalisé",
};

export const projectSchema = z.object({
  title: z.string().trim().min(1, "Donnez un nom au projet.").max(160, "Le nom est trop long."),
  description: z.string().trim().max(3000, "La description est trop longue."),
  status: z.enum(["idee", "en_cours", "realise"]),
  progress: z.number().int().min(0).max(100),
  budget: z.number().int().min(0).nullable(),
});
export type ProjectInput = z.input<typeof projectSchema>;

export async function listProjects(): Promise<Project[]> {
  const { data, error } = await db
    .from("association_projects")
    .select("id, title, description, status, progress, budget, created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  const order: Record<ProjectStatus, number> = { en_cours: 0, idee: 1, realise: 2 };
  return (data as Project[]).sort((a, b) => order[a.status] - order[b.status]);
}

export async function saveProject(input: ProjectInput, id?: string) {
  const row = projectSchema.parse(input);
  const q = id
    ? db.from("association_projects").update(row).eq("id", id)
    : db.from("association_projects").insert(row);
  const { error } = await q;
  if (error) throw new Error("Enregistrement impossible. Vérifiez que vous êtes administrateur.");
}

export async function deleteProject(id: string) {
  const { error } = await db.from("association_projects").delete().eq("id", id);
  if (error) throw new Error("Suppression impossible.");
}

// --- Finances ---------------------------------------------------------------
export type FinanceKind = "compte" | "interet" | "dette";
export type FinanceEntry = {
  id: string;
  kind: FinanceKind;
  label: string;
  person: string;
  amount: number;
  entry_date: string;
  settled: boolean;
  notes: string;
};
export const FINANCE_KIND: Record<FinanceKind, string> = {
  compte: "Compte ou caisse",
  interet: "Intérêts",
  dette: "Dette",
};

export const financeSchema = z.object({
  kind: z.enum(["compte", "interet", "dette"]),
  label: z.string().trim().min(1, "Donnez un libellé.").max(160, "Le libellé est trop long."),
  person: z.string().trim().max(120, "Le nom est trop long."),
  amount: z
    .number({ message: "Indiquez un montant." })
    .int("Montant en FCFA, sans centimes.")
    .min(0, "Le montant ne peut pas être négatif."),
  entry_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choisissez une date."),
  notes: z.string().trim().max(1000, "La note est trop longue."),
});
export type FinanceInput = z.input<typeof financeSchema>;

export function summarizeFinance(entries: FinanceEntry[]) {
  const sum = (xs: FinanceEntry[]) => xs.reduce((t, e) => t + e.amount, 0);
  const comptes = entries.filter((e) => e.kind === "compte");
  const interets = entries.filter((e) => e.kind === "interet");
  const dettes = entries.filter((e) => e.kind === "dette");
  const open = dettes.filter((e) => !e.settled);
  return {
    comptes,
    interets,
    dettes,
    solde: sum(comptes),
    totalInterets: sum(interets),
    dettesEnCours: sum(open),
    dettesOuvertes: open.length,
  };
}

export function formatFCFA(n: number) {
  return `${new Intl.NumberFormat("fr-FR").format(n).replace(/[\u202f\u00a0]/g, " ")} FCFA`;
}

/** Lisible par les membres connectés ; modifiable par la trésorerie (règles Supabase). */
export async function listFinanceEntries(): Promise<FinanceEntry[]> {
  const { data, error } = await db
    .from("association_finance_entries")
    .select("id, kind, label, person, amount, entry_date, settled, notes")
    .order("entry_date", { ascending: false })
    .limit(1000);
  if (error) throw error;
  return data as FinanceEntry[];
}
export async function addFinanceEntry(input: FinanceInput) {
  const row = financeSchema.parse(input);
  const { error } = await db.from("association_finance_entries").insert(row);
  if (error) throw new Error("Enregistrement impossible.");
}
export async function setDebtSettled(id: string, settled: boolean) {
  const { error } = await db.from("association_finance_entries").update({ settled }).eq("id", id);
  if (error) throw new Error("Mise à jour impossible.");
}
export async function deleteFinanceEntry(id: string) {
  const { error } = await db.from("association_finance_entries").delete().eq("id", id);
  if (error) throw new Error("Suppression impossible.");
}
