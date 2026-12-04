import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Images, LoaderCircle, Plus, Trash2 } from "lucide-react";
import { ReceptionMemoriesEditor } from "@/components/association/ReceptionMemoriesEditor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  addReception,
  deleteReception,
  formatReceptionDate,
  formatTime,
  listReceptions,
  splitReceptions,
} from "@/lib/receptions";

const empty = { host_name: "", reception_date: "", start_time: "", place: "", notes: "" };

/** Gestion du calendrier des réceptions de l'association (administrateur). */
export function ReceptionsAdmin() {
  const queryClient = useQueryClient();
  const q = useQuery({ queryKey: ["receptions"], queryFn: listReceptions });
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const set = (k: keyof typeof empty) => (e: { target: { value: string } }) =>
    setForm({ ...form, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await addReception({ ...form, start_time: form.start_time || null });
      setForm(empty);
      await queryClient.invalidateQueries({ queryKey: ["receptions"] });
    } catch (err) {
      const issues = (err as { issues?: { message: string }[] }).issues;
      setError(issues?.[0]?.message ?? (err as Error).message);
    }
    setBusy(false);
  }

  async function remove(id: string) {
    if (!window.confirm("Supprimer cette réception du calendrier ?")) return;
    setError("");
    try {
      await deleteReception(id);
      await queryClient.invalidateQueries({ queryKey: ["receptions"] });
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const { upcoming, past } = splitReceptions(q.data ?? []);

  return (
    <section className="space-y-4 rounded-md border border-border bg-card p-6">
      <h2 className="text-2xl">Réceptions de l'association</h2>
      <p className="text-sm text-foreground/80">
        Les réceptions ajoutées ici apparaissent sur la page Association et sur l'accueil. Après une
        rencontre, ouvrez « Bilan et souvenirs » pour publier le compte rendu, les photos et les
        vidéos courtes.
      </p>

      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="r-host">Qui reçoit</Label>
          <Input
            id="r-host"
            required
            maxLength={120}
            value={form.host_name}
            onChange={set("host_name")}
            placeholder="Ex. : la famille Mballa"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="r-date">Date</Label>
          <Input
            id="r-date"
            type="date"
            required
            value={form.reception_date}
            onChange={set("reception_date")}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="r-time">Heure (facultatif)</Label>
          <Input id="r-time" type="time" value={form.start_time} onChange={set("start_time")} />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="r-place">Lieu</Label>
          <Input
            id="r-place"
            maxLength={200}
            value={form.place}
            onChange={set("place")}
            placeholder="Quartier, ville, repère"
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="r-notes">Note (facultatif)</Label>
          <Textarea
            id="r-notes"
            maxLength={2000}
            rows={2}
            value={form.notes}
            onChange={set("notes")}
            placeholder="Programme, ce qu'il faut apporter…"
          />
        </div>
        <div className="sm:col-span-2">
          <Button type="submit" disabled={busy}>
            {busy ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Plus />}{" "}
            Ajouter au calendrier
          </Button>
        </div>
      </form>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {[
        { title: "À venir", items: upcoming },
        { title: "Passées", items: past },
      ].map(
        ({ title, items }) =>
          items.length > 0 && (
            <div key={title}>
              <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                {title}
              </h3>
              <ul className="mt-2 space-y-2 text-sm">
                {items.map((r) => (
                  <li key={r.id} className="space-y-2">
                    <div className="flex items-center justify-between gap-3 rounded-md bg-secondary/60 px-3 py-2">
                      <span>
                        <strong>{r.host_name}</strong> — {formatReceptionDate(r.reception_date)}
                        {r.start_time ? `, ${formatTime(r.start_time)}` : ""}
                        {r.place ? ` · ${r.place}` : ""}
                      </span>
                      <span className="flex shrink-0">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setOpenId(openId === r.id ? null : r.id)}
                          aria-expanded={openId === r.id}
                        >
                          <Images /> Bilan et souvenirs
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => remove(r.id)}
                          aria-label={`Supprimer la réception chez ${r.host_name}`}
                        >
                          <Trash2 />
                        </Button>
                      </span>
                    </div>
                    {openId === r.id && <ReceptionMemoriesEditor r={r} />}
                  </li>
                ))}
              </ul>
            </div>
          ),
      )}
      {q.data && !q.data.length && (
        <p className="text-sm text-muted-foreground">Aucune réception pour l'instant.</p>
      )}
    </section>
  );
}
