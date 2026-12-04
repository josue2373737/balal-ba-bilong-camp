import { useQuery } from "@tanstack/react-query";
import {
  formatFCFA,
  listFinanceEntries,
  summarizeFinance,
  type FinanceEntry,
} from "@/lib/association";
import { formatReceptionDate } from "@/lib/receptions";
import { cn } from "@/lib/utils";

/** État des comptes, intérêts et dettes : visibles par les membres connectés. */
export function FinancesPanel() {
  const q = useQuery({ queryKey: ["finances"], queryFn: listFinanceEntries });

  if (q.isPending) {
    return (
      <div className="grid gap-4 sm:grid-cols-3" aria-busy="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-32 animate-pulse rounded-[1.5rem] bg-secondary" />
        ))}
      </div>
    );
  }
  if (q.isError) {
    return (
      <p role="alert" className="text-destructive">
        Les finances n'ont pas pu être chargées. Réessayez dans un instant.
      </p>
    );
  }
  const entries = q.data;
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
