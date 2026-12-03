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

## Déployer (Cloudflare Workers, depuis GitHub)
- Build command : `npm install --legacy-peer-deps && npm run build`
- Variables à définir : `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`

## Base de données
Le schéma complet est dans `supabase/setup-complet.sql` (à exécuter une fois dans l'éditeur SQL d'un nouveau projet Supabase), puis créer un utilisateur dans Authentication et l'ajouter à `app_admins`.
