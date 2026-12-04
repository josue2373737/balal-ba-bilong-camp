-- ===== 0008 : section Association (méditations, projets, finances) =====
-- À exécuter une fois dans Supabase : SQL Editor > New query > coller > Run.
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
