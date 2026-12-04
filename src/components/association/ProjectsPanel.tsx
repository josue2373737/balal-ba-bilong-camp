import { useQuery } from "@tanstack/react-query";
import { formatFCFA, listProjects, PROJECT_STATUS } from "@/lib/association";
import { cn } from "@/lib/utils";

/** Les projets de l'association, en cours d'abord. */
export function ProjectsPanel() {
  const q = useQuery({ queryKey: ["association-projects"], queryFn: listProjects });

  if (q.isPending)
    return (
      <div className="grid gap-5 md:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="h-48 animate-pulse rounded-[1.5rem] bg-secondary" />
        ))}
      </div>
    );
  if (q.isError)
    return (
      <p role="alert" className="text-destructive">
        Les projets n'ont pas pu être chargés. Réessayez dans un instant.
      </p>
    );
  if (!q.data.length)
    return (
      <p className="rounded-[1.25rem] border border-dashed border-foreground/20 p-8 text-muted-foreground">
        Les projets de l'association seront présentés ici très bientôt.
      </p>
    );

  return (
    <ul className="grid gap-5 md:grid-cols-2">
      {q.data.map((p) => {
        const done = p.status === "realise";
        return (
          <li
            key={p.id}
            className={cn(
              "reveal flex flex-col rounded-[1.5rem] p-6 sm:p-7",
              done ? "bg-secondary/70" : "bg-card shadow-[0_26px_50px_-34px_var(--color-primary)]",
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-display text-2xl font-bold leading-tight text-foreground">
                {p.title}
              </h3>
              <span
                className={cn(
                  "shrink-0 rounded-full px-3 py-1 text-xs font-semibold",
                  p.status === "en_cours" && "bg-accent text-accent-foreground",
                  p.status === "idee" && "bg-secondary text-foreground",
                  done && "bg-primary text-primary-foreground",
                )}
              >
                {PROJECT_STATUS[p.status]}
              </span>
            </div>
            {p.description && (
              <p className="mt-3 whitespace-pre-line text-foreground/75">{p.description}</p>
            )}
            <div className="mt-auto pt-6">
              {p.status !== "idee" && (
                <>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Avancement</span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {done ? 100 : p.progress} %
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label={`Avancement de ${p.title}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={done ? 100 : p.progress}
                    className="mt-2 h-2.5 overflow-hidden rounded-full bg-primary/10"
                  >
                    <div
                      className="h-full rounded-full bg-[linear-gradient(90deg,var(--color-primary),var(--color-accent))]"
                      style={{ width: `${done ? 100 : p.progress}%` }}
                    />
                  </div>
                </>
              )}
              {p.budget != null && (
                <p className="mt-3 text-sm text-muted-foreground">
                  Budget : {formatFCFA(p.budget)}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
