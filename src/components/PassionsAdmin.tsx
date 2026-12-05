import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  approvePassion,
  deletePassion,
  formatDuration,
  listPassions,
  type Passion,
} from "@/lib/passions";

/** Administration : valider ou refuser les vidéos « Art et passion ». */
export function PassionsAdmin() {
  const qc = useQueryClient();
  const pending = useQuery({
    queryKey: ["passions-pending"],
    queryFn: () => listPassions("pending"),
  });
  const approved = useQuery({ queryKey: ["passions"], queryFn: () => listPassions("approved") });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  async function act(id: string, fn: () => Promise<void>) {
    setBusy(id);
    setError("");
    try {
      await fn();
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["passions-pending"] }),
        qc.invalidateQueries({ queryKey: ["passions"] }),
      ]);
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy("");
  }

  const remove = (p: Passion) => {
    if (!window.confirm(`Supprimer définitivement « ${p.title} » ?`)) return;
    void act(p.id, () => deletePassion(p));
  };

  const row = (p: Passion, isPending: boolean) => (
    <li key={p.id} className="grid gap-3 rounded-md bg-secondary/60 p-3 sm:grid-cols-[8rem_1fr]">
      {p.url ? (
        <video
          src={p.url}
          controls
          playsInline
          preload="metadata"
          className="aspect-[9/14] w-32 rounded-md bg-night object-cover"
        />
      ) : (
        <span className="text-sm text-muted-foreground">Vidéo introuvable</span>
      )}
      <div className="space-y-1 text-sm">
        <p className="font-medium text-foreground">{p.title}</p>
        <p className="text-muted-foreground">
          {p.author_name} · {formatDuration(p.duration_s)} ·{" "}
          {new Date(p.created_at).toLocaleDateString("fr-FR")}
          {!isPending && ` · ${p.likes_count} ❤`}
        </p>
        {p.description && <p className="text-foreground/80">{p.description}</p>}
        <div className="flex flex-wrap gap-2 pt-2">
          {isPending && (
            <Button
              size="sm"
              onClick={() => void act(p.id, () => approvePassion(p.id))}
              disabled={busy === p.id}
            >
              <Check /> Valider
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            className="text-destructive"
            onClick={() => remove(p)}
            disabled={busy === p.id}
          >
            <Trash2 /> {isPending ? "Refuser" : "Supprimer"}
          </Button>
        </div>
      </div>
    </li>
  );

  return (
    <section className="space-y-4 rounded-md border border-border bg-card p-6">
      <h2 className="text-2xl">Art et passion</h2>
      <p className="text-sm text-foreground/80">
        Les vidéos envoyées par la famille n'apparaissent qu'après votre validation.
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <h3 className="text-lg">À valider ({pending.data?.length ?? 0})</h3>
      {pending.isError && (
        <p role="alert" className="text-sm text-destructive">
          Liste indisponible : le script SQL 0011 a-t-il été exécuté ?
        </p>
      )}
      {pending.data && !pending.data.length && (
        <p className="text-sm text-muted-foreground">Aucune vidéo en attente.</p>
      )}
      <ul className="space-y-3">{pending.data?.map((p) => row(p, true))}</ul>
      {approved.data && approved.data.length > 0 && (
        <details>
          <summary className="cursor-pointer text-lg">
            Vidéos publiées ({approved.data.length})
          </summary>
          <ul className="mt-3 space-y-3">{approved.data.map((p) => row(p, false))}</ul>
        </details>
      )}
    </section>
  );
}
