import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, KeyRound, LoaderCircle, Pencil, Plus, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  addFinanceEntry,
  adminFinanceEntries,
  deleteFinanceEntry,
  deleteProject,
  FINANCE_KIND,
  financeCodeIsSet,
  formatFCFA,
  listProjects,
  PROJECT_STATUS,
  saveProject,
  setDebtSettled,
  setFinanceCode,
  summarizeFinance,
  type FinanceKind,
  type Project,
  type ProjectStatus,
} from "@/lib/association";
import { formatReceptionDate, todayIso } from "@/lib/receptions";

const selectCls = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";
const errMsg = (err: unknown) =>
  (err as { issues?: { message: string }[] }).issues?.[0]?.message ?? (err as Error).message;

// --- Projets ----------------------------------------------------------------
const emptyProject = {
  title: "",
  description: "",
  status: "en_cours" as ProjectStatus,
  progress: "0",
  budget: "",
};

export function ProjectsAdmin() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["association-projects"], queryFn: listProjects });
  const [form, setForm] = useState(emptyProject);
  const [editId, setEditId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k: keyof typeof emptyProject) => (e: { target: { value: string } }) =>
    setForm({ ...form, [k]: e.target.value });

  function edit(p: Project) {
    setEditId(p.id);
    setForm({
      title: p.title,
      description: p.description,
      status: p.status,
      progress: String(p.progress),
      budget: p.budget == null ? "" : String(p.budget),
    });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await saveProject(
        {
          title: form.title,
          description: form.description,
          status: form.status,
          progress: Math.round(Number(form.progress) || 0),
          budget: form.budget.trim() ? Math.round(Number(form.budget)) : null,
        },
        editId ?? undefined,
      );
      setForm(emptyProject);
      setEditId(null);
      await qc.invalidateQueries({ queryKey: ["association-projects"] });
    } catch (err) {
      setError(errMsg(err));
    }
    setBusy(false);
  }

  async function remove(p: Project) {
    if (!window.confirm(`Supprimer le projet « ${p.title} » ?`)) return;
    try {
      await deleteProject(p.id);
      await qc.invalidateQueries({ queryKey: ["association-projects"] });
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <section className="space-y-4 rounded-md border border-border bg-card p-6">
      <h2 className="text-2xl">Projets de l'association</h2>
      <p className="text-sm text-foreground/80">
        Visibles par tous dans l'onglet « Projets » de la page Association.
      </p>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5 sm:col-span-3">
          <Label htmlFor="p-title">Nom du projet</Label>
          <Input id="p-title" required maxLength={160} value={form.title} onChange={set("title")} />
        </div>
        <div className="space-y-1.5 sm:col-span-3">
          <Label htmlFor="p-desc">Description</Label>
          <Textarea
            id="p-desc"
            rows={3}
            maxLength={3000}
            value={form.description}
            onChange={set("description")}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="p-status">Statut</Label>
          <select id="p-status" className={selectCls} value={form.status} onChange={set("status")}>
            {(Object.keys(PROJECT_STATUS) as ProjectStatus[]).map((s) => (
              <option key={s} value={s}>
                {PROJECT_STATUS[s]}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="p-progress">Avancement (%)</Label>
          <Input
            id="p-progress"
            type="number"
            min={0}
            max={100}
            value={form.progress}
            onChange={set("progress")}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="p-budget">Budget en FCFA (facultatif)</Label>
          <Input
            id="p-budget"
            type="number"
            min={0}
            step={1}
            value={form.budget}
            onChange={set("budget")}
          />
        </div>
        <div className="flex flex-wrap gap-2 sm:col-span-3">
          <Button type="submit" disabled={busy}>
            {busy ? (
              <LoaderCircle className="animate-spin motion-reduce:animate-none" />
            ) : editId ? (
              <Check />
            ) : (
              <Plus />
            )}
            {editId ? "Enregistrer les modifications" : "Ajouter le projet"}
          </Button>
          {editId && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setEditId(null);
                setForm(emptyProject);
              }}
            >
              Annuler
            </Button>
          )}
        </div>
      </form>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <ul className="space-y-2 text-sm">
        {q.data?.map((p) => (
          <li
            key={p.id}
            className="flex items-center justify-between gap-3 rounded-md bg-secondary/60 px-3 py-2"
          >
            <span>
              <strong>{p.title}</strong> — {PROJECT_STATUS[p.status]}
              {p.status !== "idee" ? ` · ${p.progress} %` : ""}
            </span>
            <span className="flex shrink-0">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => edit(p)}
                aria-label={`Modifier ${p.title}`}
              >
                <Pencil />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => remove(p)}
                aria-label={`Supprimer ${p.title}`}
              >
                <Trash2 />
              </Button>
            </span>
          </li>
        ))}
        {q.data && !q.data.length && (
          <li className="text-muted-foreground">Aucun projet pour l'instant.</li>
        )}
      </ul>
    </section>
  );
}

// --- Finances ---------------------------------------------------------------
const emptyEntry = () => ({
  kind: "compte" as FinanceKind,
  label: "",
  person: "",
  amount: "",
  entry_date: todayIso(),
  notes: "",
});

export function FinanceAdmin() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["finance-admin"], queryFn: adminFinanceEntries });
  const codeSet = useQuery({ queryKey: ["finance-code-set"], queryFn: financeCodeIsSet });
  const [form, setForm] = useState(emptyEntry);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const set = (k: keyof ReturnType<typeof emptyEntry>) => (e: { target: { value: string } }) =>
    setForm({ ...form, [k]: e.target.value });
  const refresh = () => qc.invalidateQueries({ queryKey: ["finance-admin"] });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setInfo("");
    try {
      await addFinanceEntry({
        ...form,
        amount: form.amount.trim() === "" ? Number.NaN : Number(form.amount),
      });
      setForm({ ...emptyEntry(), kind: form.kind });
      await refresh();
    } catch (err) {
      setError(errMsg(err));
    }
    setBusy(false);
  }

  async function saveCode(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setInfo("");
    try {
      await setFinanceCode(code);
      setCode("");
      setInfo("Code des membres enregistré. Partagez-le uniquement avec les membres.");
      await qc.invalidateQueries({ queryKey: ["finance-code-set"] });
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  }

  async function act(fn: () => Promise<void>) {
    setError("");
    try {
      await fn();
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const s = summarizeFinance(q.data ?? []);

  return (
    <section className="space-y-5 rounded-md border border-border bg-card p-6">
      <h2 className="text-2xl">Finances de l'association</h2>
      <p className="text-sm text-foreground/80">
        Visibles dans l'onglet « Finances » uniquement avec le code des membres. Solde :{" "}
        <strong>{formatFCFA(s.solde)}</strong> · Intérêts :{" "}
        <strong>{formatFCFA(s.totalInterets)}</strong> · Dettes en cours :{" "}
        <strong>{formatFCFA(s.dettesEnCours)}</strong>
      </p>

      <form onSubmit={saveCode} className="space-y-2 rounded-md bg-secondary/50 p-4">
        <Label htmlFor="f-code">
          {codeSet.data ? "Changer le code des membres" : "Définir le code des membres"}
        </Label>
        <p className="text-xs text-muted-foreground">
          {codeSet.data
            ? "Un code est déjà défini. En choisir un nouveau remplace l'ancien."
            : "Aucun code pour l'instant : les membres ne peuvent pas encore ouvrir les finances."}
        </p>
        <div className="flex flex-wrap gap-2">
          <Input
            id="f-code"
            type="text"
            autoComplete="off"
            minLength={6}
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="6 caractères minimum"
            className="max-w-xs"
          />
          <Button type="submit" variant="outline" disabled={busy}>
            <KeyRound /> Enregistrer le code
          </Button>
        </div>
      </form>

      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="f-kind">Type</Label>
          <select id="f-kind" className={selectCls} value={form.kind} onChange={set("kind")}>
            {(Object.keys(FINANCE_KIND) as FinanceKind[]).map((k) => (
              <option key={k} value={k}>
                {FINANCE_KIND[k]}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="f-amount">Montant (FCFA)</Label>
          <Input
            id="f-amount"
            type="number"
            min={0}
            step={1}
            required
            value={form.amount}
            onChange={set("amount")}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="f-label">Libellé</Label>
          <Input
            id="f-label"
            required
            maxLength={160}
            value={form.label}
            onChange={set("label")}
            placeholder={
              form.kind === "compte"
                ? "Ex. : Caisse, compte épargne"
                : form.kind === "interet"
                  ? "Ex. : Intérêts sur prêt"
                  : "Ex. : Prêt de mars"
            }
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="f-person">
            {form.kind === "dette" ? "Qui doit" : "Personne (facultatif)"}
          </Label>
          <Input
            id="f-person"
            maxLength={120}
            required={form.kind === "dette"}
            value={form.person}
            onChange={set("person")}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="f-date">Date</Label>
          <Input
            id="f-date"
            type="date"
            required
            value={form.entry_date}
            onChange={set("entry_date")}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="f-notes">Note (facultatif)</Label>
          <Input id="f-notes" maxLength={1000} value={form.notes} onChange={set("notes")} />
        </div>
        <div className="sm:col-span-2">
          <Button type="submit" disabled={busy}>
            {busy ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Plus />}{" "}
            Ajouter
          </Button>
        </div>
      </form>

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
      {q.isError && (
        <p role="alert" className="text-sm text-destructive">
          Les finances n'ont pas pu être chargées. Le script SQL 0008 a-t-il été exécuté ?
        </p>
      )}

      <ul className="space-y-2 text-sm">
        {q.data?.map((e) => (
          <li
            key={e.id}
            className="flex items-center justify-between gap-3 rounded-md bg-secondary/60 px-3 py-2"
          >
            <span
              className={e.kind === "dette" && e.settled ? "text-foreground/55 line-through" : ""}
            >
              <span className="text-muted-foreground">{FINANCE_KIND[e.kind]} · </span>
              <strong>{e.label}</strong>
              {e.person ? ` (${e.person})` : ""} — {formatFCFA(e.amount)} ·{" "}
              {formatReceptionDate(e.entry_date)}
            </span>
            <span className="flex shrink-0">
              {e.kind === "dette" && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => act(() => setDebtSettled(e.id, !e.settled))}
                  aria-label={e.settled ? "Marquer non remboursée" : "Marquer remboursée"}
                  title={e.settled ? "Marquer non remboursée" : "Marquer remboursée"}
                >
                  {e.settled ? <Undo2 /> : <Check />}
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Supprimer ${e.label}`}
                onClick={() =>
                  window.confirm(`Supprimer « ${e.label} » ?`) &&
                  act(() => deleteFinanceEntry(e.id))
                }
              >
                <Trash2 />
              </Button>
            </span>
          </li>
        ))}
        {q.data && !q.data.length && (
          <li className="text-muted-foreground">Aucune ligne pour l'instant.</li>
        )}
      </ul>
    </section>
  );
}
