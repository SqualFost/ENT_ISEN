# ENT ISEN Méditerranée

🌐 **En ligne** : [https://ent-isen.vercel.app/](https://ent-isen.vercel.app/)

Application web moderne, rapide et installable (**PWA**) pour consulter l'ENT WebAurion de l'**ISEN Méditerranée** (Toulon), propulsée par **Next.js 16**, **React 19** et **Tailwind CSS v4**, connectée directement à l'API Rust [`API_ISEN`](https://github.com/SqualFost/API_ISEN).

> Aucun mot de passe n'est jamais stocké : toutes les requêtes WebAurion partent directement du navigateur avec le jeton de session et un cache **Stale-While-Revalidate (SWR)** local. Seules les routes serveur `/api/suggestions` (retours Discord) et `/api/annales/*` (annales Supabase réservées aux étudiants connectés + modération Discord) tournent côté serveur.

## Fonctionnalités

- **Accueil (`/`)** :
  - *Mobile* : bandeau avec photo de profil étudiante, carte héro sombre du cours en cours / prochain cours avec salle géante et barre de progression, résumé Moyenne/ECTS, fil d'activité, bande « Plus tard aujourd'hui » et accès rapide **Suggestions & Bugs**.
  - *Desktop* : résumé éditorial en langage naturel et grille bento 3 colonnes (*Aujourd'hui*, *Activité récente*, *À venir cette semaine*).
- **Agenda (`/agenda`)** :
  - *Mobile* : **carrousel 3 panneaux tactile en temps réel** (`[Jour - 1] [Jour courant] [Jour + 1]`) avec suivi 1:1 sous le doigt et préchargement silencieux des jours et semaines adjacentes, plus swipe horizontal sur la barre des 7 jours pour changer de semaine.
  - *Desktop* : mini-calendrier mensuel interactif, filtres par type de cours (`CM`, `TD`, `TP`, `EXAM`, `PROJET`, `AUTRE`), bascule *Jour / Semaine*, navigation par **swipe tactile, trackpad 2 doigts et flèches clavier `←` / `→`**, et modale détaillée de chaque créneau (salles, enseignants, groupes, module).
  - **Export calendrier `.ics`** (Apple Calendar, Google Calendar, Outlook).
- **Notes, calculateur & simulateur (`/notes`)** :
  - Maquettes académiques officielles (`structures_notes`) avec calcul pondéré des moyennes d'UE, moyenne générale et crédits **ECTS**.
  - Barres de positionnement dans la promotion (*min / moyenne / max*), bascule **Rattrapages**, onglet **Toutes les notes** et **Notes hors maquette**.
  - Calculateur interactif **« Il te faut combien ? »** (note minimale pour valider l'UE en cours ou atteindre une moyenne cible).
  - Mode **Simulation** dédié : édition des notes existantes, ajout de notes simulées personnalisées, delta en temps réel et panneau *« Ce qui change »*.
- **Annales de partiels (`/annales`)** :
  - Consultation et dépôt réservés aux étudiants connectés avec leur session WebAurion (et aperçu fictif en Mode Démo), filtrés intelligemment sur le cursus et le tronc commun de l'étudiant.
  - Dépôt direct vers Supabase Storage (1 PDF ou jusqu'à 15 photos fusionnées automatiquement en PDF côté navigateur) avec validation 1-clic depuis Discord et suppression automatique du message de modération une fois traité.
- **Absences (`/absences`)** : synthèse avec barre proportionnelle justifiées/injustifiées, filtres segmentés, recherche et historique trié chronologiquement par mois/année (mobile) ou tableau (desktop).
- **Profil (`/profil`)** :
  - **Photo de profil étudiante** synchronisée depuis `API_ISEN` (`GET /v1/personal-informations/photo` / champ `photo`, mise en cache SWR 24 h avec fallback SVG) et affichée sur l'accueil mobile, la sidebar desktop et `/profil`.
  - Sélection du cursus (ou détection automatique), section **Suggestions**, préférences (**Clair / Sombre OLED / Système**, export `.ics`), synchronisation & gestion du cache local, informations personnelles & complément (état civil, 4 adresses, Bac, diplôme, responsables légaux, chartes) et session.
- **Suggestions & signalement de bugs (Webhook Discord)** :
  - Formulaire modal intégré accessible depuis la sidebar desktop, l'accueil mobile et `/profil`.
  - Envoi direct côté serveur (`POST /api/suggestions`) vers un salon Discord sous forme d'embed structuré (type, page concernée, message, auteur optionnel, appareil/navigateur), protégé par honeypot anti-bot et rate-limiting.
- **Recherche globale (`⌘K`)** : recherche instantanée côté client sur les cours, salles, enseignants, notes et absences.
- **Mode Démo & hors-ligne** : exploration complète sans identifiants ISEN en 1 clic, et cache **SWR** persistant dans `localStorage`.

## Architecture du projet

```text
src/
├── app/                         # Routes Next.js App Router (orchestration SWR + état page)
│   ├── page.tsx                 # Accueil (/)
│   ├── login/                   # Connexion WebAurion + preload LCP (/login)
│   ├── agenda/                  # Emploi du temps & préchargement semaines adjacentes (/agenda)
│   ├── notes/                   # Relevé de notes, calculateur et simulateur (/notes)
│   ├── absences/                # Suivi des absences (/absences)
│   ├── profil/                  # Profil étudiant et préférences (/profil)
│   ├── api/suggestions/route.ts # Relais serveur sécurisé vers Webhook Discord
│   ├── layout.tsx               # RootLayout, métadonnées PWA, init anti-flash thème
│   └── globals.css              # Tokens de design v5 (Clair + Sombre OLED) & animations
├── components/
│   ├── agenda/                  # MiniMonthCalendar, MobileAgendaView (carrousel 3 panneaux), DesktopAgendaView, EventDetailModal, useHorizontalSwipe, agenda-layout
│   ├── dashboard/               # MobileDashboard, DesktopDashboard, dashboard-helpers
│   ├── layout/                  # AppShell (sidebar desktop + bottom nav mobile), GlobalSearchModal (⌘K), SuggestionModal
│   ├── notes/                   # UeSectionCard, TargetCalculatorCard, NotesHeaders, AllGradesSection, notes-helpers
│   ├── profil/                  # PersonalInfoSections (identité, coordonnées, adresses, bac, thème, sync)
│   └── ui/                      # AcademicWidgets, BrandLogo (UserAvatar), SegmentedControl
├── context/                     # AuthContext (session + Démo) et ThemeContext (Clair/Sombre/Système)
├── data/structures_notes/       # Maquettes ECTS/UE par année, semestre et filière (structure.json)
├── lib/                         # Logique métier pure + tests unitaires (__tests__/)
│   ├── isen-api.ts              # Client API WebAurion (dont photo binaire) + cache SWR persistant
│   ├── grades-engine.ts         # Moteur de calcul UE / ECTS / rattrapages / simulation
│   ├── agenda-parser.ts         # Normalisation et typage des événements d'agenda
│   ├── personal-info-parser.ts  # Normalisation état civil / adresses / bac
│   ├── cursus-storage.ts        # Persistance du cursus sélectionné
│   ├── ics-export.ts            # Générateur et téléchargement .ics
│   ├── date-utils.ts            # Utilitaires dates, durées et statuts d'absence
│   ├── use-media-query.ts       # Hook responsive hydratation-safe (useSyncExternalStore)
│   └── demo-data.ts             # Jeu de données fictif complet pour le Mode Démo
└── types/isen.ts                # Contrats TypeScript de l'API WebAurion
```

## Stack technique

- **Framework** : Next.js 16 (App Router) & React 19
- **Langage** : TypeScript 5 (mode strict)
- **UI & Icônes** : Tailwind CSS v4, `lucide-react`, `date-fns`
- **Tests** : Vitest (100+ tests unitaires) + suite E2E Playwright (`e2e/`)
- **API** : [`API_ISEN`](https://github.com/SqualFost/API_ISEN) (Rust / Axum)

## Installation et développement

```bash
cp .env.example .env.local
npm install
npm run dev
```

L'application est disponible sur `http://localhost:3000`. Clique sur **Explorer en mode démo** sur `/login` pour tester l'ensemble de l'interface sans identifiants.

### Variables d'environnement

| Variable | Défaut | Description |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_ISEN_API_URL` | `http://<hostname>:8080/v1` | URL publique de l'API `API_ISEN` (avec `/v1`). |
| `ISEN_API_BASE_URL` | `NEXT_PUBLIC_ISEN_API_URL` | *(optionnel)* URL interne serveur-à-serveur d'`API_ISEN` pour vérifier les sessions sur `/api/annales/*`. |
| `APP_ORIGIN` | Origine de la requête / Vercel | *(optionnel)* Origine publique canonique (fallback `NEXT_PUBLIC_APP_ORIGIN`) utilisée pour les URLs SEO (canonicals, `sitemap.xml`, `robots.txt`, OpenGraph) et pour signer les liens de modération Discord. |
| `DISCORD_SUGGESTIONS_WEBHOOK_URL` | *(optionnel)* | Webhook Discord pour `/api/suggestions`. |
| `DISCORD_ANNALES_WEBHOOK_URL` | *(optionnel)* | Webhook Discord dédié à la modération des annales. |
| `SUPABASE_URL` | *(optionnel)* | URL du projet Supabase pour les annales. |
| `SUPABASE_SERVICE_ROLE_KEY` | *(optionnel)* | Clé `service_role` Supabase (strictement serveur). |
| `ANNALES_MODERATION_SECRET` | *(recommandé)* | Secret HMAC dédié pour signer les liens de modération et de téléchargement d'annales. |

### Scripts utiles

```bash
npm run typecheck   # Vérification TypeScript (tsc --noEmit)
npm run lint        # Vérification ESLint
npm test            # Tests unitaires (Vitest)
npm run build       # Build de production Next.js
```

## Déploiement (Vercel)

1. Importer ce dépôt sur **Vercel**.
2. Configurer `NEXT_PUBLIC_ISEN_API_URL` (URL publique d'`API_ISEN`) et `DISCORD_SUGGESTIONS_WEBHOOK_URL` (webhook Discord pour les retours utilisateurs).
3. Déployer — les images statiques dans `public/images/` sont déjà pré-optimisées en **WebP** (`images.unoptimized: true` dans `next.config.ts`, 0 quota Vercel Image Optimization consommé).
