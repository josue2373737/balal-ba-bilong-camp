# Immersive Digital Family : système visuel de Mahol Ma Ndap

L'idée : **l'album de famille en apesanteur**. Les vraies photos de la famille flottent comme des tirages papier dans une nuit indigo, éclairées par une aube dorée. L'interface reste claire et lisible ; la profondeur sert à mettre en scène, jamais à compliquer la navigation.

## Couleurs (palette d'origine conservée)

| Rôle | Variable | Valeur |
| --- | --- | --- |
| Indigo principal | `--primary` | `oklch(0.36 0.17 279)` (≈ #2E3192) |
| Or soleil (accent) | `--accent` | `oklch(0.84 0.17 87)` |
| Encre (texte) | `--foreground` | `oklch(0.22 0.06 279)` |
| Brume lavande (fonds) | `--background`, `--secondary` | `oklch(0.987 0.005 280)`, `oklch(0.953 0.018 280)` |
| Nuit (nuance dérivée, même teinte) | `--night` | `oklch(0.17 0.075 279)` |

Aucune couleur nouvelle : la nuit est un indigo plus profond, la lumière est l'or de l'accent, le verre est la brume rendue transparente.

## Typographie

- **Bricolage Grotesque** : titres, très serrés (`tracking -0.04em`, interlignage 0.82 à 0.9) pour les grands titres de scène.
- **Figtree** : texte courant.
- **Literata italique** (classe `.scripture`) : uniquement pour les versets bibliques. La Parole a sa propre voix.

## Briques réutilisables (`src/styles.css`)

| Classe | Usage |
| --- | --- |
| `.night-stage` + `.grain` | Scène sombre avec lueur d'aube et grain photo (héros, pied de page, encarts) |
| `.glass` / `.glass-night` | Verre clair sur fond clair ou photo ; verre sombre sur la nuit |
| `.print` | Tirage photo : marge blanche, ombre de contact + ombre portée, reflet satiné |
| `.ticket` | Billet doré à encoches pour la prochaine date (réception, camp) |
| `.display-lit` | Titre dont chaque ligne capte la lumière dorée par le bas |
| `.tilt` + `.tilt-glare` | Carte qui s'incline en 3D sous la souris (avec `useTilt`) |
| `.gold-underline` | Soulignement doré qui se dessine au survol |
| `.press` | Micro-interaction des boutons (léger soulèvement, enfoncement au clic) |

## Composants

- `components/immersive/FloatingPrints.tsx` : tirages suspendus à plusieurs profondeurs (flou de profondeur pour les lointains, parallaxe souris + défilement, dérive lente). Positions séparées pour mobile (`m`) ; un tirage sans `m` est masqué sur mobile.
- `components/immersive/RubriqueIndex.tsx` : sommaire éditorial ; à la souris, un tirage suit le curseur.
- `components/immersive/MemoryStrip.tsx` : pile de tirages qui se posent au défilement.
- `hooks/use-parallax.ts`, `hooks/use-tilt.ts` : une seule boucle `requestAnimationFrame`, arrêtée hors écran.

## Mouvement

- Un seul moment orchestré par page (arrivée du héros), puis des apparitions au défilement en CSS pur (`.reveal`, `.reveal-print`, via `animation-timeline: view()` ; les navigateurs sans support affichent simplement le contenu).
- Transitions entre pages : API View Transitions, activée dans `router.tsx` (`defaultViewTransition`).
- Tout est coupé si l'appareil demande moins d'animations ; la parallaxe et l'inclinaison ne s'activent qu'avec une souris.
- Aucune dépendance ajoutée (pas de Three.js, GSAP ni Framer Motion) : la 3D est en CSS (perspective, `translate3d`), plus léger sur les téléphones et les connexions mobiles.
