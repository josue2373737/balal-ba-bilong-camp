-- Calendrier des réceptions-réunions de l'association Mahol Ma Ndap.
CREATE TABLE public.association_receptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host_name text NOT NULL,
  reception_date date NOT NULL,
  start_time time,
  place text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reception_lengths CHECK (char_length(btrim(host_name)) BETWEEN 1 AND 120 AND char_length(place) <= 200 AND char_length(notes) <= 2000)
);
CREATE INDEX association_receptions_date_idx ON public.association_receptions (reception_date);
ALTER TABLE public.association_receptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "receptions lisibles par tous" ON public.association_receptions FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "receptions ajout admin" ON public.association_receptions FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "receptions modif admin" ON public.association_receptions FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "receptions suppr admin" ON public.association_receptions FOR DELETE TO authenticated USING (public.is_admin());
GRANT SELECT ON public.association_receptions TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.association_receptions TO authenticated;
