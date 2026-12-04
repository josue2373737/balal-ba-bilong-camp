-- ===== 0009 : bilan des rencontres et souvenirs (photos, vidéos courtes) =====
-- À exécuter une fois dans Supabase : SQL Editor > New query > coller > Run (après 0008).

-- 1. Bilan de chaque rencontre
ALTER TABLE public.association_receptions ADD COLUMN IF NOT EXISTS summary text NOT NULL DEFAULT '';
ALTER TABLE public.association_receptions ADD CONSTRAINT reception_summary_length CHECK (char_length(summary) <= 8000);

-- 2. Dossier privé des souvenirs (servis par liens signés temporaires, comme les photos du camp)
--    Photos : 10 Mo max ; vidéos courtes : 50 Mo max (limite du plan gratuit Supabase).
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES
  ('reception-media', 'reception-media', false, 52428800,
   ARRAY['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime'])
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Everyone views reception media" ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'reception-media');
CREATE POLICY "Admin uploads reception media" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'reception-media' AND public.is_admin()
    AND name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|mp4|webm|mov)$');
CREATE POLICY "Admin deletes reception media" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'reception-media' AND public.is_admin());

-- 3. Liste des souvenirs de chaque rencontre
CREATE TABLE public.reception_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reception_id uuid NOT NULL REFERENCES public.association_receptions(id) ON DELETE CASCADE,
  path text NOT NULL UNIQUE,
  kind text NOT NULL CHECK (kind IN ('photo', 'video')),
  caption text NOT NULL DEFAULT '' CHECK (char_length(caption) <= 200),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reception_media_reception_idx ON public.reception_media (reception_id, created_at);
ALTER TABLE public.reception_media ENABLE ROW LEVEL SECURITY;
CREATE POLICY "souvenirs lisibles par tous" ON public.reception_media FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "souvenirs ajout admin" ON public.reception_media FOR INSERT TO authenticated WITH CHECK (
  public.is_admin() AND EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'reception-media' AND name = path));
CREATE POLICY "souvenirs modif admin" ON public.reception_media FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "souvenirs suppr admin" ON public.reception_media FOR DELETE TO authenticated USING (public.is_admin());
GRANT SELECT ON public.reception_media TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.reception_media TO authenticated;
