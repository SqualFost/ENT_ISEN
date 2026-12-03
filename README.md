# ENT ISEN Méditerranée

Interface web moderne, rapide et installable (PWA) pour consulter l'ENT WebAurion de l'**ISEN Méditerranée**, propulsée par **Next.js 16** et connectée à l'API Rust [`API_ISEN`](https://github.com/SqualFost/API_ISEN).

## Fonctionnalités

- **Accueil** : vue synthétique des cours du jour, du prochain créneau, de la moyenne et des absences récentes.
- **Agenda** : navigation par jour / semaine avec modale détaillée (salles, enseignants, groupes, module et description).
- **Notes & Résultats** : sélection du semestre/année, bascule entre vue **Maquette** et **Toutes les notes**, statistiques de promotion (moyenne, min, max), suivi des **Rattrapages** et **Simulateur** de moyenne.
- **Absences** : historique complet avec motifs, durées, créneaux et cours concernés.
- **Profil étudiant structuré** :
  - **Informations Générales** : état civil complet, 4 adresses (personnelle, parents, envoi bulletin, facturation) et contacts personnels/parents.
  - **Complément** : informations du Bac (série, spécialités, mention, moyenne, établissement), dernier diplôme obtenu, parents et autorisations.
- **Mode Démo & hors-ligne** : exploration complète sans identifiants, cache `localStorage` avec TTL et rafraîchissement à la demande.
- **Support LAN / Mobile & PWA** : résolution automatique de l'URL API selon l'hôte courant sur le réseau local.

## Stack technique

- **Framework** : Next.js 16 (App Router) & React 19
- **Langage** : TypeScript 5
- **UI & Icônes** : Tailwind CSS v4, `lucide-react`, `date-fns`
- **Tests** : Vitest
- **Backend** : [`API_ISEN`](https://github.com/SqualFost/API_ISEN) (Rust / Axum avec documentation Swagger sur `/swagger/`)

## Configuration & connexion à l'API

Copier le fichier d'exemple [`.env.example`](.env.example) vers `.env.local` :

```bash
cp .env.example .env.local
```

Variable disponible :

| Variable | Défaut | Description |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_ISEN_API_URL` | `http://<hostname>:8080/v1` | URL de base de l'API `API_ISEN` (avec `/v1`). Si vide, utilise automatiquement l'hôte du navigateur sur le port `8080`. |

## Installation et développement

```bash
npm install
npm run dev
```

L'application est disponible sur `http://localhost:3000`.

### Scripts utiles

```bash
npm run typecheck   # Vérification TypeScript (tsc --noEmit)
npm run lint        # Vérification ESLint
npm test            # Suite de tests unitaires (Vitest)
npm run build       # Build de production Next.js
```

## Déploiement (Vercel + API HTTPS)

1. Déployer [`API_ISEN`](https://github.com/SqualFost/API_ISEN) sur un hébergeur compatible Docker/HTTPS (Render, Koyeb, VPS...).
2. Importer ce dépôt sur **Vercel**.
3. Ajouter la variable d'environnement `NEXT_PUBLIC_ISEN_API_URL` avec l'URL publique de l'API (ex. `https://mon-api-isen.onrender.com/v1`).
4. Lancer le déploiement.
