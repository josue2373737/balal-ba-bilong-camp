# Balal ba Bilong — Camp Biblique (Mahol Ma Ndap, Mbalmayo)

Site du camp : présentation, galerie de souvenirs et albums par reconnaissance faciale.

## Technologies
TanStack Start + React 19, Tailwind 4, Supabase (base, stockage, authentification), hébergement Cloudflare.

## Développer en local
```bash
npm install --legacy-peer-deps
cp .env.example .env
npm run dev
```

## Tests unitaires
```bash
npm test          # lance tous les tests une fois
npm run test:watch  # relance les tests à chaque modification
```
Les tests (Vitest) sont à côté du code, dans `src/lib/*.test.ts` : validations des formulaires,
calculs (finances, dates, annonces), et fonctions qui parlent à Supabase (connexion, publication,
envoi de vidéos, « J'aime ») avec un faux client Supabase, sans toucher à la vraie base.

### Tests sur téléphone (de bout en bout)
```bash
npm run test:e2e
```
Ouvre la vraie page Art et passion dans Google Chrome au format téléphone (Pixel 7 et petit
écran de 360 px) : galerie, lecture, partage d'une vidéo (durée lue dans le vrai fichier),
vidéo trop longue, erreurs, « J'admire ». Supabase est simulé (`e2e/supabase-mock.ts`).
Nécessite Google Chrome installé (`npx playwright install chrome`).

### Droits sur la vraie base Supabase
Coller `supabase/tests/art-passion-droits.sql` dans l'éditeur SQL de Supabase. Il simule la
famille, un membre, l'admin et un visiteur sans code, puis annule tout. Le résultat s'affiche
comme une erreur « RAPPORT » : chaque ligne doit commencer par OK.
Même principe pour la discussion des enseignements : `supabase/tests/chat-droits.sql` (après 0012).

## Déployer (Cloudflare Workers, depuis GitHub)
- Build command : `npm install --legacy-peer-deps && npm run build`
- Variables à définir : `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`

## Base de données
Le schéma complet est dans `supabase/setup-complet.sql` (à exécuter une fois dans l'éditeur SQL d'un nouveau projet Supabase), puis créer un utilisateur dans Authentication et l'ajouter à `app_admins`.
