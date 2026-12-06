-- ===== 0013 : lives des encadreurs =====
-- À exécuter après 0012. N'ajoute qu'une table : rien d'existant n'est modifié ni effacé.
-- La vidéo passe par LiveKit ; cette table sert seulement à savoir s'il y a un live en cours
-- (bandeau « En direct »). Seule la fonction serveur « live » (clé service) écrit dedans,
-- après avoir vérifié que la personne est encadreur.

CREATE TABLE public.lives (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  host_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  host_name text NOT NULL CHECK (char_length(btrim(host_name)) BETWEEN 1 AND 80),
  room_name text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'live' CHECK (status IN ('live', 'ended')),
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  CONSTRAINT live_end_coherent CHECK ((status = 'ended') = (ended_at IS NOT NULL))
);
-- Un seul live à la fois.
CREATE UNIQUE INDEX one_live_at_a_time ON public.lives (status) WHERE status = 'live';

ALTER TABLE public.lives ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.lives FROM anon, authenticated;
GRANT SELECT ON public.lives TO authenticated;
GRANT ALL ON public.lives TO service_role;

CREATE POLICY "lives visibles par la famille" ON public.lives FOR SELECT TO authenticated
  USING (public.is_family());

-- Le bandeau « En direct » apparaît et disparaît tout seul.
ALTER PUBLICATION supabase_realtime ADD TABLE public.lives;
