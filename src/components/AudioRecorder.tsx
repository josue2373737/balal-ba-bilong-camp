import { useEffect, useRef, useState } from "react";
import { Mic, Square, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MAX_RECORD_SECONDS, validateTeachingAudio } from "@/lib/teachings";

/** Enregistre la voix (léger : 32 kb/s) ou importe un fichier audio. */
export function AudioRecorder({ value, existingUrl, onChange }: { value: Blob | null; existingUrl?: string | null; onChange: (b: Blob | null) => void }) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (!value) { setPreview(null); return; }
    const url = URL.createObjectURL(value);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [value]);
  useEffect(() => () => { if (timer.current) window.clearInterval(timer.current); rec.current?.stream.getTracks().forEach((t) => t.stop()); }, []);

  async function start() {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ["audio/webm", "audio/mp4", "audio/ogg"].find((t) => MediaRecorder.isTypeSupported(t));
      const r = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32000 });
      chunks.current = [];
      r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timer.current) window.clearInterval(timer.current);
        setRecording(false);
        const blob = new Blob(chunks.current, { type: r.mimeType || type || "audio/webm" });
        try { validateTeachingAudio(blob); onChange(blob); } catch (e) { setError((e as Error).message); }
      };
      rec.current = r; r.start(1000);
      setRecording(true); setSeconds(0);
      timer.current = window.setInterval(() => setSeconds((s) => { if (s + 1 >= MAX_RECORD_SECONDS) r.stop(); return s + 1; }), 1000);
    } catch { setError("Le micro n’est pas accessible. Autorisez-le dans le navigateur."); }
  }
  function pick(file: File | undefined) {
    if (!file) return;
    try { validateTeachingAudio(file); setError(""); onChange(file); } catch (e) { setError((e as Error).message); }
  }
  const mm = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {!recording ? (
          <Button type="button" variant="outline" onClick={start}><Mic /> {value || existingUrl ? "Réenregistrer" : "Enregistrer la voix"}</Button>
        ) : (
          <Button type="button" variant="destructive" onClick={() => rec.current?.stop()}><Square /> Arrêter ({mm})</Button>
        )}
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-input px-3 py-2 text-sm hover:bg-secondary">
          <Upload className="size-4" /> Importer un fichier
          <input type="file" accept="audio/*" className="sr-only" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {value && <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}><Trash2 /> Retirer</Button>}
      </div>
      {recording && <p role="status" className="text-sm text-muted-foreground">Enregistrement en cours… parlez normalement (10 minutes maximum).</p>}
      {preview ? <audio controls src={preview} className="w-full" aria-label="Aperçu de l’enregistrement" /> : existingUrl ? <audio controls src={existingUrl} className="w-full" aria-label="Enregistrement actuel" /> : null}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
