import { Clock, MapPin } from "lucide-react";
import { formatReceptionDate, formatTime, type Reception } from "@/lib/receptions";
import { cn } from "@/lib/utils";

/** Jour et mois séparés pour le grand chiffre du calendrier. */
function dayParts(iso: string) {
  const [y, m, dd] = iso.split("-").map(Number);
  const d = new Date(y!, m! - 1, dd!);
  return {
    day: d.getDate(),
    month: d.toLocaleDateString("fr-FR", { month: "short" }).replace(".", ""),
  };
}

export function ReceptionCard({
  r,
  highlight = false,
  past = false,
}: {
  r: Reception;
  highlight?: boolean;
  past?: boolean;
}) {
  const { day, month } = dayParts(r.reception_date);

  if (highlight) {
    return (
      <article className="ticket grid grid-cols-[auto_1fr] gap-x-6 p-7 shadow-[0_30px_60px_-30px_var(--color-accent)] sm:p-9">
        <p className="row-span-2 text-center font-display leading-none">
          <span className="block text-6xl font-extrabold tracking-tight sm:text-7xl">{day}</span>
          <span className="mt-1 block text-lg font-semibold">{month}</span>
        </p>
        <div>
          <p className="text-sm font-semibold">{formatReceptionDate(r.reception_date)}</p>
          <p className="mt-2 font-display text-3xl font-bold leading-tight sm:text-4xl">
            Chez {r.host_name}
          </p>
        </div>
        <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-t border-dashed border-accent-foreground/30 pt-4 font-medium">
          {r.start_time && (
            <span className="inline-flex items-center gap-1.5">
              <Clock className="size-4" /> {formatTime(r.start_time)}
            </span>
          )}
          {r.place && (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="size-4 shrink-0" /> {r.place}
            </span>
          )}
          {r.notes && <span className="basis-full text-sm opacity-85">{r.notes}</span>}
        </div>
      </article>
    );
  }

  return (
    <article
      className={cn(
        "flex gap-5 rounded-[1.25rem] p-5 transition-colors",
        past ? "bg-transparent" : "bg-card shadow-[0_24px_40px_-32px_var(--color-primary)]",
      )}
    >
      <p
        className={cn(
          "flex size-16 shrink-0 flex-col items-center justify-center rounded-2xl font-display leading-none",
          past ? "bg-secondary text-muted-foreground" : "bg-primary text-primary-foreground",
        )}
      >
        <span className="text-2xl font-extrabold">{day}</span>
        <span className="mt-0.5 text-xs font-semibold">{month}</span>
      </p>
      <div className="min-w-0">
        <p
          className={cn(
            "font-display text-xl font-bold leading-tight",
            past ? "text-foreground/70" : "text-foreground",
          )}
        >
          {past ? "Reçus chez" : "Chez"} {r.host_name}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {formatReceptionDate(r.reception_date)}
          {r.start_time ? `, ${formatTime(r.start_time)}` : ""}
        </p>
        {r.place && (
          <p className="mt-1 flex items-center gap-1.5 text-sm text-foreground/75">
            <MapPin className="size-3.5 shrink-0" /> {r.place}
          </p>
        )}
        {r.notes && <p className="mt-2 text-sm text-foreground/70">{r.notes}</p>}
      </div>
    </article>
  );
}
