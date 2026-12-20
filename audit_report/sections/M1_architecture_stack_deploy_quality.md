# M1 Audit Section: Architecture, Tech Stack, Deployment & Code Quality (Phases 1, 2, 8 & 9)

**Audit Scope:** Strictly Read-Only Static & Structural Reverse Engineering of `c:\Antigravityyyyy\allconnect\all.connect`  
**Classification Taxonomy:** `Implemented in code` | `Verified through execution or testing` | `Partially functional` | `Implemented but not verified` | `Incomplete` | `Not implemented` | `Broken or failing`

---

## 1. Phase 1 — Discovery & Architecture

### 1.1 Source-Verified Project Overview
Inspection of the actual source code in `backend/` and `frontend/src/` confirms that **AllConnect** is a prototype multi-tenant healthcare management and discovery platform targeting Hyderabad, Telangana:
- **Backend (`backend/main.py`, `backend/routes/*.py`, `backend/database/db.py`):** A Python FastAPI (`2.0.0`) monolithic REST API comprising **15 route modules** (`137` `@router` endpoints plus `4` root/status/SPA-fallback handlers in `main.py`), JWT bearer authentication (`services/auth_utils.py`), PBKDF2-HMAC-SHA256 password hashing, and an atomic-write JSON flat-file persistence layer (`database/db.py`) over **18 JSON tables** (`backend/database/*.json`), backed by a SHA-256 verified snapshot engine (`services/backup_service.py`). **Status:** `Implemented in code` (runtime execution of isolated scratch copies is covered separately in M4 via `BASELINE_TESTS.md`).
- **Frontend (`frontend/src/`):** A React 18 (`18.3.1`) + Vite (`5.4.2`) + Tailwind CSS (`3.4.10`) Single Page Application (`90` source files, `38,111` lines) implementing 6 role-oriented experiences (`Patient`, `Hospital`, `Clinic`, `Doctor`, `Pharmacy`, `Super Admin`) plus public discovery routes (`App.jsx`). Hospital and Clinic dashboards share a unified `OrganisationDashboard.jsx` component (`HospitalDashboard.jsx` and `ClinicDashboard.jsx` are 8-line wrappers). **Status:** `Implemented in code`.
- **Database State Observation:** Although `README.md`, `PROJECT-CONTEXT.md`, and `backend/database/seed.py` describe a small initial Hyderabad dataset (e.g., 5 hospitals, 8 clinics, 15 doctors, 20 patients, 10 pharmacies, 30 appointments), the live JSON files under `backend/database/` have accumulated test/interactive mutations and currently contain **43 hospitals, 18 clinics, 54 doctors, 55 patients, 19 pharmacies, 187 appointments, 59 prescriptions, 34 orders, 29 offers, 63 subscriptions, 59 users, 547 notifications, and 759 audit logs**. Additionally, `backend/database/audit_logs.json` had a pre-existing uncommitted modification (`+11` lines, SHA-256 `FC1889617685A38F315E745E7AB557525B2960870165471AEB85F1CC65863C82`) prior to audit start.

---

### 1.2 Complete Repository Hierarchy & Unnecessary / Duplicate / Orphan / Deprecated File Register

Excluding `.git/`, `node_modules/`, and `audit_report/`, the repository contains **769 files** across 7 top-level areas:

| Top-Level Area | File Count | Contents Summary | Audit Classification |
|---|---:|---|---|
| `(root)` | 3 | `.gitignore`, `PROJECT-CONTEXT.md`, `README.md` | Active config/docs (`Implemented in code` / Docs) |
| `.agent/` | 24 | 5 rule files (`.agent/rules/*.md`), 19 skill directories (`.agent/skills/*/SKILL.md`) | AI agent workspace metadata |
| `backend/` | 563 | 24 active `.py` files, 17 `test_*.py` scripts, 18 `*.json` DB files, `requirements.txt`, 20 `.pyc` cache files, 21 `backups/` dirs (399 files), 82 `secure_documents/` files, 0 `uploads/` files | Mixed active code, test artifacts, and accumulated backups/uploads |
| `development/` | 7 | `API-STATUS.md`, `BUG-TRACKER.md`, `CHANGELOG.md`, `DATABASE-STATUS.md`, `DEVELOPMENT-STATUS.md`, `FEATURE-TRACKER.md`, `UI-STATUS.md` | Development trackers (partially stale vs code) |
| `docs/` | 45 | 25 numbered `.md` files (`00`–`24`) + 20 `.md` files across `architecture/`, `requirements/`, `security/`, `workflows/` | **Contains 19 exact SHA-256 duplicates + 1 near-duplicate** |
| `frontend/` | 106 | `index.html`, `maps.html`, `package.json`, `package-lock.json`, `vite.config.js`, `tailwind.config.js`, `postcss.config.js`, `public/` (3), `dist/` (6), `src/` (90) | Active SPA + **1 orphan 2,949-line HTML (`maps.html`) + 10 zero-ref `src/` files + 1 null stub** |
| `prompts/` | 21 | `README.md`, `MASTER-PROMPT.md`, `PROMPT-01`..`PROMPT-19` | Historical build prompt specs (partially contradicted by code) |

#### Explicit Register of Unnecessary, Duplicate, Orphan, Test-Artifact, and Deprecated Files

1. **Documentation Duplicates (`docs/` — 20 redundant files):**
   - **19 byte-for-byte identical pairs (verified by SHA-256):**
     - `docs/00-PROJECT-OVERVIEW.md` == `docs/requirements/project-overview.md` (`a170f3c01dcf`)
     - `docs/01-BUSINESS-VISION.md` == `docs/requirements/business-vision.md` (`97a32dbad932`)
     - `docs/02-PRODUCT-REQUIREMENTS.md` == `docs/requirements/product-requirements.md` (`f5d424e70bd5`)
     - `docs/03-SYSTEM-ARCHITECTURE.md` == `docs/architecture/system-architecture.md` (`ff440957380c`)
     - `docs/04-FRONTEND-ARCHITECTURE.md` == `docs/architecture/frontend-architecture.md` (`307fd888be59`)
     - `docs/05-BACKEND-ARCHITECTURE.md` == `docs/architecture/backend-architecture.md` (`bffab572af8d`)
     - `docs/06-DATABASE-SCHEMA.md` == `docs/architecture/database-schema.md` (`d77aa0365a96`)
     - `docs/07-USER-ROLES-AND-PERMISSIONS.md` == `docs/security/user-roles-and-permissions.md` (`4194c6048411`)
     - `docs/08-PATIENT-WORKFLOW.md` == `docs/workflows/patient-workflow.md` (`50798874542f`)
     - `docs/09-HOSPITAL-WORKFLOW.md` == `docs/workflows/hospital-workflow.md` (`f62666428516`)
     - `docs/10-CLINIC-WORKFLOW.md` == `docs/workflows/clinic-workflow.md` (`747a39687b9d`)
     - `docs/11-DOCTOR-WORKFLOW.md` == `docs/workflows/doctor-workflow.md` (`24e122d09926`)
     - `docs/12-PHARMACY-WORKFLOW.md` == `docs/workflows/pharmacy-workflow.md` (`c02f4d23ab2c`)
     - `docs/14-APPOINTMENT-SYSTEM.md` == `docs/workflows/appointment-system.md` (`39a4e77825e6`)
     - `docs/15-PRESCRIPTION-SYSTEM.md` == `docs/workflows/prescription-system.md` (`8db1ad6e7ad6`)
     - `docs/19-SECURITY-AND-PRIVACY.md` == `docs/security/security-and-privacy.md` (`ddaf687dfcca`)
     - `docs/20-API-DOCUMENTATION.md` == `docs/architecture/api-documentation.md` (`ca7e954465f3`)
     - `docs/23-DEVELOPMENT-ROADMAP.md` == `docs/requirements/development-roadmap.md` (`fa72c8cb5f3e`)
     - `docs/24-KNOWN-LIMITATIONS.md` == `docs/security/known-limitations.md` (`775b59037994`)
   - **1 near-duplicate (4-byte diff):** `docs/13-SUPER-ADMIN-WORKFLOW.md` (`3,768 B`) vs `docs/workflows/super-admin-workflow.md` (`3,764 B`) differ solely by the `# 13: ` heading prefix.
   - Five numbered docs (`16`, `17`, `18`, `21`, `22`) have no subfolder mirrors.

2. **Orphan & Unrelated Frontend File (`frontend/maps.html` — 2,949 lines, `108,463 B`):**
   - Contains a standalone Bootstrap 5 + FontAwesome + Animate.css + Leaflet HTML template titled `"Location Boundary Management - Admin Dashboard"` with CSS comment `/* LexCorp Dashboard Theme Variables */` (`frontend/maps.html:7,23,1293`).
   - Completely unreferenced by `frontend/index.html`, `vite.config.js`, `frontend/src/*`, or `frontend/dist/`. Appears to be an external template/sandbox artifact left in `frontend/`.

3. **Dead / Orphan Frontend Source Files (`frontend/src/` — 10 zero-reference files + 1 null stub):**
   Static cross-reference scanning across all 90 files under `frontend/src/` shows zero inbound references to:
   - `frontend/src/pages/admin/SuperAdminDashboard.jsx` (`860 lines`, `44,112 B`) — deprecated monolithic Super Admin dashboard superseded by `SuperAdminRouter.jsx` + modular pages.
   - `frontend/src/pages/admin/DoctorManagement/DoctorsListPage.jsx` (`9,059 B`) & `DoctorRegisterPage.jsx` (`10,194 B`) — `SuperAdminRouter.jsx:62-63` redirects `doctors` and `doctors/register` straight to `/dashboard/admin`.
   - `frontend/src/pages/admin/ClinicManagement/ClinicRegisterPage.jsx` (`249 B`), `HospitalManagement/HospitalRegisterPage.jsx` (`255 B`), `PharmacyManagement/PharmacyRegisterPage.jsx` (`255 B`) — obsolete redirect shims; `SuperAdminRouter.jsx` handles those redirects inline.
   - `frontend/src/pages/doctor/DoctorHistoryTab.jsx` (`6,793 B`), `DoctorRecordsTab.jsx` (`11,734 B`), `DoctorSettingsTab.jsx` (`9,594 B`) — superseded by `DoctorDashboard.jsx:57-61`, which maps `records`, `history`, and `settings` routes onto `DoctorPatientsTab` and `DoctorProfileTab`.
   - `frontend/src/pages/organization/types.js` (`5 lines`, `128 B`) — unused constant file (`ORG_TYPES`).
   - **Null Stub (`frontend/src/components/patient/PatientSubNav.jsx`, 8 lines):** Exports `() => null` and is still imported/rendered by 6 patient pages (`MyAppointmentsPage.jsx`, `MyDoctorsPage.jsx`, `NotificationsPage.jsx`, `PatientPortalPage.jsx`, `PatientSettingsPage.jsx`, `PrescriptionsPage.jsx`).

4. **Backend Entrypoint Overlap (`backend/main.py` vs `backend/run.py` vs `backend/wsgi.py`):**
   - `backend/main.py` (`131 lines`) defines `app = FastAPI(...)` and has a `__main__` block running `uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)`.
   - `backend/run.py` (`15 lines`) adjusts `sys.path`, re-exports `app`, and runs `uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)` (inconsistent bind host vs `main.py`).
   - `backend/wsgi.py` (`27 lines`) wraps `fastapi_app` using `a2wsgi.ASGIMiddleware` for PythonAnywhere WSGI hosting, returning an inline HTML error page if `a2wsgi` is missing. All three entrypoints work toward the same `main:app` target, creating minor ambiguity in deployment docs.

5. **Backend Test Artifacts, Backups & Committed Runtime Caches:**
   - **`backend/backups/` (21 directories, 399 files):** Timestamped folders (`backup_20261119_224715_automated_test` through `backup_20261119_234517_pre_delete_cleanup`) generated during prior test runs; each folder holds 19 files (`18` table copies + `manifest.json`), with high content duplication across non-mutated tables.
   - **`backend/secure_documents/` (82 files: 58 `.pdf`, 16 `.jpg`, 8 `.png`):** Accumulated synthetic/test accreditation documents uploaded during test runs (`test_registration_automation.py`, `test_complete_platform_security_data.py`, etc.). During Graphify file detection, `pypdf` emitted **26 `EOF marker not found` warnings** on synthetic/truncated test PDFs in this directory.
   - **`backend/**/__pycache__/` (20 `.pyc` files):** Pre-existing compiled Python bytecode present in the workspace (gitignored via `.gitignore`).
   - **`frontend/dist/` (6 pre-built files):** Pre-built Vite bundle (`index-Dqu69UXg.js` `1,907,881 B` / `1.82 MiB`, `index-ZIpaJbm-.css` `96,569 B`, `index.html`, `manifest.webmanifest`, `pwa-icon.svg`, `sw.js`). Note `frontend/dist/sw.js` is byte-identical to `frontend/public/sw.js` (`9c0e4511ab74`).
   - **`backend/test_*.py` (17 scripts):** Mix of `unittest` modules and standalone procedural scripts (`test_flows.py`, `test_final_update.py`, `test_registration_automation.py`, etc.) placed directly inside `backend/` root rather than a `backend/tests/` folder, and executing against live `backend/database/*.json`.

---

### 1.3 Graphify Knowledge-Graph Analysis (`audit_report/graphify-out/`)

Graphify AST extraction was executed with CWD isolated inside `audit_report/` (targeting the repository while excluding `audit_report/`, `node_modules/`, `frontend/dist/`, `backend/backups/`, and `backend/secure_documents/`).

- **Corpus Detected (after exclusions):** `213` files (`134` code files, `78` markdown documents, `1` SVG image `frontend/public/pwa-icon.svg`).
- **Graph Metrics (`GRAPH_REPORT.md` & `graph.json`):**
  - **652 nodes · 948 edges · 92 communities**
  - **Extraction composition:** `66% EXTRACTED` · `34% INFERRED` (`318` inferred edges, avg confidence `0.79`) · `0% AMBIGUOUS`
  - **Diagnostics (`graphify.diagnostics`):** `679` dangling-endpoint edges (predominantly ES6 extensionless JSX/JS imports that AST does not resolve across modules), `1` collapsed edge pair (`admin.py` -> `admin_register_pharmacy_admin` at `L1025` and `L1259`, confirming the duplicate route symbol).

- **Top 10 God Nodes (Structural Hubs):**

| Rank | Node | Edges | Source Location | Architectural Role |
|---:|---|---:|---|---|
| 1 | `find_one()` | 77 | `backend/database/db.py:59` | Universal single-record lookup hub across all 15 routers |
| 2 | `find_all()` | 71 | `backend/database/db.py:53` | Universal table-scan hub (betweenness centrality `0.095`) |
| 3 | `update()` | 56 | `backend/database/db.py:70` | Primary mutation hub (betweenness centrality `0.082`) |
| 4 | `log_audit_event()` | 39 | `backend/routes/admin.py:46` | Cross-cutting audit trail helper imported by `auth.py`, `doctors.py`, `patients.py`, `data_management.py` |
| 5 | `insert()` | 28 | `backend/database/db.py:64` | Record insertion hub |
| 6 | `useAuth()` | 24 | `frontend/src/context/AuthContext.jsx:136` | Frontend session/role context consumer hub |
| 7 | `normalize_doctor()` | 16 | `backend/routes/doctors.py:545` | Doctor schema normalization hub |
| 8 | `TestDiscoveryAndProfileNavigation` | 15 | `backend/test_discovery_and_profile_navigation.py` | Test suite cluster |
| 9 | `TestProfileAndStandardizedBooking` | 12 | `backend/test_profile_and_standardized_booking.py` | Test suite cluster |
| 10 | `save_table()` | 12 | `backend/database/db.py:36` | Low-level atomic JSON persistence writer |

- **Community & Structural Findings:**
  - **Tight Backend Coupling on `db.py` + Cross-Router Import:** Communities `0` (`find_one()`, 79 nodes, cohesion `0.05`), `2` (`data_management.py`, 44 nodes, cohesion `0.07`), `3` (`insert()`, 29 nodes), and `4` (`update()`, 37 nodes) are heavily bridged through `db.py` CRUD functions and `routes/admin.py:log_audit_event()`. Notably, `auth.py`, `doctors.py`, `patients.py`, and `data_management.py` import `log_audit_event` (and `check_super_admin`/`SECURE_DOCS_DIR`) directly from `routes/admin.py`, creating router-to-router coupling rather than isolating shared audit logic in `services/`.
  - **Frontend Fragmentation:** Most React page components form thin 1–2 node communities (`cohesion = 1.0`) bridged primarily through `useAuth()` (Community `1`, 29 nodes, cohesion `0.04`), reflecting large self-contained page components (`700`–`1,700` lines each) with minimal shared business hooks.

---

### 1.4 Reconstructed System Flows & Architecture Diagrams

1. **Frontend Flow (`arch_component_level.mmd`):** Browser loads `index.html`, registers `public/sw.js` (network-first shell cache explicitly bypassing `/api/*` and `/uploads/*`), mounts `main.jsx` -> `App.jsx` (`ErrorBoundary` -> `AuthProvider` -> `BrowserRouter`). Public and patient routes render inside `PatientAppLayout` (`PatientAppHeader` + `PatientBottomNav`), whereas provider routes (`/dashboard/hospital/*`, `clinic/*`, `doctor/*`, `pharmacy/*`, `admin/*`) render inside `ProtectedDashboardLayout` (`Sidebar` + `Navbar` + role check allowing `requiredRole` or `super_admin`). All REST calls flow through `services/api.js`, which injects `Authorization: Bearer <token>` from `localStorage`.
2. **Backend Flow (`arch_request_response_flow.mmd`):** Requests enter FastAPI (`main.py`), pass `CORSMiddleware` (`allow_origins=["*"]`), and match one of 15 `APIRouter` modules (`/api/auth`, `/api/patients`, etc.). Protected endpoints use `Depends(get_current_user_payload)` (or `check_super_admin`) to decode HS256 JWTs, run Pydantic v2 request validation (`models/schemas.py`), perform inline role/tenant/consent checks, and delegate persistence to `database/db.py`. Non-API GET requests fall through to `serve_spa()` serving `frontend/dist/index.html` when built.
3. **Database & Backup Flow (`arch_database_flow.mmd`):** `main.py` calls `seed_database(force=False)` at module import time to populate empty tables. Runtime reads/writes go through `db.py` (`load_table` / `save_table`), which acquires a per-table `threading.Lock`, reads/parses full JSON lists in memory, and writes via `.tmp` + `os.replace`. `data_management.py` invokes `services/backup_service.py` for SHA-256 checksummed snapshots in `backend/backups/` and 7-day rolling retention.
4. **Authentication Flow:** `POST /api/auth/login` checks in-memory `_FAILED_LOGINS` (429 after 5 failures within 900s), verifies PBKDF2-HMAC-SHA256 (`100,000` iterations, `16`-byte salt), writes an `audit_logs` record, and returns a 24-hour HS256 JWT containing `{sub, username, role, organization_id, entity_id, full_name}`.
5. **External Integration Flow:** Only client-side map rendering and reverse geocoding call external services—`InteractiveLocationPicker.jsx` loads OpenStreetMap raster tiles (`tile.openstreetmap.org`) and queries Nominatim (`nominatim.openstreetmap.org/reverse` and `/search`) with a local coordinate bounding-box fallback for Hyderabad localities. `index.html` loads Google Fonts (`Plus Jakarta Sans`). No external SMS, email, payment gateway, Google Maps, or Cloud OCR API is integrated.

**Diagram Deliverables (Existing Components Only; Proposed Improvements Strictly Separated):**
- High-Level Architecture: `audit_report/diagrams/arch_high_level.mmd`
- Component-Level Architecture: `audit_report/diagrams/arch_component_level.mmd`
- Request-Response Flow: `audit_report/diagrams/arch_request_response_flow.mmd`
- Database Communication Flow: `audit_report/diagrams/arch_database_flow.mmd`

---

## 2. Phase 2 — Technology Stack Analysis

### 2.1 Complete Technology Stack Inventory

| Technology | Category | Version | Where Used | Purpose | Why It Is Used | Actual Implementation |
|---|---|---|---|---|---|---|
| Python | Language | 3.12.10 (host); 3.10+ (docs) | `backend/*.py` | Backend runtime & test scripts | Rapid API prototyping with FastAPI & Pydantic | `Implemented in code` across 24 backend `.py` modules + 17 `test_*.py` scripts |
| JavaScript (ES2022 / JSX) | Language | ES Modules (`"type": "module"`) | `frontend/src/**/*.js(x)` | SPA UI logic & client state | Component-driven React UI | `Implemented in code` across 90 files (`38,111` lines) |
| HTML5 / CSS3 | Markup & Styling | HTML5 / CSS3 | `frontend/index.html`, `frontend/src/index.css`, `frontend/maps.html` | Document shell, typography, base styles | PWA metadata, Tailwind directives | `Implemented in code` (`maps.html` is an orphaned Bootstrap 5 HTML file) |
| React | Frontend Framework | `^18.3.1` | `frontend/package.json`, `frontend/src/` | Component UI & Context state | Rich SPA dashboards with Error Boundaries | `Implemented in code` (`AuthContext.jsx`, `ErrorBoundary.jsx`, 67 pages) |
| React DOM | Frontend Renderer | `^18.3.1` | `frontend/src/main.jsx` | Browser DOM mounting | Standard React 18 root rendering | `Implemented in code` via `ReactDOM.createRoot` |
| React Router DOM | Frontend Routing | `^6.26.2` | `frontend/src/App.jsx`, `SuperAdminRouter.jsx` | Client-side SPA & role routing | Nested route guards per role | `Implemented in code` with `<Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>` |
| Vite | Build Tool & Dev Server | `^5.4.2` (`@vitejs/plugin-react ^4.3.1`) | `frontend/vite.config.js`, `frontend/dist/` | HMR dev server (`:5173`) & production bundler | Fast ES module bundling + `/api` & `/uploads` proxy | `Implemented in code`; pre-built `frontend/dist/` bundle (`1.82 MiB` JS) present |
| Tailwind CSS / PostCSS / Autoprefixer | Styling Framework | `^3.4.10` / `^8.4.45` / `^10.4.20` | `frontend/tailwind.config.js`, `postcss.config.js`, `src/index.css` | Utility-first responsive UI | Rapid healthcare palette (`medblue`, `medteal`) & mobile/desktop layouts | `Implemented in code` across all JSX pages/components |
| Lucide React | Icon Library | `^0.441.0` | `frontend/src/components/`, `pages/` | Vector UI icons | Consistent lightweight medical & dashboard iconography | `Implemented in code` across JSX components |
| Recharts | Data Visualization | `^2.12.7` | `SuperAdminOverview.jsx`, `BillingRevenuePage.jsx`, `OverviewTab.jsx`, etc. | Revenue, appointment & telemetry charts | Declarative React SVG charting | `Implemented in code` for admin/org analytics dashboards |
| qrcode.react | QR Generation | `^4.2.0` | `HealthIdCardModal.jsx`, `PatientPortalPage.jsx`, `PatientDashboard.jsx` | Render Universal Health ID QR codes | Client-side QR rendering of `verify-patient?token=...` | `Implemented in code` (`QRCodeSVG`) |
| clsx & tailwind-merge | CSS Utilities | `^2.1.1` / `^2.5.2` | `frontend/package.json` | Conditional class merging | Clean Tailwind class composition | Installed in `package.json` (`Implemented in code` dependency) |
| Service Worker + Web App Manifest | PWA Layer | Custom ES5/ES6 SW (`v1`) | `frontend/index.html`, `public/sw.js`, `public/manifest.webmanifest` | Installable patient shell & offline shell fallback | Mobile-app-like patient access without caching `/api/*` PHI | `Implemented in code`; `sw.js` explicitly skips `/api`, `/uploads`, and non-GET requests |
| FastAPI | Backend Web Framework | `>=0.100.0` | `backend/main.py`, `backend/routes/*.py` | Async/sync REST API & OpenAPI `/docs` | Automatic Pydantic validation & dependency injection | `Implemented in code` (`15` routers, `137` `@router` endpoints; multipart check monkey-patched in `main.py:19`) |
| Uvicorn | ASGI Server | `>=0.22.0` | `backend/main.py`, `backend/run.py` | Local ASGI HTTP server (`:8000`) | Native FastAPI ASGI execution with `--reload` | `Implemented in code` (dev launcher) |
| a2wsgi | ASGI-to-WSGI Adapter | `>=1.10.0` | `backend/wsgi.py` | WSGI bridge (`application = ASGIMiddleware(fastapi_app)`) | Enables PythonAnywhere WSGI deployment | `Implemented in code`, **not verified** in production WSGI runtime |
| Pydantic | Schema Validation | `>=2.0.0` | `backend/models/schemas.py` | Typed request body validation | Enforce required fields on core payloads | `Implemented in code` (`17` `BaseModel` classes; several admin/doctor/patient routes still accept raw `Dict[str, Any]`) |
| PyJWT + stdlib HMAC | Authentication / JWT | `>=2.8.0` | `backend/services/auth_utils.py`, `config.py` | HS256 JWT creation & verification (`24h` expiry) | Stateless role/tenant claims (`sub`, `role`, `organization_id`, `entity_id`) | `Implemented in code` with stdlib base64url+HMAC fallback if PyJWT unavailable |
| PBKDF2-HMAC-SHA256 (`hashlib`) | Cryptography | Python stdlib | `backend/services/auth_utils.py:21-34` | Password hashing (`100,000` iterations, `16`-byte salt) | Secure credential storage without `bcrypt` native binary dependency | `Implemented in code` |
| python-multipart | Form / File Upload Parser | `>=0.0.6` | `backend/requirements.txt`, `routes/admin.py` | `UploadFile` / `Form` parsing | Logo & accreditation document uploads | `Implemented in code`; `main.py:17-21` overrides `ensure_multipart_is_installed` as a workaround |
| httpx | HTTP Client | `>=0.24.0` | `backend/requirements.txt`, `backend/test_*.py` | FastAPI `TestClient` transport | Required by Starlette/FastAPI `TestClient` | `Implemented in code` (test dependency) |
| JSON Flat-File Repository + `threading.Lock` | Database Engine | Python stdlib (`json`, `os`, `threading`) | `backend/database/db.py`, `backend/database/*.json` | Persistence for `18` collections | Zero-setup local prototype persistence with `.tmp` -> `os.replace` | `Implemented in code`; PostgreSQL 16 (`docs/`, `PROJECT-CONTEXT.md`) is **Not implemented** |
| Local SHA-256 Backup Engine | Backup / Recovery | Python stdlib (`shutil`, `hashlib`) | `backend/services/backup_service.py`, `routes/data_management.py` | Timestamped JSON backups, integrity check, 7-day purge | Snapshot before destructive ops or restore | `Implemented in code` (`21` backup dirs on disk) |
| Symptom Mapper (`symptomMapper.js` & `DEPARTMENT_SYNONYMS`) | AI/ML (Rule-Based Search) | N/A (Static Dictionary) | `frontend/src/utils/symptomMapper.js`, `backend/routes/doctors.py:10-79`, `HospitalsListPage.jsx`, `ClinicsListPage.jsx` | Map patient symptoms (`fever`, `bone`, etc.) to medical specialties | Deterministic keyword lookup without external LLM/ML cost | **Rule-based dictionary only — zero AI/ML** (`Implemented in code`) |
| Simulated Prescription OCR | AI/ML (Simulated OCR) | N/A (Hardcoded Mock) | `backend/routes/prescriptions.py:139-174` (`/simulate-ocr`) | Demonstrate camera/file Rx extraction UI | Prototype UX without Cloud Document AI / Tesseract | **Simulated (`random.choice` over 2 canned JSON payloads) — zero OCR/ML** (`Implemented in code`) |
| Reverse Pharmacy Quotation Engine | AI/ML (Simulated Pricing) | N/A (Rule/Random Mock) | `backend/routes/orders.py:32-99` (`/request-quotations`) | Generate itemized pharmacy price & ETA comparisons | Prototype marketplace comparison using `sample_medicines.json` | **Deterministic/randomized mock (`random.choice` variance + static `distances`) — no live pharmacy POS API** (`Implemented in code`) |
| Leaflet + OpenStreetMap + Nominatim | Mapping & Geolocation | `leaflet ^1.9.4` | `frontend/src/components/InteractiveLocationPicker.jsx`, `frontend/maps.html` | Interactive pin drag, map search & reverse geocoding | Free OSM map tiles & Nominatim geocoding without API keys | `Implemented in code`; **Google Maps (`@react-google-maps/api`) from `PROMPT-16` is Not implemented** |
| Google Fonts (`Plus Jakarta Sans`) | External Asset CDN | Web Font | `frontend/index.html:17` | UI typography | Clean clinical sans-serif rendering | `Implemented in code` (requires internet; falls back to `sans-serif`) |

### 2.2 Explicit AI/ML Verification Summary
A targeted scan of `backend/`, `frontend/src/`, `backend/requirements.txt`, and `frontend/package.json` found **zero** ML, NLP, LLM, or computer-vision libraries (`openai`, `google-generativeai`, `tesseract`, `textract`, `scikit-learn`, `torch`, `tensorflow` are all absent). Specifically:
1. **Symptom Search (`frontend/src/utils/symptomMapper.js:1-96`, `backend/routes/doctors.py:10-79`):** Implemented purely as static keyword-to-specialty dictionaries (`SYMPTOM_SPECIALITY_MAP` with 56 keys in JS; `DEPARTMENT_SYNONYMS` with 14 departments in Python) using `.includes()` and 4-character prefix checks (`symptom.slice(0, 4)`).
2. **Prescription OCR (`backend/routes/prescriptions.py:139-174`):** `POST /api/prescriptions/simulate-ocr` ignores any uploaded file content (`req: Dict[str, Any]` is never read) and returns `random.choice(sample_ocr_scenarios)` from 2 hardcoded Hyderabad prescription examples with static `confidence_score` values (`0.94` and `0.91`).

---

## 3. Phase 8 — Configuration, Environment & 10-Step Setup / Execution / Deployment

### 3.1 Configuration & Build Inspection
- **`backend/config.py` (`14 lines`):** Computes `BASE_DIR`, `DATABASE_DIR`, and `UPLOADS_DIR`, creates 4 upload subdirectories at import time (`prescriptions`, `reports`, `organization_logos`, `advertisements`), sets `ALGORITHM = "HS256"`, `ACCESS_TOKEN_EXPIRE_MINUTES = 1440` (24 hours), and reads `SECRET_KEY` from `os.getenv("SECRET_KEY", "[REDACTED_DEFAULT_SECRET]")`.
- **Missing Environment Templates:** Neither `.env` nor `.env.example` exists in the repository; `.gitignore` ignores `.env*`.
- **`backend/main.py` (`131 lines`):** Seeds `backend/database/*.json` on module import (`seed_database(force=False)`), configures `CORSMiddleware` with `allow_origins=["*"]` and `allow_credentials=True` (invalid/insecure combination for browser credentialed requests under CORS spec, though `Authorization` header relies on `localStorage` rather than cookies), mounts `/uploads` and (if present) `frontend/dist/assets` at `/assets`, and serves `frontend/dist/index.html` via catch-all `/{full_path:path}`.
- **`frontend/vite.config.js` (`20 lines`):** Dev server fixed on port `5173` with hardcoded proxy targets `/api` -> `http://localhost:8000` and `/uploads` -> `http://localhost:8000`.
- **Pre-Built Distribution (`frontend/dist/`):** Contains 6 pre-built files (`index-Dqu69UXg.js` `1.82 MiB` unsplit monolithic bundle, `index-ZIpaJbm-.css` `96.6 KB`, `index.html`, `manifest.webmanifest`, `pwa-icon.svg`, `sw.js`).
- **Missing Deployment Infrastructure:** Despite `docs/21-DEPLOYMENT-GUIDE.md` referencing `start_backend.bat`, `start_frontend.bat`, `backend/Dockerfile`, `frontend/Dockerfile`, Gunicorn, Nginx, and PostgreSQL, **none** of those files exist in the repository, and there is no `.github/workflows/` CI/CD pipeline.

### 3.2 10-Step Setup, Execution & Deployment Procedure

> **Evidence Note:** Steps 1–7 reflect actual repository setup/build structure (isolated scratch verification is reported in `BASELINE_TESTS.md` via M4); commands marked **[Recommendation]** are unexecuted/recommended operational or production steps not automated in the repo.

1. **Step 1 — Verify Prerequisites:** Ensure Python `3.10+` (host verified: `3.12.10`) and Node.js `18+` / npm (host verified: `v26.5.0` / `11.17.0`) are installed.
2. **Step 2 — Configure Environment Variables `[Recommendation]`:** Create `backend/.env` (no `.env.example` exists in repo) and export a cryptographically strong `SECRET_KEY` instead of relying on the hardcoded fallback in `backend/config.py:8`:
   - *Recommended:* `$env:SECRET_KEY="<strong-random-64-hex>"`
3. **Step 3 — Install Backend Dependencies `[Recommendation]`:** Install packages from `backend/requirements.txt` (`fastapi`, `uvicorn[standard]`, `pydantic`, `PyJWT`, `python-multipart`, `httpx`, `a2wsgi`):
   - *Recommended:* `python -m pip install -r backend/requirements.txt` (add `pytest` separately if running test suites via pytest).
4. **Step 4 — Install Frontend Dependencies `[Recommendation]`:** Install npm packages defined in `frontend/package.json` / `package-lock.json`:
   - *Recommended:* `cd frontend && npm ci`
5. **Step 5 — Understand Startup Seeding & Disk Side Effects:** Importing `backend/main.py` automatically creates `backend/uploads/*`, `backend/secure_documents/`, `backend/backups/`, and invokes `seed_database(force=False)` against `backend/database/*.json`.
6. **Step 6 — Start Backend API (Local Development) `[Recommendation - Do Not Run on Audited Repo]`:** Launch Uvicorn via `python -B backend/run.py` (`127.0.0.1:8000`) or `python -B backend/main.py` (`0.0.0.0:8000`). Swagger UI is exposed at `/docs`.
7. **Step 7 — Start Frontend Dev Server (Local Development) `[Recommendation]`:** Run `cd frontend && npm run dev` (`http://localhost:5173`), which proxies `/api` and `/uploads` to `http://localhost:8000`.
8. **Step 8 — Build Production Frontend Bundle `[Recommendation]`:** Run `cd frontend && npm run build` to regenerate `frontend/dist/` (already pre-built on disk; do not overwrite during read-only audit). When `frontend/dist/` exists, `backend/main.py` serves both the API and the React SPA from port `8000`.
9. **Step 9 — Run Isolated Verification Tests `[Recommendation]`:** Execute `backend/test_*.py` only against a temporary/isolated copy of `backend/` (since tests mutate `backend/database/*.json`, `backend/backups/`, and `backend/secure_documents/`). See M4 / `BASELINE_TESTS.md` for actual isolated test outcomes.
10. **Step 10 — Production Packaging & Hardening `[Recommendation — Not Implemented in Repo]`:**
    - Use `backend/wsgi.py` (`a2wsgi.ASGIMiddleware`) for WSGI hosts like PythonAnywhere, OR run ASGI workers behind Nginx (`uvicorn`/`gunicorn -k uvicorn.workers.UvicornWorker` — not in `requirements.txt`).
    - Restrict `allow_origins` in `backend/main.py:47`, disable `/api/auth/demo-accounts` in production, move `SECRET_KEY` to mandatory env config, add Dockerfiles/CI, and migrate `backend/database/db.py` from JSON files to PostgreSQL 16 before multi-worker deployment (per-process `threading.Lock` does **not** synchronize across multiple OS worker processes).

---

## 4. Phase 9 — Code Quality, Maintainability & Technical Debt

### 4.1 File & Function-Level Technical Debt Register

1. **Duplicate Route & Function Shadowing (`backend/routes/admin.py:1025` & `1259`) — High Debt:**
   - `@router.post("/pharmacies/register")` with `def register_pharmacy_admin(...)` is defined twice in the same module. Line `1025` delegates to `register_organization_unified()` (creating both pharmacy and user account), whereas line `1259` defines a legacy handler that creates only a `pharmacies` record without a user account and overwrites the Python symbol `register_pharmacy_admin`. FastAPI routes incoming requests to the first registered route (`1025`), leaving `1259` dead/unreachable route code.
2. **TOCTOU Read-Modify-Write Race Condition (`backend/database/db.py:64-95`) — High Debt:**
   - `load_table()` and `save_table()` each acquire and release `_get_lock(table_name)` independently. `insert()`, `update()`, and `delete()` call `load_table()`, mutate the Python list **outside any lock**, and then call `save_table()`. Under concurrent requests (even within a single process), two simultaneous inserts/updates overwrite each other's changes. Furthermore, multi-process workers (e.g., Gunicorn `-w 4`) share no cross-process file lock (`fcntl`/`msvcrt`), risking JSON corruption/lost updates.
3. **Silent & Broad Exception Swallowing (18 `except Exception:` blocks, 10 silent `pass`):**
   - `backend/database/db.py:32,50`: `load_table` catches `Exception` and returns `[]`, meaning a transient JSON syntax or I/O error makes the entire table appear empty (and a subsequent `insert`/`save_table` could overwrite all records with 1 item!).
   - `backend/main.py:17-21`: Monkey-patches `fastapi.dependencies.utils.ensure_multipart_is_installed = lambda: None` inside `except Exception: pass`, masking missing/broken multipart dependencies until runtime upload failure.
   - `backend/services/auth_utils.py:93,101`: `create_access_token` and `decode_access_token` catch `Exception` around `PyJWT` calls and silently fall back to `_builtin_jwt_*` (even on invalid signatures/expired tokens, causing double verification overhead).
   - `backend/services/backup_service.py:66,126,143,209,229`, `backend/routes/admin.py:62,294,418`, `backend/routes/data_management.py:138,505,553,561`, `backend/routes/patients.py:18,237`: Catch broad `Exception` without structured logging or alerting.
4. **Monolithic Files & Oversized Functions:**
   - **Backend:** `database/seed.py` (`1,951 lines`), `routes/admin.py` (`1,566 lines`, `47` functions, `register_organization_unified` is `266` lines), `routes/doctors.py` (`1,322 lines`, `discovery_search` is `269` lines), `routes/data_management.py` (`635 lines`), `routes/appointments.py` (`497 lines`, `book_appointment` is `182` lines).
   - **Frontend:** `DoctorsTab.jsx` (`1,712 lines`, `85.8 KB`), `AppointmentBookingModal.jsx` (`1,395 lines`, `69.7 KB`), `UnifiedOrgRegisterPage.jsx` (`1,217 lines`, `56.0 KB`), `PharmacyDashboard.jsx` (`1,129 lines`), `MyAppointmentsPage.jsx` (`1,055 lines`), `PatientPortalPage.jsx` (`1,047 lines`), `DoctorPrescriptionsTab.jsx` (`1,014 lines`), `LandingPage.jsx` (`981 lines`), `DataManagementPage.jsx` (`940 lines`). None of the frontend routes use `React.lazy()` code splitting, yielding a `1.82 MiB` single JS chunk in `frontend/dist/assets/`.
5. **4x Duplicated Symptom-Mapping Dictionaries:**
   - `DEPARTMENT_SYNONYMS` (`backend/routes/doctors.py:10-79`), `SYMPTOM_SPECIALITY_MAP` (`frontend/src/utils/symptomMapper.js:1-60`), `SYMPTOM_DEPT_SYNONYMS` (`frontend/src/pages/admin/HospitalsListPage.jsx`), and `SYMPTOM_CLINIC_SYNONYMS` (`frontend/src/pages/admin/ClinicsListPage.jsx`) duplicate symptom-to-department mapping logic independently, risking search drift.
6. **Storage Metric Double-Counting Bug (`backend/routes/data_management.py:66,82-104`):**
   - `calculate_platform_storage_metrics()` computes `uploads_total = get_dir_size(UPLOADS_DIR)` (which already includes `organization_logos`, `prescriptions`, `reports`, and `advertisements`), then emits `uploads_general`, `organization_logos`, and `prescriptions_and_reports` as sibling entries under `components` with `percentage_of_used` calculated against `total_used_bytes`—causing component breakdown percentages to double-count upload bytes and exceed `100%`.
7. **Sequential ID Generation Collisions & Full-Table Audit Overhead:**
   - ID generation across routes (`auth.py`, `prescriptions.py`, `orders.py`, `admin.py`) uses `len(table) + 1` or `len(table) + 101`. Deleting any record causes the next insert to generate a **duplicate ID**.
   - `log_audit_event()` (`backend/routes/admin.py:46-64`) reads and rewrites the entire `audit_logs.json` (`277 KB`, `759` records) synchronously on every login and mutation, and hardcodes `ip_address="127.0.0.1"` (`admin.py:46,576,587,631`, `patients.py:334,397`) rather than extracting client IP from `Request`.
8. **Hardcoded Secrets, Demo Credentials & Unbounded In-Memory State (Redacted):**
   - `backend/config.py:8`: Hardcoded fallback `SECRET_KEY` (`[REDACTED_SECRET_KEY]`).
   - `backend/routes/auth.py:301-308`: Public unauthenticated `GET /api/auth/demo-accounts` exposes all 6 role usernames and plaintext passwords (`[REDACTED_DEMO_PW]`).
   - `backend/database/seed.py:30,42,54,66,78,90`, `backend/routes/doctors.py:1007`, `backend/routes/hospitals.py:294`, `frontend/src/context/AuthContext.jsx:52-59`, `frontend/src/pages/organization/DoctorsTab.jsx:182,1684`: Hardcode demo/default passwords (`[REDACTED_DEMO_PW]`).
   - `backend/routes/auth.py:13`: `_FAILED_LOGINS` is an unbounded process-local dictionary that is never evicted for keys that stop retrying, and does not reset/share across multiple worker processes.
9. **Dead / Orphan Code Accumulation:**
   - 10 unreferenced files in `frontend/src/` (notably 860-line `SuperAdminDashboard.jsx`), `PatientSubNav.jsx` null stub still imported by 6 pages, `frontend/maps.html` (`2,949` lines), and 20 duplicate/near-duplicate markdown files in `docs/`.

### 4.2 Proposed `/autofix` Non-Destructive Recommendations (Not Applied)
1. **Remove duplicate `register_pharmacy_admin` (`backend/routes/admin.py:1259`)** so `/api/admin/pharmacies/register` has a single canonical handler delegating to `register_organization_unified`.
2. **Make `db.py` `insert`/`update`/`delete` atomic under the lock** (or hold the table lock across the full read-modify-write cycle) and fail loudly instead of returning `[]` on corrupted JSON.
3. **Move `log_audit_event` and `check_super_admin` to `backend/services/`** to break router-to-router imports, and pass FastAPI `Request.client.host` instead of hardcoded `"127.0.0.1"`.
4. **Fix `calculate_platform_storage_metrics()` (`data_management.py:82-104`)** so `uploads_general` subtracts `logos_size + prescriptions_size + reports_size` (or reports `ads_size` + root files separately) so component percentages sum to `100%`.
5. **Replace `len(table) + 1` ID generation with UUID/monotonic max-ID counters** to prevent ID collisions after deletions.
6. **Externalize `SECRET_KEY` and `CORS` origins to required environment config** (fail closed in production when `SECRET_KEY` is unset) and gate `/api/auth/demo-accounts` + `loginAs` behind `DEMO_MODE=true`.
7. **Decompose `DoctorsTab.jsx`, `AppointmentBookingModal.jsx`, `admin.py`, and `doctors.py`**, adopt `React.lazy()` route splitting in `App.jsx`, consolidate the 4 symptom-mapping dictionaries into one backend/shared source, and archive/remove the 10 orphan JSX/JS files, `PatientSubNav.jsx` stub imports, `frontend/maps.html`, and the 20 duplicate `docs/` files.

---

## Contradictions

1. **Google Maps vs. Leaflet/OpenStreetMap:** `prompts/PROMPT-16-GOOGLE-MAPS-INTEGRATION.md` specifies `@react-google-maps/api` and `development/DEVELOPMENT-STATUS.md` claims *"Leaflet & Google Maps interactive location selector"*, whereas `frontend/package.json` and `frontend/src/components/InteractiveLocationPicker.jsx` use **only Leaflet (`leaflet@1.9.4`), OpenStreetMap tiles, and Nominatim**—Google Maps SDK is nowhere in the codebase.
2. **1-Click Role Switcher in Navbar:** `README.md` and `PROJECT-CONTEXT.md` state that a *"1-Click Role Switcher is embedded in the navigation bar and login page"*, whereas `frontend/src/components/Navbar.jsx` contains no role switcher; `loginAs` demo buttons exist only in `frontend/src/pages/LoginPage.jsx:163-194`.
3. **Missing `.bat` Scripts, Dockerfiles & Nginx Config:** `README.md` and `docs/21-DEPLOYMENT-GUIDE.md` instruct users to run `start_backend.bat`, `start_frontend.bat`, `backend/Dockerfile`, `frontend/Dockerfile`, and Nginx reverse proxy; none of these files exist in the repository.
4. **Backend Endpoint & Route Module Count:** `development/DEVELOPMENT-STATUS.md` claims *"98+ endpoints across 17 modules"* and `README.md` lists 13 route files, whereas `backend/routes/` actually contains **15 route modules** exposing **137 `@router` endpoints** (plus `4` app-level routes in `main.py`).
5. **HospitalDashboard / ClinicDashboard Architecture:** `README.md` portrays `HospitalDashboard.jsx` and `ClinicDashboard.jsx` as separate full dashboard implementations, whereas both are 8-line wrapper components delegating to a unified `frontend/src/pages/organization/OrganisationDashboard.jsx` (and `HospitalRegisterPage.jsx`, `ClinicRegisterPage.jsx`, `PharmacyRegisterPage.jsx` are 8-line `<Navigate>` wrappers orphaned by `SuperAdminRouter.jsx`).
6. **SuperAdminDashboard.jsx & Doctor Sub-Tabs:** `development/` and `README.md` reference `SuperAdminDashboard.jsx` as the active admin console, whereas `App.jsx` routes `/dashboard/admin/*` to `SuperAdminRouter.jsx`, leaving the 860-line `SuperAdminDashboard.jsx` (plus `DoctorsListPage.jsx`, `DoctorRegisterPage.jsx`, `DoctorHistoryTab.jsx`, `DoctorRecordsTab.jsx`, `DoctorSettingsTab.jsx`) completely unreferenced.
7. **Seed Data Counts vs. Live JSON Database:** `README.md` and `PROJECT-CONTEXT.md` report 5 hospitals, 8 clinics, 15 doctors, 20 patients, 10 pharmacies, 30 appointments, 15 prescriptions, 15 orders, and 10 offers, whereas actual `backend/database/*.json` files contain 43 hospitals, 18 clinics, 54 doctors, 55 patients, 19 pharmacies, 187 appointments, 59 prescriptions, 34 orders, 29 offers, 759 audit logs, and 547 notifications due to live mutations from prior test runs.
8. **PostgreSQL & Production OCR Readiness:** `docs/03-SYSTEM-ARCHITECTURE.md`, `docs/21-DEPLOYMENT-GUIDE.md`, and `README.md` describe PostgreSQL 16 / SQLAlchemy migration readiness, whereas `backend/database/db.py` uses raw JSON list scans with non-atomic read-modify-write intervals (`insert`/`update`/`delete`) and sequential `len()+1` IDs.
9. **Main Entrypoint Host Binding:** `backend/main.py:131` binds `0.0.0.0:8000` while `backend/run.py:15` binds `127.0.0.1:8000`, and `frontend/vite.config.js` proxies `/api` and `/uploads` to `http://localhost:8000`.

---

## Unverified / Missing Evidence

1. **Production WSGI / ASGI Deployment:** `backend/wsgi.py` (`a2wsgi.ASGIMiddleware`), multi-worker concurrency, and production Nginx/HTTPS hosting were **not executed or runtime-verified**; only static inspection was performed.
2. **Mermaid Diagram Visual Rendering (SVG/PNG):** `mmdc` (Mermaid CLI) and `pandoc` are not installed on the audit host (`SPEC.md` Section 2), so visual rendering of `arch_high_level.mmd`, `arch_component_level.mmd`, `arch_request_response_flow.mmd`, and `arch_database_flow.mmd` to PNG/SVG is unverified.
3. **External Map/Geocoder Runtime Behavior:** Live browser connectivity to `tile.openstreetmap.org` and `nominatim.openstreetmap.org` (and Nominatim rate-limit behavior) in `InteractiveLocationPicker.jsx` was **not runtime-verified** in M1.
4. **Live Backend Test & Frontend Build Execution:** Per `SPEC.md` Section 1.2 read-only guards, M1 did not execute `backend/test_*.py` or `npm run build` against the workspace; runtime test/build execution evidence is isolated in `BASELINE_TESTS.md` and evaluated in M4.
5. **Pre-Built `frontend/dist/` Provenance:** Whether `frontend/dist/assets/index-Dqu69UXg.js` reflects the exact current `frontend/src/` commit without unbuilt local edits cannot be confirmed without rebuilding in an isolated copy (covered by `BASELINE_TESTS.md` / M4).
