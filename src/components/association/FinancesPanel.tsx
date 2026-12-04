import { useEffect, useState, type FormEvent } from "react";
import { KeyRound, LoaderCircle, Lock, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  forgetCode,
  formatFCFA,
  openFinances,
  rememberedCode,
  summarizeFinance,
  type FinanceEntry,
} from "@/lib/association";
import { formatReceptionDate } from "@/lib/receptions";
import { cn } from "@/lib/utils";

/** État des comptes, intérêts et dettes : visibles avec le code des membres. */
export function FinancesPanel() {
  const [entries, setEntries] = useState<FinanceEntry[] | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Code déjà saisi pendant cette visite : on rouvre directement.
  useEffect(() => {
    const saved = rememberedCode();
    if (saved) void unlock(saved, true);
  }, []);

  async function unlock(c: string, silent = false) {
    setBusy(true);
    if (!silent) setError("");
    try {
      setEntries(await openFinances(c));
      setCode("");
    } catch (err) {
      if (silent) forgetCode();
      else setError((err as Error).message);
    }
    setBusy(false);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void unlock(code);
  }

  if (!entries) {
    return (
      <div className="mx-auto max-w-md rounded-[1.75rem] bg-card p-7 text-center shadow-[0_30px_60px_-36px_var(--color-primary)] sm:p-9">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary text-primary-foreground">
          <Lock className="size-6" />
        </span>
        <h3 className="mt-4 text-2xl text-foreground">Réservé aux membres</h3>
        <p className="mt-2 text-foreground/75">
          L'état des comptes, les intérêts et les dettes sont visibles avec le code des membres.
        </p>
        <form onSubmit={submit} className="mt-6 space-y-3 text-left">
          <Label htmlFor="finance-code">Code des membres</Label>
          <Input
            id="finance-code"
            type="password"
            autoComplete="off"
            required
            minLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? (
              <LoaderCircle className="animate-spin motion-reduce:animate-none" />
            ) : (
              <KeyRound />
            )}
            Ouvrir les finances
          </Button>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Vous n'avez pas le code ? Demandez-le au bureau de l'association.
          </p>
        </form>
      </div>
    );
  }

  const s = summarizeFinance(entries);
  const tiles = [
    {
      label: "État des comptes",
      value: s.solde,
      hint: `${s.comptes.length} compte${s.comptes.length > 1 ? "s" : ""}`,
    },
    {
      label: "Intérêts perçus",
      value: s.totalInterets,
      hint: `${s.interets.length} versement${s.interets.length > 1 ? "s" : ""}`,
    },
    {
      label: "Dettes en cours",
      value: s.dettesEnCours,
      hint: `${s.dettesOuvertes} non remboursée${s.dettesOuvertes > 1 ? "s" : ""}`,
    },
  ];

  return (
    <div className="space-y-12">
      <div className="grid gap-4 sm:grid-cols-3">
        {tiles.map((t, i) => (
          <div
            key={t.label}
            className={cn(
              "rounded-[1.5rem] p-6",
              i === 0 ? "ticket" : "bg-card shadow-[0_24px_44px_-32px_var(--color-primary)]",
            )}
          >
            <p className={cn("text-sm font-medium", i === 0 ? "" : "text-muted-foreground")}>
              {t.label}
            </p>
            <p className="mt-2 font-display text-3xl font-extrabold tracking-tight tabular-nums">
              {formatFCFA(t.value)}
            </p>
            <p className={cn("mt-1 text-sm", i === 0 ? "opacity-80" : "text-muted-foreground")}>
              {t.hint}
            </p>
          </div>
        ))}
      </div>

      <div className="grid gap-12 lg:grid-cols-2">
        <EntryList title="Comptes" empty="Aucun compte renseigné." items={s.comptes} />
        <EntryList title="Intérêts" empty="Aucun intérêt enregistré." items={s.interets} />
        <div className="lg:col-span-2">
          <EntryList title="Dettes" empty="Aucune dette : bravo !" items={s.dettes} debts />
        </div>
      </div>

      <button
        type="button"
        onClick={() => {
          forgetCode();
          setEntries(null);
        }}
        className="inline-flex items-center gap-2 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
      >
        <LogOut className="size-4" /> Refermer les finances
      </button>
    </div>
  );
}

function EntryList({
  title,
  empty,
  items,
  debts = false,
}: {
  title: string;
  empty: string;
  items: FinanceEntry[];
  debts?: boolean;
}) {
  return (
    <section>
      <h3 className="text-2xl text-foreground">{title}</h3>
      {items.length === 0 ? (
        <p className="mt-4 text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-4 divide-y divide-foreground/10">
          {items.map((e) => (
            <li key={e.id} className="flex items-start justify-between gap-4 py-3.5">
              <div className="min-w-0">
                <p
                  className={cn(
                    "font-medium text-foreground",
                    debts && e.settled && "text-foreground/55 line-through",
                  )}
                >
                  {e.label}
                  {e.person ? (
                    <span className="font-normal text-foreground/70"> · {e.person}</span>
                  ) : null}
                </p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {formatReceptionDate(e.entry_date)}
                  {e.notes ? ` · ${e.notes}` : ""}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-display font-bold tabular-nums text-foreground">
                  {formatFCFA(e.amount)}
                </p>
                {debts && (
                  <span
                    className={cn(
                      "mt-1 inline-block rounded-full px-2.5 py-0.5 text-xs font-medium",
                      e.settled
                        ? "bg-secondary text-muted-foreground"
                        : "bg-accent text-accent-foreground",
                    )}
                  >
                    {e.settled ? "Remboursée" : "En cours"}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
