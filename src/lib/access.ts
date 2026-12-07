import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";

// Ces tables ne sont pas dans les types générés : client non typé.
const db = supabase as unknown as SupabaseClient;

/** Domaine technique des comptes : aucune boîte mail n'existe derrière. */
export const ACCOUNT_DOMAIN = "membres.balalbabilong.org";
export const FAMILY_EMAIL = `famille@${ACCOUNT_DOMAIN}`;
export const memberEmail = (username: string) => `${normalizeUsername(username)}@${ACCOUNT_DOMAIN}`;
export const normalizeUsername = (u: string) => u.trim().toLowerCase();

export type Role = "tresorier" | "secretaire" | "encadreur";
export const ROLE_LABEL: Record<Role, string> = {
  tresorier: "Trésorerie (finances)",
  secretaire: "Secrétariat (rencontres et bilans)",
  encadreur: "Encadreur (verset du jour, enseignements)",
};

export type Access = {
  kind: "admin" | "member" | "family" | "none";
  teacher: boolean;
  member: {
    id: string;
    full_name: string;
    username: string;
    family_id: number | null;
    title: string;
    roles: Role[];
  } | null;
};

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9][a-z0-9._-]{2,29}$/,
    "Identifiant : 3 à 30 lettres sans accent, chiffres, point ou tiret.",
  )
  .refine((u) => u !== "famille", "Cet identifiant est réservé.");

export async function getAccess(): Promise<Access> {
  const { data, error } = await db.rpc("my_access");
  if (error) throw error;
  return data as Access;
}

export async function signInFamily(code: string) {
  const { error } = await supabase.auth.signInWithPassword({
    email: FAMILY_EMAIL,
    password: code.trim(),
  });
  if (error)
    throw new Error(
      signInMessage(error.message, "Code incorrect. Vérifiez-le auprès de la famille."),
    );
}

export async function signInMember(username: string, pin: string) {
  const u = normalizeUsername(username);
  if (!u) throw new Error("Saisissez votre identifiant.");
  const { error } = await supabase.auth.signInWithPassword({
    email: memberEmail(u),
    password: pin.trim(),
  });
  if (error) throw new Error(signInMessage(error.message, "Identifiant ou code PIN incorrect."));
}

function signInMessage(raw: string, fallback: string) {
  if (/rate|too many/i.test(raw))
    return "Trop d'essais. Patientez quelques minutes puis réessayez.";
  if (/fetch|network/i.test(raw)) return "Pas de connexion Internet. Réessayez.";
  return fallback;
}

/**
 * Déconnexion de CE téléphone seulement. Le compte familial est partagé par toute la famille :
 * une déconnexion « globale » (par défaut dans Supabase) fermerait la session de tous les
 * téléphones, qui devraient retaper le code familial.
 */
export async function signOut() {
  await supabase.auth.signOut({ scope: "local" });
}

/** Session Supabase en cours (null tant que le navigateur n'a pas répondu : ready = false). */
export function useSession() {
  const [state, setState] = useState<{ ready: boolean; session: Session | null }>({
    ready: false,
    session: null,
  });
  useEffect(() => {
    void supabase.auth
      .getSession()
      .then(({ data }) => setState({ ready: true, session: data.session }));
    const { data } = supabase.auth.onAuthStateChange((_event, session) =>
      setState({ ready: true, session }),
    );
    return () => data.subscription.unsubscribe();
  }, []);
  return state;
}

/** Niveau d'accès de la personne connectée. */
export function useAccess() {
  const { ready, session } = useSession();
  const userId = session?.user.id ?? null;
  const q = useQuery({
    queryKey: ["access", userId],
    queryFn: getAccess,
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
  });
  const access = userId ? q.data : undefined;
  return {
    ready: ready && (!userId || !q.isPending),
    session,
    access,
    isMember: access?.kind === "admin" || access?.kind === "member",
    isAdmin: access?.kind === "admin",
    can: (role: Role) => access?.kind === "admin" || !!access?.member?.roles.includes(role),
    error: q.isError,
  };
}

// --- Membres et familles -----------------------------------------------------
export type Family = { id: number; name: string };
export type Member = {
  id: string;
  user_id: string | null;
  username: string;
  full_name: string;
  family_id: number | null;
  title: string;
  roles: Role[];
  face_person_id: string | null;
  sort_order: number;
};
const MEMBER_COLS =
  "id, user_id, username, full_name, family_id, title, roles, face_person_id, sort_order";

export async function listFamilies(): Promise<Family[]> {
  const { data, error } = await db.from("families").select("id, name").order("id");
  if (error) throw error;
  return data as Family[];
}

export async function listMembers(): Promise<Member[]> {
  const { data, error } = await db
    .from("members")
    .select(MEMBER_COLS)
    .order("family_id", { nullsFirst: true })
    .order("sort_order")
    .order("full_name");
  if (error) throw error;
  return data as Member[];
}

export const memberSchema = z.object({
  username: usernameSchema,
  full_name: z.string().trim().min(1, "Indiquez le nom.").max(160, "Le nom est trop long."),
  family_id: z.number().int().min(1).max(50).nullable(),
  title: z.string().trim().max(80, "La fonction est trop longue."),
  roles: z.array(z.enum(["tresorier", "secretaire", "encadreur"])),
  face_person_id: z.string().uuid().nullable(),
});
export type MemberInput = z.input<typeof memberSchema>;

export async function saveMember(input: MemberInput, id?: string) {
  const row = memberSchema.parse(input);
  const { error } = id
    ? await db.from("members").update(row).eq("id", id)
    : await db.from("members").insert(row);
  if (error) {
    if (error.code === "23505") throw new Error("Cet identifiant est déjà pris.");
    throw new Error("Enregistrement impossible.");
  }
}

export async function familyCodeIsSet(): Promise<boolean> {
  const { data } = await db.rpc("family_code_is_set");
  return data === true;
}

/** Groupe les membres par famille (les membres sans famille d'abord). */
export function groupByFamily(members: Member[], families: Family[]) {
  const groups: { family: Family | null; members: Member[] }[] = [];
  const none = members.filter((m) => m.family_id == null);
  if (none.length) groups.push({ family: null, members: none });
  for (const f of families) {
    const ms = members.filter((m) => m.family_id === f.id);
    if (ms.length) groups.push({ family: f, members: ms });
  }
  return groups;
}
