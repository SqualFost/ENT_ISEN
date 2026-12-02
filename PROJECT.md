# Project: ENT ISEN Méditerranée

## Architecture
100% client-autonomous Next.js (App Router, React 19, TypeScript strict, Tailwind CSS v4) web application & PWA at `/home/antigravity/SqualFost/ENT_ISEN`. No external database; direct browser `fetch()` calls to `https://api-ent.isenengineering.fr/v1/` (CORS `Access-Control-Allow-Origin: *` verified) with `localStorage` TTL caching, a 1-click Demo mode, and a client-side grade calculation & simulation engine powered by 23 `structures_notes` JSON files across 4 academic years.

```
UI (Next.js App Router: /login, /, /agenda, /notes, /absences, /profil)
  ├── ThemeContext (light/dark/system, CSS vars, localStorage)
  ├── AuthContext (WebAurion Token / 1-click Demo mode)
  │     ├── Connected → Cache (localStorage + TTL) → ISEN-API (/v1/*)
  │     └── Demo → Deterministic realistic ISEN4 Dev Logiciel dataset
  ├── Grades Engine (23 structures_notes JSONs + auto-detect + rattrapage + simulator)
  └── Agenda Parser (ScheduleEvent.title → CM/TD/TP/EXAM/PROJET + next course)
```

## Code Layout
- `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `vitest.config.ts`
- `public/manifest.webmanifest`, `public/icons/icon-192x192.png`, `public/icons/icon-512x512.png`, `public/icons/apple-touch-icon.png`
- `src/app/globals.css`, `src/app/layout.tsx`
- `src/app/login/page.tsx`, `src/app/page.tsx`, `src/app/agenda/page.tsx`, `src/app/notes/page.tsx`, `src/app/absences/page.tsx`, `src/app/profil/page.tsx`
- `src/components/layout/AppShell.tsx` (responsive mobile bottom nav + desktop sidebar + header + demo banner)
- `src/components/agenda/EventDetailModal.tsx`
- `src/context/ThemeContext.tsx`, `src/context/AuthContext.tsx`
- `src/types/isen.ts`
- `src/lib/isen-api.ts`, `src/lib/demo-data.ts`, `src/lib/grades-engine.ts`, `src/lib/agenda-parser.ts`
- `src/lib/__tests__/grades-engine.test.ts`, `src/lib/__tests__/agenda-parser.test.ts`
- `src/data/structures_notes/` (`structure.json`, `index.ts`, `annee_1/*`, `annee_3/*`, `annee_4/*`, `annee_4_isena4/*`)

## Feature Inventory
Every Survey feature assigned a milestone (none unassigned):
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Next.js + Tailwind v4 + Vitest scaffold | Initialize Next.js App Router, React 19, TypeScript strict, Tailwind CSS v4, `lucide-react`, `date-fns`, `vitest` | M1 | survey_3 |
| 2 | ISEN Méditerranée Light & Dark Theme | CSS variables (`#26264c`, `#e70021`, `#80b8d3`), `Plus Jakarta Sans` + `Inter` (`tabular-nums`), `ThemeContext` (`light`/`dark`/`system` in `localStorage`) | M1 | survey_1, survey_3 |
| 3 | PWA Support | `public/manifest.webmanifest` (`standalone`, `#26264c`) + generated `192x192` & `512x512` ISEN icons | M1 | survey_3 |
| 4 | Responsive AppShell | Mobile bottom nav (`< md`, `>= 44px` touch targets, 5 tabs), desktop sidebar (`>= md`, `#26264c`, `#e70021`), compact header, theme toggle, global refresh, demo banner | M1 | survey_3 |
| 5 | Swagger TypeScript Types | Exact models from `swagger/doc.json` (`ScheduleEvent`, `ScheduleEventDetails`, `Notation`, `Absence`, `PersonalInformations`, `Address`, `BacType`, `Parent`, `HTTPError`) + `structures_notes` types | M2 | survey_1 |
| 6 | ISEN-API Client + Local Cache | 7 endpoints (`/token`, `/agenda`, `/agenda/event/{eventId}`, `/notations`, `/notations/class`, `/absences`, `/personal-informations`), `Token` header, safe body parsing (`text/plain` 400, empty 500, 401, 504), `localStorage` TTL cache | M2 | survey_1 |
| 7 | AuthContext & Session Management | `token`, `isDemo`, `login`, `loginDemo`, `logout`, `refreshAll`, 500/expired session redirect to `/login` | M2 | survey_1, survey_3 |
| 8 | 1-Click Demo Dataset | Realistic ISEN4 Dev Logiciel student data: dynamic current-week agenda, event details, `S7_DEV_LOGICIEL` grades + class stats + out-of-structure notes, absences, full profile | M2 | survey_3 |
| 9 | `structures_notes` Data Import | All 23 semester JSON files (`annee_1`, `annee_3`, `annee_4`, `annee_4_isena4`) + `structure.json` + typed `index.ts` | M3 | survey_2 |
| 10 | Grades Calculation & Simulation Engine | Auto-detect cursus, exact + boundaryPrefix + year-prefix-tolerant (`25_`/`26_`) matching, `code_rattrapage` (with 10/20 UE cap), weighted eval→matière→UE→semester (`ects > 0`), UE validation (`isComplete && >= 10 && !hasEliminatoryNote < 6`), class stats merge, out-of-structure notes, non-mutating simulator + delta | M3 | survey_2 |
| 11 | Agenda Parser | Parse `ScheduleEvent.title` into course name, room, teacher, type (`CM`/`TD`/`TP`/`EXAM`/`PROJET`), semantic color; group by day; detect current/next course | M3 | survey_1, survey_3 |
| 12 | Login Page (`/login`) | WebAurion login form (`prenom.nom`, password show/hide, error display), 1-click Demo button, privacy notice | M4 | survey_3 |
| 13 | Dashboard Page (`/`) | Personalized greeting, current/next course card, quick KPIs (average, ECTS, absences, recent grades vs class avg), today's schedule | M4 | survey_3 |
| 14 | Agenda Page (`/agenda`) & `EventDetailModal` | Mobile day selector + list, desktop weekly grid (8h–19h), week navigation, `/agenda/event/{id}` detail modal/drawer | M4 | survey_1, survey_3 |
| 15 | Notes & Simulator Page (`/notes`) | Year/Semester/Major selectors (auto-detected), summary banner + Simulator toggle + delta + reset, UE accordions → Matière cards → Evaluations (class min/avg/max), chronological "Toutes les notes" tab + search, "Notes hors maquette" section | M4 | survey_2, survey_3 |
| 16 | Absences Page (`/absences`) | KPIs (total, duration, justified vs unjustified), filters, search, mobile cards | M4 | survey_1, survey_3 |
| 17 | Profil Page (`/profil`) | Personal info sections (identity, contacts, addresses, bac, parents, charters) + theme toggle, clear cache, logout | M4 | survey_1, survey_3 |
| 18 | E2E Test Suite (Tiers 1–4) & Final Verification | Opaque-box Playwright E2E suite covering all user requirements + Tier 5 adversarial hardening | M5 (Final) + E2E Track | survey_3 |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Foundation, Theme, PWA & AppShell | Next.js/Tailwind v4/Vitest setup, `globals.css`, `layout.tsx`, `ThemeContext`, PWA manifest & icons, `AppShell` | none | DONE |
| M2 | API Client, Types, Cache, Auth & Demo Data | `src/types/isen.ts`, `src/lib/isen-api.ts`, `src/context/AuthContext.tsx`, `src/lib/demo-data.ts` | M1 | DONE |
| M3 | `structures_notes`, Grades Engine & Agenda Parser | 23 JSONs + `structure.json` + `index.ts`, `grades-engine.ts`, `agenda-parser.ts`, Vitest unit tests | M2 | DONE |
| M4 | Application Pages & Build Verification | `/login`, `/`, `/agenda` + `EventDetailModal`, `/notes`, `/absences`, `/profil`, `tsc`, `lint`, `build` | M1, M2, M3 | DONE |
| M5 | Final Milestone: E2E Pass & Tier 5 Hardening | Phase 1: Pass 100% of `TEST_READY.md` (Tiers 1–4); Phase 2: Tier 5 adversarial coverage hardening | M4, E2E Track | DONE |
| E2E | E2E Testing Track (Parallel) | Opaque-box Playwright E2E suite (`TEST_INFRA.md`, Tiers 1–4, `TEST_READY.md`) | none | DONE |

## Interface Contracts

### `M1 ↔ M4`: `ThemeContext` & `AppShell`
- `useTheme()`: `{ theme: "light" | "dark" | "system"; resolvedTheme: "light" | "dark"; setTheme: (t) => void; toggleTheme: () => void }`
- `AppShell`: wraps authenticated pages (skips chrome on `/login`), renders mobile bottom nav (`< md`), desktop sidebar (`>= md`), header with title + refresh + theme toggle, and Demo mode banner.

### `M2 ↔ M3/M4`: `src/types/isen.ts`, `src/lib/isen-api.ts`, `src/context/AuthContext.tsx`
- `IsenApiError`: `{ status: number; message: string; code: "UNAUTHORIZED" | "SESSION_EXPIRED" | "TIMEOUT" | "BAD_REQUEST" | "NETWORK" }`
- `isenApi`: `login(username, password) => Promise<string>`, `getAgenda(token, startMs, endMs)`, `getEventDetails(token, eventId)`, `getNotations(token)`, `getClassNotations(token)`, `getAbsences(token)`, `getPersonalInformations(token)`
- `useAuth()`: `{ token: string | null; isDemo: boolean; isAuthenticated: boolean; isLoading: boolean; login: (u, p) => Promise<void>; loginDemo: () => void; logout: () => void; refreshAll: () => Promise<void>; lastUpdated: Record<string, number> }`

### `M3 ↔ M4`: `src/lib/grades-engine.ts` & `src/lib/agenda-parser.ts`
- `computeGrades(...)`: returns `{ ues: ComputedUe[]; outsideStructure: OutsideNote[]; stats: { moyenne: number | null; ects: number; totalEcts: number; complete: boolean }; delta?: number }`
- `parseScheduleEvent(event: ScheduleEvent)`: returns `{ id, start, end, startTime, endTime, title, courseName, teacher, room, type: "CM" | "TD" | "TP" | "EXAM" | "PROJET" | "AUTRE", colorKey }`
