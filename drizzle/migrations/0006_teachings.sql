-- Enseignements du camp : encadreurs, enseignements (audio + texte), likes, commentaires.

CREATE TABLE public.app_moderators (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  added_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.app_moderators ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.app_moderators FROM anon, authenticated;

CREATE FUNCTION public.is_teacher() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_admin() OR EXISTS (SELECT 1 FROM public.app_moderators WHERE user_id = auth.uid())
$$;
REVOKE EXECUTE ON FUNCTION public.is_teacher() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_teacher() TO authenticated;

CREATE FUNCTION public.list_teachers() RETURNS TABLE(user_id uuid, email text) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Réservé à l''administrateur'; END IF;
  RETURN QUERY SELECT m.user_id, u.email::text FROM public.app_moderators m JOIN auth.users u ON u.id = m.user_id ORDER BY m.added_at;
END; $$;

CREATE FUNCTION public.add_teacher(p_email text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE uid uuid;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Réservé à l''administrateur'; END IF;
  SELECT id INTO uid FROM auth.users WHERE lower(email) = lower(btrim(p_email)) LIMIT 1;
  IF uid IS NULL THEN RAISE EXCEPTION 'Aucun compte avec cet e-mail : créez-le d''abord dans Supabase (Authentication > Users).'; END IF;
  INSERT INTO public.app_moderators (user_id) VALUES (uid) ON CONFLICT DO NOTHING;
END; $$;

CREATE FUNCTION public.remove_teacher(p_user uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Réservé à l''administrateur'; END IF;
  DELETE FROM public.app_moderators WHERE user_id = p_user;
END; $$;

REVOKE EXECUTE ON FUNCTION public.list_teachers(), public.add_teacher(text), public.remove_teacher(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_teachers(), public.add_teacher(text), public.remove_teacher(uuid) TO authenticated;

CREATE TABLE public.teachings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  edition_year integer NOT NULL DEFAULT extract(year FROM now())::int,
  day_number integer NOT NULL DEFAULT 1,
  title text NOT NULL,
  verse_ref text NOT NULL DEFAULT '',
  verse_text text NOT NULL DEFAULT '',
  audio_path text,
  transcript text NOT NULL DEFAULT '',
  body text NOT NULL DEFAULT '',
  author_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  author_name text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  likes_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT teaching_day CHECK (day_number BETWEEN 1 AND 7),
  CONSTRAINT teaching_year CHECK (edition_year BETWEEN 2000 AND 2200),
  CONSTRAINT teaching_lengths CHECK (char_length(btrim(title)) BETWEEN 1 AND 200 AND char_length(verse_ref) <= 200 AND char_length(verse_text) <= 3000 AND char_length(author_name) <= 120 AND char_length(body) <= 30000 AND char_length(transcript) <= 60000)
);
CREATE INDEX teachings_edition ON public.teachings (edition_year DESC, day_number, created_at);

CREATE FUNCTION public.teachings_touch() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at := now();
  IF NEW.status = 'published' AND (TG_OP = 'INSERT' OR OLD.status <> 'published') THEN NEW.published_at := now(); END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER teachings_touch BEFORE INSERT OR UPDATE ON public.teachings FOR EACH ROW EXECUTE FUNCTION public.teachings_touch();

ALTER TABLE public.teachings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.teachings FROM anon, authenticated;
GRANT SELECT ON public.teachings TO anon;
GRANT SELECT, DELETE ON public.teachings TO authenticated;
GRANT INSERT (edition_year, day_number, title, verse_ref, verse_text, audio_path, transcript, body, status, author_id, author_name) ON public.teachings TO authenticated;
GRANT UPDATE (edition_year, day_number, title, verse_ref, verse_text, audio_path, transcript, body, status, author_name) ON public.teachings TO authenticated;
GRANT ALL ON public.teachings TO service_role;
CREATE POLICY "Everyone reads published teachings" ON public.teachings FOR SELECT TO anon, authenticated USING (status = 'published');
CREATE POLICY "Teachers read all teachings" ON public.teachings FOR SELECT TO authenticated USING (public.is_teacher());
CREATE POLICY "Teachers create teachings" ON public.teachings FOR INSERT TO authenticated WITH CHECK (public.is_teacher() AND author_id = auth.uid());
CREATE POLICY "Teachers edit their teachings" ON public.teachings FOR UPDATE TO authenticated USING (public.is_teacher() AND (author_id = auth.uid() OR public.is_admin())) WITH CHECK (public.is_teacher() AND (author_id = auth.uid() OR public.is_admin()));
CREATE POLICY "Teachers delete their teachings" ON public.teachings FOR DELETE TO authenticated USING (public.is_teacher() AND (author_id = auth.uid() OR public.is_admin()));

CREATE TABLE public.teaching_likes (
  teaching_id uuid NOT NULL REFERENCES public.teachings(id) ON DELETE CASCADE,
  device_id text NOT NULL CHECK (char_length(device_id) BETWEEN 8 AND 64),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (teaching_id, device_id)
);
ALTER TABLE public.teaching_likes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.teaching_likes FROM anon, authenticated;
GRANT ALL ON public.teaching_likes TO service_role;

CREATE FUNCTION public.toggle_teaching_like(p_teaching uuid, p_device text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE is_liked boolean; n integer;
BEGIN
  IF p_device IS NULL OR char_length(p_device) NOT BETWEEN 8 AND 64 THEN RAISE EXCEPTION 'Appareil invalide'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.teachings WHERE id = p_teaching AND status = 'published') THEN RAISE EXCEPTION 'Enseignement introuvable'; END IF;
  DELETE FROM public.teaching_likes WHERE teaching_id = p_teaching AND device_id = p_device;
  IF FOUND THEN
    is_liked := false;
  ELSE
    INSERT INTO public.teaching_likes (teaching_id, device_id) VALUES (p_teaching, p_device);
    is_liked := true;
  END IF;
  UPDATE public.teachings SET likes_count = (SELECT count(*) FROM public.teaching_likes WHERE teaching_id = p_teaching) WHERE id = p_teaching RETURNING likes_count INTO n;
  RETURN jsonb_build_object('liked', is_liked, 'likes', n);
END; $$;
REVOKE EXECUTE ON FUNCTION public.toggle_teaching_like(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.toggle_teaching_like(uuid, text) TO anon, authenticated;

CREATE TABLE public.teaching_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teaching_id uuid NOT NULL REFERENCES public.teachings(id) ON DELETE CASCADE,
  author text NOT NULL DEFAULT 'Un proche',
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT teaching_comment_lengths CHECK (char_length(author) BETWEEN 1 AND 80 AND char_length(btrim(body)) BETWEEN 1 AND 1000)
);
CREATE INDEX teaching_comments_t ON public.teaching_comments (teaching_id, created_at);
ALTER TABLE public.teaching_comments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.teaching_comments FROM anon, authenticated;
GRANT SELECT, INSERT ON public.teaching_comments TO anon, authenticated;
GRANT DELETE ON public.teaching_comments TO authenticated;
GRANT ALL ON public.teaching_comments TO service_role;
CREATE POLICY "Everyone reads comments of published teachings" ON public.teaching_comments FOR SELECT TO anon, authenticated USING (EXISTS (SELECT 1 FROM public.teachings t WHERE t.id = teaching_id AND t.status = 'published') OR public.is_teacher());
CREATE POLICY "Visitors comment on published teachings" ON public.teaching_comments FOR INSERT TO anon, authenticated WITH CHECK (EXISTS (SELECT 1 FROM public.teachings t WHERE t.id = teaching_id AND t.status = 'published'));
CREATE POLICY "Teachers delete comments" ON public.teaching_comments FOR DELETE TO authenticated USING (public.is_teacher());

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES
  ('teaching-audio', 'teaching-audio', true, 15728640, ARRAY['audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/wav','audio/x-m4a','audio/aac'])
ON CONFLICT (id) DO NOTHING;
CREATE POLICY "Teachers upload teaching audio" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'teaching-audio' AND public.is_teacher() AND name ~ '^[0-9a-f-]{36}\.(webm|ogg|mp4|mp3|wav|m4a|aac)$');
CREATE POLICY "Everyone listens to teaching audio" ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id = 'teaching-audio');
CREATE POLICY "Teachers delete teaching audio" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'teaching-audio' AND public.is_teacher());
