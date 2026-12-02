# TEST_READY — E2E Test Suite (ENT ISEN Méditerranée)

The opaque-box, requirement-driven Playwright + `pytest` E2E test suite (Tiers 1–4) is implemented under `e2e/` and verified ready for Milestone 5 execution.

## Exact Runner Commands

### Against a running Next.js server (`http://127.0.0.1:3000`):
```bash
python3 -m pytest -c e2e/pytest.ini e2e
```

### With automatic Next.js server startup (`E2E_START_SERVER=1`):
```bash
E2E_START_SERVER=1 python3 -m pytest -c e2e/pytest.ini e2e
```

### With custom base URL:
```bash
python3 -m pytest -c e2e/pytest.ini e2e --base-url=http://127.0.0.1:3001
# or
E2E_BASE_URL=http://127.0.0.1:3001 python3 -m pytest -c e2e/pytest.ini e2e
```

### Run by Tier:
```bash
python3 -m pytest -c e2e/pytest.ini e2e -m tier1
python3 -m pytest -c e2e/pytest.ini e2e -m tier2
python3 -m pytest -c e2e/pytest.ini e2e -m tier3
python3 -m pytest -c e2e/pytest.ini e2e -m tier4
```

## Verification Summary
- **Python / Playwright / Chrome**: `/opt/pyenv/shims/python3` (`Python 3.12.16`), `pytest 9.2.0`, `playwright 1.65.2`, `/usr/bin/google-chrome` (`158.0.8127.36` headless `--no-sandbox`)
- **Syntax**: `python3 -m py_compile` passed with exit code `0` on all 17 `.py` files in `e2e/`
- **Collection**: `python3 -m pytest -c e2e/pytest.ini e2e --collect-only -q` → **91 tests collected** (0 errors, 0 warnings)
- **Verification Gate**: Reviewer 1 (`APPROVE`), Reviewer 2 (`APPROVE`), Challenger 1 (`PASS`), Challenger 2 (`PASS`), Forensic Auditor (`CLEAN`)

## Coverage Summary (91 Tests)

### Tier 1 — Feature Coverage (`54` tests)
| File | Feature Area | Tests |
| --- | --- | --- |
| `e2e/test_tier1_auth_demo.py` | Login, WebAurion Auth, 1-Click Demo, Protected Routes, Logout | 10 |
| `e2e/test_tier1_dashboard.py` | Dashboard (`/`) Greeting, Next Course, KPIs, Today's Schedule | 5 |
| `e2e/test_tier1_agenda.py` | Agenda (`/agenda`) Mobile/Desktop, Week Nav, Types, `EventDetailModal` | 6 |
| `e2e/test_tier1_notes.py` | Notes (`/notes`), Auto-Detect, Cursus Selectors, Rattrapage, Hors Maquette, Simulator | 8 |
| `e2e/test_tier1_absences.py` | Absences (`/absences`) KPIs, Filters, Search, Cards | 5 |
| `e2e/test_tier1_profil.py` | Profil (`/profil`) Personal Info, Bac/Parents/Charters, Theme, Clear Cache, Logout | 5 |
| `e2e/test_tier1_theme_responsive_pwa.py` | Theme Light/Dark (5), Responsive Mobile 375px / Desktop 1280px (5), PWA Manifest & Icons (5) | 15 |

### Tier 2 — Boundary & Corner Cases (`19` tests)
| File | Area | Tests |
| --- | --- | --- |
| `e2e/test_tier2_api_errors.py` | `400` (`text/plain`), `401`, `500` empty body, `504` timeout, TTL Cache vs Refresh, Network Abort | 6 |
| `e2e/test_tier2_grades_boundaries.py` | Empty `S2_CIN`, 0-ECTS UE, `< 6` eliminatory grade, `10.00` retake cap, `25_`/`26_` matching, simulator bounds & non-mutation | 7 |
| `e2e/test_tier2_ui_boundaries.py` | Empty Agenda/Absences/Search, `375px` long-text overflow, `EventDetailModal` error resilience, invalid `localStorage` theme | 6 |

### Tier 3 — Cross-Feature Combinations (`13` tests)
- `e2e/test_tier3_combinations.py`: Pairwise matrix covering `Theme × Viewport × Auth Mode`, `Simulator × Rattrapage × Cursus`, and `Cache × Refresh × API Status`.

### Tier 4 — Real-World End-User Scenarios (`5` tests)
- `e2e/test_tier4_scenarios.py`: 5 complete multi-page student workflows (Mobile Demo Discovery, Connected Student Grade Simulation, Retake & Eliminatory Check, Absences & Profile Management, Session Expiry Recovery & PWA).
