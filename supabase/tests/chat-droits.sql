-- Test des droits de la discussion des enseignements sur la VRAIE base, sans rien y laisser.
-- À exécuter APRÈS 0012, dans l'éditeur SQL de Supabase. Le script finit par une « erreur »
-- RAPPORT qui annule tout ce qu'il a créé. Chaque ligne doit commencer par OK.
DO $test$
DECLARE
  fam uuid := (SELECT family_user_id FROM public.app_settings LIMIT 1);
  adm uuid := (SELECT user_id FROM public.app_admins LIMIT 1);
  tea uuid := (SELECT m.user_id FROM public.members m WHERE m.user_id IS NOT NULL AND 'encadreur' = ANY (m.roles)
               AND NOT EXISTS (SELECT 1 FROM public.app_admins a WHERE a.user_id = m.user_id) LIMIT 1);
  mem uuid := (SELECT m.user_id FROM public.members m WHERE m.user_id IS NOT NULL AND NOT ('encadreur' = ANY (m.roles))
               AND NOT EXISTS (SELECT 1 FROM public.app_admins a WHERE a.user_id = m.user_id)
               AND NOT EXISTS (SELECT 1 FROM public.app_moderators x WHERE x.user_id = m.user_id) LIMIT 1);
  mem_name text; tea_name text;
  t_pub uuid := gen_random_uuid(); t_draft uuid := gen_random_uuid();
  m_fam uuid := gen_random_uuid(); m_mem uuid := gen_random_uuid(); m_tea uuid := gen_random_uuid();
  m_adm uuid := gen_random_uuid(); m_old uuid := gen_random_uuid();
  r text := E'\n'; n int; rec record;
BEGIN
  IF fam IS NULL OR adm IS NULL OR tea IS NULL OR mem IS NULL THEN
    RAISE EXCEPTION 'Il faut un compte famille, un admin, un encadreur et un membre sans rôle.';
  END IF;
  SELECT full_name INTO mem_name FROM public.members WHERE user_id = mem;
  SELECT full_name INTO tea_name FROM public.members WHERE user_id = tea;
  INSERT INTO public.teachings (id, edition_year, day_number, title, author_id, status, published_at, body)
    VALUES (t_pub, 2026, 1, 'Test chat', adm, 'published', now(), ''),
           (t_draft, 2026, 2, 'Brouillon', adm, 'draft', NULL, '');

  -- Famille
  PERFORM set_config('request.jwt.claims', json_build_object('sub', fam, 'role','authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  BEGIN
    INSERT INTO public.teaching_chat_messages (id, teaching_id, author_name, body, author_role, author_id, created_at)
      VALUES (m_fam, t_pub, ' Sara ', ' Gloire à Dieu ', 'encadreur', adm, now() - interval '90 days');
    r := r || 'OK  1 famille écrit dans la discussion' || E'\n';
  EXCEPTION WHEN others THEN r := r || 'ECHEC 1 famille ne peut pas écrire : ' || SQLERRM || E'\n'; END;
  SELECT count(*) INTO n FROM public.teaching_chat_messages WHERE id = m_fam;
  r := r || CASE WHEN n=1 THEN 'OK  2 famille lit la discussion' ELSE 'ECHEC 2 famille ne voit pas les messages' END || E'\n';
  BEGIN INSERT INTO public.teaching_chat_messages (teaching_id, author_name, body) VALUES (t_draft, 'Sara', 'x');
    r := r || 'ECHEC 3 message accepté sur un brouillon' || E'\n';
  EXCEPTION WHEN others THEN r := r || 'OK  3 pas de discussion sur un enseignement non publié' || E'\n'; END;
  BEGIN INSERT INTO public.teaching_chat_messages (teaching_id, author_name, body) VALUES (t_pub, 'Sara', '   ');
    r := r || 'ECHEC 4 message vide accepté' || E'\n';
  EXCEPTION WHEN others THEN r := r || 'OK  4 message vide refusé' || E'\n'; END;
  BEGIN INSERT INTO public.teaching_chat_messages (teaching_id, author_name, body) VALUES (t_pub, 'Sara', repeat('a', 1001));
    r := r || 'ECHEC 5 message de 1001 caractères accepté' || E'\n';
  EXCEPTION WHEN others THEN r := r || 'OK  5 message trop long refusé' || E'\n'; END;
  BEGIN INSERT INTO public.teaching_chat_messages (teaching_id, author_name, body) VALUES (t_pub, '  ', 'Salut');
    r := r || 'ECHEC 5b message sans prénom accepté' || E'\n';
  EXCEPTION WHEN others THEN r := r || 'OK 5b message sans prénom refusé' || E'\n'; END;
  DELETE FROM public.teaching_chat_messages WHERE id = m_fam; GET DIAGNOSTICS n = ROW_COUNT;
  r := r || CASE WHEN n=0 THEN 'OK  6 famille ne peut pas supprimer' ELSE 'ECHEC 6 famille a supprimé' END || E'\n';
  BEGIN UPDATE public.teaching_chat_messages SET body = 'modifié' WHERE id = m_fam; GET DIAGNOSTICS n = ROW_COUNT;
    r := r || CASE WHEN n=0 THEN 'OK  7 personne ne peut modifier un message' ELSE 'ECHEC 7 message modifié' END || E'\n';
  EXCEPTION WHEN others THEN r := r || 'OK  7 personne ne peut modifier un message' || E'\n'; END;

  -- Membre sans rôle qui tape le nom d'un encadreur
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', mem, 'role','authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  INSERT INTO public.teaching_chat_messages (id, teaching_id, author_name, body) VALUES (m_mem, t_pub, 'Bilong Josué', 'Bonjour');

  -- Encadreur
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', tea, 'role','authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  INSERT INTO public.teaching_chat_messages (id, teaching_id, author_name, body) VALUES (m_tea, t_pub, 'x', 'Bienvenue à tous');

  -- Admin
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', adm, 'role','authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  INSERT INTO public.teaching_chat_messages (id, teaching_id, author_name, body) VALUES (m_adm, t_pub, 'Josue', 'Message admin');

  RESET ROLE;
  SELECT * INTO rec FROM public.teaching_chat_messages WHERE id = m_fam;
  r := r || CASE WHEN rec.author_role IS NULL AND rec.author_id = fam AND rec.created_at > now() - interval '1 minute'
                  AND rec.author_name = 'Sara' AND rec.body = 'Gloire à Dieu'
    THEN 'OK  8 famille : pas de badge, auteur et heure fixés par la base (tentatives de triche ignorées)'
    ELSE 'ECHEC 8 ' || row_to_json(rec)::text END || E'\n';
  SELECT * INTO rec FROM public.teaching_chat_messages WHERE id = m_mem;
  r := r || CASE WHEN rec.author_role IS NULL AND rec.author_name = mem_name
    THEN 'OK  9 membre : son vrai nom remplace le nom tapé, pas de badge'
    ELSE 'ECHEC 9 ' || row_to_json(rec)::text END || E'\n';
  SELECT * INTO rec FROM public.teaching_chat_messages WHERE id = m_tea;
  r := r || CASE WHEN rec.author_role = 'encadreur' AND rec.author_name = tea_name
    THEN 'OK 10 encadreur : badge « Encadreur » et son vrai nom'
    ELSE 'ECHEC 10 ' || row_to_json(rec)::text END || E'\n';
  SELECT * INTO rec FROM public.teaching_chat_messages WHERE id = m_adm;
  r := r || CASE WHEN rec.author_role = 'admin' THEN 'OK 11 admin : badge « Admin »' ELSE 'ECHEC 11 ' || row_to_json(rec)::text END || E'\n';

  -- Encadreur modère
  PERFORM set_config('request.jwt.claims', json_build_object('sub', tea, 'role','authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  DELETE FROM public.teaching_chat_messages WHERE id = m_mem; GET DIAGNOSTICS n = ROW_COUNT;
  r := r || CASE WHEN n=1 THEN 'OK 12 encadreur supprime un message' ELSE 'ECHEC 12 encadreur ne peut pas supprimer' END || E'\n';
  -- Membre sans rôle ne modère pas
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', mem, 'role','authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  DELETE FROM public.teaching_chat_messages WHERE id = m_tea; GET DIAGNOSTICS n = ROW_COUNT;
  r := r || CASE WHEN n=0 THEN 'OK 13 membre sans rôle ne peut pas supprimer' ELSE 'ECHEC 13 membre a supprimé' END || E'\n';
  -- Admin modère
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', adm, 'role','authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  DELETE FROM public.teaching_chat_messages WHERE id = m_tea; GET DIAGNOSTICS n = ROW_COUNT;
  r := r || CASE WHEN n=1 THEN 'OK 14 admin supprime un message' ELSE 'ECHEC 14 admin ne peut pas supprimer' END || E'\n';

  -- Visiteur sans code
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('role','anon')::text, true);
  SET LOCAL ROLE anon;
  BEGIN SELECT count(*) INTO n FROM public.teaching_chat_messages;
    r := r || CASE WHEN n=0 THEN 'OK 15 visiteur sans code : aucun message' ELSE 'ECHEC 15 visiteur lit la discussion' END || E'\n';
  EXCEPTION WHEN others THEN r := r || 'OK 15 visiteur sans code : accès refusé' || E'\n'; END;
  BEGIN INSERT INTO public.teaching_chat_messages (teaching_id, author_name, body) VALUES (t_pub, 'Intrus', 'Hello');
    r := r || 'ECHEC 16 visiteur a écrit' || E'\n';
  EXCEPTION WHEN others THEN r := r || 'OK 16 visiteur sans code ne peut pas écrire' || E'\n'; END;

  -- Historique de 30 jours
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', adm, 'role','authenticated')::text, true);
  INSERT INTO public.teaching_chat_messages (id, teaching_id, author_name, body) VALUES (m_old, t_pub, 'Ancien', 'Vieux message');
  UPDATE public.teaching_chat_messages SET created_at = now() - interval '31 days' WHERE id = m_old;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', fam, 'role','authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO n FROM public.teaching_chat_messages WHERE id = m_old;
  r := r || CASE WHEN n=0 THEN 'OK 17 message de plus de 30 jours masqué' ELSE 'ECHEC 17 vieux message visible' END || E'\n';
  INSERT INTO public.teaching_chat_messages (teaching_id, author_name, body) VALUES (t_pub, 'Sara', 'Nouveau');
  RESET ROLE;
  SELECT count(*) INTO n FROM public.teaching_chat_messages WHERE id = m_old;
  r := r || CASE WHEN n=0 THEN 'OK 18 message de plus de 30 jours effacé automatiquement' ELSE 'ECHEC 18 vieux message conservé' END || E'\n';

  -- Temps réel et suppression de l'enseignement
  SELECT count(*) INTO n FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'teaching_chat_messages';
  r := r || CASE WHEN n=1 THEN 'OK 19 messages diffusés en direct (Realtime)' ELSE 'ECHEC 19 table absente du temps réel' END || E'\n';
  DELETE FROM public.teachings WHERE id = t_pub;
  SELECT count(*) INTO n FROM public.teaching_chat_messages WHERE teaching_id = t_pub;
  r := r || CASE WHEN n=0 THEN 'OK 20 enseignement supprimé : sa discussion aussi' ELSE 'ECHEC 20 messages orphelins' END || E'\n';

  RAISE EXCEPTION 'RAPPORT (tout est annulé) :%', r;
END $test$;
