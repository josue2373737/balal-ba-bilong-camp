// Fonction serveur « live » (Supabase Edge Function, Deno).
// Secrets à définir dans Supabase : LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET.
// SUPABASE_URL, SUPABASE_ANON_KEY et SUPABASE_SERVICE_ROLE_KEY sont fournis par Supabase.
import { createClient } from "@supabase/supabase-js";
import {
  CORS,
  handle,
  subFromAuthorization,
  type Caller,
  type Deps,
  type LiveRow,
} from "./handler.ts";
import { livekitDeps } from "./livekit-deps.ts";

const env = (k: string) => {
  const v = Deno.env.get(k);
  if (!v) throw new Error(`Secret manquant : ${k}`);
  return v;
};

const COLS = "id, title, host_id, host_name, room_name, status, started_at";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    return await serve(req);
  } catch (e) {
    // Secret manquant ou autre erreur de démarrage : message clair, lisible par le navigateur.
    console.error(e);
    return new Response(
      JSON.stringify({ error: "Le live n'est pas encore configuré. Préviens l'administrateur." }),
      { status: 503, headers: { ...CORS, "Content-Type": "application/json" } },
    );
  }
});

async function serve(req: Request): Promise<Response> {
  const url = env("SUPABASE_URL");
  const admin = createClient(url, env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false },
  });

  const deps: Deps = {
    ...livekitDeps({
      url: env("LIVEKIT_URL"),
      apiKey: env("LIVEKIT_API_KEY"),
      apiSecret: env("LIVEKIT_API_SECRET"),
    }),
    async caller(authorization): Promise<Caller | null> {
      const uid = subFromAuthorization(authorization);
      if (!uid || !authorization) return null;
      const user = createClient(url, env("SUPABASE_ANON_KEY"), {
        global: { headers: { Authorization: authorization } },
        auth: { persistSession: false },
      });
      // La base vérifie le jeton (signature, expiration) avant de répondre.
      const { data: access, error } = await user.rpc("my_access");
      if (error || !access) return null;
      const a = (access ?? {}) as {
        kind?: string;
        teacher?: boolean;
        member?: { full_name?: string } | null;
      };
      return {
        uid,
        family: !!a.kind && a.kind !== "none",
        teacher: a.teacher === true,
        memberName: a.member?.full_name ?? null,
      };
    },
    async currentLive() {
      const { data, error } = await admin
        .from("lives")
        .select(COLS)
        .eq("status", "live")
        .maybeSingle();
      if (error) throw error;
      return data as LiveRow | null;
    },
    async getLive(id) {
      const { data, error } = await admin.from("lives").select(COLS).eq("id", id).maybeSingle();
      if (error) throw error;
      return data as LiveRow | null;
    },
    async insertLive(row) {
      const { data, error } = await admin.from("lives").insert(row).select(COLS).single();
      if (error?.code === "23505") throw new Error("conflict");
      if (error) throw error;
      return data as LiveRow;
    },
    async endLive(id) {
      const { error } = await admin
        .from("lives")
        .update({ status: "ended", ended_at: new Date().toISOString() })
        .eq("id", id)
        .eq("status", "live");
      if (error) throw error;
    },
    newId: () => crypto.randomUUID(),
    now: () => new Date(),
  };

  return handle(req, deps);
}
