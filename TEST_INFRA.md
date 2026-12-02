# E2E Test Infrastructure — ENT ISEN Méditerranée

## 1. Overview & Architecture
The E2E test suite is **opaque-box, requirement-driven**, and implemented in Python (`pytest` + `playwright.sync_api`) under `e2e/` at `/home/antigravity/SqualFost/ENT_ISEN/e2e/`.
Using Python `pytest` + `playwright` keeps the E2E harness completely decoupled from the Next.js `package.json`, `vitest`, and `node_modules` used by Milestones M1–M4.

Tests interact strictly with user-visible surfaces:
- Accessible roles (`get_by_role`), labels (`get_by_label`), placeholders, and visible text (`get_by_text`)
- Browser URLs, `localStorage`, computed styles, DOM bounding boxes, and horizontal overflow checks
- Network interception (`page.route("https://api-ent.isenengineering.fr/v1/**")`) with Swagger-compliant payloads (`swagger/doc.json` v0.0.6) and live-observed error responses (`400`, `401`, `500` empty body, `504` timeout)

## 2. Environment & Browser Setup
- **Python Interpreter**: `/opt/pyenv/shims/python3` (`Python 3.12.16`)
- **Playwright**: `playwright 1.65.2` (installed in pyenv `3.12.16`)
- **Browser Binary**: `/usr/bin/google-chrome` (`Google Chrome 158.0.8127.36`), launched headless with `args=["--no-sandbox"]`
- **Pytest Runner**: Install `pytest` into pyenv `3.12.16` if not already present (`python3 -m pip install pytest`) so `python3 -m pytest` uses the same interpreter as `playwright 1.65.2` (note: `/opt/pipx/bin/pytest` is isolated from pyenv and does not see `playwright`).

## 3. Running the E2E Suite
### Against a running Next.js server (default `http://127.0.0.1:3000`):
```bash
python3 -m pytest -c e2e/pytest.ini
```

### With custom base URL:
```bash
E2E_BASE_URL=http://127.0.0.1:3001 python3 -m pytest -c e2e/pytest.ini
# or (pass `e2e` path so pytest loads `e2e/conftest.py` before parsing `--base-url`)
python3 -m pytest -c e2e/pytest.ini e2e --base-url=http://127.0.0.1:3001
```

### With automatic Next.js server lifecycle (`E2E_START_SERVER=1`):
```bash
E2E_START_SERVER=1 python3 -m pytest -c e2e/pytest.ini
```

### Running specific tiers:
```bash
python3 -m pytest -c e2e/pytest.ini -m tier1
python3 -m pytest -c e2e/pytest.ini -m tier2
python3 -m pytest -c e2e/pytest.ini -m tier3
python3 -m pytest -c e2e/pytest.ini -m tier4
```

## 4. Test Suite Structure (`e2e/`)
- `e2e/pytest.ini` — Pytest configuration and tier markers (`tier1`, `tier2`, `tier3`, `tier4`)
- `e2e/conftest.py` — CLI/env config, optional Next.js server lifecycle, Playwright browser/desktop (`1280x800`)/mobile (`375x812`) fixtures, `mock_isen_api` route interceptor
- `e2e/fixtures/isen_api_data.py` — Swagger-compliant mock payloads for all 7 `/v1/*` endpoints, `S7_DEV_LOGICIEL`, `S5_CIN_UI`, `S1_CIN`, `S2_CIN` notations, and `400`/`401`/`500`/`504` error responses
- `e2e/helpers/ui.py` — Opaque-box UI helpers (demo login, credential login, tab navigation, theme detection/toggle, overflow & `>= 44px` touch-target assertions)
- **Tier 1 (Feature Coverage)**:
  - `e2e/test_tier1_auth_demo.py` (Login & 1-Click Demo)
  - `e2e/test_tier1_dashboard.py` (Dashboard `/`)
  - `e2e/test_tier1_agenda.py` (Agenda & `EventDetailModal`)
  - `e2e/test_tier1_notes.py` (Notes, Cursus Selector, Rattrapage, Hors Maquette & Simulator)
  - `e2e/test_tier1_absences.py` (Absences & Filters)
  - `e2e/test_tier1_profil.py` (Profil, Cache, Theme & Logout)
  - `e2e/test_tier1_theme_responsive_pwa.py` (Theme Light/Dark, Responsive Mobile 375px / Desktop 1280px, PWA Manifest & Icons)
- **Tier 2 (Boundary & Corner Cases)**:
  - `e2e/test_tier2_api_errors.py` (API 400/401/500/504, TTL cache, network failures)
  - `e2e/test_tier2_grades_boundaries.py` (Empty `S2_CIN`, 0-ECTS UE, `< 6` eliminatory grade, 10/20 retake cap, `25_`/`26_` prefix matching, simulator bounds & non-mutation)
  - `e2e/test_tier2_ui_boundaries.py` (Empty agenda/absences/search, 375px long-text overflow, modal error handling, PWA/theme boundaries)
- **Tier 3 (Cross-Feature Combinations)**:
  - `e2e/test_tier3_combinations.py` (Pairwise matrix: Theme × Viewport × Auth Mode, Simulator × Rattrapage × Cursus, Cache × Refresh × API status)
- **Tier 4 (Real-World End-User Scenarios)**:
  - `e2e/test_tier4_scenarios.py` (5+ complete multi-page student workflows)
