-- Installation complète d'un NOUVEAU projet Supabase : dossiers de photos + tables + règles d'accès.
-- À coller une seule fois dans Supabase > SQL Editor > New query, puis Run.

-- 1. Dossiers (buckets) privés ; les photos sont servies par liens signés temporaires.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES
  ('camp-memories', 'camp-memories', false, 10485760, ARRAY['image/jpeg','image/png','image/webp']),
  ('camp-audio', 'camp-audio', false, NULL, NULL)
ON CONFLICT (id) DO NOTHING;

-- 0000_create_camp_memories.sql
CREATE TABLE public.camp_memories (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 image_path text NOT NULL UNIQUE CHECK (image_path ~ '^[0-9a-f-]{36}\.(jpg|png|webp)$'),
 caption text NOT NULL DEFAULT 'Souvenir du camp' CHECK (char_length(btrim(caption)) BETWEEN 1 AND 200),
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.camp_memories TO anon, authenticated;
GRANT ALL ON public.camp_memories TO service_role;
ALTER TABLE public.camp_memories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Everyone can view camp memories" ON public.camp_memories FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Visitors can share an uploaded camp photo" ON public.camp_memories FOR INSERT TO anon, authenticated WITH CHECK (
 EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'camp-memories' AND name = image_path)
);
CREATE INDEX camp_memories_created_idx ON public.camp_memories (created_at DESC);
CREATE POLICY "Visitors can read shared camp photos" ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id = 'camp-memories');
CREATE POLICY "Visitors can upload camp photos only" ON storage.objects FOR INSERT TO anon, authenticated WITH CHECK (
 bucket_id = 'camp-memories'
 AND name ~ '^[0-9a-f-]{36}\.(jpg|png|webp)$'
 AND metadata->>'mimetype' IN ('image/jpeg', 'image/png', 'image/webp')
 AND (metadata->>'size')::bigint BETWEEN 1 AND 10485760
);
-- 0001_allow_storage_upload_preflight.sql
ALTER POLICY "Visitors can upload camp photos only" ON storage.objects WITH CHECK (
 bucket_id = 'camp-memories'
 AND name ~ '^[0-9a-f-]{36}\.(jpg|png|webp)$'
 AND (
 metadata IS NULL OR metadata = '{}'::jsonb
 OR (metadata->>'mimetype' IN ('image/jpeg', 'image/png', 'image/webp') AND (metadata->>'size')::bigint BETWEEN 1 AND 10485760)
 )
);
-- 0002_validate_storage_metadata_when_present.sql
ALTER POLICY "Visitors can upload camp photos only" ON storage.objects WITH CHECK (
 bucket_id = 'camp-memories'
 AND name ~ '^[0-9a-f-]{36}\.(jpg|png|webp)$'
 AND (metadata->>'mimetype' IS NULL OR metadata->>'mimetype' IN ('image/jpeg', 'image/png', 'image/webp'))
 AND (metadata->>'size' IS NULL OR (metadata->>'size')::bigint BETWEEN 1 AND 10485760)
);
-- 0003_memory_stories_and_interactions.sql
ALTER TABLE public.camp_memories ADD COLUMN taken_on date, ADD COLUMN approximate_year integer, ADD COLUMN location text NOT NULL DEFAULT '', ADD COLUMN people text NOT NULL DEFAULT '', ADD COLUMN story text NOT NULL DEFAULT '', ADD COLUMN audio_path text;
ALTER TABLE public.camp_memories ADD CONSTRAINT memory_year_range CHECK (approximate_year BETWEEN 1800 AND 2200), ADD CONSTRAINT memory_date_choice CHECK (taken_on IS NULL OR approximate_year IS NULL), ADD CONSTRAINT memory_context_lengths CHECK (char_length(location) <= 200 AND char_length(people) <= 500 AND char_length(story) <= 5000);
CREATE FUNCTION public.validate_memory_audio() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$ BEGIN IF NEW.audio_path IS NOT NULL AND NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'camp-audio' AND name = NEW.audio_path) THEN RAISE EXCEPTION 'Audio must be uploaded first'; END IF; RETURN NEW; END; $$;
CREATE TRIGGER validate_memory_audio BEFORE INSERT OR UPDATE ON public.camp_memories FOR EACH ROW EXECUTE FUNCTION public.validate_memory_audio();
CREATE POLICY "Visitors can upload memory audio" ON storage.objects FOR INSERT TO anon, authenticated WITH CHECK (bucket_id = 'camp-audio' AND name ~ '^[0-9a-f-]{36}\.(webm|ogg|mp4|mp3|wav|m4a)$' AND ((metadata->>'mimetype') IS NULL OR (metadata->>'mimetype') IN ('audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/wav','audio/x-wav','audio/x-m4a')) AND ((metadata->>'size') IS NULL OR (metadata->>'size')::bigint BETWEEN 1 AND 10485760));
CREATE POLICY "Visitors can listen to memory audio" ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id = 'camp-audio');
CREATE TABLE public.memory_comments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), photo_key text NOT NULL, author text NOT NULL DEFAULT 'Un proche', body text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), CONSTRAINT comment_lengths CHECK (char_length(author) BETWEEN 1 AND 80 AND char_length(btrim(body)) BETWEEN 1 AND 1000));
GRANT SELECT, INSERT ON public.memory_comments TO anon, authenticated;
GRANT ALL ON public.memory_comments TO service_role;
ALTER TABLE public.memory_comments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Everyone can read memory comments" ON public.memory_comments FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Visitors can leave a kind word" ON public.memory_comments FOR INSERT TO anon, authenticated WITH CHECK (photo_key IN ('famille','p1','p2','p3','p4','p5','p6','p7','p8') OR EXISTS (SELECT 1 FROM public.camp_memories WHERE image_path = photo_key));
CREATE TABLE public.memory_reactions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), photo_key text NOT NULL, kind text NOT NULL CHECK (kind IN ('like','heart')), created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT ON public.memory_reactions TO anon, authenticated;
GRANT ALL ON public.memory_reactions TO service_role;
ALTER TABLE public.memory_reactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Everyone can read memory reactions" ON public.memory_reactions FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Visitors can react to memories" ON public.memory_reactions FOR INSERT TO anon, authenticated WITH CHECK (photo_key IN ('famille','p1','p2','p3','p4','p5','p6','p7','p8') OR EXISTS (SELECT 1 FROM public.camp_memories WHERE image_path = photo_key));
CREATE INDEX memory_comments_photo ON public.memory_comments(photo_key, created_at);
CREATE INDEX memory_reactions_photo ON public.memory_reactions(photo_key, kind);
-- 0004_face_albums.sql
-- Albums par visage (opt-in). Toutes les tables biométriques sont fermées (RLS sans politique) :
-- l'accès passe uniquement par les fonctions SECURITY DEFINER ci-dessous.

CREATE TABLE public.app_admins (user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE);
ALTER TABLE public.app_admins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.app_admins FROM anon, authenticated;

CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.app_admins WHERE user_id = auth.uid())
$$;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;

CREATE FUNCTION public.face_distance(a real[], b real[]) RETURNS double precision LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT sqrt(sum((x - y) ^ 2)) FROM unnest(a, b) AS t(x, y)
$$;

-- Seuil de correspondance (distance euclidienne entre empreintes). Plus bas = plus strict (moins de faux positifs).
-- Les correspondances sont calculées à l'écriture : après un changement de seuil, supprimez person_photos et rejouez-les.
CREATE FUNCTION public.face_match_threshold() RETURNS double precision LANGUAGE sql IMMUTABLE AS $$ SELECT 0.45::double precision $$;

CREATE TABLE public.face_people (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text CHECK (name IS NULL OR char_length(btrim(name)) BETWEEN 1 AND 80),
  token_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.person_descriptors (
  id bigserial PRIMARY KEY,
  person_id uuid NOT NULL REFERENCES public.face_people(id) ON DELETE CASCADE,
  descriptor real[] NOT NULL CHECK (array_length(descriptor, 1) = 128)
);
CREATE INDEX person_descriptors_person ON public.person_descriptors(person_id);
CREATE TABLE public.photo_faces (
  id bigserial PRIMARY KEY,
  photo_key text NOT NULL CHECK (char_length(photo_key) BETWEEN 1 AND 200),
  descriptor real[] NOT NULL CHECK (array_length(descriptor, 1) = 128),
  box_x real NOT NULL CHECK (box_x BETWEEN 0 AND 1),
  box_y real NOT NULL CHECK (box_y BETWEEN 0 AND 1),
  box_w real NOT NULL CHECK (box_w > 0 AND box_w <= 1),
  box_h real NOT NULL CHECK (box_h > 0 AND box_h <= 1),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX photo_faces_key ON public.photo_faces(photo_key);
CREATE TABLE public.analyzed_photos (photo_key text PRIMARY KEY, analyzed_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.person_photos (
  person_id uuid NOT NULL REFERENCES public.face_people(id) ON DELETE CASCADE,
  face_id bigint NOT NULL REFERENCES public.photo_faces(id) ON DELETE CASCADE,
  photo_key text NOT NULL,
  distance real NOT NULL,
  PRIMARY KEY (person_id, face_id)
);
CREATE INDEX person_photos_photo ON public.person_photos(person_id, photo_key);

ALTER TABLE public.face_people ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.person_descriptors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.photo_faces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analyzed_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.person_photos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.face_people, public.person_descriptors, public.photo_faces, public.analyzed_photos, public.person_photos FROM anon, authenticated;

-- Une photo partagée est analysée par son auteur juste après l'envoi (15 min max) ; l'admin peut analyser n'importe laquelle.
CREATE FUNCTION public.submit_photo_faces(p_key text, p_faces jsonb) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  IF p_key IS NULL OR char_length(p_key) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Clé de photo invalide'; END IF;
  IF jsonb_typeof(p_faces) <> 'array' OR jsonb_array_length(p_faces) > 60 THEN RAISE EXCEPTION 'Visages invalides'; END IF;
  IF NOT public.is_admin() AND NOT EXISTS (SELECT 1 FROM public.camp_memories WHERE image_path = p_key AND created_at > now() - interval '15 minutes') THEN
    RAISE EXCEPTION 'Analyse non autorisée';
  END IF;
  IF EXISTS (SELECT 1 FROM public.analyzed_photos WHERE photo_key = p_key) THEN RETURN 0; END IF;
  INSERT INTO public.analyzed_photos (photo_key) VALUES (p_key);
  INSERT INTO public.photo_faces (photo_key, descriptor, box_x, box_y, box_w, box_h)
  SELECT p_key, ARRAY(SELECT jsonb_array_elements_text(f->'d')::real), (f->>'x')::real, (f->>'y')::real, (f->>'w')::real, (f->>'h')::real
  FROM jsonb_array_elements(p_faces) AS f;
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO public.person_photos (person_id, face_id, photo_key, distance)
  SELECT pd.person_id, pf.id, pf.photo_key, min(public.face_distance(pf.descriptor, pd.descriptor))
  FROM public.photo_faces pf CROSS JOIN public.person_descriptors pd
  WHERE pf.photo_key = p_key
  GROUP BY pd.person_id, pf.id, pf.photo_key
  HAVING min(public.face_distance(pf.descriptor, pd.descriptor)) < public.face_match_threshold()
  ON CONFLICT DO NOTHING;
  RETURN n;
END $$;

-- Création de l'album d'une personne (opt-in). Si le visage correspond déjà à un album, on le renvoie.
CREATE FUNCTION public.enroll_person(p_samples jsonb, p_token text) RETURNS TABLE (person_id uuid, existing boolean) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE pid uuid; first_sample real[];
BEGIN
  IF p_token IS NULL OR char_length(p_token) < 32 THEN RAISE EXCEPTION 'Jeton invalide'; END IF;
  IF jsonb_typeof(p_samples) <> 'array' OR jsonb_array_length(p_samples) NOT BETWEEN 1 AND 5 THEN RAISE EXCEPTION 'Échantillons invalides'; END IF;
  first_sample := ARRAY(SELECT jsonb_array_elements_text(p_samples->0)::real);
  IF array_length(first_sample, 1) <> 128 THEN RAISE EXCEPTION 'Empreinte invalide'; END IF;
  SELECT pd.person_id INTO pid FROM public.person_descriptors pd WHERE public.face_distance(pd.descriptor, first_sample) < public.face_match_threshold() - 0.05 ORDER BY public.face_distance(pd.descriptor, first_sample) LIMIT 1;
  IF pid IS NOT NULL THEN RETURN QUERY SELECT pid, true; RETURN; END IF;
  IF (SELECT count(*) FROM public.face_people) >= 500 THEN RAISE EXCEPTION 'Nombre maximal d''albums atteint'; END IF;
  INSERT INTO public.face_people (token_hash) VALUES (encode(sha256(convert_to(p_token, 'utf8')), 'hex')) RETURNING id INTO pid;
  INSERT INTO public.person_descriptors (person_id, descriptor)
  SELECT pid, ARRAY(SELECT jsonb_array_elements_text(s)::real) FROM jsonb_array_elements(p_samples) AS s;
  INSERT INTO public.person_photos (person_id, face_id, photo_key, distance)
  SELECT pid, pf.id, pf.photo_key, min(public.face_distance(pf.descriptor, pd.descriptor))
  FROM public.photo_faces pf JOIN public.person_descriptors pd ON pd.person_id = pid
  GROUP BY pf.id, pf.photo_key
  HAVING min(public.face_distance(pf.descriptor, pd.descriptor)) < public.face_match_threshold();
  RETURN QUERY SELECT pid, false;
END $$;

CREATE FUNCTION public.list_people() RETURNS TABLE (id uuid, name text, photo_count integer, cover_key text, cover_x real, cover_y real, cover_w real, cover_h real) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, p.name,
    (SELECT count(DISTINCT pp.photo_key) FROM public.person_photos pp WHERE pp.person_id = p.id)::integer,
    c.photo_key, c.box_x, c.box_y, c.box_w, c.box_h
  FROM public.face_people p
  LEFT JOIN LATERAL (
    SELECT pf.photo_key, pf.box_x, pf.box_y, pf.box_w, pf.box_h
    FROM public.person_photos pp JOIN public.photo_faces pf ON pf.id = pp.face_id
    WHERE pp.person_id = p.id ORDER BY pp.distance LIMIT 1
  ) c ON true
  ORDER BY (p.name IS NULL), lower(p.name), p.created_at
$$;

CREATE FUNCTION public.person_photo_keys(p_id uuid) RETURNS SETOF text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT DISTINCT photo_key FROM public.person_photos WHERE person_id = p_id
$$;

CREATE FUNCTION public.delete_person(p_id uuid, p_token text DEFAULT NULL) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() AND NOT EXISTS (SELECT 1 FROM public.face_people WHERE id = p_id AND p_token IS NOT NULL AND token_hash = encode(sha256(convert_to(p_token, 'utf8')), 'hex')) THEN
    RETURN false;
  END IF;
  DELETE FROM public.face_people WHERE id = p_id;
  RETURN FOUND;
END $$;

CREATE FUNCTION public.rename_person(p_id uuid, p_name text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Réservé à l''administrateur'; END IF;
  UPDATE public.face_people SET name = NULLIF(btrim(p_name), '') WHERE id = p_id;
  RETURN FOUND;
END $$;

CREATE FUNCTION public.admin_unanalyzed(p_keys text[]) RETURNS SETOF text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Réservé à l''administrateur'; END IF;
  RETURN QUERY SELECT k FROM unnest(p_keys) AS k WHERE NOT EXISTS (SELECT 1 FROM public.analyzed_photos a WHERE a.photo_key = k);
END $$;

REVOKE ALL ON FUNCTION public.submit_photo_faces, public.enroll_person, public.list_people, public.person_photo_keys, public.delete_person, public.rename_person, public.admin_unanalyzed FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_photo_faces, public.enroll_person, public.list_people, public.person_photo_keys, public.delete_person, public.rename_person, public.admin_unanalyzed TO anon, authenticated;

-- 0005_grant_private_face_album_service_access.sql
GRANT ALL ON TABLE public.app_admins, public.face_people, public.person_descriptors, public.photo_faces, public.analyzed_photos, public.person_photos TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.person_descriptors_id_seq, public.photo_faces_id_seq TO service_role;

-- 0006_teachings.sql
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

-- ===== 0007 : calendrier des réceptions de l'association =====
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

-- ===== 0008 : section Association (méditations, projets, finances) =====
-- Dépend de 0001-0007 (is_admin, is_teacher, bucket teaching-audio).

-- --- 1. Espace de partage et de méditation ---------------------------------
-- Les encadreurs y publient un verset du jour, avec leur voix.
CREATE TABLE public.association_meditations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  verse_ref text NOT NULL,
  verse_text text NOT NULL DEFAULT '',
  message text NOT NULL DEFAULT '',
  audio_path text,
  author_name text NOT NULL DEFAULT '',
  author_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT meditation_lengths CHECK (
    char_length(btrim(verse_ref)) BETWEEN 1 AND 200
    AND char_length(verse_text) <= 3000
    AND char_length(message) <= 4000
    AND char_length(author_name) <= 120
  )
);
CREATE INDEX association_meditations_created_idx ON public.association_meditations (created_at DESC);

CREATE FUNCTION public.validate_meditation_audio() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.audio_path IS NOT NULL AND NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'teaching-audio' AND name = NEW.audio_path) THEN
    RAISE EXCEPTION 'Audio must be uploaded first';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER validate_meditation_audio BEFORE INSERT OR UPDATE ON public.association_meditations
  FOR EACH ROW EXECUTE FUNCTION public.validate_meditation_audio();

ALTER TABLE public.association_meditations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "meditations lisibles par tous" ON public.association_meditations FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "meditations ajout encadreur" ON public.association_meditations FOR INSERT TO authenticated
  WITH CHECK (public.is_teacher() AND author_id = auth.uid());
CREATE POLICY "meditations modif auteur" ON public.association_meditations FOR UPDATE TO authenticated
  USING (public.is_teacher() AND (author_id = auth.uid() OR public.is_admin()))
  WITH CHECK (public.is_teacher() AND (author_id = auth.uid() OR public.is_admin()));
CREATE POLICY "meditations suppr auteur" ON public.association_meditations FOR DELETE TO authenticated
  USING (public.is_teacher() AND (author_id = auth.uid() OR public.is_admin()));
GRANT SELECT ON public.association_meditations TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.association_meditations TO authenticated;

-- --- 2. Projets de l'association (public) ----------------------------------
CREATE TABLE public.association_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'en_cours' CHECK (status IN ('idee', 'en_cours', 'realise')),
  progress smallint NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  budget bigint CHECK (budget IS NULL OR budget >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT project_lengths CHECK (char_length(btrim(title)) BETWEEN 1 AND 160 AND char_length(description) <= 3000)
);
ALTER TABLE public.association_projects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "projets lisibles par tous" ON public.association_projects FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "projets ajout admin" ON public.association_projects FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "projets modif admin" ON public.association_projects FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "projets suppr admin" ON public.association_projects FOR DELETE TO authenticated USING (public.is_admin());
GRANT SELECT ON public.association_projects TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.association_projects TO authenticated;

-- --- 3. Finances (réservées aux membres qui ont le code) --------------------
-- kind : compte = solde d'un compte ou de la caisse ; interet = intérêts perçus ; dette = somme due à l'association.
CREATE TABLE public.association_finance_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('compte', 'interet', 'dette')),
  label text NOT NULL,
  person text NOT NULL DEFAULT '',
  amount bigint NOT NULL CHECK (amount >= 0),
  entry_date date NOT NULL DEFAULT current_date,
  settled boolean NOT NULL DEFAULT false,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT finance_lengths CHECK (char_length(btrim(label)) BETWEEN 1 AND 160 AND char_length(person) <= 120 AND char_length(notes) <= 1000)
);
CREATE INDEX association_finance_date_idx ON public.association_finance_entries (entry_date DESC);
ALTER TABLE public.association_finance_entries ENABLE ROW LEVEL SECURITY;
-- Aucun accès anonyme direct : les membres passent par finance_with_code().
CREATE POLICY "finances lecture admin" ON public.association_finance_entries FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "finances ajout admin" ON public.association_finance_entries FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "finances modif admin" ON public.association_finance_entries FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "finances suppr admin" ON public.association_finance_entries FOR DELETE TO authenticated USING (public.is_admin());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.association_finance_entries TO authenticated;

-- Code d'accès des membres (une seule ligne, jamais lisible directement).
CREATE TABLE public.association_secrets (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  finance_salt text NOT NULL,
  finance_hash text NOT NULL
);
ALTER TABLE public.association_secrets ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.finance_code_failures (at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.finance_code_failures ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.set_finance_code(p_code text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s text := encode(gen_random_uuid()::text::bytea, 'hex');
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Réservé à l''administrateur'; END IF;
  IF char_length(btrim(coalesce(p_code, ''))) < 6 THEN RAISE EXCEPTION 'Le code doit contenir au moins 6 caractères'; END IF;
  INSERT INTO public.association_secrets (id, finance_salt, finance_hash)
    VALUES (true, s, encode(sha256(convert_to(s || btrim(p_code), 'utf8')), 'hex'))
    ON CONFLICT (id) DO UPDATE SET finance_salt = EXCLUDED.finance_salt, finance_hash = EXCLUDED.finance_hash;
END; $$;
REVOKE EXECUTE ON FUNCTION public.set_finance_code(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_finance_code(text) TO authenticated;

CREATE FUNCTION public.finance_code_is_set() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.association_secrets);
$$;
GRANT EXECUTE ON FUNCTION public.finance_code_is_set() TO anon, authenticated;

-- Renvoie {ok, error?, entries?}. On ne lève pas d'exception pour que les échecs restent comptés.
CREATE FUNCTION public.finance_with_code(p_code text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sec public.association_secrets;
BEGIN
  IF NOT public.is_admin() THEN
    IF (SELECT count(*) FROM public.finance_code_failures WHERE at > now() - interval '10 minutes') >= 30 THEN
      RETURN jsonb_build_object('ok', false, 'error', 'too_many');
    END IF;
    SELECT * INTO sec FROM public.association_secrets WHERE id;
    IF sec IS NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'no_code'); END IF;
    IF encode(sha256(convert_to(sec.finance_salt || btrim(coalesce(p_code, '')), 'utf8')), 'hex') <> sec.finance_hash THEN
      INSERT INTO public.finance_code_failures DEFAULT VALUES;
      DELETE FROM public.finance_code_failures WHERE at < now() - interval '1 day';
      RETURN jsonb_build_object('ok', false, 'error', 'bad_code');
    END IF;
  END IF;
  RETURN jsonb_build_object('ok', true, 'entries', coalesce((
    SELECT jsonb_agg(to_jsonb(e) - 'created_at' ORDER BY e.entry_date DESC, e.created_at DESC)
    FROM public.association_finance_entries e), '[]'::jsonb));
END; $$;
GRANT EXECUTE ON FUNCTION public.finance_with_code(text) TO anon, authenticated;

-- ===== 0009 : bilan des rencontres et souvenirs (photos, vidéos courtes) =====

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

-- ===== 0010 : comptes, familles et rôles =====
-- --- 1. Familles et membres -------------------------------------------------
CREATE TABLE public.families (
  id smallint PRIMARY KEY CHECK (id BETWEEN 1 AND 50),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120)
);

CREATE TABLE public.members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  username text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9][a-z0-9._-]{2,29}$' AND username <> 'famille'),
  full_name text NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 1 AND 160),
  family_id smallint REFERENCES public.families(id) ON DELETE SET NULL,
  title text NOT NULL DEFAULT '' CHECK (char_length(title) <= 80),
  roles text[] NOT NULL DEFAULT '{}' CHECK (roles <@ ARRAY['tresorier', 'secretaire', 'encadreur']::text[]),
  face_person_id uuid REFERENCES public.face_people(id) ON DELETE SET NULL,
  sort_order smallint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX members_family_idx ON public.members (family_id, sort_order);

-- Réglages privés (compte caché « famille »). Jamais lisible directement.
CREATE TABLE public.app_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  family_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL
);
INSERT INTO public.app_settings (id) VALUES (true) ON CONFLICT DO NOTHING;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.app_settings FROM anon, authenticated;
GRANT ALL ON public.app_settings TO service_role;

-- --- 2. Fonctions d'accès ---------------------------------------------------
CREATE FUNCTION public.is_member() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_admin() OR EXISTS (SELECT 1 FROM public.members WHERE user_id = auth.uid())
$$;

CREATE FUNCTION public.has_role(p_role text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_admin() OR EXISTS (SELECT 1 FROM public.members WHERE user_id = auth.uid() AND p_role = ANY (roles))
$$;

CREATE FUNCTION public.is_family() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.is_member()
    OR EXISTS (SELECT 1 FROM public.app_settings WHERE family_user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.app_moderators WHERE user_id = auth.uid())
  )
$$;

-- Les encadreurs sont désormais des membres avec le rôle « encadreur » (les anciens comptes restent valables).
CREATE OR REPLACE FUNCTION public.is_teacher() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_admin()
    OR EXISTS (SELECT 1 FROM public.app_moderators WHERE user_id = auth.uid())
    OR public.has_role('encadreur')
$$;

-- Qui suis-je ? {kind: admin | member | family | none, member?: {...}}
CREATE FUNCTION public.my_access() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'kind', CASE
      WHEN public.is_admin() THEN 'admin'
      WHEN EXISTS (SELECT 1 FROM public.members WHERE user_id = auth.uid()) THEN 'member'
      WHEN public.is_family() THEN 'family'
      ELSE 'none' END,
    'teacher', public.is_teacher(),
    'member', (SELECT jsonb_build_object('id', m.id, 'full_name', m.full_name, 'username', m.username,
                 'family_id', m.family_id, 'title', m.title, 'roles', m.roles)
               FROM public.members m WHERE m.user_id = auth.uid())
  )
$$;

CREATE FUNCTION public.family_code_is_set() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.app_settings WHERE family_user_id IS NOT NULL)
$$;

REVOKE EXECUTE ON FUNCTION public.is_member(), public.has_role(text), public.is_family(), public.my_access(), public.family_code_is_set() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_member(), public.has_role(text), public.is_family(), public.my_access(), public.family_code_is_set() TO authenticated;

-- --- 3. Droits sur les familles et les membres ------------------------------
ALTER TABLE public.families ENABLE ROW LEVEL SECURITY;
CREATE POLICY "familles lisibles par la famille" ON public.families FOR SELECT TO authenticated USING (public.is_family());
CREATE POLICY "familles gerees par admin" ON public.families FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.families TO authenticated;

ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "membres lisibles par les membres" ON public.members FOR SELECT TO authenticated USING (public.is_member());
CREATE POLICY "membres ajout admin" ON public.members FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "membres modif admin" ON public.members FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "membres suppr admin" ON public.members FOR DELETE TO authenticated USING (public.is_admin());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.members TO authenticated;
GRANT ALL ON public.families, public.members TO service_role;

-- --- 4. Toute l'application est réservée à la famille -------------------------
-- Une politique RESTRICTIVE s'ajoute (ET logique) aux règles existantes, sans les réécrire.
CREATE POLICY "famille seulement" ON public.camp_memories AS RESTRICTIVE FOR ALL TO public USING (public.is_family()) WITH CHECK (public.is_family());
CREATE POLICY "famille seulement" ON public.memory_comments AS RESTRICTIVE FOR ALL TO public USING (public.is_family()) WITH CHECK (public.is_family());
CREATE POLICY "famille seulement" ON public.memory_reactions AS RESTRICTIVE FOR ALL TO public USING (public.is_family()) WITH CHECK (public.is_family());
CREATE POLICY "famille seulement" ON public.teachings AS RESTRICTIVE FOR ALL TO public USING (public.is_family()) WITH CHECK (public.is_family());
CREATE POLICY "famille seulement" ON public.teaching_comments AS RESTRICTIVE FOR ALL TO public USING (public.is_family()) WITH CHECK (public.is_family());
CREATE POLICY "famille seulement" ON storage.objects AS RESTRICTIVE FOR ALL TO public USING (public.is_family()) WITH CHECK (public.is_family());

-- Partie Association : membres seulement.
CREATE POLICY "membres seulement" ON public.association_receptions AS RESTRICTIVE FOR ALL TO public USING (public.is_member()) WITH CHECK (public.is_member());
CREATE POLICY "membres seulement" ON public.association_meditations AS RESTRICTIVE FOR ALL TO public USING (public.is_member()) WITH CHECK (public.is_member());
CREATE POLICY "membres seulement" ON public.association_projects AS RESTRICTIVE FOR ALL TO public USING (public.is_member()) WITH CHECK (public.is_member());
CREATE POLICY "membres seulement" ON public.reception_media AS RESTRICTIVE FOR ALL TO public USING (public.is_member()) WITH CHECK (public.is_member());
CREATE POLICY "souvenirs rencontres membres seulement" ON storage.objects AS RESTRICTIVE FOR ALL TO public
  USING (bucket_id <> 'reception-media' OR public.is_member())
  WITH CHECK (bucket_id <> 'reception-media' OR public.is_member());

-- Plus aucun accès sans connexion.
REVOKE ALL ON public.camp_memories, public.memory_comments, public.memory_reactions, public.teachings,
  public.teaching_comments, public.association_receptions, public.association_meditations,
  public.association_projects, public.reception_media FROM anon;
REVOKE EXECUTE ON FUNCTION public.submit_photo_faces, public.enroll_person, public.list_people, public.person_photo_keys,
  public.delete_person, public.rename_person, public.admin_unanalyzed, public.toggle_teaching_like(uuid, text) FROM anon;

-- --- 5. Rôles du bureau -----------------------------------------------------
-- Finances : lues par les membres, tenues par la trésorière et la vice-trésorière.
DROP POLICY "finances lecture admin" ON public.association_finance_entries;
DROP POLICY "finances ajout admin" ON public.association_finance_entries;
DROP POLICY "finances modif admin" ON public.association_finance_entries;
DROP POLICY "finances suppr admin" ON public.association_finance_entries;
CREATE POLICY "finances lecture membres" ON public.association_finance_entries FOR SELECT TO authenticated USING (public.is_member());
CREATE POLICY "finances ajout tresorerie" ON public.association_finance_entries FOR INSERT TO authenticated WITH CHECK (public.has_role('tresorier'));
CREATE POLICY "finances modif tresorerie" ON public.association_finance_entries FOR UPDATE TO authenticated USING (public.has_role('tresorier')) WITH CHECK (public.has_role('tresorier'));
CREATE POLICY "finances suppr tresorerie" ON public.association_finance_entries FOR DELETE TO authenticated USING (public.has_role('tresorier'));

-- L'ancien code des finances n'est plus utile : les membres sont connectés.
DROP FUNCTION public.finance_with_code(text);
DROP FUNCTION public.set_finance_code(text);
DROP FUNCTION public.finance_code_is_set();
DROP TABLE public.association_secrets;
DROP TABLE public.finance_code_failures;

-- Rencontres, bilans et souvenirs : tenus par le secrétaire et la vice-secrétaire.
DROP POLICY "receptions ajout admin" ON public.association_receptions;
DROP POLICY "receptions modif admin" ON public.association_receptions;
DROP POLICY "receptions suppr admin" ON public.association_receptions;
CREATE POLICY "receptions ajout secretariat" ON public.association_receptions FOR INSERT TO authenticated WITH CHECK (public.has_role('secretaire'));
CREATE POLICY "receptions modif secretariat" ON public.association_receptions FOR UPDATE TO authenticated USING (public.has_role('secretaire')) WITH CHECK (public.has_role('secretaire'));
CREATE POLICY "receptions suppr secretariat" ON public.association_receptions FOR DELETE TO authenticated USING (public.has_role('secretaire'));

DROP POLICY "souvenirs ajout admin" ON public.reception_media;
DROP POLICY "souvenirs modif admin" ON public.reception_media;
DROP POLICY "souvenirs suppr admin" ON public.reception_media;
CREATE POLICY "souvenirs ajout secretariat" ON public.reception_media FOR INSERT TO authenticated WITH CHECK (
  public.has_role('secretaire') AND EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'reception-media' AND name = path));
CREATE POLICY "souvenirs modif secretariat" ON public.reception_media FOR UPDATE TO authenticated USING (public.has_role('secretaire')) WITH CHECK (public.has_role('secretaire'));
CREATE POLICY "souvenirs suppr secretariat" ON public.reception_media FOR DELETE TO authenticated USING (public.has_role('secretaire'));

DROP POLICY "Admin uploads reception media" ON storage.objects;
DROP POLICY "Admin deletes reception media" ON storage.objects;
CREATE POLICY "Secretariat uploads reception media" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'reception-media' AND public.has_role('secretaire')
    AND name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|mp4|webm|mov)$');
CREATE POLICY "Secretariat deletes reception media" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'reception-media' AND public.has_role('secretaire'));

-- --- 6. Les 8 familles et les 17 membres --------------------------------------
-- Les accès (identifiant + PIN) se créent ensuite depuis /admin > Comptes.
INSERT INTO public.families (id, name) VALUES
  (1, 'Famille Peha'), (2, 'Famille Amougui'), (3, 'Famille Mboui'), (4, 'Famille Amoa'),
  (5, 'Famille Ngan Bilong'), (6, 'Famille Ella'), (7, 'Famille Bilong'), (8, 'Famille Godwe')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.members (username, full_name, family_id, title, roles, sort_order) VALUES
  ('jeanpaul',  'Peha Jean Paul',                    1, '',                      '{}',                       1),
  ('hanna',     'Ngo Bilong Hanna épse Peha',        1, '',                      '{}',                       2),
  ('alex',      'Alex Amougui',                      2, 'Chef de brigade',       '{}',                       1),
  ('georgette', 'Ngo Bilong Georgette ép. Amougui',  2, '',                      '{}',                       2),
  ('etienne',   'Mboui Bilong Étienne',              3, 'Président',             '{}',                       1),
  ('linda',     'Achua Linda épse Mboui',            3, '',                      '{}',                       2),
  ('pascal',    'Pascal Amoa',                       4, '',                      '{}',                       1),
  ('adele',     'Ngo Bilong Adèle épse Amoa',        4, 'Vice-trésorière',       '{tresorier}',              2),
  ('jeand',     'Ngan Bilong Jean D.',               5, '',                      '{}',                       1),
  ('carine',    'Tagne Carine',                      5, '',                      '{}',                       2),
  ('christian', 'Ella Nnoko Christian',              6, '',                      '{}',                       1),
  ('sara',      'Ngo Bilong Sara épse Ella',         6, 'Trésorière',            '{tresorier,encadreur}',    2),
  ('josue',     'Bilong Josué Armand',               7, 'Secrétaire',            '{secretaire,encadreur}',   1),
  ('djanteng',  'Djanteng P. épse Bilong',           7, '',                      '{}',                       2),
  ('isaac',     'Isaac Godwe',                       8, '',                      '{}',                       1),
  ('tabita',    'Ngo Bilong Tabita Dalhem épse Godwe', 8, 'Vice-secrétaire',     '{secretaire}',             2),
  ('mamasara',  'Mme Bilong née Ngo Ngon Sara',      NULL, 'Présidente d''honneur', '{}',                    0)
ON CONFLICT (username) DO NOTHING;

-- ===== 0011 : enseignements, méditation du jour, annonces, Art et passion =====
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
