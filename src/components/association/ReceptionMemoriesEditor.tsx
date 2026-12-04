import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, LoaderCircle, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  deleteReceptionMedia,
  listReceptionMedia,
  saveReceptionSummary,
  uploadReceptionMedia,
  validateReceptionMedia,
  type Reception,
} from "@/lib/receptions";

/** Admin : bilan d'une rencontre et ses photos / vidéos courtes. */
export function ReceptionMemoriesEditor({ r }: { r: Reception }) {
  const qc = useQueryClient();
  const media = useQuery({ queryKey: ["reception-media"], queryFn: listReceptionMedia });
  const items = media.data?.get(r.id) ?? [];
  const [summary, setSummary] = useState(r.summary);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  async function saveSummary() {
    setBusy(true);
    setError("");
    setInfo("");
    try {
      await saveReceptionSummary(r.id, summary);
      await qc.invalidateQueries({ queryKey: ["receptions"] });
      setInfo("Bilan enregistré.");
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  }

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    const list = [...files];
    setError("");
    setInfo("");
    // Vérifie tout avant d'envoyer quoi que ce soit.
    for (const f of list) {
      try {
        validateReceptionMedia(f);
      } catch (err) {
        setError(`${f.name} : ${(err as Error).message}`);
        return;
      }
    }
    setBusy(true);
    let failed = 0;
    for (let i = 0; i < list.length; i++) {
      setProgress(`Envoi ${i + 1}/${list.length}…`);
      try {
        await uploadReceptionMedia(r.id, list[i]!);
      } catch (err) {
        failed++;
        setError((err as Error).message);
      }
    }
    setProgress("");
    await qc.invalidateQueries({ queryKey: ["reception-media"] });
    if (!failed)
      setInfo(
        `${list.length} souvenir${list.length > 1 ? "s" : ""} ajouté${list.length > 1 ? "s" : ""}.`,
      );
    setBusy(false);
  }

  async function remove(id: string) {
    if (!window.confirm("Retirer ce souvenir ?")) return;
    setError("");
    try {
      await deleteReceptionMedia(id);
      await qc.invalidateQueries({ queryKey: ["reception-media"] });
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="space-y-4 rounded-md border border-border bg-background p-4">
      <div className="space-y-1.5">
        <Label htmlFor={`bilan-${r.id}`}>Bilan de la rencontre</Label>
        <Textarea
          id={`bilan-${r.id}`}
          rows={5}
          maxLength={8000}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="Ce qui s'est dit, les décisions prises, les nouvelles des familles…"
        />
        <Button type="button" size="sm" variant="outline" onClick={saveSummary} disabled={busy}>
          <Save /> Enregistrer le bilan
        </Button>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">Photos et vidéos courtes</p>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-input px-3 py-2 text-sm hover:bg-secondary">
          {busy && progress ? (
            <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" />
          ) : (
            <ImagePlus className="size-4" />
          )}
          {progress || "Ajouter des photos ou vidéos"}
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              void upload(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
        <p className="text-xs text-muted-foreground">
          Photos : 10 Mo maximum. Vidéos : 50 Mo maximum (environ une minute).
        </p>
        {items.length > 0 && (
          <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {items.map((m) => (
              <li
                key={m.id}
                className="group relative aspect-square overflow-hidden rounded-md bg-secondary"
              >
                {m.kind === "photo" ? (
                  <img src={m.url} alt="" className="size-full object-cover" />
                ) : (
                  <video
                    src={`${m.url}#t=0.5`}
                    preload="metadata"
                    muted
                    className="size-full object-cover"
                  />
                )}
                <button
                  type="button"
                  onClick={() => remove(m.id)}
                  aria-label="Retirer ce souvenir"
                  className="absolute right-1 top-1 rounded-full bg-background/90 p-1.5 text-destructive shadow"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {info && (
        <p role="status" className="text-sm text-foreground">
          {info}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
