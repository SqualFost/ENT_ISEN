# ENT ISEN Méditerranée

Application web moderne, rapide et installable (**PWA**) pour consulter l'ENT WebAurion de l'**ISEN Méditerranée** (Toulon, Marseille, Nîmes), propulsée par **Next.js 16**, **React 19** et **Tailwind CSS v4**, connectée directement à l'API Rust [`API_ISEN`](https://github.com/SqualFost/API_ISEN).

> Application **100 % autonome côté client** : aucun backend propre, aucun mot de passe stocké (seul le jeton WebAurion et le cache SWR local vivent dans le navigateur).

## Fonctionnalités

- **Accueil (`/`)** :
  - *Mobile* : carte héro sombre du cours en cours / prochain cours avec salle géante et barre de progression, résumé Moyenne/ECTS, fil d'activité et bande « Plus tard aujourd'hui ».
  - *Desktop* : résumé éditorial en langage naturel et grille bento 3 colonnes (*Aujourd'hui*, *Activité récente*, *À venir cette semaine*).
- **Agenda (`/agenda`)** :
  - *Mobile* : sélecteur 7 jours + timeline verticale avec indicateur d'heure en direct.
  - *Desktop* : mini-calendrier mensuel interactif, filtres par type de cours (`CM`, `TD`, `TP`, `EXAM`, `PROJET`, `AUTRE`), bascule *Jour / Semaine* et modale détaillée de chaque créneau (salles, enseignants, groupes, module).
  - **Export calendrier `.ics`** (Apple Calendar, Google Calendar, Outlook).
- **Notes, calculateur & simulateur (`/notes`)** :
  - Maquettes académiques officielles (`structures_notes`) avec calcul pondéré des moyennes d'UE, moyenne générale et crédits **ECTS**.
  - Barres de positionnement dans la promotion (*min / moyenne / max*), bascule **Rattrapages**, onglet **Toutes les notes** et **Notes hors maquette**.
  - Calculateur interactif **« Il te faut combien ? »** (note minimale pour valider l'UE en cours ou atteindre une moyenne cible).
  - Mode **Simulation** dédié : édition des notes existantes, ajout de notes simulées personnalisées, delta en temps réel et panneau *« Ce qui change »*.
- **Absences (`/absences`)** : synthèse avec barre proportionnelle justifiées/injustifiées, filtres segmentés, recherche et historique groupé par mois (mobile) ou tableau (desktop).
- **Profil (`/profil`)** : sélection du cursus (ou détection automatique), état civil complet, 4 adresses, Baccalauréat, diplômes, responsables légaux, chartes, thème (**Clair / Sombre OLED / Système**), export `.ics` et gestion du cache local.
- **Recherche globale (`⌘K`)** : recherche instantanée côté client sur les cours, salles, enseignants, notes et absences.
- **Mode Démo & hors-ligne** : exploration complète sans identifiants ISEN en 1 clic, et cache **Stale-While-Revalidate (SWR)** dans `localStorage`.

## Architecture du projet

```text
src/
├── app/                     # Routes Next.js App Router (orchestration SWR + état page)
│   ├── page.tsx             # Accueil (/)
│   ├── login/               # Connexion WebAurion + preload LCP (/login)
│   ├── agenda/              # Emploi du temps (/agenda)
│   ├── notes/               # Relevé de notes, calculateur et simulateur (/notes)
│   ├── absences/            # Suivi des absences (/absences)
│   ├── profil/              # Profil étudiant et préférences (/profil)
│   ├── layout.tsx           # RootLayout, métadonnées PWA, init anti-flash thème
│   └── globals.css          # Tokens de design v5 (Clair + Sombre OLED)
├── components/
│   ├── agenda/              # MiniMonthCalendar, MobileAgendaView, DesktopAgendaView, EventDetailModal, agenda-layout
│   ├── dashboard/           # MobileDashboard, DesktopDashboard, dashboard-helpers
│   ├── layout/              # AppShell (sidebar desktop + bottom nav mobile), GlobalSearchModal (⌘K)
│   ├── notes/               # UeSectionCard, TargetCalculatorCard, NotesHeaders, AllGradesSection, notes-helpers
│   ├── profil/              # PersonalInfoSections (identité, coordonnées, adresses, bac, thème, sync)
│   └── ui/                  # AcademicWidgets, BrandLogo, SegmentedControl
├── context/                 # AuthContext (session + Démo) et ThemeContext (Clair/Sombre/Système)
├── data/structures_notes/   # Maquettes ECTS/UE par année, semestre et filière (structure.json)
├── lib/                     # Logique métier pure + tests unitaires (__tests__/)
│   ├── isen-api.ts          # Client API WebAurion + cache SWR persistant
│   ├── grades-engine.ts     # Moteur de calcul UE / ECTS / rattrapages / simulation
│   ├── agenda-parser.ts     # Normalisation et typage des événements d'agenda
│   ├── personal-info-parser.ts
│   ├── cursus-storage.ts    # Persistance du cursus sélectionné
│   ├── ics-export.ts        # Générateur et téléchargement .ics
│   ├── date-utils.ts        # Utilitaires dates, durées et statuts d'absence
│   ├── use-media-query.ts   # Hook responsive hydratation-safe (useSyncExternalStore)
│   └── demo-data.ts         # Jeu de données fictif complet pour le Mode Démo
└── types/isen.ts            # Contrats TypeScript de l'API WebAurion
```

## Stack technique

- **Framework** : Next.js 16 (App Router) & React 19
- **Langage** : TypeScript 5 (mode strict)
- **UI & Icônes** : Tailwind CSS v4, `lucide-react`, `date-fns`
- **Tests** : Vitest (82 tests unitaires) + suite E2E Playwright (`e2e/`)
- **API** : [`API_ISEN`](https://github.com/SqualFost/API_ISEN) (Rust / Axum)

## Installation et développement

```bash
cp .env.example .env.local   # optionnel : configurer NEXT_PUBLIC_ISEN_API_URL
npm install
npm run dev
```

L'application est disponible sur `http://localhost:3000`. Clique sur **Explorer en mode démo** sur `/login` pour tester l'ensemble de l'interface sans identifiants.

### Variable d'environnement

| Variable | Défaut | Description |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_ISEN_API_URL` | `https://api-ent.isenengineering.fr/v1` (ou hôte local `:8080/v1`) | URL de base de l'API `API_ISEN` (avec `/v1`). |

### Scripts utiles

```bash
npm run typecheck   # Vérification TypeScript (tsc --noEmit)
npm run lint        # Vérification ESLint
npm test            # Tests unitaires (Vitest)
npm run build       # Build de production Next.js
```

## Déploiement (Vercel)

1. Importer ce dépôt sur **Vercel**.
2. Configurer `NEXT_PUBLIC_ISEN_API_URL` si nécessaire.
3. Déployer — les images statiques dans `public/images/` sont déjà pré-optimisées en **WebP** (`images.unoptimized: true` dans `next.config.ts`, 0 quota Vercel Image Optimization consommé).
