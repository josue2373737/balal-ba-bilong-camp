import { useState, type FormEvent } from "react";
import { LoaderCircle, Save, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AudioRecorder } from "@/components/AudioRecorder";
import { transcribeTeaching } from "@/lib/teachings.functions";
import { CONTEXT_LABEL, DAY_NUMBERS, audioUrl, deleteTeaching, saveTeaching, setStatus, uploadTeachingAudio, type Teaching, type TeachingContext } from "@/lib/teachings";

function savedName(): string { try { return localStorage.getItem("bbc-teacher-name") ?? ""; } catch { return ""; } }

export function TeachingEditor({ teaching, onDone }: { teaching: Teaching | null; onDone: () => void }) {
  const [id, setId] = useState<string | null>(teaching?.id ?? null);
  const [status, setSt] = useState<"draft" | "published">(teaching?.status ?? "draft");
  const [year, setYear] = useState(teaching?.edition_year ?? new Date().getFullYear());
  const [day, setDay] = useState(teaching?.day_number ?? 1);
  const [context, setContext] = useState<TeachingContext>(teaching?.context ?? "camp");
  const [title, setTitle] = useState(teaching?.title ?? "");
  const [verseRef, setVerseRef] = useState(teaching?.verse_ref ?? "");
  const [verseText, setVerseText] = useState(teaching?.verse_text ?? "");
  const [author, setAuthor] = useState(teaching?.author_name ?? savedName());
  const [body, setBody] = useState(teaching?.body ?? "");
  const [transcript, setTranscript] = useState(teaching?.transcript ?? "");
  const [audioPath, setAudioPath] = useState<string | null>(teaching?.audio_path ?? null);
  const [audio, setAudio] = useState<Blob | null>(null);
  const [busy, setBusy] = useState<"" | "save" | "ai" | "status">("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const fields = () => ({ context, edition_year: year, day_number: context === "camp" ? day : 1, title, verse_ref: verseRef, verse_text: verseText, author_name: author, body, transcript });

  /** Envoie l'audio si besoin puis enregistre les champs. Renvoie l'id. */
  async function persist(): Promise<string> {
    let path = audioPath;
    if (audio) { path = await uploadTeachingAudio(audio); setAudioPath(path); setAudio(null); }
    const newId = await saveTeaching(fields(), { id, audioPath: path });
    setId(newId);
    try { localStorage.setItem("bbc-teacher-name", author); } catch { /* ignoré */ }
    return newId;
  }

  async function save(e?: FormEvent) {
    e?.preventDefault(); setBusy("save"); setError(""); setInfo("");
    try { await persist(); setInfo("Brouillon enregistré."); } catch (err) { setError((err as Error).message); }
    setBusy("");
  }

  async function transcribe() {
    if (body.trim() && !window.confirm("Le texte actuel sera remplacé par la transcription automatique. Continuer ?")) return;
    setBusy("ai"); setError(""); setInfo("");
    try {
      const sid = await persist();
      const res = await transcribeTeaching({ data: { id: sid } });
      setBody(res.body); setTranscript(res.transcript);
      setInfo("Transcription terminée. Relisez et corrigez le texte avant de publier.");
    } catch (err) { setError((err as Error).message || "La transcription a échoué."); }
    setBusy("");
  }

  async function togglePublish() {
    setBusy("status"); setError(""); setInfo("");
    try {
      const sid = await persist();
      const next = status === "published" ? "draft" : "published";
      await setStatus(sid, next); setSt(next);
      setInfo(next === "published" ? "Enseignement publié : tout le monde peut le lire." : "Enseignement retiré de la publication.");
      if (next === "published") onDone();
    } catch (err) { setError((err as Error).message); }
    setBusy("");
  }

  async function remove() {
    if (!id || !window.confirm("Supprimer définitivement cet enseignement et ses commentaires ?")) return;
    setBusy("status"); setError("");
    try { await deleteTeaching(id); onDone(); } catch (err) { setError((err as Error).message); setBusy(""); }
  }

  const hasAudio = !!audio || !!audioPath;
  const working = busy !== "";

  return (
    <form onSubmit={save} className="space-y-6 rounded-md border border-border bg-card p-6 shadow-soft">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl">{teaching ? "Modifier l’enseignement" : "Nouvel enseignement"}</h2>
        <span className={`rounded-full px-3 py-1 text-xs font-medium ${status === "published" ? "bg-accent text-accent-foreground" : "bg-secondary text-foreground"}`}>{status === "published" ? "Publié" : "Brouillon"}</span>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Type d’enseignement</legend>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(CONTEXT_LABEL) as TeachingContext[]).map((c) => (
            <label key={c} className={`cursor-pointer rounded-full border px-4 py-2 text-sm ${context === c ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>
              <input type="radio" name="t-context" value={c} checked={context === c} onChange={() => setContext(c)} className="sr-only" />
              {CONTEXT_LABEL[c]}
            </label>
          ))}
        </div>
      </fieldset>

      <div className={`grid gap-4 ${context === "camp" ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        <div className="space-y-2"><Label htmlFor="t-year">{context === "camp" ? "Édition (année)" : "Année"}</Label><Input id="t-year" type="number" min={2000} max={2200} value={year} onChange={(e) => setYear(Number(e.target.value))} /></div>
        {context === "camp" && <div className="space-y-2">
          <Label htmlFor="t-day">Jour du camp</Label>
          <select id="t-day" value={day} onChange={(e) => setDay(Number(e.target.value))} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
            {DAY_NUMBERS.map((d) => <option key={d} value={d}>Jour {d}</option>)}
          </select>
        </div>}
        <div className="space-y-2"><Label htmlFor="t-author">Encadreur</Label><Input id="t-author" value={author} maxLength={120} onChange={(e) => setAuthor(e.target.value)} placeholder="Votre nom" /></div>
      </div>
      <div className="space-y-2"><Label htmlFor="t-title">Titre</Label><Input id="t-title" required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex. : Venez à l’écart" /></div>
      <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
        <div className="space-y-2"><Label htmlFor="t-ref">Verset (référence)</Label><Input id="t-ref" maxLength={200} value={verseRef} onChange={(e) => setVerseRef(e.target.value)} placeholder="Marc 6:31" /></div>
        <div className="space-y-2"><Label htmlFor="t-verse">Texte du verset (facultatif)</Label><Textarea id="t-verse" maxLength={3000} value={verseText} onChange={(e) => setVerseText(e.target.value)} rows={2} /></div>
      </div>

      <div className="space-y-3 rounded-md bg-secondary/50 p-4">
        <h3 className="text-lg">Votre explication à la voix</h3>
        <AudioRecorder value={audio} existingUrl={audioUrl(audioPath)} onChange={setAudio} />
        <Button type="button" onClick={transcribe} disabled={working || !hasAudio || !title.trim()}>
          {busy === "ai" ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Sparkles />} Transcrire et rédiger le texte
        </Button>
        {busy === "ai" && <p role="status" className="text-sm text-muted-foreground">Transcription en cours… cela peut prendre une à deux minutes. Ne fermez pas la page.</p>}
      </div>

      <div className="space-y-2">
        <Label htmlFor="t-body">Texte de la méditation (version rédigée)</Label>
        <Textarea id="t-body" value={body} maxLength={30000} onChange={(e) => setBody(e.target.value)} rows={14} placeholder="Écrivez ici, ou laissez la transcription automatique le remplir, puis corrigez." />
      </div>
      {transcript && (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground">Voir la transcription brute</summary>
          <p className="mt-2 whitespace-pre-line rounded-md bg-secondary/50 p-3 text-foreground/80">{transcript}</p>
        </details>
      )}

      {info && <p role="status" className="text-sm text-foreground">{info}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="outline" disabled={working || !title.trim()}>{busy === "save" ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Save />} Enregistrer le brouillon</Button>
        <Button type="button" onClick={togglePublish} disabled={working || !title.trim() || (status !== "published" && !body.trim())}>{status === "published" ? "Retirer de la publication" : "Publier"}</Button>
        <Button type="button" variant="ghost" onClick={onDone} disabled={working}>Fermer</Button>
        {id && <Button type="button" variant="ghost" onClick={remove} disabled={working} className="ml-auto text-destructive"><Trash2 /> Supprimer</Button>}
      </div>
    </form>
  );
}
