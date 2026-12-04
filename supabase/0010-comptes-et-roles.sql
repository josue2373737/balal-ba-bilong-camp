-- ===== 0010 : comptes, familles et rôles =====
-- À exécuter une fois dans Supabase : SQL Editor > New query > coller > Run (après 0009).
-- Après ce script, l'application n'est plus visible sans le code familial ou un compte membre.
--
-- Niveaux d'accès :
--   famille  : le compte caché « famille » (code familial partagé) ; voit tout sauf l'Association
--   membre   : une ligne dans public.members liée à un compte (identifiant + PIN) ; voit aussi l'Association
--   rôles    : tresorier (finances), secretaire (rencontres, bilans, souvenirs), encadreur (méditations, enseignements)
--   admin    : public.app_admins ; accès à tout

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
