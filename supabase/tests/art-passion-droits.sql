-- Test des droits Art et passion sur la VRAIE base, sans rien y laisser.
-- À coller dans l'éditeur SQL de Supabase. Le script finit volontairement par une
-- « erreur » qui affiche le RAPPORT : c'est elle qui annule tout ce qui a été créé.
-- Chaque ligne doit commencer par OK. Une ligne ECHEC signale un problème de droits.
DO $$
DECLARE
  fam uuid := (SELECT family_user_id FROM public.app_settings LIMIT 1);
  adm uuid := (SELECT user_id FROM public.app_admins LIMIT 1);
  mem uuid := (SELECT m.user_id FROM public.members m
               WHERE m.user_id IS NOT NULL
                 AND NOT EXISTS (SELECT 1 FROM public.app_admins a WHERE a.user_id = m.user_id)
               LIMIT 1);
  r text := E'\n';
  p1 text := gen_random_uuid()::text || '.mp4';
  p2 text := gen_random_uuid()::text || '.mp4';
  pid uuid := gen_random_uuid(); n int; res jsonb;
BEGIN
  IF fam IS NULL OR adm IS NULL OR mem IS NULL THEN
    RAISE EXCEPTION 'Il faut un compte famille, un admin et au moins un membre non admin.';
  END IF;

  -- Famille (code familial)
  PERFORM set_config('request.jwt.claims', json_build_object('sub', fam, 'role','authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  BEGIN INSERT INTO storage.objects(bucket_id, name) VALUES ('passion-videos', p1); r := r || 'OK  1 famille envoie une vidéo (nom valide)' || E'\n';
  EXCEPTION WHEN others THEN r := r || 'ECHEC 1 famille envoie une vidéo : ' || SQLERRM || E'\n'; END;
  BEGIN INSERT INTO storage.objects(bucket_id, name) VALUES ('passion-videos', '../pirate.exe'); r := r || 'ECHEC 2 nom de fichier libre accepté' || E'\n';
  EXCEPTION WHEN others THEN r := r || 'OK  2 nom de fichier non conforme refusé' || E'\n'; END;
  -- Comme l'application : insertion sans demander la ligne en retour (elle est invisible tant qu'elle est en attente).
  BEGIN INSERT INTO public.passions(id,author_name,title,video_path,duration_s) VALUES (pid,'Test','Test',p1,42.4); r := r || 'OK  3 famille partage sa passion (en attente)' || E'\n';
  EXCEPTION WHEN others THEN r := r || 'ECHEC 3 partage refusé : ' || SQLERRM || E'\n'; END;
  BEGIN INSERT INTO public.passions(author_name,title,video_path,duration_s,status,approved_at) VALUES ('T','T',p1,10,'approved',now()); r := r || 'ECHEC 4 famille publie sans validation' || E'\n';
  EXCEPTION WHEN others THEN r := r || 'OK  4 impossible de publier déjà « validée »' || E'\n'; END;
  BEGIN INSERT INTO public.passions(author_name,title,video_path,duration_s,likes_count) VALUES ('T','T',p1,10,500); r := r || 'ECHEC 4b faux cœurs acceptés' || E'\n';
  EXCEPTION WHEN others THEN r := r || 'OK 4b impossible de partir avec de faux « J''admire »' || E'\n'; END;
  BEGIN INSERT INTO public.passions(author_name,title,video_path,duration_s) VALUES ('T','T',gen_random_uuid()::text||'.mp4',10); r := r || 'ECHEC 5 fiche sans vidéo acceptée' || E'\n';
  EXCEPTION WHEN others THEN r := r || 'OK  5 fiche sans vidéo envoyée refusée' || E'\n'; END;
  BEGIN INSERT INTO storage.objects(bucket_id, name) VALUES ('passion-videos', p2);
    INSERT INTO public.passions(author_name,title,video_path,duration_s) VALUES ('T','T',p2,75); r := r || 'ECHEC 6 vidéo de 75 s acceptée' || E'\n';
  EXCEPTION WHEN others THEN r := r || 'OK  6 vidéo de 75 s refusée par la base' || E'\n'; END;
  SELECT count(*) INTO n FROM public.passions WHERE id = pid;
  r := r || CASE WHEN n=0 THEN 'OK  7 vidéo en attente invisible pour la famille' ELSE 'ECHEC 7 vidéo en attente visible' END || E'\n';
  UPDATE public.passions SET status='approved' WHERE id = pid; GET DIAGNOSTICS n = ROW_COUNT;
  r := r || CASE WHEN n=0 THEN 'OK  8 famille ne peut pas valider' ELSE 'ECHEC 8 famille a validé' END || E'\n';
  DELETE FROM public.passions WHERE id = pid; GET DIAGNOSTICS n = ROW_COUNT;
  r := r || CASE WHEN n=0 THEN 'OK  9 famille ne peut pas supprimer' ELSE 'ECHEC 9 famille a supprimé' END || E'\n';
  BEGIN res := public.toggle_passion_like(pid, 'appareil-test'); r := r || 'ECHEC 9b « J''admire » sur une vidéo en attente : ' || res::text || E'\n';
  EXCEPTION WHEN others THEN r := r || 'OK 9b « J''admire » impossible sur une vidéo en attente' || E'\n'; END;

  -- Membre de l'association, non admin
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', mem, 'role','authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO n FROM public.passions WHERE id = pid;
  r := r || CASE WHEN n=0 THEN 'OK 10 membre (non admin) ne voit pas la vidéo en attente' ELSE 'ECHEC 10 membre voit la vidéo en attente' END || E'\n';
  UPDATE public.passions SET status='approved' WHERE id = pid; GET DIAGNOSTICS n = ROW_COUNT;
  r := r || CASE WHEN n=0 THEN 'OK 11 membre (non admin) ne peut pas valider' ELSE 'ECHEC 11 membre a validé' END || E'\n';

  -- Visiteur sans code familial
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('role','anon')::text, true);
  SET LOCAL ROLE anon;
  BEGIN SELECT count(*) INTO n FROM public.passions; r := r || CASE WHEN n=0 THEN 'OK 12 visiteur sans code : aucune vidéo' ELSE 'ECHEC 12 visiteur voit des vidéos' END || E'\n';
  EXCEPTION WHEN others THEN r := r || 'OK 12 visiteur sans code : accès refusé' || E'\n'; END;
  BEGIN INSERT INTO public.passions(author_name,title,video_path,duration_s) VALUES ('T','T',p1,10); r := r || 'ECHEC 13 visiteur a partagé' || E'\n';
  EXCEPTION WHEN others THEN r := r || 'OK 13 visiteur sans code ne peut pas partager' || E'\n'; END;
  BEGIN SELECT count(*) INTO n FROM storage.objects WHERE bucket_id='passion-videos'; r := r || CASE WHEN n=0 THEN 'OK 13b visiteur sans code : aucun fichier vidéo' ELSE 'ECHEC 13b visiteur voit les fichiers' END || E'\n';
  EXCEPTION WHEN others THEN r := r || 'OK 13b visiteur sans code : fichiers refusés' || E'\n'; END;

  -- Administrateur
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', adm, 'role','authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO n FROM public.passions WHERE id = pid AND status='pending';
  r := r || CASE WHEN n=1 THEN 'OK 14 admin voit la vidéo en attente' ELSE 'ECHEC 14 admin ne voit pas la vidéo en attente' END || E'\n';
  UPDATE public.passions SET status='approved', approved_at=now() WHERE id = pid; GET DIAGNOSTICS n = ROW_COUNT;
  r := r || CASE WHEN n=1 THEN 'OK 15 admin valide la vidéo' ELSE 'ECHEC 15 admin ne peut pas valider' END || E'\n';

  -- Famille, après validation
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', fam, 'role','authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO n FROM public.passions WHERE id = pid;
  r := r || CASE WHEN n=1 THEN 'OK 16 après validation, la famille voit la vidéo' ELSE 'ECHEC 16 vidéo validée invisible' END || E'\n';
  SELECT count(*) INTO n FROM storage.objects WHERE bucket_id='passion-videos' AND name=p1;
  r := r || CASE WHEN n=1 THEN 'OK 17 la famille peut lire le fichier vidéo' ELSE 'ECHEC 17 fichier vidéo illisible' END || E'\n';
  BEGIN res := public.toggle_passion_like(pid, 'appareil-test');
    r := r || CASE WHEN (res->>'liked')::boolean AND (res->>'likes')::int=1 THEN 'OK 18 « J''admire » : 1 cœur' ELSE 'ECHEC 18 J''admire : ' || res::text END || E'\n';
    res := public.toggle_passion_like(pid, 'appareil-test');
    r := r || CASE WHEN NOT (res->>'liked')::boolean AND (res->>'likes')::int=0 THEN 'OK 19 second appui sur le même téléphone : cœur retiré' ELSE 'ECHEC 19 : ' || res::text END || E'\n';
  EXCEPTION WHEN others THEN r := r || 'ECHEC 18 J''admire : ' || SQLERRM || E'\n'; END;

  -- Administrateur supprime
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', adm, 'role','authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  DELETE FROM public.passions WHERE id = pid; GET DIAGNOSTICS n = ROW_COUNT;
  r := r || CASE WHEN n=1 THEN 'OK 20 admin supprime la vidéo' ELSE 'ECHEC 20 admin ne peut pas supprimer' END || E'\n';

  RESET ROLE;
  RAISE EXCEPTION 'RAPPORT (tout est annulé) :%', r;
END $$;
