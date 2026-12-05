-- ===== 0011 : enseignements (au camp / hors camp), méditation du jour, annonces, Art et passion =====
-- À exécuter après 0010. Tout est réservé à la famille (code familial ou compte).

-- --- 1. Enseignements « au camp biblique » ou « hors camp » ------------------
ALTER TABLE public.teachings ADD COLUMN context text NOT NULL DEFAULT 'camp'
  CHECK (context IN ('camp', 'hors_camp'));
CREATE INDEX teachings_context ON public.teachings (context, published_at DESC);

-- --- 2. Méditation du jour de la page Enseignements (distincte de celle de l'Association)
CREATE TABLE public.camp_meditations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  verse_ref text NOT NULL,
  verse_text text NOT NULL DEFAULT '',
  message text NOT NULL DEFAULT '',
  audio_path text,
  author_name text NOT NULL DEFAULT '',
  author_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT camp_meditation_lengths CHECK (
    char_length(btrim(verse_ref)) BETWEEN 1 AND 200
    AND char_length(verse_text) <= 3000
    AND char_length(message) <= 4000
    AND char_length(author_name) <= 120)
);
CREATE INDEX camp_meditations_created_idx ON public.camp_meditations (created_at DESC);
CREATE TRIGGER validate_camp_meditation_audio BEFORE INSERT OR UPDATE ON public.camp_meditations
  FOR EACH ROW EXECUTE FUNCTION public.validate_meditation_audio();

ALTER TABLE public.camp_meditations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "meditation camp lisible par la famille" ON public.camp_meditations FOR SELECT TO authenticated USING (public.is_family());
CREATE POLICY "meditation camp ajout encadreur" ON public.camp_meditations FOR INSERT TO authenticated
  WITH CHECK (public.is_teacher() AND author_id = auth.uid());
CREATE POLICY "meditation camp suppr auteur" ON public.camp_meditations FOR DELETE TO authenticated
  USING (public.is_teacher() AND (author_id = auth.uid() OR public.is_admin()));
GRANT SELECT, INSERT, DELETE ON public.camp_meditations TO authenticated;
GRANT ALL ON public.camp_meditations TO service_role;

-- --- 3. Annonces (cadran flottant de la page Enseignements) -------------------
CREATE TABLE public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 1 AND 300),
  ends_on date,
  author_name text NOT NULL DEFAULT '' CHECK (char_length(author_name) <= 120),
  author_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX announcements_created_idx ON public.announcements (created_at DESC);
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "annonces lisibles par la famille" ON public.announcements FOR SELECT TO authenticated USING (public.is_family());
CREATE POLICY "annonces ajout encadreur" ON public.announcements FOR INSERT TO authenticated
  WITH CHECK (public.is_teacher() AND author_id = auth.uid());
CREATE POLICY "annonces suppr encadreur" ON public.announcements FOR DELETE TO authenticated USING (public.is_teacher());
GRANT SELECT, INSERT, DELETE ON public.announcements TO authenticated;
GRANT ALL ON public.announcements TO service_role;

-- --- 4. Art et passion : vidéos d'une minute, visibles après validation de l'admin
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES
  ('passion-videos', 'passion-videos', false, 52428800, ARRAY['video/mp4', 'video/webm', 'video/quicktime'])
ON CONFLICT (id) DO NOTHING;

CREATE TABLE public.passions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_name text NOT NULL CHECK (char_length(btrim(author_name)) BETWEEN 1 AND 80),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 600),
  video_path text NOT NULL UNIQUE,
  duration_s numeric(5,1) NOT NULL CHECK (duration_s > 0 AND duration_s <= 61),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved')),
  likes_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz
);
CREATE INDEX passions_status_idx ON public.passions (status, approved_at DESC);

ALTER TABLE public.passions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "passions validees lisibles par la famille" ON public.passions FOR SELECT TO authenticated
  USING (public.is_family() AND (status = 'approved' OR public.is_admin()));
CREATE POLICY "passions proposees par la famille" ON public.passions FOR INSERT TO authenticated
  WITH CHECK (public.is_family() AND status = 'pending' AND likes_count = 0 AND approved_at IS NULL
    AND EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'passion-videos' AND name = video_path));
CREATE POLICY "passions validees par admin" ON public.passions FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "passions supprimees par admin" ON public.passions FOR DELETE TO authenticated USING (public.is_admin());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.passions TO authenticated;
GRANT ALL ON public.passions TO service_role;

CREATE POLICY "Famille envoie une video de passion" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'passion-videos' AND public.is_family()
    AND name ~ '^[0-9a-f-]{36}\.(mp4|webm|mov)$');
CREATE POLICY "Famille regarde les videos de passion" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'passion-videos' AND public.is_family());
CREATE POLICY "Admin supprime les videos de passion" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'passion-videos' AND public.is_admin());

-- « J'admire » : un par téléphone
CREATE TABLE public.passion_likes (
  passion_id uuid NOT NULL REFERENCES public.passions(id) ON DELETE CASCADE,
  device_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (passion_id, device_id)
);
ALTER TABLE public.passion_likes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.passion_likes FROM anon, authenticated;
GRANT ALL ON public.passion_likes TO service_role;

CREATE FUNCTION public.toggle_passion_like(p_passion uuid, p_device text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE is_liked boolean; n integer;
BEGIN
  IF NOT public.is_family() THEN RAISE EXCEPTION 'Accès réservé à la famille'; END IF;
  IF p_device IS NULL OR char_length(p_device) NOT BETWEEN 8 AND 64 THEN RAISE EXCEPTION 'Appareil invalide'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.passions WHERE id = p_passion AND status = 'approved') THEN RAISE EXCEPTION 'Vidéo introuvable'; END IF;
  DELETE FROM public.passion_likes WHERE passion_id = p_passion AND device_id = p_device;
  IF FOUND THEN
    is_liked := false;
  ELSE
    INSERT INTO public.passion_likes (passion_id, device_id) VALUES (p_passion, p_device);
    is_liked := true;
  END IF;
  UPDATE public.passions SET likes_count = (SELECT count(*) FROM public.passion_likes WHERE passion_id = p_passion)
    WHERE id = p_passion RETURNING likes_count INTO n;
  RETURN jsonb_build_object('liked', is_liked, 'likes', n);
END; $$;
REVOKE EXECUTE ON FUNCTION public.toggle_passion_like(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.toggle_passion_like(uuid, text) TO authenticated;
