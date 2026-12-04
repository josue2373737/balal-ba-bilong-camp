import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { FAMILY_EMAIL, memberEmail } from "@/lib/access";

// Gestion des comptes par l'administrateur. La création de comptes demande la clé de service
// (variable SUPABASE_SERVICE_ROLE_KEY du site), utilisée seulement ici, côté serveur.

type Ctx = { supabase: unknown };

async function adminClients(context: Ctx) {
  const sb = context.supabase as SupabaseClient;
  const { data: ok } = await sb.rpc("is_admin");
  if (ok !== true) throw new Error("Réservé à l'administrateur.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return { sb, admin: supabaseAdmin as unknown as SupabaseClient };
}

/** PIN à 6 chiffres tiré au hasard. */
function newPin() {
  const n = new Uint32Array(1);
  crypto.getRandomValues(n);
  return String(n[0]! % 1_000_000).padStart(6, "0");
}

async function findUserIdByEmail(admin: SupabaseClient, email: string): Promise<string | null> {
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error("Lecture des comptes impossible.");
    const hit = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (hit) return hit.id;
    if (data.users.length < 200) return null;
  }
  return null;
}

/** Crée le compte (ou le récupère s'il existe déjà) et lui donne ce mot de passe. */
async function upsertUser(admin: SupabaseClient, email: string, password: string): Promise<string> {
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (!created.error && created.data.user) return created.data.user.id;
  const id = await findUserIdByEmail(admin, email);
  if (!id) throw new Error(passwordMessage(created.error?.message));
  const upd = await admin.auth.admin.updateUserById(id, { password });
  if (upd.error) throw new Error(passwordMessage(upd.error.message));
  return id;
}

function passwordMessage(raw = "") {
  if (/password/i.test(raw))
    return "Mot de passe refusé par Supabase : vérifiez la longueur minimale des mots de passe (6).";
  if (/SUPABASE_SERVICE_ROLE_KEY|Missing Supabase/i.test(raw))
    return "La clé de service n'est pas configurée sur le site.";
  return "Le compte n'a pas pu être créé.";
}

/** Crée les accès des membres qui n'en ont pas encore. Renvoie les PIN, affichés une seule fois. */
export const provisionMemberAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ ids: z.array(z.string().uuid()).min(1).max(100) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { admin } = await adminClients(context);
    const { data: rows, error } = await admin
      .from("members")
      .select("id, username, full_name, user_id")
      .in("id", data.ids);
    if (error) throw new Error("Membres introuvables.");
    const results: { id: string; full_name: string; username: string; pin: string }[] = [];
    const failures: string[] = [];
    for (const m of rows as {
      id: string;
      username: string;
      full_name: string;
      user_id: string | null;
    }[]) {
      if (m.user_id) continue;
      const pin = newPin();
      try {
        const uid = await upsertUser(admin, memberEmail(m.username), pin);
        const { error: linkErr } = await admin
          .from("members")
          .update({ user_id: uid })
          .eq("id", m.id);
        if (linkErr) throw new Error("Liaison impossible.");
        results.push({ id: m.id, full_name: m.full_name, username: m.username, pin });
      } catch (e) {
        failures.push(`${m.full_name} : ${(e as Error).message}`);
      }
    }
    return { results, failures };
  });

/** Nouveau PIN pour un membre (s'il l'a oublié). */
export const resetMemberPin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { admin } = await adminClients(context);
    const { data: m } = await admin
      .from("members")
      .select("username, user_id")
      .eq("id", data.id)
      .maybeSingle();
    const row = m as { username: string; user_id: string | null } | null;
    if (!row?.user_id) throw new Error("Ce membre n'a pas encore d'accès.");
    const pin = newPin();
    const { error } = await admin.auth.admin.updateUserById(row.user_id, { password: pin });
    if (error) throw new Error(passwordMessage(error.message));
    return { username: row.username, pin };
  });

/** Supprime le compte de connexion d'un membre (et, si demandé, sa fiche). */
export const removeMemberAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), deleteMember: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { admin } = await adminClients(context);
    const { data: m } = await admin
      .from("members")
      .select("user_id")
      .eq("id", data.id)
      .maybeSingle();
    const uid = (m as { user_id: string | null } | null)?.user_id;
    if (uid) {
      const { error } = await admin.auth.admin.deleteUser(uid);
      if (error) throw new Error("Le compte n'a pas pu être supprimé.");
    }
    if (data.deleteMember) {
      const { error } = await admin.from("members").delete().eq("id", data.id);
      if (error) throw new Error("La fiche n'a pas pu être supprimée.");
    }
    return { ok: true };
  });

/**
 * Définit le code familial. Avec logoutAll, le compte « famille » est recréé :
 * tous les téléphones déjà entrés devront saisir le nouveau code.
 */
export const setFamilyCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ code: z.string().trim().min(6).max(72), logoutAll: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { admin } = await adminClients(context);
    const { data: s } = await admin
      .from("app_settings")
      .select("family_user_id")
      .eq("id", true)
      .maybeSingle();
    let uid = (s as { family_user_id: string | null } | null)?.family_user_id ?? null;

    if (uid && data.logoutAll) {
      await admin.auth.admin.deleteUser(uid);
      uid = null;
    }
    if (uid) {
      const { error } = await admin.auth.admin.updateUserById(uid, { password: data.code });
      if (error) throw new Error(passwordMessage(error.message));
    } else {
      uid = await upsertUser(admin, FAMILY_EMAIL, data.code);
    }
    const { error } = await admin.from("app_settings").upsert({ id: true, family_user_id: uid });
    if (error) throw new Error("Le code n'a pas pu être enregistré.");
    return { ok: true };
  });
