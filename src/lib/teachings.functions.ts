import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const MAX_BYTES = 12 * 1024 * 1024;
const WHISPER = "@cf/openai/whisper-large-v3-turbo";
const WRITER = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

const SYSTEM = `Tu aides à mettre en forme un enseignement biblique prononcé à l'oral pendant un camp biblique (enfants, jeunes et familles).
À partir de la transcription brute, rédige le texte en français clair :
- corrige la ponctuation et les erreurs évidentes de transcription ;
- supprime les hésitations, les répétitions inutiles et les mots de remplissage ;
- découpe en paragraphes courts séparés par une ligne vide ;
- garde fidèlement le sens, le ton et les mots de l'orateur ;
- n'ajoute AUCUNE idée, explication, doctrine ni verset qui ne soit pas dans la transcription ;
- écris les références bibliques sous la forme « Jean 3:16 ».
Réponds uniquement avec le texte rédigé, sans titre, sans commentaire.`;

/** Transcrit l'audio d'un enseignement puis en tire une version rédigée (brouillon). Réservé aux encadreurs. */
export const transcribeTeaching = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const sb = context.supabase as unknown as SupabaseClient;
    const { data: ok } = await sb.rpc("is_teacher");
    if (ok !== true) throw new Error("Réservé aux encadreurs.");

    const { data: row, error } = await sb.from("teachings").select("audio_path, title, verse_ref").eq("id", data.id).maybeSingle();
    if (error || !row) throw new Error("Enseignement introuvable.");
    const t = row as { audio_path: string | null; title: string; verse_ref: string };
    if (!t.audio_path) throw new Error("Ajoutez d'abord un enregistrement audio.");

    const audioRes = await fetch(`${process.env["SUPABASE_URL"]}/storage/v1/object/public/teaching-audio/${encodeURIComponent(t.audio_path)}`);
    if (!audioRes.ok) throw new Error("L'audio est introuvable.");
    const bytes = await audioRes.arrayBuffer();
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_BYTES) throw new Error("L'audio est vide ou trop lourd (12 Mo maximum).");

    let env: { AI: { run(model: string, input: Record<string, unknown>): Promise<Record<string, unknown>> } };
    try {
      const spec = "cloudflare:workers";
      env = (await import(/* @vite-ignore */ spec)).env;
    } catch {
      throw new Error("La transcription fonctionne uniquement sur le site publié.");
    }
    if (!env?.AI) throw new Error("La transcription n'est pas configurée sur ce site.");

    const audio = Buffer.from(bytes).toString("base64");
    const stt = await env.AI.run(WHISPER, {
      audio, language: "fr", task: "transcribe",
      initial_prompt: `Enseignement biblique du camp Balal ba Bilong, Mahol Ma Ndap, Mbalmayo. ${t.verse_ref}`.trim(),
    });
    const transcript = String(stt["text"] ?? "").trim();
    if (!transcript) throw new Error("Aucune parole n'a été reconnue. Vérifiez l'enregistrement.");

    let body = transcript;
    try {
      const out = await env.AI.run(WRITER, {
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: `Titre : ${t.title}\nVerset : ${t.verse_ref}\n\nTranscription :\n${transcript}` },
        ],
        max_tokens: 4096, temperature: 0.2,
      });
      const text = String(out["response"] ?? "").trim();
      if (text) body = text;
    } catch (e) {
      console.error("Rédaction automatique impossible", e);
    }

    const { error: upErr } = await sb.from("teachings").update({ transcript, body }).eq("id", data.id);
    if (upErr) throw new Error("Le texte n'a pas pu être enregistré.");
    return { transcript, body };
  });
