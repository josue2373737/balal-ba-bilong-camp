-- Test des droits de la table des lives sur la VRAIE base, sans rien y laisser.
-- À exécuter APRÈS 0013, dans l'éditeur SQL de Supabase. Le script finit par une « erreur »
-- RAPPORT qui annule tout ce qu'il a créé. Chaque ligne doit commencer par OK.
DO $test$
DECLARE
  fam uuid := (SELECT family_user_id FROM public.app_settings LIMIT 1);
  adm uuid := (SELECT user_id FROM public.app_admins LIMIT 1);
  tea uuid := (SELECT m.user_id FROM public.members m WHERE m.user_id IS NOT NULL AND 'encadreur' = ANY (m.roles) LIMIT 1);
  l1 uuid := gen_random_uuid();
  r text := E'\n'; n int;
BEGIN
  IF fam IS NULL OR adm IS NULL OR tea IS NULL THEN
    RAISE EXCEPTION 'Il faut un compte famille, un admin et un encadreur.';
  END IF;

  -- La fonction serveur (clé service) crée le live
  SET LOCAL ROLE service_role;
  BEGIN INSERT INTO public.lives (id, title, host_id, host_name, room_name) VALUES (l1, 'Veillée', tea, 'Encadreur', 'live-test-1');
    r := r || 'OK  1 la fonction serveur crée un live' || E'\n';
  EXCEPTION WHEN others THEN r := r || 'ECHEC 1 création refusée : ' || SQLERRM || E'\n'; END;
  BEGIN INSERT INTO public.lives (title, host_id, host_name, room_name) VALUES ('Deuxième', tea, 'Encadreur', 'live-test-2');
    r := r || 'ECHEC 2 deux lives en même temps acceptés' || E'\n';
  EXCEPTION WHEN others THEN r := r || 'OK  2 un seul live à la fois' || E'\n'; END;
  BEGIN UPDATE public.lives SET status = 'ended' WHERE id = l1;
    r := r || 'ECHEC 3 live terminé sans heure de fin' || E'\n';
  EXCEPTION WHEN others THEN r := r || 'OK  3 un live terminé a forcément une heure de fin' || E'\n'; END;
  BEGIN INSERT INTO public.lives (title, host_id, host_name, room_name, status, ended_at) VALUES ('  ', tea, 'E', 'live-test-3', 'ended', now());
    r := r || 'ECHEC 4 titre vide accepté' || E'\n';
  EXCEPTION WHEN others THEN r := r || 'OK  4 titre obligatoire' || E'\n'; END;
  RESET ROLE;

  -- Famille
  PERFORM set_config('request.jwt.claims', json_build_object('sub', fam, 'role','authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO n FROM public.lives WHERE id = l1 AND status = 'live';
  r := r || CASE WHEN n=1 THEN 'OK  5 la famille voit le live en cours (bandeau « En direct »)' ELSE 'ECHEC 5 live invisible' END || E'\n';
  BEGIN INSERT INTO public.lives (title, host_id, host_name, room_name) VALUES ('Pirate', fam, 'X', 'live-pirate');
    r := r || 'ECHEC 6 la famille a créé un live' || E'\n';
  EXCEPTION WHEN others THEN r := r || 'OK  6 la famille ne peut pas créer de live directement' || E'\n'; END;
  BEGIN UPDATE public.lives SET title = 'Modifié' WHERE id = l1; GET DIAGNOSTICS n = ROW_COUNT;
    r := r || CASE WHEN n=0 THEN 'OK  7 la famille ne peut pas modifier un live' ELSE 'ECHEC 7 live modifié' END || E'\n';
  EXCEPTION WHEN others THEN r := r || 'OK  7 la famille ne peut pas modifier un live' || E'\n'; END;
  BEGIN DELETE FROM public.lives WHERE id = l1; GET DIAGNOSTICS n = ROW_COUNT;
    r := r || CASE WHEN n=0 THEN 'OK  8 la famille ne peut pas supprimer un live' ELSE 'ECHEC 8 live supprimé' END || E'\n';
  EXCEPTION WHEN others THEN r := r || 'OK  8 la famille ne peut pas supprimer un live' || E'\n'; END;

  -- Encadreur : passe obligatoirement par la fonction serveur
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', tea, 'role','authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  BEGIN UPDATE public.lives SET status = 'ended', ended_at = now() WHERE id = l1; GET DIAGNOSTICS n = ROW_COUNT;
    r := r || CASE WHEN n=0 THEN 'OK  9 même un encadreur passe par la fonction serveur (pas d''écriture directe)' ELSE 'ECHEC 9 écriture directe' END || E'\n';
  EXCEPTION WHEN others THEN r := r || 'OK  9 même un encadreur passe par la fonction serveur (pas d''écriture directe)' || E'\n'; END;

  -- Visiteur sans code
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('role','anon')::text, true);
  SET LOCAL ROLE anon;
  BEGIN SELECT count(*) INTO n FROM public.lives;
    r := r || CASE WHEN n=0 THEN 'OK 10 visiteur sans code : aucun live visible' ELSE 'ECHEC 10 visiteur voit les lives' END || E'\n';
  EXCEPTION WHEN others THEN r := r || 'OK 10 visiteur sans code : accès refusé' || E'\n'; END;

  -- Fin du live par la fonction serveur, puis un nouveau live est possible
  RESET ROLE;
  SET LOCAL ROLE service_role;
  UPDATE public.lives SET status = 'ended', ended_at = now() WHERE id = l1;
  BEGIN INSERT INTO public.lives (title, host_id, host_name, room_name) VALUES ('Suivant', tea, 'Encadreur', 'live-test-4');
    r := r || 'OK 11 une fois le live terminé, on peut en lancer un autre' || E'\n';
  EXCEPTION WHEN others THEN r := r || 'ECHEC 11 nouveau live refusé : ' || SQLERRM || E'\n'; END;
  RESET ROLE;

  SELECT count(*) INTO n FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'lives';
  r := r || CASE WHEN n=1 THEN 'OK 12 le bandeau « En direct » est mis à jour en direct (Realtime)' ELSE 'ECHEC 12 table absente du temps réel' END || E'\n';

  RAISE EXCEPTION 'RAPPORT (tout est annulé) :%', r;
END $test$;
