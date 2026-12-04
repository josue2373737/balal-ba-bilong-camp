export type Reception = {
  id: string;
  host_name: string;
  reception_date: string; // AAAA-MM-JJ
  start_time: string | null; // HH:MM:SS
  place: string;
  notes: string;
  summary: string; // bilan de la rencontre
};

/** Date du jour au format AAAA-MM-JJ, à l'heure locale du visiteur. */
export function todayIso(now = new Date()) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export function splitReceptions(items: Reception[], today = todayIso()) {
  const upcoming = items.filter((r) => r.reception_date >= today);
  const past = items.filter((r) => r.reception_date < today).reverse();
  return { upcoming, past };
}

export function formatReceptionDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y!, m! - 1, d!);
  const s = date.toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function formatTime(t: string | null) {
  if (!t) return "";
  const [h, min] = t.split(":");
  return min === "00" ? `${Number(h)} h` : `${Number(h)} h ${min}`;
}
