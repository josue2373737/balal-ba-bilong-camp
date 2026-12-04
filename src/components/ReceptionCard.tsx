import { CalendarDays, Clock, Home, MapPin } from "lucide-react";
import { formatReceptionDate, formatTime, type Reception } from "@/lib/receptions";
import { cn } from "@/lib/utils";

export function ReceptionCard({
  r,
  highlight = false,
  past = false,
}: {
  r: Reception;
  highlight?: boolean;
  past?: boolean;
}) {
  return (
    <article
      className={cn(
        "rounded-md border p-6 shadow-soft",
        highlight
          ? "rounded-tl-[2.5rem] border-transparent bg-accent text-accent-foreground"
          : "border-border bg-card text-foreground",
        past && "opacity-80",
      )}
    >
      <p className="flex items-center gap-2 text-sm font-semibold">
        <CalendarDays className="size-4 shrink-0" /> {formatReceptionDate(r.reception_date)}
        {r.start_time && (
          <span className="inline-flex items-center gap-1 font-medium">
            <Clock className="ml-2 size-4" /> {formatTime(r.start_time)}
          </span>
        )}
      </p>
      <p className="mt-3 flex items-center gap-2 font-display text-2xl font-bold leading-tight">
        <Home className="size-5 shrink-0" /> {past ? "Reçus chez" : "Chez"} {r.host_name}
      </p>
      {r.place && (
        <p className="mt-2 flex items-center gap-2 font-medium">
          <MapPin className="size-4 shrink-0" /> {r.place}
        </p>
      )}
      {r.notes && (
        <p className={cn("mt-3 text-sm", highlight ? "" : "text-foreground/75")}>{r.notes}</p>
      )}
    </article>
  );
}
