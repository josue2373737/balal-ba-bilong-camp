-- ===== 0012 : discussion en direct sous chaque enseignement =====
-- À exécuter après 0011. N'ajoute qu'une table : rien d'existant n'est modifié ni effacé.
-- Toute la famille (code familial ou compte) lit et écrit ; on voit les 30 derniers jours.
-- Le badge « Encadreur » / « Admin » et le nom des membres connectés sont fixés par la base,
-- pour que personne ne puisse se faire passer pour un encadreur en tapant son nom.

CREATE TABLE public.teaching_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teaching_id uuid NOT NULL REFERENCES public.teachings(id) ON DELETE CASCADE,
  author_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  author_name text NOT NULL,
  author_role text CHECK (author_role IN ('admin', 'encadreur')),
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chat_message_lengths CHECK (
    char_length(btrim(author_name)) BETWEEN 1 AND 60
    AND char_length(btrim(body)) BETWEEN 1 AND 1000)
);
CREATE INDEX teaching_chat_by_teaching ON public.teaching_chat_messages (teaching_id, created_at);

-- Fixe l'auteur, son badge et l'heure côté serveur (les valeurs envoyées par le téléphone sont ignorées).
CREATE FUNCTION public.prepare_chat_message() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE member_name text;
BEGIN
  NEW.author_id := auth.uid();
  NEW.created_at := now();
  NEW.body := btrim(NEW.body);
  SELECT full_name INTO member_name FROM public.members WHERE user_id = auth.uid();
  NEW.author_name := btrim(COALESCE(member_name, NEW.author_name));
  NEW.author_role := CASE
    WHEN public.is_admin() THEN 'admin'
    WHEN public.is_teacher() THEN 'encadreur'
    ELSE NULL END;
  RETURN NEW;
END; $$;
CREATE TRIGGER prepare_chat_message BEFORE INSERT ON public.teaching_chat_messages
  FOR EACH ROW EXECUTE FUNCTION public.prepare_chat_message();

-- Les messages de plus de 30 jours sont effacés au fil de l'eau (pas besoin de tâche planifiée).
CREATE FUNCTION public.purge_old_chat_messages() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.teaching_chat_messages
   WHERE teaching_id = NEW.teaching_id AND created_at < now() - interval '30 days';
  RETURN NULL;
END; $$;
CREATE TRIGGER purge_old_chat_messages AFTER INSERT ON public.teaching_chat_messages
  FOR EACH ROW EXECUTE FUNCTION public.purge_old_chat_messages();

ALTER TABLE public.teaching_chat_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.teaching_chat_messages FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.teaching_chat_messages TO authenticated;
GRANT ALL ON public.teaching_chat_messages TO service_role;

CREATE POLICY "chat lisible par la famille" ON public.teaching_chat_messages FOR SELECT TO authenticated
  USING (public.is_family()
    AND created_at > now() - interval '30 days'
    AND EXISTS (SELECT 1 FROM public.teachings t WHERE t.id = teaching_id AND t.status = 'published'));
CREATE POLICY "chat ouvert a la famille" ON public.teaching_chat_messages FOR INSERT TO authenticated
  WITH CHECK (public.is_family()
    AND EXISTS (SELECT 1 FROM public.teachings t WHERE t.id = teaching_id AND t.status = 'published'));
CREATE POLICY "chat modere par les encadreurs" ON public.teaching_chat_messages FOR DELETE TO authenticated
  USING (public.is_teacher());

-- Messages en direct (Supabase Realtime respecte les droits ci-dessus).
ALTER PUBLICATION supabase_realtime ADD TABLE public.teaching_chat_messages;
