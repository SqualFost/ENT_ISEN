# AGENTS.md — Guide pour les agents IA

Ce fichier décrit les conventions, l'architecture et les invariants à respecter avant de modifier le dépôt **ENT ISEN Méditerranée**.

## 1. Architecture & invariants critiques

- **Client-first + routes serveur minimales (`src/app/api/`)** : toutes les requêtes WebAurion partent directement du navigateur vers `API_ISEN` (`src/lib/isen-api.ts` + `src/lib/swr-cache.ts`). Les seules API Routes Next.js sont `/api/suggestions` (relais webhook Discord) et `/api/annales/*` (consultation/dépôt/téléchargement d'annales authentifiés par session WebAurion via Supabase + modération HMAC Discord avec suppression automatique du message).
- **Sécurité & session** : ne jamais persister le mot de passe utilisateur. Seuls le jeton WebAurion et le cache SWR (`localStorage`, préfixé `isen_cache_`) sont stockés localement. Les routes `/api/annales`, `/api/annales/upload-url` et `/api/annales/[id]/download` exigent une session WebAurion valide (`verifyIsenRequestAuth` ou lien de téléchargement signé court).
- **Mode Démo obligatoire** : toute nouvelle vue ou fonctionnalité doit fonctionner à la fois avec l'API réelle **et** en Mode Démo (`isDemo` dans `AuthContext`, données dans `src/lib/demo-data.ts` et `DEMO_ANNALES`).
- **Cache Stale-While-Revalidate (SWR)** : toutes les lectures API passent par `fetchWithSWR` / `useIsenResource` (`src/lib/swr-cache.ts`, `src/lib/use-isen-resource.ts`) avec gestion d'expiration de session via `handleAuthError`.

## 2. Cartographie rapide du code

| Dossier / Fichier | Rôle |
| --- | --- |
| `src/app/*/page.tsx` | Orchestrateurs de routes (chargement SWR, état de page, assemblage des sous-composants). Garder ces fichiers fins. |
| `src/app/{fonctionnalites,faq,a-propos}/` | Pages publiques 100 % SSR indexables (SEO, breadcrumbs, `FAQPage` JSON-LD, E-E-A-T SqualFost & Nitrozer). |
| `src/app/{robots,sitemap}.ts`, `not-found.tsx` | Indexation, sitemap XML et page 404 personnalisée (`noindex`). |
| `src/app/api/{annales,suggestions}/` | Routes serveur Next.js (annales Supabase + webhooks Discord + rate limiting borné). |
| `src/components/{agenda,annales,dashboard,notes,profil}/` | Sous-composants métier dédiés à chaque page (vues mobile/desktop, modales, cartes). |
| `src/components/public/` | Chrome partagé des pages publiques (`PublicPageLayout`, `PublicThemeToggle`, `FaqDetails`). |
| `src/components/layout/AppShell.tsx` | Shell principal : sidebar desktop 240 px, bottom nav mobile (cibles ≥ 44 px), bannières Démo/Hors-ligne, contexte `useShellActions()`. |
| `src/components/layout/GlobalSearchModal.tsx` | Recherche locale `⌘K` dans les données en cache / démo / annales. |
| `src/components/ui/` | Design system réutilisable (`AcademicWidgets`, `ApiErrorBanner`, `BrandLogo`, `ModalDialog`, `SegmentedControl`). |
| `src/lib/seo.ts` | Origine canonique (`APP_ORIGIN`), métadonnées publiques/privées et builders JSON-LD échappés XSS. |
| `src/lib/isen-api.ts` & `src/lib/swr-cache.ts` | Client HTTP WebAurion sérialisé par jeton + cache SWR réactif (`useCacheVersion`). |
| `src/lib/grades-engine.ts` | Moteur pur de calcul UE / ECTS / rattrapages / simulation (`computeGrades`). |
| `src/lib/agenda-parser.ts` | Parsing des événements WebAurion (`CourseColorKey`: `cm`, `td`, `tp`, `exam`, `projet`, `autre`). |
| `src/lib/date-utils.ts` | Utilitaires partagés (`getWeekBounds`, `toDateKey`, `parseFrenchDateMs`, `parseDurationMinutes`, `formatTotalMinutes`, `formatDurationShort`, `isAbsenceJustified`). |
| `src/lib/use-media-query.ts` | Hook responsive basé sur `useSyncExternalStore` (hydratation-safe React 19). |
| `src/data/structures_notes/` | Maquettes académiques (`structure.json` + accesseurs). |
| `src/types/isen.ts` | Types TypeScript des payloads API. |

## 3. Règles UI, Responsive & Design System

- **Design tokens (`src/app/globals.css`)** : utiliser systématiquement les variables CSS (`--bg-page`, `--bg-desktop`, `--bg-surface`, `--bg-elevated`, `--bg-fill`, `--border-subtle`, `--border-desktop`, `--text-primary`, `--text-secondary`, `--tint`, `--tint-text`, `--status-*`) plutôt que des couleurs en dur.
- **Thèmes Clair & Sombre OLED** : la classe `.dark` et `<meta name="color-scheme">` sont synchronisés via `ThemeContext` (avec écoute `storage` multi-onglets et retour intelligent sur `"system"`) et le script inline anti-flash dans `src/app/layout.tsx`. Toujours vérifier le contraste dans les deux modes.
- **Modales natives (`ModalDialog.tsx`)** : `<dialog>` natif Top Layer (`showModal()`), `closedby` + fallback Safari, verrouillage tactile iOS (`touchmove` non-passif sans muter `html`/`body`) et swipe-down sur mobile. Ne pas revenir à un `<div role="dialog">` manuel.
- **Pas de duplication DOM mobile/desktop pour les éléments interactifs** : quand une page a une mise en page mobile et desktop distincte, utiliser `useMediaQuery("(min-width: 768px)")` (ou un seul arbre DOM responsive CSS Grid + `<picture>` sur `/login` pour le SSR/LCP) afin de ne monter **qu'un seul** arbre interactif à la fois. Éviter deux `<form>`, `<input>`, `role="tab"` ou `role="switch"` identiques cachés en CSS (`md:hidden` + `hidden md:block`).
- **Contenu & marque** : le site vise exclusivement le **Campus de Toulon** (ne pas mentionner Marseille ni Nîmes). Projet maintenu par **SqualFost** et **Nitrozer** (frontend).
- **Police & nombres** : pile système Apple SF Pro / Segoe UI / Roboto (ne pas réintroduire `next/font/google`, qui casse les builds hors-ligne). Utiliser `tabular-nums` pour les notes, horaires, ECTS et durées.
- **Images (`public/images/`)** : `next.config.ts` utilise `images: { unoptimized: true }` pour éviter le quota Vercel Image Optimization. Toute nouvelle image doit être **pré-optimisée en `.webp`** (via `sharp`, déjà installé) aux bonnes dimensions @2x/@3x, avec `width` et `height` explicites (ou `fill` + `fetchPriority="high"` pour les images LCP).
- **Politique de support navigateurs** : socle **Baseline Widely Available**, avec amélioration progressive sans casser les navigateurs plus anciens ni iOS Safari (`closedby`, `overscroll-behavior` sur conteneurs non-scrollables avec repli `touchmove` non-passif iOS, `::details-content`, `field-sizing`, `hidden="until-found"`).

## 4. Contrats d'accessibilité & tests E2E (`e2e/`)

Les tests Playwright (`e2e/`) interagissent via rôles ARIA et libellés visibles :
- **`/login`** : bouton visible contenant `Démo` (`Explorer en mode démo`), champs `Identifiant` / `Mot de passe` avec labels accessibles, toggle de visibilité du mot de passe, bouton `Se connecter`.
- **`/agenda`** : boutons de sélection de jour (`Lun`–`Dim` ou `L`–`D`), boutons `Semaine précédente` / `Semaine suivante`, badges de type (`CM`, `TD`, `TP`, `EXAM`), modale `role="dialog"` avec bouton `aria-label="Fermer"`.
- **`/notes`** : switches `role="switch"` pour `Simulateur` et `Rattrapages`, onglets `Maquette` / `Toutes les notes`, bouton `Réinitialiser` en mode simulation, champs `input[inputmode="decimal"]`, delta `+X,XX pts`.
- **`/absences`** : onglets `Toutes` / `Injustifiées` / `Justifiées`, champ de recherche avec placeholder explicite, dates `JJ/MM/AAAA` et horaires conservés tels que renvoyés par l'API.
- **`/profil`** : boutons de thème `Clair` / `Sombre` / `Système`, `Vider le cache local`, `Se déconnecter`.
- **Mobile** : zéro débordement horizontal (`scrollWidth <= clientWidth`) et cibles tactiles de la barre inférieure ≥ 44×44 px.

## 5. Commandes de vérification obligatoires avant commit

Toujours exécuter et vérifier 0 erreur / 0 warning avant de livrer :

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint .
npm test            # vitest run (140+ tests)
npm run build       # next build (ou `npx next build --webpack` en environnement sandboxé)
```

## 6. Conventions Git & Versioning (SemVer)

- Commits au format **Conventional Commits** en anglais (`feat(scope): ...`, `fix(scope): ...`, `perf(scope): ...`, `refactor(scope): ...`, `docs: ...`).
- Ne pas commiter de fichiers locaux temporaires (`.DS_Store`, `HANDOFF.md`, `.env.local`).
- **Versioning SemVer (`MAJEURE.MINEURE.CORRECTIF`)** : source de vérité unique dans `package.json` (synchronisée avec `package-lock.json` et affichée automatiquement dans `/profil`). Avant chaque commit livrant un changement visible :
  - **`MAJEURE` (`X.0.0`)** : refonte majeure ou changement cassant (`BREAKING CHANGE` / `!:`).
  - **`MINEURE` (`X.Y.0`)** : nouvelle fonctionnalité rétro-compatible (`feat(...)`).
  - **`CORRECTIF` (`X.Y.Z`)** : correctif de bug, perf, sécurité ou refactor impactant l'app (`fix(...)`, `perf(...)`, `refactor(...)`).
  - Ne **pas** incrémenter pour `docs:`, `test:` ou `chore:` sans impact utilisateur. Un seul bump par livraison.
