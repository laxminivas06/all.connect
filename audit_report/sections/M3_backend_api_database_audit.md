# Milestone M3: Backend, API & Database Audit (Phases 4 & 5)

**Audit Target:** `c:\Antigravityyyyy\allconnect\all.connect\backend\`  
**Audit Mode:** Strictly Read-Only Source, AST & JSON Artifact Inspection (no live `TestClient(app)` execution against the repository; no database or source mutations)  
**Classification Standard:** Uses exact `SPEC.md` Section 1.5 labels (`Implemented in code`, `Verified through execution or testing`, `Partially functional`, `Implemented but not verified`, `Incomplete`, `Not implemented`, `Broken or failing`).

---

## Phase 4: Backend & API Deep Audit

### 4.1 Server Entry Points, Configuration & Dependencies

| File | Purpose | Key Findings | Status |
|---|---|---|---|
| `backend/main.py` | FastAPI app initialization (`v2.0.0`), middleware, router registration, SPA serving | Calls `seed_database(force=False)` at import time (`L44`); monkey-patches `fastapi.dependencies.utils.ensure_multipart_is_installed = lambda: None` (`L18-21`); mounts `/uploads` (`L60`) and `/assets` (`L66`); defines 4 `@app.get` routes including catch-all `/{full_path:path}` (`L113`); `uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)` (`L131`). | `Implemented in code` |
| `backend/run.py` | Local development launcher | Adds `backend/` to `sys.path`, imports `app` from `main`, runs `uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)` (`L15`). | `Implemented in code` |
| `backend/wsgi.py` | WSGI adapter for PythonAnywhere | Wraps `main.app` via `a2wsgi.ASGIMiddleware(fastapi_app)` (`L14`); provides fallback 500 HTML error response if `a2wsgi` is missing (`L17-27`). Not runtime-verified under WSGI server. | `Implemented but not verified` |
| `backend/config.py` | Paths, JWT config, upload directory bootstrap | Hardcoded fallback `SECRET_KEY = os.getenv("SECRET_KEY", "[REDACTED_FALLBACK_SECRET]")` (`L8`); `ALGORITHM = "HS256"` (`L9`); `ACCESS_TOKEN_EXPIRE_MINUTES = 1440` (`L10`); side effect on import: creates 4 subdirectories under `backend/uploads/` (`L13-14`). | `Partially functional` |
| `backend/requirements.txt` | Python dependencies | Lists 7 packages (`fastapi>=0.100.0`, `uvicorn[standard]>=0.22.0`, `pydantic>=2.0.0`, `PyJWT>=2.8.0`, `python-multipart>=0.0.6`, `httpx>=0.24.0`, `a2wsgi>=1.10.0`). Unpinned lower bounds only; no lockfile; omits `pytest` used by `backend/test_*.py`. | `Incomplete` |

### 4.2 Middleware, Static Mounts & Error Handling

1. **CORS Middleware (`backend/main.py:52-58`):** Configured with `allow_origins=["*"]`, `allow_credentials=True`, `allow_methods=["*"]`, `allow_headers=["*"]`. Combining wildcard origins with `allow_credentials=True` is overly permissive for production healthcare APIs.
2. **Static File Mounts (`backend/main.py:60-66`):**
   - `/uploads` serves `backend/uploads/` unauthenticated (`StaticFiles`), though currently `backend/uploads/` contains 0 files.
   - `/assets` conditionally mounts `frontend/dist/assets` when built assets exist (`frontend/dist/` currently holds 6 pre-built files).
   - Catch-all `GET /{full_path:path}` (`backend/main.py:113-127`) serves files from `frontend/dist/` or `index.html`, rejecting paths starting with `api`, `docs`, `openapi.json`, or `uploads` with HTTP 404.
3. **Global Error Handling:** No custom `@app.exception_handler` or request-ID correlation middleware is registered in `main.py`. Routes rely on FastAPI's default `HTTPException` (`detail`) and Pydantic `422` validation handlers, while broad `try/except Exception` blocks in `db.py`, `auth_utils.py`, `admin.py:60`, and `data_management.py:130` print or swallow errors without structured logging.

### 4.3 Core Services & Data Validation Models

1. **Authentication & Security Utilities (`backend/services/auth_utils.py`):**
   - **Password Hashing (`L21-33`):** `hash_password()` uses `os.urandom(16)` salt + `hashlib.pbkdf2_hmac("sha256", ..., 100000)` stored as `<salt_hex>$<key_hex>`. Note: `verify_password()` uses `key == expected_key` (`L31`) instead of `hmac.compare_digest()`.
   - **JWT Management (`L36-103`):** Uses `PyJWT` when available (`HAS_PYJWT`), with a standard-library HMAC-SHA256 fallback (`_builtin_jwt_encode` / `_builtin_jwt_decode`). `decode_access_token()` silently falls back to `_builtin_jwt_decode()` if `jwt.decode()` raises any exception (`L98-103`).
   - **Bearer Dependency (`L19, L105-119`):** Uses `HTTPBearer(auto_error=False)` and raises `401 Unauthorized` when missing/invalid.
   - **Brute-Force Rate Limiting (`backend/routes/auth.py:13-39`):** Process-local in-memory dict `_FAILED_LOGINS` locks a username key after `5` failures within `900` seconds (`HTTP 429`). Not shared across workers, not keyed by IP, and resets on process restart.
   - **Hardcoded Credentials / Secrets (Redacted):**
     - Fallback JWT secret in `backend/config.py:8` (`[REDACTED]`).
     - Seeded demo credentials in `backend/database/seed.py:29-89` (`[REDACTED]` for 6 roles).
     - Public endpoint `GET /api/auth/demo-accounts` (`backend/routes/auth.py:299-308`) returns plaintext demo usernames and passwords (`[REDACTED]`).
     - Default doctor passwords `[REDACTED]` embedded in `backend/routes/doctors.py:1007` and `backend/routes/hospitals.py:288` when creating doctor user accounts.
2. **Backup & Recovery Service (`backend/services/backup_service.py`):**
   - Implements `create_database_backup()`, `verify_backup_integrity()`, `restore_database_backup()`, `enforce_rolling_retention(retention_days=7)`, `list_all_backups()`, and `create_pre_destructive_backup()`.
   - Copies all `*.json` files from `backend/database/`, writes `manifest.json` with per-table byte size, record count, and SHA-256 checksums, and re-verifies hashes after copy.
   - Restoration validates integrity and captures a `pre_restore_safety` snapshot before overwriting `backend/database/*.json` (`L148-181`).
3. **Pydantic Schemas (`backend/models/schemas.py`):**
   - Defines **19** `BaseModel` classes (`L5-156`).
   - `MedicineItem` (`L57-63`) is nested inside `PrescriptionCreateRequest` and `UploadPrescriptionOCRRequest`.
   - `PharmacySubmitQuotationRequest` (`L93-101`) is **dead/unused code** — never referenced in any route module (and no pharmacy quote-submission endpoint exists).
   - **40** of **141** route handlers bypass Pydantic completely and accept raw `Dict[str, Any]` request bodies (`payload`/`settings`/`doc_data`), exposing update routes (`admin.py`, `hospitals.py`, `clinics.py`, `offers.py`, `services.py`) to unvalidated types and mass-assignment overwrites.

### 4.4 Route Modules Inventory (15 Modules + `main.py` = 141 Route Decorators)

| Module | Prefix | Route Decorators | Auth / Validation / Implementation Notes | Status |
|---|---|---|---|---|
| `backend/main.py` | `/` & `/api` | 4 | Root SPA serving, `/api` & `/api/status` health check, catch-all SPA fallback. | `Implemented in code` |
| `backend/routes/auth.py` | `/api/auth` | 6 | Login (rate-limited), patient/org registration, `/me`, `/demo-accounts` (exposes plaintext creds), `/change-password` (`Dict` body). | `Implemented in code` |
| `backend/routes/patients.py` | `/api/patients` | 9 | Profile, consent, QR token + `/verify-card`, search. Missing `insert` import in `get_my_patient_data()` fallback (`L66`); unreachable dead code at `L255-258`; silent fallback to `PAT-2026-000001` (`L273, L310`). | `Partially functional` |
| `backend/routes/hospitals.py` | `/api/hospitals` | 6 | Public discovery + SaaS dashboard/doctors/settings/documents. Silent fallback to `hosp-001` (`L86`); unvalidated `Dict` bodies on POST/PUT; hardcoded fallback password (`L288`). | `Implemented in code` |
| `backend/routes/clinics.py` | `/api/clinics` | 5 | Public discovery + SaaS dashboard/settings/documents. Silent fallback to `clinic-001` (`L78`); `POST /dashboard/walkin` claimed in docs does NOT exist. | `Implemented in code` |
| `backend/routes/doctors.py` | `/api/doctors` | 14 | Rule-based `discovery-search` (not AI/ML), procedure enquiry, slot/month calendars, doctor dashboard, CRUD, leave workflow. `leave/cancel` (`L1228`) & `leaves` (`L1272`) lack RBAC; `normalize_doctor()` bridges dual JSON schemas. | `Partially functional` |
| `backend/routes/appointments.py` | `/api/appointments` | 9 | Pricing quote, booking (leave/capacity/double-booking checks), status/cancel/reschedule/assign/billing. `status`/`cancel`/`reschedule` lack role & ownership checks; `cancel` writes lowercase `"cancelled"` vs `"Cancelled"` checked elsewhere. | `Partially functional` |
| `backend/routes/prescriptions.py` | `/api/prescriptions` | 5 | List, get by ID (no ownership/consent check `L33`), digital Rx creation (writes `medical_records` + completes appt), simulated random-choice OCR (`L141`), OCR upload (`PAT-2026-000001` fallback `L180`). | `Partially functional` |
| `backend/routes/pharmacies.py` | `/api/pharmacies` | 3 | Public discovery & details; dashboard overview returns hardcoded `pending_quotes_count = 3`, `today_sales = 1840.0`, `monthly_sales = 48250.0` (`L59-72`). | `Partially functional` |
| `backend/routes/orders.py` | `/api/orders` | 4 | List orders, simulated quotation discovery (`L30`, no auth), place order (`PICK-NNNNN`), status update (`L175`, no role/pharmacy ownership check, skips `pickup_code_verify` if omitted). | `Partially functional` |
| `backend/routes/offers.py` | `/api/offers` | 7 | Public list, `/all`, `/my`, `/create` (auto-publishes without moderation), `/{offer_id}/status` (`L125` lacks role/ownership check), `PUT`/`DELETE`. | `Partially functional` |
| `backend/routes/subscriptions.py` | `/api/subscriptions` | 5 | Public plans, `/current`, `/subscribe` (`L45` lacks role/tenant check), `/request-upgrade`, `/renew`. | `Partially functional` |
| `backend/routes/notifications.py` | `/api/notifications` | 5 | List, mark read (`L41` lacks ownership check), mark all read, delete (`L85` checks `role != "Super Admin"` instead of `"super_admin"`), delete all. | `Partially functional` |
| `backend/routes/services.py` | `/api/services` | 4 | List, create/update/delete clinical services with tenant isolation on PUT/DELETE; uses raw `Dict[str, Any]` on POST/PUT. | `Implemented in code` |
| `backend/routes/admin.py` | `/api/admin` | 43 | Governance, doc uploads/view/download, org review, billing/plans/payments, audit logs (merges 7 hardcoded logs), system health (lists 14 of 18 tables). Duplicate `POST /api/admin/pharmacies/register` at `L1024` & `L1258`; missing `verify_magic_bytes` in `L258`; missing path-traversal guard in `L452-488`. | `Partially functional` |
| `backend/routes/data_management.py` | `/api/admin/data-management` | 12 | Live disk storage analytics, per-org quotas, file listing/deletion (`os.path.basename` guard), backups, restore, `.tmp` cleanup, CSV export. All gated by `check_super_admin`. | `Implemented in code` |

### 4.5 Complete API Inventory (141 Endpoints)

> **Count Verification:** Source AST inspection confirms **141 `@router.*` / `@app.*` route decorators** across `backend/main.py` (4) and 15 `backend/routes/*.py` modules (137), yielding **140 unique `(Method, Path)` pairs** due to the duplicate `POST /api/admin/pharmacies/register` in `backend/routes/admin.py` (`L1024` and `L1258`). This contradicts `development/API-STATUS.md` (58 endpoints) and `development/DEVELOPMENT-STATUS.md` (98+ across 17 modules).


| API ID | Method | Endpoint | Purpose | Input | Output | Authentication | Implementation Status |
|---|---|---|---|---|---|---|---|
| API-001 | `GET` | `/api` | Return API status, city, and supported roles | `None` | JSON (`backend/main.py:87`) | Public (No Auth) | Implemented in code |
| API-002 | `GET` | `/api/status` | Return API status, city, and supported roles (alias) | `None` | JSON (`backend/main.py:88`) | Public (No Auth) | Implemented in code |
| API-003 | `GET` | `/` | Serve built React SPA index.html or fallback API status JSON | `None` | FileResponse / HTML (`backend/main.py:105`) | Public (No Auth) | Implemented in code |
| API-004 | `GET` | `/{full_path:path}` | SPA catch-all serving static dist files or index.html (404 for api/docs/uploads) | `full_path: str = ''` | FileResponse / HTML (`backend/main.py:113`) | Public (No Auth) | Implemented in code |
| API-005 | `GET` | `/api/admin/overview` | Super Admin macro KPIs (counts, MRR/ARR, pending verifications, revenue growth) | `None` | JSON (`backend/routes/admin.py:66`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-006 | `GET` | `/api/admin/organizations` | List all hospitals and clinics merged with subscription records | `None` | JSON (`backend/routes/admin.py:182`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-007 | `PUT` | `/api/admin/organizations/{org_id}/publishing` | Update org publishing_status, verification_status, subscription_status | `org_id: str, req: OrgPublishingUpdateRequest` | JSON (`backend/routes/admin.py:205`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-008 | `GET` | `/api/admin/advertisements` | List all promotional offers for admin moderation | `None` | JSON (`backend/routes/admin.py:228`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-009 | `PUT` | `/api/admin/advertisements/{offer_id}/moderate` | Moderate offer campaign (approve/reactivate/reject/suspend) | `offer_id: str, action: str` | JSON (`backend/routes/admin.py:232`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-010 | `POST` | `/api/admin/documents/upload` | Upload compliance document (<=10MB, ext check, org quota check) to secure_documents | `file: UploadFile = File(...), document_type: str = Form('registration_document'), org_type: str = Form('hospital'), org_id: Optional[str] = Form(None)` | JSON (`backend/routes/admin.py:258`) | Bearer JWT (`super_admin`, `hospital`, `clinic`, `pharmacy`) | Implemented in code |
| API-011 | `POST` | `/api/admin/organizations/upload-logo` | Upload org logo (<=100KB, magic-byte verified) to secure_documents | `file: UploadFile = File(...)` | JSON (`backend/routes/admin.py:329`) | Bearer JWT (`super_admin`, `hospital`, `clinic`, `pharmacy`) | Implemented in code |
| API-012 | `POST` | `/api/admin/organizations/upload-document` | Upload org supporting doc (<=100KB, magic-byte & quota verified) to secure_documents | `file: UploadFile = File(...), document_name: str = Form('Supporting Document'), org_type: str = Form('hospital')` | JSON (`backend/routes/admin.py:377`) | Bearer JWT (`super_admin`, `hospital`, `clinic`, `pharmacy`) | Implemented in code |
| API-013 | `GET` | `/api/admin/documents/view/{filename}` | Inline view file from secure_documents | `filename: str` | FileResponse / HTML (`backend/routes/admin.py:452`) | Bearer JWT (`super_admin`, `hospital`, `clinic`, `pharmacy`) | Implemented in code |
| API-014 | `GET` | `/api/admin/documents/download/{filename}` | Download file as attachment from secure_documents | `filename: str` | FileResponse / HTML (`backend/routes/admin.py:465`) | Bearer JWT (`super_admin`, `hospital`, `clinic`, `pharmacy`) | Implemented in code |
| API-015 | `DELETE` | `/api/admin/documents/{filename}` | Delete file from secure_documents and write audit log | `filename: str` | JSON (`backend/routes/admin.py:478`) | Bearer JWT (`super_admin`, `hospital`, `clinic`, `pharmacy`) | Implemented in code |
| API-016 | `GET` | `/api/admin/pharmacies` | List all registered pharmacies | `None` | JSON (`backend/routes/admin.py:490`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-017 | `PUT` | `/api/admin/pharmacies/{pharmacy_id}/verify` | Update pharmacy verification_status | `pharmacy_id: str, status_val: str = 'verified'` | JSON (`backend/routes/admin.py:494`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-018 | `GET` | `/api/admin/doctors` | List all registered doctors | `None` | JSON (`backend/routes/admin.py:499`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-019 | `PUT` | `/api/admin/doctors/{doctor_id}/verify` | Update doctor verification_status | `doctor_id: str, status_val: str = 'verified'` | JSON (`backend/routes/admin.py:503`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-020 | `PUT` | `/api/admin/organizations/{org_id}/subscription-override` | Override org subscription plan, status, billing cycle, and expiry | `org_id: str, req: SubscriptionOverrideRequest` | JSON (`backend/routes/admin.py:517`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-021 | `GET` | `/api/admin/audit-logs` | Return dynamic audit_logs merged with 7 hardcoded baseline log entries | `None` | JSON (`backend/routes/admin.py:564`) | Bearer JWT (`super_admin`) | Partially functional |
| API-022 | `GET` | `/api/admin/system-health` | Return DB table counts/sizes for 14 hardcoded tables and lock status | `None` | JSON (`backend/routes/admin.py:656`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-023 | `GET` | `/api/admin/patients` | List sanitized patient demographics and appointment counts (no clinical notes) | `None` | JSON (`backend/routes/admin.py:694`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-024 | `PUT` | `/api/admin/patients/{patient_id}/status` | Activate or suspend patient and linked user account | `patient_id: str, status_val: str = 'active'` | JSON (`backend/routes/admin.py:725`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-025 | `POST` | `/api/admin/organizations/register` | Unified Super Admin registration for hospital, clinic, or pharmacy + subscription | `payload: Dict[str, Any]` | JSON (`backend/routes/admin.py:745`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-026 | `POST` | `/api/admin/hospitals/register` | Alias delegating hospital registration to unified registration | `payload: Dict[str, Any]` | JSON (`backend/routes/admin.py:1014`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-027 | `POST` | `/api/admin/clinics/register` | Alias delegating clinic registration to unified registration | `payload: Dict[str, Any]` | JSON (`backend/routes/admin.py:1019`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-028 | `POST` | `/api/admin/pharmacies/register` | Alias delegating pharmacy registration to unified registration (SHADOWED) | `payload: Dict[str, Any]` | JSON (`backend/routes/admin.py:1024`) | Bearer JWT (`super_admin`) | Broken or failing |
| API-029 | `PUT` | `/api/admin/hospitals/{hospital_id}` | Update hospital profile fields and sync area/coordinates | `hospital_id: str, payload: Dict[str, Any]` | JSON (`backend/routes/admin.py:1029`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-030 | `PUT` | `/api/admin/hospitals/{hospital_id}/status` | Update hospital account_status | `hospital_id: str, status_val: str = 'active'` | JSON (`backend/routes/admin.py:1057`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-031 | `PUT` | `/api/admin/clinics/{clinic_id}` | Update clinic profile fields and sync area/coordinates | `clinic_id: str, payload: Dict[str, Any]` | JSON (`backend/routes/admin.py:1070`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-032 | `PUT` | `/api/admin/clinics/{clinic_id}/status` | Update clinic account_status | `clinic_id: str, status_val: str = 'active'` | JSON (`backend/routes/admin.py:1098`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-033 | `PUT` | `/api/admin/pharmacies/{pharmacy_id}` | Update pharmacy profile fields | `pharmacy_id: str, payload: Dict[str, Any]` | JSON (`backend/routes/admin.py:1111`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-034 | `PUT` | `/api/admin/pharmacies/{pharmacy_id}/status` | Update pharmacy account_status and is_active | `pharmacy_id: str, status_val: str = 'active'` | JSON (`backend/routes/admin.py:1124`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-035 | `PUT` | `/api/admin/pharmacies/{pharmacy_id}/license-verify` | Verify pharmacy drug licence status, number, and validity | `pharmacy_id: str, payload: Dict[str, Any]` | JSON (`backend/routes/admin.py:1137`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-036 | `PUT` | `/api/admin/organizations/{org_id}/review` | Approve, reject, or request correction for org registration | `org_id: str, payload: Dict[str, Any]` | JSON (`backend/routes/admin.py:1162`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-037 | `POST` | `/api/admin/doctors/register` | Legacy admin doctor registration (writes hospital_id/full_name/specialty schema) | `payload: Dict[str, Any]` | JSON (`backend/routes/admin.py:1225`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-038 | `POST` | `/api/admin/pharmacies/register` | Duplicate legacy pharmacy registration overwriting L1024 handler | `payload: Dict[str, Any]` | JSON (`backend/routes/admin.py:1258`) | Bearer JWT (`super_admin`) | Broken or failing |
| API-039 | `GET` | `/api/admin/plans` | List all SaaS subscription plans | `None` | JSON (`backend/routes/admin.py:1287`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-040 | `POST` | `/api/admin/plans` | Create new SaaS subscription plan | `payload: Dict[str, Any]` | JSON (`backend/routes/admin.py:1291`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-041 | `PUT` | `/api/admin/plans/{plan_id}` | Update SaaS subscription plan | `plan_id: str, payload: Dict[str, Any]` | JSON (`backend/routes/admin.py:1313`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-042 | `DELETE` | `/api/admin/plans/{plan_id}` | Delete SaaS subscription plan | `plan_id: str` | JSON (`backend/routes/admin.py:1325`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-043 | `GET` | `/api/admin/subscriptions` | List all subscriptions enriched with org name, type, and area | `None` | JSON (`backend/routes/admin.py:1335`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-044 | `PUT` | `/api/admin/subscriptions/{sub_id}/status` | Update subscription status/expiry and sync org subscription_status | `sub_id: str, payload: Dict[str, Any]` | JSON (`backend/routes/admin.py:1355`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-045 | `GET` | `/api/admin/billing/overview` | Compute platform SaaS MRR/ARR vs ecosystem consultation/pharmacy GMV + mock txns | `None` | JSON (`backend/routes/admin.py:1386`) | Bearer JWT (`super_admin`) | Partially functional |
| API-046 | `GET` | `/api/admin/billing/payments` | Synthesize billing/payment ledger across subscriptions and pharmacies | `org_type: Optional[str] = None, status: Optional[str] = None, search: Optional[str] = None` | JSON (`backend/routes/admin.py:1430`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-047 | `POST` | `/api/admin/billing/record-payment` | Record payment and update subscription status/amount_paid | `payload: Dict[str, Any]` | JSON (`backend/routes/admin.py:1547`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-048 | `GET` | `/api/appointments` | List appointments scoped by caller role (patient/hospital/clinic/doctor/super_admin) | `status: Optional[str] = None` | JSON (`backend/routes/appointments.py:11`) | Bearer JWT (Any authenticated user; NO RBAC check) | Implemented in code |
| API-049 | `POST` | `/api/appointments/pricing-quote` | Calculate consultation fee quote by doctor and mode (In-Person vs Video) | `req: AppointmentPricingQuoteRequest` | JSON (`backend/routes/appointments.py:39`) | Public (No Auth) | Implemented in code |
| API-050 | `POST` | `/api/appointments` | Book OPD slot (date/leave/weekday/capacity/double-booking & org verification checks) | `req: AppointmentCreateRequest` | JSON (`backend/routes/appointments.py:85`) | Bearer JWT (Any authenticated user; NO RBAC check) | Implemented in code |
| API-051 | `POST` | `/api/appointments/book` | Book OPD slot (alias of POST /api/appointments) | `req: AppointmentCreateRequest` | JSON (`backend/routes/appointments.py:86`) | Bearer JWT (Any authenticated user; NO RBAC check) | Implemented in code |
| API-052 | `PUT` | `/api/appointments/{appointment_id}/status` | Update appointment status/queue_status and notify patient | `appointment_id: str, req: AppointmentStatusUpdateRequest` | JSON (`backend/routes/appointments.py:270`) | Bearer JWT (Any authenticated user; NO RBAC check) | Partially functional |
| API-053 | `PUT` | `/api/appointments/{appointment_id}/cancel` | Cancel appointment (sets lowercase 'cancelled') and initiate refund | `appointment_id: str, payload: Dict[str, Any] = Body(default={})` | JSON (`backend/routes/appointments.py:312`) | Bearer JWT (Any authenticated user; NO RBAC check) | Partially functional |
| API-054 | `PUT` | `/api/appointments/{appointment_id}/reschedule` | Reschedule appointment date/time after doctor leave check | `appointment_id: str, payload: Dict[str, Any] = Body(default={})` | JSON (`backend/routes/appointments.py:335`) | Bearer JWT (Any authenticated user; NO RBAC check) | Partially functional |
| API-055 | `PUT` | `/api/appointments/{appointment_id}/assign` | Reassign appointment to another doctor with slot-conflict check | `appointment_id: str, payload: Dict[str, Any]` | JSON (`backend/routes/appointments.py:374`) | Bearer JWT (`hospital`, `clinic`, `super_admin`) | Implemented in code |
| API-056 | `PUT` | `/api/appointments/{appointment_id}/billing` | Update consultation fee/payment fields and generate receipt | `appointment_id: str, payload: Dict[str, Any]` | JSON (`backend/routes/appointments.py:446`) | Bearer JWT (`hospital`, `clinic`, `super_admin`) | Implemented in code |
| API-057 | `POST` | `/api/auth/login` | Authenticate user with PBKDF2 + brute-force rate limit (5/15m) and issue JWT | `req: LoginRequest` | JSON (`backend/routes/auth.py:41`) | Public (No Auth) | Implemented in code |
| API-058 | `POST` | `/api/auth/register-patient` | Register patient user + PAT/HC IDs + welcome notification + JWT | `req: PatientRegisterRequest` | JSON (`backend/routes/auth.py:112`) | Public (No Auth) | Implemented in code |
| API-059 | `POST` | `/api/auth/register-organization` | Self-register hospital/clinic (under_review, unpublished) + user + admin alert | `req: OrgRegisterRequest` | JSON (`backend/routes/auth.py:194`) | Public (No Auth) | Implemented in code |
| API-060 | `GET` | `/api/auth/me` | Return authenticated user details and role-specific profile | `None` | JSON (`backend/routes/auth.py:263`) | Bearer JWT (Any authenticated user; NO RBAC check) | Implemented in code |
| API-061 | `GET` | `/api/auth/demo-accounts` | Return 6 demo role accounts with plaintext prototype credentials | `None` | JSON (`backend/routes/auth.py:299`) | Public (No Auth) | Implemented in code |
| API-062 | `POST` | `/api/auth/change-password` | Verify old password and update PBKDF2 password hash | `payload: Dict[str, Any]` | JSON (`backend/routes/auth.py:310`) | Bearer JWT (Any authenticated user; NO RBAC check) | Implemented in code |
| API-063 | `GET` | `/api/clinics` | Public list of published clinics with optional area/department/search filters | `area: Optional[str] = None, department: Optional[str] = None, search: Optional[str] = None` | JSON (`backend/routes/clinics.py:10`) | Public (No Auth) | Implemented in code |
| API-064 | `GET` | `/api/clinics/{clinic_id}` | Public clinic profile with normalized doctors, active offers, and services | `clinic_id: str` | JSON (`backend/routes/clinics.py:41`) | Public (No Auth) | Implemented in code |
| API-065 | `GET` | `/api/clinics/dashboard/overview` | Clinic dashboard KPIs, doctor stats, today queue, and financial metrics | `None` | JSON (`backend/routes/clinics.py:72`) | Bearer JWT (`clinic`, `super_admin`) | Implemented in code |
| API-066 | `PUT` | `/api/clinics/dashboard/settings` | Update clinic profile settings and sync locality/coordinates | `settings: Dict[str, Any]` | JSON (`backend/routes/clinics.py:201`) | Bearer JWT (`clinic`, `super_admin`) | Implemented in code |
| API-067 | `PUT` | `/api/clinics/dashboard/documents` | Replace clinic verification documents and reset status to pending_verification | `payload: Dict[str, Any]` | JSON (`backend/routes/clinics.py:243`) | Bearer JWT (`clinic`, `super_admin`) | Implemented in code |
| API-068 | `GET` | `/api/admin/data-management/storage-overview` | Calculate live disk storage metrics across DB, uploads, secure_docs, backups | `None` | JSON (`backend/routes/data_management.py:214`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-069 | `GET` | `/api/admin/data-management/organization-storage` | List per-org DB + file storage usage and quota alert status | `type: Optional[str] = None, search: Optional[str] = None, status: Optional[str] = None` | JSON (`backend/routes/data_management.py:219`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-070 | `GET` | `/api/admin/data-management/organizations/{org_id}/storage-detail` | Get detailed storage usage and file list for one organization | `org_id: str` | JSON (`backend/routes/data_management.py:273`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-071 | `PUT` | `/api/admin/data-management/organizations/{org_id}/storage-limit` | Configure per-org storage limit (MB) and alert threshold (%) | `org_id: str, payload: Dict[str, Any]` | JSON (`backend/routes/data_management.py:290`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-072 | `GET` | `/api/admin/data-management/files` | List managed files across secure_documents and organization_logos | `category: Optional[str] = None, org_id: Optional[str] = None, search: Optional[str] = None` | JSON (`backend/routes/data_management.py:342`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-073 | `DELETE` | `/api/admin/data-management/files/{filename}` | Delete managed file after creating pre-destructive backup | `filename: str` | JSON (`backend/routes/data_management.py:410`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-074 | `GET` | `/api/admin/data-management/backups` | List 7-day rolling backups and verification manifests | `None` | JSON (`backend/routes/data_management.py:456`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-075 | `POST` | `/api/admin/data-management/backups/create` | Create verified SHA-256 database backup and enforce 7-day retention | `payload: Dict[str, Any] = {}` | JSON (`backend/routes/data_management.py:466`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-076 | `POST` | `/api/admin/data-management/backups/{backup_id}/restore` | Verify backup integrity, take safety snapshot, and restore DB JSON files | `backup_id: str` | JSON (`backend/routes/data_management.py:488`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-077 | `GET` | `/api/admin/data-management/cleanup/preview` | Scan .tmp files in database and uploads directories | `None` | JSON (`backend/routes/data_management.py:508`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-078 | `POST` | `/api/admin/data-management/cleanup/execute` | Delete .tmp files after confirmation and pre-destructive backup | `payload: Dict[str, Any]` | JSON (`backend/routes/data_management.py:533`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-079 | `GET` | `/api/admin/data-management/export-csv` | Export organization storage telemetry as CSV download | `None` | text/csv attachment (`backend/routes/data_management.py:579`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-080 | `GET` | `/api/doctors/discovery-search` | Rule-based symptom/procedure/specialty/facility discovery search | `query: Optional[str] = Query(None), q: Optional[str] = Query(None), facility_type: Optional[str] = Query(None)` | JSON (`backend/routes/doctors.py:186`) | Public (No Auth) | Implemented in code |
| API-081 | `POST` | `/api/doctors/procedures/enquire` | Submit surgical/procedure callback enquiry and notify provider | `payload: Dict[str, Any]` | JSON (`backend/routes/doctors.py:457`) | Public (No Auth) | Implemented in code |
| API-082 | `GET` | `/api/doctors` | Public list of active normalized doctors with filters | `specialization: Optional[str] = None, organization_id: Optional[str] = None, area: Optional[str] = None, search: Optional[str] = None` | JSON (`backend/routes/doctors.py:577`) | Public (No Auth) | Implemented in code |
| API-083 | `GET` | `/api/doctors/{doctor_id}` | Public doctor profile, organization, services, and 7-day slot calendar | `doctor_id: str` | JSON (`backend/routes/doctors.py:604`) | Public (No Auth) | Implemented in code |
| API-084 | `GET` | `/api/doctors/{doctor_id}/schedule` | Public doctor consultation modes, hours, fees, and capacity | `doctor_id: str` | JSON (`backend/routes/doctors.py:660`) | Public (No Auth) | Implemented in code |
| API-085 | `GET` | `/api/doctors/{doctor_id}/daily-slots` | Get date-specific slot availability considering leave/off-days/capacity | `doctor_id: str, date: str = Query(..., description='Date in YYYY-MM-DD format'), mode: Optional[str] = Query('In-Person', description='Consultation mode')` | JSON (`backend/routes/doctors.py:703`) | Public (No Auth) | Implemented in code |
| API-086 | `GET` | `/api/doctors/{doctor_id}/month-availability` | Get day-by-day availability status map for a given year and month | `doctor_id: str, year: int = Query(...), month: int = Query(...)` | JSON (`backend/routes/doctors.py:813`) | Public (No Auth) | Implemented in code |
| API-087 | `GET` | `/api/doctors/dashboard/overview` | Doctor dashboard KPIs, today queue, patients, prescriptions, appointments | `None` | JSON (`backend/routes/doctors.py:897`) | Bearer JWT (`doctor`, `super_admin`) | Implemented in code |
| API-088 | `POST` | `/api/doctors` | Create doctor in org (enforces subscription doctor_limit) + user login | `payload: Dict[str, Any]` | JSON (`backend/routes/doctors.py:978`) | Bearer JWT (`hospital`, `clinic`, `super_admin`) | Implemented in code |
| API-089 | `PUT` | `/api/doctors/{doctor_id}/availability` | Update doctor availability flags, hours, break times, slot limits, leave fields | `doctor_id: str, payload: Dict[str, Any]` | JSON (`backend/routes/doctors.py:1096`) | Bearer JWT (Self/Org/`super_admin`) | Implemented in code |
| API-090 | `POST` | `/api/doctors/{doctor_id}/leave` | Record doctor leave entry and update leave status | `doctor_id: str, payload: Dict[str, Any]` | JSON (`backend/routes/doctors.py:1164`) | Bearer JWT (Self/Org/`super_admin`) | Implemented in code |
| API-091 | `PUT` | `/api/doctors/{doctor_id}/leave/cancel` | Cancel active/pending doctor leave and restore availability | `doctor_id: str` | JSON (`backend/routes/doctors.py:1228`) | Bearer JWT (Any authenticated user; NO RBAC check) | Partially functional |
| API-092 | `GET` | `/api/doctors/{doctor_id}/leaves` | Retrieve doctor leave status and leave_history | `doctor_id: str` | JSON (`backend/routes/doctors.py:1272`) | Bearer JWT (Any authenticated user; NO RBAC check) | Partially functional |
| API-093 | `PUT` | `/api/doctors/{doctor_id}` | Update doctor profile fields (strips id and created_at) | `doctor_id: str, payload: Dict[str, Any]` | JSON (`backend/routes/doctors.py:1293`) | Bearer JWT (Self/Org/`super_admin`) | Implemented in code |
| API-094 | `GET` | `/api/hospitals` | Public list of published hospitals with area/department/emergency/search filters | `area: Optional[str] = None, department: Optional[str] = None, search: Optional[str] = None, emergency_only: Optional[bool] = False` | JSON (`backend/routes/hospitals.py:10`) | Public (No Auth) | Implemented in code |
| API-095 | `GET` | `/api/hospitals/{hospital_id}` | Public hospital profile with normalized doctors, active offers, services | `hospital_id: str` | JSON (`backend/routes/hospitals.py:47`) | Public (No Auth) | Implemented in code |
| API-096 | `GET` | `/api/hospitals/dashboard/overview` | Hospital dashboard KPIs, doctor stats, today queue, dept breakdown | `None` | JSON (`backend/routes/hospitals.py:80`) | Bearer JWT (`hospital`, `super_admin`) | Implemented in code |
| API-097 | `POST` | `/api/hospitals/dashboard/doctors` | Add doctor to hospital (enforces subscription doctor_limit) + user login | `doc_data: Dict[str, Any]` | JSON (`backend/routes/hospitals.py:220`) | Bearer JWT (`hospital`, `super_admin`) | Implemented in code |
| API-098 | `PUT` | `/api/hospitals/dashboard/settings` | Update hospital profile settings and sync locality/coordinates | `settings: Dict[str, Any]` | JSON (`backend/routes/hospitals.py:303`) | Bearer JWT (`hospital`, `super_admin`) | Implemented in code |
| API-099 | `PUT` | `/api/hospitals/dashboard/documents` | Replace hospital verification documents and reset status to pending_verification | `payload: Dict[str, Any]` | JSON (`backend/routes/hospitals.py:333`) | Bearer JWT (`hospital`, `super_admin`) | Implemented in code |
| API-100 | `GET` | `/api/notifications` | List notifications matching caller user_id, entity_id, org_id, or role | `None` | JSON (`backend/routes/notifications.py:8`) | Bearer JWT (Any authenticated user; NO RBAC check) | Implemented in code |
| API-101 | `PUT` | `/api/notifications/{notif_id}/read` | Mark single notification as read | `notif_id: str` | JSON (`backend/routes/notifications.py:41`) | Bearer JWT (Any authenticated user; NO RBAC check) | Partially functional |
| API-102 | `PUT` | `/api/notifications/mark-all-read` | Mark all notifications belonging to caller as read | `None` | JSON (`backend/routes/notifications.py:48`) | Bearer JWT (Any authenticated user; NO RBAC check) | Implemented in code |
| API-103 | `DELETE` | `/api/notifications/{notif_id}` | Delete single notification (role check compares 'Super Admin' bug) | `notif_id: str` | JSON (`backend/routes/notifications.py:76`) | Bearer JWT (Any authenticated user; NO RBAC check) | Partially functional |
| API-104 | `DELETE` | `/api/notifications` | Delete all notifications matching caller user_id or role | `None` | JSON (`backend/routes/notifications.py:92`) | Bearer JWT (Any authenticated user; NO RBAC check) | Implemented in code |
| API-105 | `GET` | `/api/offers` | Public list of non-expired published promotional offers | `category: Optional[str] = None, organization_id: Optional[str] = None, organization_type: Optional[str] = None` | JSON (`backend/routes/offers.py:10`) | Public (No Auth) | Implemented in code |
| API-106 | `GET` | `/api/offers/all` | List all offers (super_admin only) | `None` | JSON (`backend/routes/offers.py:33`) | Bearer JWT (`super_admin`) | Implemented in code |
| API-107 | `GET` | `/api/offers/my` | List offers belonging to caller organization_id | `None` | JSON (`backend/routes/offers.py:39`) | Bearer JWT (Any authenticated user; NO RBAC check) | Implemented in code |
| API-108 | `POST` | `/api/offers/create` | Create and immediately publish offer + notify super_admin and patients | `req: OfferCreateRequest` | JSON (`backend/routes/offers.py:46`) | Bearer JWT (`hospital`, `clinic`, `pharmacy`, `super_admin`) | Implemented in code |
| API-109 | `PUT` | `/api/offers/{offer_id}/status` | Update offer workflow_status | `offer_id: str, req: OfferStatusUpdateRequest` | JSON (`backend/routes/offers.py:125`) | Bearer JWT (Any authenticated user; NO RBAC check) | Partially functional |
| API-110 | `PUT` | `/api/offers/{offer_id}` | Update offer details and recalculate discount_percentage | `offer_id: str, payload: Dict[str, Any]` | JSON (`backend/routes/offers.py:141`) | Bearer JWT (Owning Org / `super_admin`) | Implemented in code |
| API-111 | `DELETE` | `/api/offers/{offer_id}` | Delete offer (super_admin or owning organization) | `offer_id: str` | JSON (`backend/routes/offers.py:163`) | Bearer JWT (Owning Org / `super_admin`) | Implemented in code |
| API-112 | `GET` | `/api/orders` | List medicine orders scoped by caller role (patient/pharmacy/super_admin) | `None` | JSON (`backend/routes/orders.py:11`) | Bearer JWT (Any authenticated user; NO RBAC check) | Implemented in code |
| API-113 | `POST` | `/api/orders/request-quotations` | Generate simulated multi-pharmacy quotes across up to 6 verified pharmacies | `req: QuotationRequest` | JSON (`backend/routes/orders.py:30`) | Public (No Auth) | Partially functional |
| API-114 | `POST` | `/api/orders/place-order` | Place medicine order (generates MED-2026-X & PICK-XXXXX) + notifications | `req: OrderCreateRequest` | JSON (`backend/routes/orders.py:101`) | Bearer JWT (Any authenticated user; NO RBAC check) | Implemented in code |
| API-115 | `PUT` | `/api/orders/{order_id}/status` | Update order status; checks pickup_code_verify on 'Collected' if provided | `order_id: str, req: OrderStatusUpdateRequest` | JSON (`backend/routes/orders.py:175`) | Bearer JWT (Any authenticated user; NO RBAC check) | Partially functional |
| API-116 | `GET` | `/api/patients/me` | Get authenticated patient profile, metrics, appointments, Rx, orders, records | `None` | JSON (`backend/routes/patients.py:21`) | Bearer JWT (`patient`) | Partially functional |
| API-117 | `GET` | `/api/patients/me/doctors` | Get patient's consulted doctors and recommended active doctors | `None` | JSON (`backend/routes/patients.py:106`) | Bearer JWT (`patient`) | Implemented in code |
| API-118 | `PUT` | `/api/patients/consent` | Update patient permitted_organizations consent list | `req: PatientConsentUpdateRequest` | JSON (`backend/routes/patients.py:174`) | Bearer JWT (`patient`) | Implemented in code |
| API-119 | `PUT` | `/api/patients/me` | Update allowed patient profile fields and sync to users table | `payload: Dict[str, Any]` | JSON (`backend/routes/patients.py:197`) | Bearer JWT (`patient`) | Implemented in code |
| API-120 | `GET` | `/api/patients/me/qr-token` | Get or generate 90-day Patient Digital ID QR verification token | `None` | JSON (`backend/routes/patients.py:262`) | Bearer JWT (`patient`) | Implemented in code |
| API-121 | `POST` | `/api/patients/me/qr-token/refresh` | Rotate Patient QR verification token and log audit event | `None` | JSON (`backend/routes/patients.py:301`) | Bearer JWT (`patient`) | Implemented in code |
| API-122 | `GET` | `/api/patients/verify-card` | Verify QR token (public safe view vs consented provider EHR view) | `token: str = Query(..., description='Secure QR verification token')` | JSON (`backend/routes/patients.py:346`) | Optional Bearer JWT (Public vs Provider EHR) | Implemented in code |
| API-123 | `GET` | `/api/patients/search` | Search patient registry by name, ID, health_id, or phone | `query: str = Query('', description='Search by patient name, ID, or phone')` | JSON (`backend/routes/patients.py:452`) | Bearer JWT (`doctor`, `hospital`, `clinic`, `super_admin`) | Implemented in code |
| API-124 | `GET` | `/api/patients/{patient_id}` | Get patient profile + EHR records (enforces patient isolation and org consent) | `patient_id: str` | JSON (`backend/routes/patients.py:499`) | Bearer JWT (Self/Provider w/ Consent/`super_admin`) | Implemented in code |
| API-125 | `GET` | `/api/pharmacies` | Public list of active verified pharmacies with area/delivery/search filters | `area: Optional[str] = None, home_delivery_only: Optional[bool] = False, search: Optional[str] = None` | JSON (`backend/routes/pharmacies.py:9`) | Public (No Auth) | Implemented in code |
| API-126 | `GET` | `/api/pharmacies/{pharmacy_id}` | Public pharmacy details with sample_medicines catalog preview | `pharmacy_id: str` | JSON (`backend/routes/pharmacies.py:31`) | Public (No Auth) | Implemented in code |
| API-127 | `GET` | `/api/pharmacies/dashboard/overview` | Pharmacy dashboard KPIs (partially hardcoded sales/quotes), orders, inventory | `None` | JSON (`backend/routes/pharmacies.py:42`) | Bearer JWT (`pharmacy`, `super_admin`) | Partially functional |
| API-128 | `GET` | `/api/prescriptions` | List prescriptions scoped by caller role | `None` | JSON (`backend/routes/prescriptions.py:11`) | Bearer JWT (Any authenticated user; NO RBAC check) | Implemented in code |
| API-129 | `GET` | `/api/prescriptions/{prescription_id}` | Retrieve single prescription by ID | `prescription_id: str` | JSON (`backend/routes/prescriptions.py:33`) | Bearer JWT (Any authenticated user; NO RBAC check) | Partially functional |
| API-130 | `POST` | `/api/prescriptions/create` | Issue digital Rx (PRE-2026-X), create medical_record, complete appt, notify | `req: PrescriptionCreateRequest` | JSON (`backend/routes/prescriptions.py:40`) | Bearer JWT (`doctor`, `hospital`, `clinic`, `super_admin`) | Implemented in code |
| API-131 | `POST` | `/api/prescriptions/simulate-ocr` | Return randomly selected mock OCR extraction scenario | `req: Dict[str, Any]` | JSON (`backend/routes/prescriptions.py:141`) | Public (No Auth) | Partially functional |
| API-132 | `POST` | `/api/prescriptions/upload-ocr` | Save patient-verified uploaded OCR prescription | `req: UploadPrescriptionOCRRequest` | JSON (`backend/routes/prescriptions.py:176`) | Bearer JWT (Any authenticated user; NO RBAC check) | Implemented in code |
| API-133 | `GET` | `/api/services` | Public list of clinical services filtered by organization_id/category | `organization_id: Optional[str] = None, category: Optional[str] = None` | JSON (`backend/routes/services.py:9`) | Public (No Auth) | Implemented in code |
| API-134 | `POST` | `/api/services` | Create clinical service for organization | `payload: Dict[str, Any]` | JSON (`backend/routes/services.py:24`) | Bearer JWT (`hospital`, `clinic`, `super_admin`) | Implemented in code |
| API-135 | `PUT` | `/api/services/{service_id}` | Update clinical service (enforces org ownership) | `service_id: str, payload: Dict[str, Any]` | JSON (`backend/routes/services.py:62`) | Bearer JWT (`hospital`, `clinic`, `super_admin`) | Implemented in code |
| API-136 | `DELETE` | `/api/services/{service_id}` | Delete clinical service (enforces org ownership) | `service_id: str` | JSON (`backend/routes/services.py:90`) | Bearer JWT (`hospital`, `clinic`, `super_admin`) | Implemented in code |
| API-137 | `GET` | `/api/subscriptions/plans` | Public list of SaaS subscription plans | `None` | JSON (`backend/routes/subscriptions.py:10`) | Public (No Auth) | Implemented in code |
| API-138 | `GET` | `/api/subscriptions/current` | Get caller organization's current subscription with live doctors_utilized | `None` | JSON (`backend/routes/subscriptions.py:14`) | Bearer JWT (Any authenticated user; NO RBAC check) | Implemented in code |
| API-139 | `POST` | `/api/subscriptions/subscribe` | Assign/upgrade organization subscription plan and update org status | `req: SubscriptionAssignRequest` | JSON (`backend/routes/subscriptions.py:45`) | Bearer JWT (Any authenticated user; NO RBAC check) | Partially functional |
| API-140 | `POST` | `/api/subscriptions/request-upgrade` | Submit subscription upgrade request notification to Super Admin | `payload: Dict[str, Any]` | JSON (`backend/routes/subscriptions.py:94`) | Bearer JWT (Any authenticated user; NO RBAC check) | Implemented in code |
| API-141 | `POST` | `/api/subscriptions/renew` | Renew caller organization's subscription end_date | `payload: Dict[str, Any]` | JSON (`backend/routes/subscriptions.py:134`) | Bearer JWT (Any authenticated user; NO RBAC check) | Implemented in code |


### 4.6 Workflow Sequence Diagrams

Four workflow sequence diagrams have been reconstructed strictly from verified backend route handlers and service modules:
- **Authentication, Registration & Admin Approval:** `audit_report/diagrams/seq_auth_registration.mmd`
- **OPD Appointment Booking, QR Verification & Prescription Issuance:** `audit_report/diagrams/seq_appointment_rx.mmd`
- **Prescription Quotation, Pharmacy Order & Pickup Passcode Fulfillment:** `audit_report/diagrams/seq_pharmacy_order.mmd`
- **Subscription, Promotions/Offers & Backup/Restore Governance:** `audit_report/diagrams/seq_admin_governance.mmd`

### 4.7 API Authorization, Validation & Defect Summary

1. **Missing Role / Tenant Ownership Checks on Authenticated Endpoints (IDOR / Privilege Escalation):**
   - `API-052` (`PUT /api/appointments/{id}/status`), `API-053` (`PUT /api/appointments/{id}/cancel`), `API-054` (`PUT /api/appointments/{id}/reschedule`): Any authenticated user can mutate any appointment.
   - `API-091` (`PUT /api/doctors/{id}/leave/cancel`), `API-092` (`GET /api/doctors/{id}/leaves`): Any authenticated user can view or cancel any doctor's leave.
   - `API-101` (`PUT /api/notifications/{id}/read`): Any authenticated user can mark another user's notification read.
   - `API-109` (`PUT /api/offers/{id}/status`): Any authenticated user (including `patient`) can alter any organization's offer `workflow_status`.
   - `API-115` (`PUT /api/orders/{id}/status`): Any authenticated user can update any pharmacy order status, and marking `"Collected"` skips `pickup_code_verify` when omitted (`orders.py:185`).
   - `API-129` (`GET /api/prescriptions/{id}`): Any authenticated user can read any prescription without role, ownership, or patient consent checks (`prescriptions.py:33-38`).
   - `API-139` (`POST /api/subscriptions/subscribe`): Any authenticated user can overwrite any `organization_id` subscription (`subscriptions.py:45-92`).
2. **Broken / Defective Route Handlers:**
   - **Duplicate Route (`admin.py:1024` & `admin.py:1258`):** `POST /api/admin/pharmacies/register` (`register_pharmacy_admin`) is defined twice; the second definition shadows the first, omits `organization_type`, skips `subscriptions` creation, and defaults `verification_status` to `"verified"`.
   - **Case-Mismatch RBAC Bug (`notifications.py:85`):** `delete_notification` compares `role != "Super Admin"` while JWT roles use `"super_admin"`.
   - **Missing Import (`patients.py:6, 66`):** `get_my_patient_data()` calls `insert("patients", patient)` when auto-provisioning a missing profile, but `insert` is not imported in `patients.py` (`NameError`).
   - **Unreachable Dead Code (`patients.py:255-258`):** Second `updates` assignment and `return` statement after `return` on `L252`.
   - **Status Case Drift (`appointments.py:324` vs `L125, L140`):** `cancel_appointment_endpoint` writes `"status": "cancelled"` (lowercase), whereas slot-conflict and capacity queries only exclude `["Cancelled", "Refunded"]` (capitalized), risking permanent slot blocking after patient cancellation.
3. **Silent Default-Tenant Fallbacks:** Multiple endpoints (`appointments.py:23,167`, `orders.py:20,109`, `prescriptions.py:20,180`, `patients.py:273,310`, `hospitals.py:86`, `clinics.py:78`, `doctors.py:905`, `pharmacies.py:49`) silently fall back to `PAT-2026-000001`, `hosp-001`, `clinic-001`, `doc-001`, or `pharm-001` if a lookup fails or `super_admin` has no org/entity ID.
4. **Unvalidated `Dict[str, Any]` Payloads:** 40 endpoints accept arbitrary JSON dictionaries without Pydantic validation, permitting mass-assignment of internal attributes (e.g., `id`, `verification_status`, `subscription_status`).
5. **Security Gaps in Document Endpoints (`admin.py:258, 452-488`):** `upload_document_admin` (`L258`) omits `verify_magic_bytes()`, `view_document_admin` / `download_document_admin` / `delete_document_admin` lack `os.path.basename()` / `.resolve().is_relative_to()` guards (unlike `data_management.py:417`), and upload audit logs hardcode actor `"Super Admin"` even when invoked by hospitals/clinics/pharmacies.

---

## Phase 5: Database & Data Management Audit

### 5.1 Storage Engine, Seeding & Physical Artifacts

- **Database Engine (`backend/database/db.py`):** Custom flat-file JSON repository reading and writing `backend/database/*.json` (`DATABASE_DIR` in `backend/config.py:5`). No RDBMS, SQLAlchemy, Alembic, or connection pool is present.
- **Locking & Persistence Mechanism (`db.py:8-51`):** Maintains a per-table `threading.Lock()` dictionary `_locks` guarded by `_global_lock`. Writes serialize full JSON lists (`indent=2`) to `<table_name>.tmp` and swap via `os.replace(temp_path, path)`.
- **Auto-Seeder (`backend/database/seed.py`):** Invoked automatically at import time in `backend/main.py:44` (`seed_database(force=False)`). Checks `if users and not force: return`; otherwise seeds **15** collections (`users`, `hospitals`, `clinics`, `doctors`, `patients`, `pharmacies`, `sample_medicines`, `offers`, `plans`, `subscriptions`, `appointments`, `prescriptions`, `orders`, `notifications`, `medical_records`). It does **not** seed `services.json`, `enquiries.json`, or `audit_logs.json`.
- **Live Collection Inventory (All 18 `backend/database/*.json` Files):**

| # | Collection File | Record Count | Size (Bytes) | Seeded by `seed.py`? | Observed PK Pattern |
|---|---|---:|---:|:---:|---|
| 1 | `appointments.json` | 187 | 172,435 | Yes (30) | `APT-2026-NNNNNN` |
| 2 | `audit_logs.json` | 759 | 277,248 | No | `aud-<ts>-<n>` / `aud-<hex>` (note: pre-audit git dirty `+11` lines) |
| 3 | `clinics.json` | 18 | 33,602 | Yes (8) | `clinic-NNN` |
| 4 | `doctors.json` | 54 | 100,537 | Yes (15) | `doc-NNN` |
| 5 | `enquiries.json` | 6 | 3,639 | No | `ENQ-2026-NNNNNN` |
| 6 | `hospitals.json` | 43 | 127,278 | Yes (5) | `hosp-NNN` |
| 7 | `medical_records.json` | 6 | 4,918 | Yes (3) | `rec-NNN` / `REC-PRE-2026-NNNNNN` |
| 8 | `notifications.json` | 547 | 229,106 | Yes (~15) | `notif-*` |
| 9 | `offers.json` | 29 | 22,597 | Yes (10) | `off-NNN` |
| 10 | `orders.json` | 34 | 35,819 | Yes (15) | `MED-2026-NNNNNN` |
| 11 | `patients.json` | 55 | 43,996 | Yes (20) | `PAT-2026-NNNNNN` |
| 12 | `pharmacies.json` | 19 | 31,120 | Yes (10) | `pharm-NNN` |
| 13 | `plans.json` | 3 | 1,923 | Yes (3) | `plan-starter`, `plan-professional`, `plan-enterprise` |
| 14 | `prescriptions.json` | 59 | 83,000 | Yes (15) | `PRE-2026-NNNNNN` |
| 15 | `sample_medicines.json` | 10 | 2,445 | Yes (10) | `med-NN` |
| 16 | `services.json` | 5 | 3,640 | No | `srv-NNN` |
| 17 | `subscriptions.json` | 63 | 25,432 | Yes (6) | `sub-*` |
| 18 | `users.json` | 59 | 26,757 | Yes (6) | `usr-*` |
| **Total** | **18 JSON Collections** | **1,956** | **1,225,492** | **15 / 18** | — |

- **Additional Backend Storage Directories:**
  - `backend/backups/`: **21** timestamped backup directories (`2026-11-19T22:47:16` to `23:45:17`, 7 cycles of `automated_test`, `pre_restore_safety`, `pre_delete_cleanup`), each containing 18 `.json` files and `manifest.json` (`verification_status: "verified"`, 865–991 records at backup time).
  - `backend/secure_documents/`: **82** files (`58` `.pdf`, `16` `.jpg`, `8` `.png`; `2,508,680` bytes total).
  - `backend/uploads/`: **0** files across 4 subdirectories (`advertisements/`, `organization_logos/`, `prescriptions/`, `reports/`).

### 5.2 Complete Database Data Dictionary (All 18 Collections, 429 Fields)


| Table/Collection | Field Name | Data Type | Primary Key | Foreign Key | Constraints | Purpose |
|---|---|---|---|---|---|---|
| `appointments.json` | `id` | `string` | Yes | None | Unique (app-generated), Present in 187/187 records | Primary record identifier |
| `appointments.json` | `appointment_id` | `string` | No | None | Unique (app-generated), Present in 187/187 records | Linked appointment identifier |
| `appointments.json` | `patient_id` | `string` | No | patients.patient_id | Present in 187/187 records | Canonical patient identifier (PAT-YYYY-NNNNNN) |
| `appointments.json` | `patient_name` | `string` | No | None | Present in 187/187 records | Patient name attribute in `appointments.json` |
| `appointments.json` | `patient_mobile` | `string` | No | None | Present in 187/187 records | Patient mobile attribute in `appointments.json` |
| `appointments.json` | `patient_health_id` | `string` | No | None | Present in 187/187 records | Patient health id attribute in `appointments.json` |
| `appointments.json` | `doctor_id` | `string` | No | doctors.id | Present in 187/187 records | Consulting doctor identifier |
| `appointments.json` | `doctor_name` | `string` | No | None | Present in 187/187 records | Doctor name attribute in `appointments.json` |
| `appointments.json` | `department` | `string` | No | None | Present in 187/187 records | Department attribute in `appointments.json` |
| `appointments.json` | `specialization` | `string` | No | None | Present in 187/187 records | Specialization attribute in `appointments.json` |
| `appointments.json` | `organization_id` | `null, string` | No | hospitals.id / clinics.id | Present in 187/187 records | Owning hospital, clinic, or pharmacy ID |
| `appointments.json` | `organization_name` | `string` | No | None | Present in 187/187 records | Organization name attribute in `appointments.json` |
| `appointments.json` | `appointment_date` | `string` | No | None | Present in 187/187 records | Appointment date attribute in `appointments.json` |
| `appointments.json` | `appointment_time` | `string` | No | None | Present in 187/187 records | Appointment time attribute in `appointments.json` |
| `appointments.json` | `appointment_type` | `string` | No | None | Present in 187/187 records | Appointment type attribute in `appointments.json` |
| `appointments.json` | `consultation_fee` | `float, integer` | No | None | Present in 187/187 records | Consultation fee attribute in `appointments.json` |
| `appointments.json` | `payment_status` | `string` | No | None | Present in 187/187 records | Payment status attribute in `appointments.json` |
| `appointments.json` | `payment_mode` | `string` | No | None | Present in 187/187 records | Payment mode attribute in `appointments.json` |
| `appointments.json` | `status` | `string` | No | None | Present in 187/187 records | Status attribute in `appointments.json` |
| `appointments.json` | `chief_complaint` | `string` | No | None | Present in 187/187 records | Chief complaint attribute in `appointments.json` |
| `appointments.json` | `created_at` | `string` | No | None | Present in 187/187 records | ISO-8601 creation timestamp |
| `appointments.json` | `assignment_history` | `array<object>` | No | None | Present in 1/187 records | Assignment history attribute in `appointments.json` |
| `appointments.json` | `billing_updated_at` | `string` | No | None | Present in 1/187 records | Billing updated at attribute in `appointments.json` |
| `appointments.json` | `cancellation_reason` | `string` | No | None | Present in 25/187 records | Cancellation reason attribute in `appointments.json` |
| `appointments.json` | `token_number` | `string` | No | None | Present in 83/187 records | Token number attribute in `appointments.json` |
| `appointments.json` | `queue_position` | `integer` | No | None | Present in 83/187 records | Queue position attribute in `appointments.json` |
| `appointments.json` | `queue_status` | `string` | No | None | Present in 83/187 records | Queue status attribute in `appointments.json` |
| `appointments.json` | `rescheduled_at` | `string` | No | None | Present in 14/187 records | Rescheduled at attribute in `appointments.json` |
| `audit_logs.json` | `id` | `string` | Yes | None | Unique (app-generated), Present in 759/759 records | Primary record identifier |
| `audit_logs.json` | `action` | `string` | No | None | Present in 759/759 records | Action attribute in `audit_logs.json` |
| `audit_logs.json` | `target_type` | `string` | No | None | Present in 3/759 records | Target type attribute in `audit_logs.json` |
| `audit_logs.json` | `target_id` | `string` | No | None | Present in 3/759 records | Target id attribute in `audit_logs.json` |
| `audit_logs.json` | `target_name` | `string` | No | None | Present in 3/759 records | Target name attribute in `audit_logs.json` |
| `audit_logs.json` | `details` | `string` | No | None | Present in 3/759 records | Details attribute in `audit_logs.json` |
| `audit_logs.json` | `performed_by` | `string` | No | None | Present in 3/759 records | Performed by attribute in `audit_logs.json` |
| `audit_logs.json` | `timestamp` | `string` | No | None | Present in 759/759 records | Timestamp attribute in `audit_logs.json` |
| `audit_logs.json` | `actor` | `string` | No | None | Present in 756/759 records | Actor attribute in `audit_logs.json` |
| `audit_logs.json` | `target` | `string` | No | None | Present in 756/759 records | Target attribute in `audit_logs.json` |
| `audit_logs.json` | `category` | `string` | No | None | Present in 756/759 records | Category attribute in `audit_logs.json` |
| `audit_logs.json` | `severity` | `string` | No | None | Present in 756/759 records | Severity attribute in `audit_logs.json` |
| `audit_logs.json` | `ip_address` | `string` | No | None | Present in 756/759 records | Ip address attribute in `audit_logs.json` |
| `audit_logs.json` | `detail` | `string` | No | None | Present in 756/759 records | Detail attribute in `audit_logs.json` |
| `clinics.json` | `id` | `string` | Yes | None | Unique (app-generated), Present in 18/18 records | Primary record identifier |
| `clinics.json` | `name` | `string` | No | None | Present in 18/18 records | Name attribute in `clinics.json` |
| `clinics.json` | `organization_type` | `string` | No | None | Present in 18/18 records | Organization type attribute in `clinics.json` |
| `clinics.json` | `tagline` | `string` | No | None | Present in 16/18 records | Tagline attribute in `clinics.json` |
| `clinics.json` | `address` | `string` | No | None | Present in 18/18 records | Address attribute in `clinics.json` |
| `clinics.json` | `area` | `string` | No | None | Present in 18/18 records | Area attribute in `clinics.json` |
| `clinics.json` | `city` | `string` | No | None | Present in 18/18 records | City attribute in `clinics.json` |
| `clinics.json` | `pincode` | `string` | No | None | Present in 18/18 records | Pincode attribute in `clinics.json` |
| `clinics.json` | `coordinates` | `object` | No | None | Present in 18/18 records | Coordinates attribute in `clinics.json` |
| `clinics.json` | `contact_phone` | `string` | No | None | Present in 18/18 records | Contact phone attribute in `clinics.json` |
| `clinics.json` | `email` | `string` | No | None | Present in 18/18 records | Email attribute in `clinics.json` |
| `clinics.json` | `rating` | `float` | No | None | Present in 16/18 records | Rating attribute in `clinics.json` |
| `clinics.json` | `reviews_count` | `integer` | No | None | Present in 16/18 records | Reviews count attribute in `clinics.json` |
| `clinics.json` | `departments` | `array<string>` | No | None | Present in 16/18 records | Departments attribute in `clinics.json` |
| `clinics.json` | `operating_hours` | `string` | No | None | Present in 16/18 records | Operating hours attribute in `clinics.json` |
| `clinics.json` | `subscription_plan` | `string` | No | None | Present in 18/18 records | Subscription plan attribute in `clinics.json` |
| `clinics.json` | `subscription_status` | `string` | No | None | Present in 16/18 records | Subscription status attribute in `clinics.json` |
| `clinics.json` | `verification_status` | `string` | No | None | Present in 18/18 records | Accreditation status (`verified`, `under_review`, `pending_verification`, `rejected`, `action_required`) |
| `clinics.json` | `publishing_status` | `string` | No | None | Present in 18/18 records | Marketplace directory visibility (`published`, `unpublished`) |
| `clinics.json` | `created_at` | `string` | No | None | Present in 18/18 records | ISO-8601 creation timestamp |
| `clinics.json` | `specialty` | `string` | No | None | Present in 10/18 records | Specialty attribute in `clinics.json` |
| `clinics.json` | `logo_url` | `string` | No | None | Present in 10/18 records | Logo url attribute in `clinics.json` |
| `clinics.json` | `cover_image_url` | `string` | No | None | Present in 10/18 records | Cover image url attribute in `clinics.json` |
| `clinics.json` | `website` | `string` | No | None | Present in 10/18 records | Website attribute in `clinics.json` |
| `clinics.json` | `registration_number` | `string` | No | None | Present in 10/18 records | Registration number attribute in `clinics.json` |
| `clinics.json` | `phone` | `string` | No | None | Present in 10/18 records | Phone attribute in `clinics.json` |
| `clinics.json` | `locality` | `string` | No | None | Present in 10/18 records | Locality attribute in `clinics.json` |
| `clinics.json` | `state` | `string` | No | None | Present in 10/18 records | State attribute in `clinics.json` |
| `clinics.json` | `latitude` | `float` | No | None | Present in 10/18 records | Latitude attribute in `clinics.json` |
| `clinics.json` | `longitude` | `float` | No | None | Present in 10/18 records | Longitude attribute in `clinics.json` |
| `clinics.json` | `billing_cycle` | `string` | No | None | Present in 10/18 records | Billing cycle attribute in `clinics.json` |
| `clinics.json` | `payment_status` | `string` | No | None | Present in 10/18 records | Payment status attribute in `clinics.json` |
| `clinics.json` | `account_status` | `string` | No | None | Present in 10/18 records | Account status attribute in `clinics.json` |
| `clinics.json` | `verification_documents` | `array<object>, array<string>` | No | None | Present in 10/18 records | Verification documents attribute in `clinics.json` |
| `clinics.json` | `admin_remarks` | `string` | No | None | Present in 10/18 records | Admin remarks attribute in `clinics.json` |
| `clinics.json` | `registered_at` | `string` | No | None | Present in 10/18 records | Registered at attribute in `clinics.json` |
| `clinics.json` | `country` | `string` | No | None | Present in 8/18 records | Country attribute in `clinics.json` |
| `clinics.json` | `registration_status` | `string` | No | None | Present in 8/18 records | Registration status attribute in `clinics.json` |
| `clinics.json` | `appointment_availability_status` | `string` | No | None | Present in 8/18 records | Appointment availability status attribute in `clinics.json` |
| `clinics.json` | `verification_history` | `array<object>` | No | None | Present in 8/18 records | Verification history attribute in `clinics.json` |
| `doctors.json` | `id` | `string` | Yes | None | Unique (app-generated), Present in 54/54 records | Primary record identifier |
| `doctors.json` | `name` | `string` | No | None | Present in 43/54 records | Name attribute in `doctors.json` |
| `doctors.json` | `email` | `string` | No | None | Present in 33/54 records | Email attribute in `doctors.json` |
| `doctors.json` | `phone` | `string` | No | None | Present in 33/54 records | Phone attribute in `doctors.json` |
| `doctors.json` | `qualifications` | `string` | No | None | Present in 43/54 records | Qualifications attribute in `doctors.json` |
| `doctors.json` | `specialization` | `string` | No | None | Present in 43/54 records | Specialization attribute in `doctors.json` |
| `doctors.json` | `department` | `string` | No | None | Present in 43/54 records | Department attribute in `doctors.json` |
| `doctors.json` | `experience_years` | `integer` | No | None | Present in 54/54 records | Experience years attribute in `doctors.json` |
| `doctors.json` | `organization_id` | `string` | No | hospitals.id / clinics.id | Present in 43/54 records | Owning hospital, clinic, or pharmacy ID |
| `doctors.json` | `organization_name` | `string` | No | None | Present in 43/54 records | Organization name attribute in `doctors.json` |
| `doctors.json` | `consultation_fee` | `float, integer` | No | None | Present in 54/54 records | Consultation fee attribute in `doctors.json` |
| `doctors.json` | `rating` | `float` | No | None | Present in 54/54 records | Rating attribute in `doctors.json` |
| `doctors.json` | `reviews_count` | `integer` | No | None | Present in 43/54 records | Reviews count attribute in `doctors.json` |
| `doctors.json` | `available_days` | `array<string>` | No | None | Present in 54/54 records | Available days attribute in `doctors.json` |
| `doctors.json` | `available_slots` | `array<string>` | No | None | Present in 43/54 records | Available slots attribute in `doctors.json` |
| `doctors.json` | `bio` | `string` | No | None | Present in 33/54 records | Bio attribute in `doctors.json` |
| `doctors.json` | `is_active` | `boolean` | No | None | Present in 43/54 records | Is active attribute in `doctors.json` |
| `doctors.json` | `created_at` | `string` | No | None | Present in 33/54 records | ISO-8601 creation timestamp |
| `doctors.json` | `verification_status` | `string` | No | None | Present in 22/54 records | Accreditation status (`verified`, `under_review`, `pending_verification`, `rejected`, `action_required`) |
| `doctors.json` | `medical_keywords` | `array<string>` | No | None | Present in 43/54 records | Medical keywords attribute in `doctors.json` |
| `doctors.json` | `conditions_treated` | `array<string>` | No | None | Present in 43/54 records | Conditions treated attribute in `doctors.json` |
| `doctors.json` | `consultation_type` | `string` | No | None | Present in 43/54 records | Consultation type attribute in `doctors.json` |
| `doctors.json` | `consultation_hours` | `string` | No | None | Present in 43/54 records | Consultation hours attribute in `doctors.json` |
| `doctors.json` | `full_name` | `string` | No | None | Present in 48/54 records | Full name attribute in `doctors.json` |
| `doctors.json` | `is_available` | `boolean` | No | None | Present in 11/54 records | Is available attribute in `doctors.json` |
| `doctors.json` | `is_on_leave` | `boolean` | No | None | Present in 11/54 records | Is on leave attribute in `doctors.json` |
| `doctors.json` | `working_hours` | `string` | No | None | Present in 19/54 records | Working hours attribute in `doctors.json` |
| `doctors.json` | `break_times` | `string` | No | None | Present in 10/54 records | Break times attribute in `doctors.json` |
| `doctors.json` | `appointment_duration` | `integer` | No | None | Present in 10/54 records | Appointment duration attribute in `doctors.json` |
| `doctors.json` | `slot_duration_minutes` | `integer` | No | None | Present in 9/54 records | Slot duration minutes attribute in `doctors.json` |
| `doctors.json` | `slot_limits` | `integer` | No | None | Present in 10/54 records | Slot limits attribute in `doctors.json` |
| `doctors.json` | `max_daily_patients` | `integer` | No | None | Present in 9/54 records | Max daily patients attribute in `doctors.json` |
| `doctors.json` | `leave_start` | `null, string` | No | None | Present in 2/54 records | Leave start attribute in `doctors.json` |
| `doctors.json` | `leave_end` | `null, string` | No | None | Present in 2/54 records | Leave end attribute in `doctors.json` |
| `doctors.json` | `leave_reason` | `null, string` | No | None | Present in 2/54 records | Leave reason attribute in `doctors.json` |
| `doctors.json` | `leave_status` | `string` | No | None | Present in 1/54 records | Leave status attribute in `doctors.json` |
| `doctors.json` | `leave_history` | `array<object>` | No | None | Present in 1/54 records | Leave history attribute in `doctors.json` |
| `doctors.json` | `qualification` | `string` | No | None | Present in 21/54 records | Qualification attribute in `doctors.json` |
| `doctors.json` | `specialty` | `string` | No | None | Present in 21/54 records | Specialty attribute in `doctors.json` |
| `doctors.json` | `registration_number` | `string` | No | None | Present in 21/54 records | Registration number attribute in `doctors.json` |
| `doctors.json` | `hospital_id` | `string` | No | hospitals.id (legacy) | Present in 21/54 records | Hospital id attribute in `doctors.json` |
| `doctors.json` | `hospital_name` | `string` | No | None | Present in 21/54 records | Hospital name attribute in `doctors.json` |
| `doctors.json` | `clinic_affiliations` | `array` | No | None | Present in 21/54 records | Clinic affiliations attribute in `doctors.json` |
| `doctors.json` | `time_slots` | `array<string>` | No | None | Present in 21/54 records | Time slots attribute in `doctors.json` |
| `doctors.json` | `account_status` | `string` | No | None | Present in 21/54 records | Account status attribute in `doctors.json` |
| `doctors.json` | `total_reviews` | `integer` | No | None | Present in 21/54 records | Total reviews attribute in `doctors.json` |
| `doctors.json` | `profile_photo_url` | `string` | No | None | Present in 9/54 records | Profile photo url attribute in `doctors.json` |
| `doctors.json` | `medical_registration_number` | `string` | No | None | Present in 9/54 records | Medical registration number attribute in `doctors.json` |
| `doctors.json` | `contact_number` | `string` | No | None | Present in 9/54 records | Contact number attribute in `doctors.json` |
| `doctors.json` | `services_offered` | `string` | No | None | Present in 9/54 records | Services offered attribute in `doctors.json` |
| `doctors.json` | `description` | `string` | No | None | Present in 9/54 records | Description attribute in `doctors.json` |
| `doctors.json` | `break_start` | `string` | No | None | Present in 8/54 records | Break start attribute in `doctors.json` |
| `doctors.json` | `break_end` | `string` | No | None | Present in 8/54 records | Break end attribute in `doctors.json` |
| `enquiries.json` | `id` | `string` | Yes | None | Unique (app-generated), Present in 6/6 records | Primary record identifier |
| `enquiries.json` | `enquiry_id` | `string` | No | None | Unique (app-generated), Present in 6/6 records | Enquiry id attribute in `enquiries.json` |
| `enquiries.json` | `patient_name` | `string` | No | None | Present in 6/6 records | Patient name attribute in `enquiries.json` |
| `enquiries.json` | `patient_phone` | `string` | No | None | Present in 6/6 records | Patient phone attribute in `enquiries.json` |
| `enquiries.json` | `patient_email` | `string` | No | None | Present in 6/6 records | Patient email attribute in `enquiries.json` |
| `enquiries.json` | `procedure_name` | `string` | No | None | Present in 6/6 records | Procedure name attribute in `enquiries.json` |
| `enquiries.json` | `organization_id` | `string` | No | hospitals.id / clinics.id | Present in 6/6 records | Owning hospital, clinic, or pharmacy ID |
| `enquiries.json` | `organization_name` | `string` | No | None | Present in 6/6 records | Organization name attribute in `enquiries.json` |
| `enquiries.json` | `doctor_id` | `string` | No | doctors.id | Present in 6/6 records | Consulting doctor identifier |
| `enquiries.json` | `preferred_date` | `string` | No | None | Present in 6/6 records | Preferred date attribute in `enquiries.json` |
| `enquiries.json` | `notes` | `string` | No | None | Present in 6/6 records | Notes attribute in `enquiries.json` |
| `enquiries.json` | `status` | `string` | No | None | Present in 6/6 records | Status attribute in `enquiries.json` |
| `enquiries.json` | `created_at` | `string` | No | None | Present in 6/6 records | ISO-8601 creation timestamp |
| `hospitals.json` | `id` | `string` | Yes | None | Unique (app-generated), Present in 43/43 records | Primary record identifier |
| `hospitals.json` | `name` | `string` | No | None | Present in 43/43 records | Name attribute in `hospitals.json` |
| `hospitals.json` | `organization_type` | `string` | No | None | Present in 43/43 records | Organization type attribute in `hospitals.json` |
| `hospitals.json` | `tagline` | `string` | No | None | Present in 38/43 records | Tagline attribute in `hospitals.json` |
| `hospitals.json` | `address` | `string` | No | None | Present in 43/43 records | Address attribute in `hospitals.json` |
| `hospitals.json` | `area` | `string` | No | None | Present in 43/43 records | Area attribute in `hospitals.json` |
| `hospitals.json` | `city` | `string` | No | None | Present in 43/43 records | City attribute in `hospitals.json` |
| `hospitals.json` | `pincode` | `string` | No | None | Present in 43/43 records | Pincode attribute in `hospitals.json` |
| `hospitals.json` | `coordinates` | `object` | No | None | Present in 43/43 records | Coordinates attribute in `hospitals.json` |
| `hospitals.json` | `contact_phone` | `string` | No | None | Present in 43/43 records | Contact phone attribute in `hospitals.json` |
| `hospitals.json` | `emergency_phone` | `string` | No | None | Present in 43/43 records | Emergency phone attribute in `hospitals.json` |
| `hospitals.json` | `email` | `string` | No | None | Present in 43/43 records | Email attribute in `hospitals.json` |
| `hospitals.json` | `website` | `string` | No | None | Present in 43/43 records | Website attribute in `hospitals.json` |
| `hospitals.json` | `rating` | `float` | No | None | Present in 38/43 records | Rating attribute in `hospitals.json` |
| `hospitals.json` | `reviews_count` | `integer` | No | None | Present in 38/43 records | Reviews count attribute in `hospitals.json` |
| `hospitals.json` | `established_year` | `integer` | No | None | Present in 5/43 records | Established year attribute in `hospitals.json` |
| `hospitals.json` | `bed_capacity` | `integer` | No | None | Present in 38/43 records | Bed capacity attribute in `hospitals.json` |
| `hospitals.json` | `emergency_24x7` | `boolean` | No | None | Present in 38/43 records | Emergency 24x7 attribute in `hospitals.json` |
| `hospitals.json` | `departments` | `array<string>` | No | None | Present in 43/43 records | Departments attribute in `hospitals.json` |
| `hospitals.json` | `operating_hours` | `string` | No | None | Present in 5/43 records | Operating hours attribute in `hospitals.json` |
| `hospitals.json` | `subscription_plan` | `string` | No | None | Present in 43/43 records | Subscription plan attribute in `hospitals.json` |
| `hospitals.json` | `subscription_status` | `string` | No | None | Present in 42/43 records | Subscription status attribute in `hospitals.json` |
| `hospitals.json` | `verification_status` | `string` | No | None | Present in 43/43 records | Accreditation status (`verified`, `under_review`, `pending_verification`, `rejected`, `action_required`) |
| `hospitals.json` | `publishing_status` | `string` | No | None | Present in 43/43 records | Marketplace directory visibility (`published`, `unpublished`) |
| `hospitals.json` | `featured` | `boolean` | No | None | Present in 5/43 records | Featured attribute in `hospitals.json` |
| `hospitals.json` | `created_at` | `string` | No | None | Present in 43/43 records | ISO-8601 creation timestamp |
| `hospitals.json` | `verification_documents` | `array, array<object>, array<string>` | No | None | Present in 39/43 records | Verification documents attribute in `hospitals.json` |
| `hospitals.json` | `verification_history` | `array<object>` | No | None | Present in 38/43 records | Verification history attribute in `hospitals.json` |
| `hospitals.json` | `admin_remarks` | `string` | No | None | Present in 40/43 records | Admin remarks attribute in `hospitals.json` |
| `hospitals.json` | `locality` | `string` | No | None | Present in 39/43 records | Locality attribute in `hospitals.json` |
| `hospitals.json` | `state` | `string` | No | None | Present in 39/43 records | State attribute in `hospitals.json` |
| `hospitals.json` | `country` | `string` | No | None | Present in 30/43 records | Country attribute in `hospitals.json` |
| `hospitals.json` | `latitude` | `float` | No | None | Present in 39/43 records | Latitude attribute in `hospitals.json` |
| `hospitals.json` | `longitude` | `float` | No | None | Present in 39/43 records | Longitude attribute in `hospitals.json` |
| `hospitals.json` | `hospital_category` | `string` | No | None | Present in 38/43 records | Hospital category attribute in `hospitals.json` |
| `hospitals.json` | `hospital_type` | `string` | No | None | Present in 38/43 records | Hospital type attribute in `hospitals.json` |
| `hospitals.json` | `logo_url` | `string` | No | None | Present in 38/43 records | Logo url attribute in `hospitals.json` |
| `hospitals.json` | `cover_image_url` | `string` | No | None | Present in 38/43 records | Cover image url attribute in `hospitals.json` |
| `hospitals.json` | `registration_number` | `string` | No | None | Present in 38/43 records | Registration number attribute in `hospitals.json` |
| `hospitals.json` | `phone` | `string` | No | None | Present in 38/43 records | Phone attribute in `hospitals.json` |
| `hospitals.json` | `description` | `string` | No | None | Present in 38/43 records | Description attribute in `hospitals.json` |
| `hospitals.json` | `billing_cycle` | `string` | No | None | Present in 38/43 records | Billing cycle attribute in `hospitals.json` |
| `hospitals.json` | `subscription_start_date` | `string` | No | None | Present in 38/43 records | Subscription start date attribute in `hospitals.json` |
| `hospitals.json` | `subscription_expiry_date` | `string` | No | None | Present in 38/43 records | Subscription expiry date attribute in `hospitals.json` |
| `hospitals.json` | `payment_status` | `string` | No | None | Present in 38/43 records | Payment status attribute in `hospitals.json` |
| `hospitals.json` | `account_status` | `string` | No | None | Present in 38/43 records | Account status attribute in `hospitals.json` |
| `hospitals.json` | `registered_at` | `string` | No | None | Present in 38/43 records | Registered at attribute in `hospitals.json` |
| `hospitals.json` | `registration_status` | `string` | No | None | Present in 37/43 records | Registration status attribute in `hospitals.json` |
| `hospitals.json` | `appointment_availability_status` | `string` | No | None | Present in 37/43 records | Appointment availability status attribute in `hospitals.json` |
| `hospitals.json` | `verification_remarks` | `string` | No | None | Present in 24/43 records | Verification remarks attribute in `hospitals.json` |
| `medical_records.json` | `id` | `string` | Yes | None | Unique (app-generated), Present in 6/6 records | Primary record identifier |
| `medical_records.json` | `patient_id` | `string` | No | patients.patient_id | Present in 6/6 records | Canonical patient identifier (PAT-YYYY-NNNNNN) |
| `medical_records.json` | `health_id` | `string` | No | None | Present in 3/6 records | Universal Health Card identifier (HC-YYYY-NNNNNN) |
| `medical_records.json` | `title` | `string` | No | None | Present in 6/6 records | Title attribute in `medical_records.json` |
| `medical_records.json` | `record_type` | `string` | No | None | Present in 6/6 records | Record type attribute in `medical_records.json` |
| `medical_records.json` | `organization_name` | `string` | No | None | Present in 6/6 records | Organization name attribute in `medical_records.json` |
| `medical_records.json` | `record_date` | `string` | No | None | Present in 3/6 records | Record date attribute in `medical_records.json` |
| `medical_records.json` | `summary` | `string` | No | None | Present in 3/6 records | Summary attribute in `medical_records.json` |
| `medical_records.json` | `doctor_notes` | `string` | No | None | Present in 3/6 records | Doctor notes attribute in `medical_records.json` |
| `medical_records.json` | `file_url` | `string` | No | None | Present in 3/6 records | File url attribute in `medical_records.json` |
| `medical_records.json` | `created_at` | `string` | No | None | Present in 6/6 records | ISO-8601 creation timestamp |
| `medical_records.json` | `patient_name` | `string` | No | None | Present in 3/6 records | Patient name attribute in `medical_records.json` |
| `medical_records.json` | `category` | `string` | No | None | Present in 3/6 records | Category attribute in `medical_records.json` |
| `medical_records.json` | `doctor_name` | `string` | No | None | Present in 3/6 records | Doctor name attribute in `medical_records.json` |
| `medical_records.json` | `date` | `string` | No | None | Present in 3/6 records | Date attribute in `medical_records.json` |
| `medical_records.json` | `prescription_id` | `string` | No | prescriptions.id | Present in 3/6 records | Linked digital or OCR prescription ID |
| `medical_records.json` | `clinical_id` | `string` | No | appointments.id | Present in 3/6 records | Clinical id attribute in `medical_records.json` |
| `medical_records.json` | `medicines` | `array<object>` | No | None | Present in 3/6 records | Medicines attribute in `medical_records.json` |
| `medical_records.json` | `tests` | `array, string` | No | None | Present in 3/6 records | Tests attribute in `medical_records.json` |
| `medical_records.json` | `recommendations` | `string` | No | None | Present in 3/6 records | Recommendations attribute in `medical_records.json` |
| `notifications.json` | `id` | `string` | Yes | None | Unique (app-generated), Present in 547/547 records | Primary record identifier |
| `notifications.json` | `user_id` | `null, string` | No | users.id / org_id | Present in 547/547 records | Linked user account identifier |
| `notifications.json` | `role` | `string` | No | None | Present in 547/547 records | Role attribute in `notifications.json` |
| `notifications.json` | `title` | `string` | No | None | Present in 547/547 records | Title attribute in `notifications.json` |
| `notifications.json` | `message` | `string` | No | None | Present in 547/547 records | Message attribute in `notifications.json` |
| `notifications.json` | `type` | `string` | No | None | Present in 547/547 records | Type attribute in `notifications.json` |
| `notifications.json` | `link` | `string` | No | None | Present in 547/547 records | Link attribute in `notifications.json` |
| `notifications.json` | `is_read` | `boolean` | No | None | Present in 547/547 records | Is read attribute in `notifications.json` |
| `notifications.json` | `created_at` | `string` | No | None | Present in 547/547 records | ISO-8601 creation timestamp |
| `notifications.json` | `organization_id` | `null, string` | No | hospitals.id / clinics.id | Present in 141/547 records | Owning hospital, clinic, or pharmacy ID |
| `offers.json` | `id` | `string` | Yes | None | Unique (app-generated), Present in 29/29 records | Primary record identifier |
| `offers.json` | `organization_id` | `string` | No | hospitals.id / clinics.id / pharmacies.id | Present in 29/29 records | Owning hospital, clinic, or pharmacy ID |
| `offers.json` | `organization_name` | `string` | No | None | Present in 29/29 records | Organization name attribute in `offers.json` |
| `offers.json` | `organization_type` | `string` | No | None | Present in 29/29 records | Organization type attribute in `offers.json` |
| `offers.json` | `title` | `string` | No | None | Present in 29/29 records | Title attribute in `offers.json` |
| `offers.json` | `category` | `string` | No | None | Present in 29/29 records | Category attribute in `offers.json` |
| `offers.json` | `description` | `string` | No | None | Present in 29/29 records | Description attribute in `offers.json` |
| `offers.json` | `original_price` | `float, integer` | No | None | Present in 29/29 records | Original price attribute in `offers.json` |
| `offers.json` | `discounted_price` | `float, integer` | No | None | Present in 29/29 records | Discounted price attribute in `offers.json` |
| `offers.json` | `discount_percentage` | `integer` | No | None | Present in 29/29 records | Discount percentage attribute in `offers.json` |
| `offers.json` | `start_date` | `string` | No | None | Present in 29/29 records | Start date attribute in `offers.json` |
| `offers.json` | `end_date` | `string` | No | None | Present in 29/29 records | End date attribute in `offers.json` |
| `offers.json` | `applicable_departments` | `array<string>` | No | None | Present in 29/29 records | Applicable departments attribute in `offers.json` |
| `offers.json` | `terms` | `string` | No | None | Present in 29/29 records | Terms attribute in `offers.json` |
| `offers.json` | `workflow_status` | `string` | No | None | Present in 29/29 records | Offer lifecycle status (`published`, `pending_review`, `rejected`, `expired`) |
| `offers.json` | `featured` | `boolean` | No | None | Present in 29/29 records | Featured attribute in `offers.json` |
| `offers.json` | `created_at` | `string` | No | None | Present in 29/29 records | ISO-8601 creation timestamp |
| `orders.json` | `id` | `string` | Yes | None | Unique (app-generated), Present in 34/34 records | Primary record identifier |
| `orders.json` | `order_id` | `string` | No | None | Unique (app-generated), Present in 34/34 records | Order id attribute in `orders.json` |
| `orders.json` | `patient_id` | `string` | No | patients.patient_id | Present in 34/34 records | Canonical patient identifier (PAT-YYYY-NNNNNN) |
| `orders.json` | `patient_name` | `string` | No | None | Present in 34/34 records | Patient name attribute in `orders.json` |
| `orders.json` | `pharmacy_id` | `string` | No | pharmacies.id | Present in 34/34 records | Fulfilling pharmacy identifier |
| `orders.json` | `pharmacy_name` | `string` | No | None | Present in 34/34 records | Pharmacy name attribute in `orders.json` |
| `orders.json` | `prescription_id` | `string` | No | prescriptions.id | Present in 34/34 records | Linked digital or OCR prescription ID |
| `orders.json` | `items` | `array<object>` | No | None | Present in 34/34 records | Items attribute in `orders.json` |
| `orders.json` | `subtotal` | `float` | No | None | Present in 34/34 records | Subtotal attribute in `orders.json` |
| `orders.json` | `delivery_charge` | `float` | No | None | Present in 34/34 records | Delivery charge attribute in `orders.json` |
| `orders.json` | `total_amount` | `float` | No | None | Present in 34/34 records | Total amount attribute in `orders.json` |
| `orders.json` | `fulfillment_type` | `string` | No | None | Present in 34/34 records | Fulfillment type attribute in `orders.json` |
| `orders.json` | `pickup_code` | `string` | No | None | Present in 34/34 records | 5-digit counter pickup verification code (`PICK-NNNNN`) |
| `orders.json` | `status` | `string` | No | None | Present in 34/34 records | Status attribute in `orders.json` |
| `orders.json` | `payment_status` | `string` | No | None | Present in 34/34 records | Payment status attribute in `orders.json` |
| `orders.json` | `notes` | `string` | No | None | Present in 34/34 records | Notes attribute in `orders.json` |
| `orders.json` | `created_at` | `string` | No | None | Present in 34/34 records | ISO-8601 creation timestamp |
| `orders.json` | `updated_at` | `string` | No | None | Present in 34/34 records | ISO-8601 last update timestamp |
| `orders.json` | `delivery_address` | `null, string` | No | None | Present in 32/34 records | Delivery address attribute in `orders.json` |
| `orders.json` | `patient_mobile` | `string` | No | None | Present in 19/34 records | Patient mobile attribute in `orders.json` |
| `patients.json` | `id` | `string` | Yes | None | Unique (app-generated), Present in 55/55 records | Primary record identifier |
| `patients.json` | `patient_id` | `string` | No | None | Unique (app-generated), Present in 55/55 records | Canonical patient identifier (PAT-YYYY-NNNNNN) |
| `patients.json` | `health_id` | `string` | No | None | Unique (app-generated), Present in 55/55 records | Universal Health Card identifier (HC-YYYY-NNNNNN) |
| `patients.json` | `user_id` | `null, string` | No | users.id | Present in 55/55 records | Linked user account identifier |
| `patients.json` | `full_name` | `string` | No | None | Present in 55/55 records | Full name attribute in `patients.json` |
| `patients.json` | `email` | `string` | No | None | Present in 55/55 records | Email attribute in `patients.json` |
| `patients.json` | `mobile` | `string` | No | None | Present in 55/55 records | Mobile attribute in `patients.json` |
| `patients.json` | `dob` | `string` | No | None | Present in 55/55 records | Dob attribute in `patients.json` |
| `patients.json` | `age` | `integer` | No | None | Present in 55/55 records | Age attribute in `patients.json` |
| `patients.json` | `gender` | `string` | No | None | Present in 55/55 records | Gender attribute in `patients.json` |
| `patients.json` | `blood_group` | `string` | No | None | Present in 55/55 records | Blood group attribute in `patients.json` |
| `patients.json` | `address` | `string` | No | None | Present in 55/55 records | Address attribute in `patients.json` |
| `patients.json` | `area` | `string` | No | None | Present in 55/55 records | Area attribute in `patients.json` |
| `patients.json` | `city` | `string` | No | None | Present in 55/55 records | City attribute in `patients.json` |
| `patients.json` | `pincode` | `string` | No | None | Present in 55/55 records | Pincode attribute in `patients.json` |
| `patients.json` | `emergency_contact` | `object, string` | No | None | Present in 55/55 records | Emergency contact attribute in `patients.json` |
| `patients.json` | `allergies` | `array, array<string>` | No | None | Present in 55/55 records | Allergies attribute in `patients.json` |
| `patients.json` | `chronic_conditions` | `array, array<string>` | No | None | Present in 55/55 records | Chronic conditions attribute in `patients.json` |
| `patients.json` | `permitted_organizations` | `array, array<null/string>, array<string>` | No | hospitals.id / clinics.id (array) | Present in 55/55 records | Consent whitelist of org IDs authorized to view EHR |
| `patients.json` | `created_at` | `string` | No | None | Present in 55/55 records | ISO-8601 creation timestamp |
| `patients.json` | `phone` | `string` | No | None | Present in 1/55 records | Phone attribute in `patients.json` |
| `patients.json` | `qr_token` | `string` | No | None | Present in 1/55 records | URL-safe 32-byte token for Digital Health ID QR verification |
| `patients.json` | `qr_token_created_at` | `string` | No | None | Present in 1/55 records | Qr token created at attribute in `patients.json` |
| `patients.json` | `qr_token_expires_at` | `string` | No | None | Present in 1/55 records | Qr token expires at attribute in `patients.json` |
| `patients.json` | `qr_token_status` | `string` | No | None | Present in 1/55 records | Qr token status attribute in `patients.json` |
| `pharmacies.json` | `id` | `string` | Yes | None | Unique (app-generated), Present in 19/19 records | Primary record identifier |
| `pharmacies.json` | `name` | `string` | No | None | Present in 19/19 records | Name attribute in `pharmacies.json` |
| `pharmacies.json` | `license_number` | `string` | No | None | Present in 19/19 records | License number attribute in `pharmacies.json` |
| `pharmacies.json` | `address` | `string` | No | None | Present in 19/19 records | Address attribute in `pharmacies.json` |
| `pharmacies.json` | `area` | `string` | No | None | Present in 19/19 records | Area attribute in `pharmacies.json` |
| `pharmacies.json` | `city` | `string` | No | None | Present in 19/19 records | City attribute in `pharmacies.json` |
| `pharmacies.json` | `pincode` | `string` | No | None | Present in 19/19 records | Pincode attribute in `pharmacies.json` |
| `pharmacies.json` | `coordinates` | `object` | No | None | Present in 19/19 records | Coordinates attribute in `pharmacies.json` |
| `pharmacies.json` | `phone` | `string` | No | None | Present in 19/19 records | Phone attribute in `pharmacies.json` |
| `pharmacies.json` | `email` | `string` | No | None | Present in 19/19 records | Email attribute in `pharmacies.json` |
| `pharmacies.json` | `operating_hours` | `string` | No | None | Present in 10/19 records | Operating hours attribute in `pharmacies.json` |
| `pharmacies.json` | `home_delivery` | `boolean` | No | None | Present in 10/19 records | Home delivery attribute in `pharmacies.json` |
| `pharmacies.json` | `delivery_charge` | `integer` | No | None | Present in 10/19 records | Delivery charge attribute in `pharmacies.json` |
| `pharmacies.json` | `min_order_delivery` | `integer` | No | None | Present in 10/19 records | Min order delivery attribute in `pharmacies.json` |
| `pharmacies.json` | `avg_prep_time_minutes` | `integer` | No | None | Present in 10/19 records | Avg prep time minutes attribute in `pharmacies.json` |
| `pharmacies.json` | `rating` | `float` | No | None | Present in 18/19 records | Rating attribute in `pharmacies.json` |
| `pharmacies.json` | `reviews_count` | `integer` | No | None | Present in 18/19 records | Reviews count attribute in `pharmacies.json` |
| `pharmacies.json` | `verification_status` | `string` | No | None | Present in 19/19 records | Accreditation status (`verified`, `under_review`, `pending_verification`, `rejected`, `action_required`) |
| `pharmacies.json` | `is_active` | `boolean` | No | None | Present in 10/19 records | Is active attribute in `pharmacies.json` |
| `pharmacies.json` | `inventory_count` | `integer` | No | None | Present in 10/19 records | Inventory count attribute in `pharmacies.json` |
| `pharmacies.json` | `created_at` | `string` | No | None | Present in 19/19 records | ISO-8601 creation timestamp |
| `pharmacies.json` | `organization_type` | `string` | No | None | Present in 9/19 records | Organization type attribute in `pharmacies.json` |
| `pharmacies.json` | `logo_url` | `string` | No | None | Present in 9/19 records | Logo url attribute in `pharmacies.json` |
| `pharmacies.json` | `website` | `string` | No | None | Present in 9/19 records | Website attribute in `pharmacies.json` |
| `pharmacies.json` | `license_document_url` | `string` | No | None | Present in 9/19 records | License document url attribute in `pharmacies.json` |
| `pharmacies.json` | `license_validity` | `string` | No | None | Present in 9/19 records | License validity attribute in `pharmacies.json` |
| `pharmacies.json` | `contact_phone` | `string` | No | None | Present in 9/19 records | Contact phone attribute in `pharmacies.json` |
| `pharmacies.json` | `locality` | `string` | No | None | Present in 9/19 records | Locality attribute in `pharmacies.json` |
| `pharmacies.json` | `state` | `string` | No | None | Present in 9/19 records | State attribute in `pharmacies.json` |
| `pharmacies.json` | `latitude` | `float` | No | None | Present in 9/19 records | Latitude attribute in `pharmacies.json` |
| `pharmacies.json` | `longitude` | `float` | No | None | Present in 9/19 records | Longitude attribute in `pharmacies.json` |
| `pharmacies.json` | `subscription_plan` | `string` | No | None | Present in 9/19 records | Subscription plan attribute in `pharmacies.json` |
| `pharmacies.json` | `billing_cycle` | `string` | No | None | Present in 9/19 records | Billing cycle attribute in `pharmacies.json` |
| `pharmacies.json` | `payment_status` | `string` | No | None | Present in 9/19 records | Payment status attribute in `pharmacies.json` |
| `pharmacies.json` | `account_status` | `string` | No | None | Present in 9/19 records | Account status attribute in `pharmacies.json` |
| `pharmacies.json` | `home_delivery_available` | `boolean` | No | None | Present in 9/19 records | Home delivery available attribute in `pharmacies.json` |
| `pharmacies.json` | `admin_remarks` | `string` | No | None | Present in 9/19 records | Admin remarks attribute in `pharmacies.json` |
| `pharmacies.json` | `registered_at` | `string` | No | None | Present in 9/19 records | Registered at attribute in `pharmacies.json` |
| `pharmacies.json` | `cover_image_url` | `string` | No | None | Present in 8/19 records | Cover image url attribute in `pharmacies.json` |
| `pharmacies.json` | `country` | `string` | No | None | Present in 8/19 records | Country attribute in `pharmacies.json` |
| `pharmacies.json` | `registration_status` | `string` | No | None | Present in 8/19 records | Registration status attribute in `pharmacies.json` |
| `pharmacies.json` | `subscription_status` | `string` | No | None | Present in 8/19 records | Subscription status attribute in `pharmacies.json` |
| `pharmacies.json` | `publishing_status` | `string` | No | None | Present in 8/19 records | Marketplace directory visibility (`published`, `unpublished`) |
| `pharmacies.json` | `verification_documents` | `array<object>` | No | None | Present in 8/19 records | Verification documents attribute in `pharmacies.json` |
| `pharmacies.json` | `verification_history` | `array<object>` | No | None | Present in 8/19 records | Verification history attribute in `pharmacies.json` |
| `plans.json` | `id` | `string` | Yes | None | Unique (app-generated), Present in 3/3 records | Primary record identifier |
| `plans.json` | `name` | `string` | No | None | Present in 3/3 records | Name attribute in `plans.json` |
| `plans.json` | `type` | `string` | No | None | Present in 3/3 records | Type attribute in `plans.json` |
| `plans.json` | `monthly_price` | `integer` | No | None | Present in 3/3 records | Monthly price attribute in `plans.json` |
| `plans.json` | `annual_price` | `integer` | No | None | Present in 3/3 records | Annual price attribute in `plans.json` |
| `plans.json` | `doctor_limit` | `integer` | No | None | Present in 3/3 records | Doctor limit attribute in `plans.json` |
| `plans.json` | `staff_limit` | `integer` | No | None | Present in 3/3 records | Staff limit attribute in `plans.json` |
| `plans.json` | `appointment_limit` | `integer` | No | None | Present in 3/3 records | Appointment limit attribute in `plans.json` |
| `plans.json` | `features` | `array<string>` | No | None | Present in 3/3 records | Features attribute in `plans.json` |
| `plans.json` | `description` | `string` | No | None | Present in 3/3 records | Description attribute in `plans.json` |
| `prescriptions.json` | `id` | `string` | Yes | None | Unique (app-generated), Present in 59/59 records | Primary record identifier |
| `prescriptions.json` | `prescription_id` | `string` | No | None | Unique (app-generated), Present in 59/59 records | Linked digital or OCR prescription ID |
| `prescriptions.json` | `patient_id` | `string` | No | patients.patient_id | Present in 59/59 records | Canonical patient identifier (PAT-YYYY-NNNNNN) |
| `prescriptions.json` | `patient_name` | `string` | No | None | Present in 59/59 records | Patient name attribute in `prescriptions.json` |
| `prescriptions.json` | `health_id` | `string` | No | None | Present in 59/59 records | Universal Health Card identifier (HC-YYYY-NNNNNN) |
| `prescriptions.json` | `doctor_id` | `null, string` | No | doctors.id | Present in 59/59 records | Consulting doctor identifier |
| `prescriptions.json` | `doctor_name` | `string` | No | None | Present in 59/59 records | Doctor name attribute in `prescriptions.json` |
| `prescriptions.json` | `doctor_qualifications` | `string` | No | None | Present in 59/59 records | Doctor qualifications attribute in `prescriptions.json` |
| `prescriptions.json` | `organization_id` | `null, string` | No | hospitals.id / clinics.id | Present in 59/59 records | Owning hospital, clinic, or pharmacy ID |
| `prescriptions.json` | `organization_name` | `string` | No | None | Present in 59/59 records | Organization name attribute in `prescriptions.json` |
| `prescriptions.json` | `consultation_date` | `string` | No | None | Present in 59/59 records | Consultation date attribute in `prescriptions.json` |
| `prescriptions.json` | `diagnosis` | `string` | No | None | Present in 59/59 records | Diagnosis attribute in `prescriptions.json` |
| `prescriptions.json` | `symptoms` | `array<string>, string` | No | None | Present in 59/59 records | Symptoms attribute in `prescriptions.json` |
| `prescriptions.json` | `vitals` | `object, string` | No | None | Present in 59/59 records | Vitals attribute in `prescriptions.json` |
| `prescriptions.json` | `medicines` | `array<object>` | No | None | Present in 59/59 records | Medicines attribute in `prescriptions.json` |
| `prescriptions.json` | `advice` | `string` | No | None | Present in 59/59 records | Advice attribute in `prescriptions.json` |
| `prescriptions.json` | `follow_up_date` | `null, string` | No | None | Present in 59/59 records | Follow up date attribute in `prescriptions.json` |
| `prescriptions.json` | `status` | `string` | No | None | Present in 59/59 records | Status attribute in `prescriptions.json` |
| `prescriptions.json` | `type` | `string` | No | None | Present in 59/59 records | Type attribute in `prescriptions.json` |
| `prescriptions.json` | `created_at` | `string` | No | None | Present in 59/59 records | ISO-8601 creation timestamp |
| `prescriptions.json` | `ocr_extracted_text` | `string` | No | None | Present in 1/59 records | Ocr extracted text attribute in `prescriptions.json` |
| `prescriptions.json` | `appointment_id` | `string` | No | appointments.id | Present in 25/59 records | Linked appointment identifier |
| `prescriptions.json` | `file_image` | `string` | No | None | Present in 19/59 records | File image attribute in `prescriptions.json` |
| `prescriptions.json` | `additional_instructions` | `string` | No | None | Present in 6/59 records | Additional instructions attribute in `prescriptions.json` |
| `prescriptions.json` | `clinical_id` | `string` | No | appointments.id | Present in 3/59 records | Clinical id attribute in `prescriptions.json` |
| `prescriptions.json` | `recommendations` | `string` | No | None | Present in 3/59 records | Recommendations attribute in `prescriptions.json` |
| `prescriptions.json` | `tests` | `array, string` | No | None | Present in 3/59 records | Tests attribute in `prescriptions.json` |
| `prescriptions.json` | `additional_tests` | `array, string` | No | None | Present in 3/59 records | Additional tests attribute in `prescriptions.json` |
| `sample_medicines.json` | `id` | `string` | Yes | None | Unique (app-generated), Present in 10/10 records | Primary record identifier |
| `sample_medicines.json` | `name` | `string` | No | None | Present in 10/10 records | Name attribute in `sample_medicines.json` |
| `sample_medicines.json` | `generic_name` | `string` | No | None | Present in 10/10 records | Generic name attribute in `sample_medicines.json` |
| `sample_medicines.json` | `category` | `string` | No | None | Present in 10/10 records | Category attribute in `sample_medicines.json` |
| `sample_medicines.json` | `unit_price` | `float` | No | None | Present in 10/10 records | Unit price attribute in `sample_medicines.json` |
| `sample_medicines.json` | `strip_size` | `string` | No | None | Present in 10/10 records | Strip size attribute in `sample_medicines.json` |
| `sample_medicines.json` | `requires_prescription` | `boolean` | No | None | Present in 10/10 records | Requires prescription attribute in `sample_medicines.json` |
| `services.json` | `id` | `string` | Yes | None | Unique (app-generated), Present in 5/5 records | Primary record identifier |
| `services.json` | `organization_id` | `string` | No | hospitals.id / clinics.id | Present in 5/5 records | Owning hospital, clinic, or pharmacy ID |
| `services.json` | `organization_name` | `string` | No | None | Present in 5/5 records | Organization name attribute in `services.json` |
| `services.json` | `name` | `string` | No | None | Present in 5/5 records | Name attribute in `services.json` |
| `services.json` | `category` | `string` | No | None | Present in 5/5 records | Category attribute in `services.json` |
| `services.json` | `department` | `string` | No | None | Present in 5/5 records | Department attribute in `services.json` |
| `services.json` | `associated_doctor_id` | `null, string` | No | doctors.id | Present in 5/5 records | Associated doctor id attribute in `services.json` |
| `services.json` | `associated_doctor_name` | `null, string` | No | None | Present in 5/5 records | Associated doctor name attribute in `services.json` |
| `services.json` | `consultation_fee` | `float, integer` | No | None | Present in 5/5 records | Consultation fee attribute in `services.json` |
| `services.json` | `duration_minutes` | `integer` | No | None | Present in 5/5 records | Duration minutes attribute in `services.json` |
| `services.json` | `availability` | `string` | No | None | Present in 5/5 records | Availability attribute in `services.json` |
| `services.json` | `description` | `string` | No | None | Present in 5/5 records | Description attribute in `services.json` |
| `services.json` | `terms` | `string` | No | None | Present in 5/5 records | Terms attribute in `services.json` |
| `services.json` | `is_active` | `boolean` | No | None | Present in 5/5 records | Is active attribute in `services.json` |
| `services.json` | `created_at` | `string` | No | None | Present in 5/5 records | ISO-8601 creation timestamp |
| `subscriptions.json` | `id` | `string` | Yes | None | Unique (app-generated), Present in 63/63 records | Primary record identifier |
| `subscriptions.json` | `organization_id` | `string` | No | hospitals.id / clinics.id / pharmacies.id | Present in 63/63 records | Owning hospital, clinic, or pharmacy ID |
| `subscriptions.json` | `organization_name` | `string` | No | None | Present in 63/63 records | Organization name attribute in `subscriptions.json` |
| `subscriptions.json` | `organization_type` | `string` | No | None | Present in 63/63 records | Organization type attribute in `subscriptions.json` |
| `subscriptions.json` | `plan_id` | `string` | No | plans.id (unvalidated/mismatched) | Present in 63/63 records | Referenced SaaS plan identifier |
| `subscriptions.json` | `plan_name` | `string` | No | None | Present in 6/63 records | Plan name attribute in `subscriptions.json` |
| `subscriptions.json` | `billing_cycle` | `string` | No | None | Present in 63/63 records | Billing cycle attribute in `subscriptions.json` |
| `subscriptions.json` | `amount_paid` | `float, integer` | No | None | Present in 63/63 records | Amount paid attribute in `subscriptions.json` |
| `subscriptions.json` | `status` | `string` | No | None | Present in 63/63 records | Status attribute in `subscriptions.json` |
| `subscriptions.json` | `start_date` | `string` | No | None | Present in 6/63 records | Start date attribute in `subscriptions.json` |
| `subscriptions.json` | `end_date` | `string` | No | None | Present in 6/63 records | End date attribute in `subscriptions.json` |
| `subscriptions.json` | `auto_renew` | `boolean` | No | None | Present in 6/63 records | Auto renew attribute in `subscriptions.json` |
| `subscriptions.json` | `doctor_limit` | `integer` | No | None | Present in 6/63 records | Doctor limit attribute in `subscriptions.json` |
| `subscriptions.json` | `doctors_utilized` | `integer` | No | None | Present in 6/63 records | Doctors utilized attribute in `subscriptions.json` |
| `subscriptions.json` | `publishing_allowed` | `boolean` | No | None | Present in 6/63 records | Publishing allowed attribute in `subscriptions.json` |
| `subscriptions.json` | `expires_at` | `string` | No | None | Present in 58/63 records | Expires at attribute in `subscriptions.json` |
| `subscriptions.json` | `last_renewed_at` | `string` | No | None | Present in 1/63 records | Last renewed at attribute in `subscriptions.json` |
| `subscriptions.json` | `storage_limit_bytes` | `integer` | No | None | Present in 1/63 records | Storage limit bytes attribute in `subscriptions.json` |
| `subscriptions.json` | `storage_limit_mb` | `integer` | No | None | Present in 1/63 records | Storage limit mb attribute in `subscriptions.json` |
| `subscriptions.json` | `storage_alert_threshold` | `integer` | No | None | Present in 1/63 records | Storage alert threshold attribute in `subscriptions.json` |
| `subscriptions.json` | `updated_at` | `string` | No | None | Present in 1/63 records | ISO-8601 last update timestamp |
| `subscriptions.json` | `started_at` | `string` | No | None | Present in 57/63 records | Started at attribute in `subscriptions.json` |
| `subscriptions.json` | `amount_due` | `float` | No | None | Present in 57/63 records | Amount due attribute in `subscriptions.json` |
| `users.json` | `id` | `string` | Yes | None | Unique (app-generated), Present in 59/59 records | Primary record identifier |
| `users.json` | `username` | `string` | No | None | Unique (app-generated), Present in 59/59 records | Username attribute in `users.json` |
| `users.json` | `email` | `string` | No | None | Unique (app-generated), Present in 59/59 records | Email attribute in `users.json` |
| `users.json` | `role` | `string` | No | None | Present in 59/59 records | Role attribute in `users.json` |
| `users.json` | `full_name` | `string` | No | None | Present in 59/59 records | Full name attribute in `users.json` |
| `users.json` | `hashed_password` | `string` | No | None | Present in 59/59 records | PBKDF2-HMAC-SHA256 salted password hash (`salt$key`) |
| `users.json` | `organization_id` | `null, string` | No | hospitals.id / clinics.id / pharmacies.id | Present in 59/59 records | Owning hospital, clinic, or pharmacy ID |
| `users.json` | `entity_id` | `null, string` | No | patients.id / doctors.id / hospitals.id / clinics.id / pharmacies.id | Present in 59/59 records | Linked domain entity ID (patient/doctor/org/pharmacy) |
| `users.json` | `is_active` | `boolean` | No | None | Present in 59/59 records | Is active attribute in `users.json` |
| `users.json` | `created_at` | `string` | No | None | Present in 59/59 records | ISO-8601 creation timestamp |
| `users.json` | `phone` | `string` | No | None | Present in 1/59 records | Phone attribute in `users.json` |


### 5.3 Entity-Relationship Diagram

The reconstructed ERD covering all 18 JSON collections and their observed logical/foreign-key links (including unvalidated/mismatched links) is stored in `audit_report/diagrams/erd_database.mmd`.

### 5.4 CRUD, Concurrency & TOCTOU Analysis

1. **Read-Modify-Write TOCTOU Race Conditions (`backend/database/db.py:53-95`):**
   - `_get_lock(table_name)` protects **only** individual `load_table()` and `save_table()` calls.
   - `insert()`, `update()`, and `delete()` call `load_table()` (acquiring and **releasing** the lock), mutate the Python list in memory, and then call `save_table()` (re-acquiring the lock). Concurrent writes on the same table can silently overwrite each other's changes (lost update).
   - Multi-step check-then-act workflows (e.g., `book_appointment` checking `existing_day_appts` + `existing_slot` and then calling `insert("appointments", ...)`; `register_patient` checking email uniqueness + `len(patients) + 1` ID generation before `insert`) execute **without any cross-operation transaction or lock**, enabling duplicate slot bookings and ID collisions under concurrent requests.
2. **Non-Reentrant Lock vs. Documentation Claim (`db.py:8-9`):** Uses `threading.Lock()`, NOT `threading.RLock()` as claimed in `development/DATABASE-STATUS.md` and `admin.py:680`. Any nested lock acquisition on the same table in the same thread would deadlock.
3. **Multi-Process / Multi-Worker Blind Spot:** Process-local `threading.Lock()` provides zero synchronization across multiple Uvicorn workers or WSGI worker processes (`wsgi.py`), and `save_table()` uses a fixed `<table_name>.tmp` filename (`db.py:41`) rather than a unique temp file, risking temp-file clobbering across processes.
4. **O(N) Full-Table Scans & Unbounded Growth:** Every `find_all()`, `find_one()`, and `find_by_id()` deserializes the entire JSON file from disk (`O(N)` per query). `audit_logs.json` (759 records) and `notifications.json` (547 records) grow unboundedly without archival or pagination.

### 5.5 Referential Integrity & Normalization Audit

Automated cross-collection integrity inspection across all 18 JSON files (`1,956` records) confirmed **83 referential integrity anomalies**:
1. **Unlinked Subscription Plan IDs (58 anomalies):** `plans.json` defines only `plan-starter`, `plan-professional`, and `plan-enterprise`, whereas `subscriptions.json` contains 58 records referencing `hospital_enterprise`, `hospital_standard`, `clinic_pro`, `clinic_starter`, and `pharmacy_pro` (inserted by `admin.py:745` and test runs).
2. **Null `organization_id` in `appointments.json` (18 records):** `APT-2026-000045` through `APT-2026-000163` (18 appointments) have `organization_id: null`.
3. **Orphan `appointment_id` in `prescriptions.json` (6 records):** `PRE-2026-000154`..`000158` reference `appt-seed-001` and `PRE-2026-000159` references `CLN-2026-TEST-009`, neither of which exists in `appointments.json`.
4. **Null Entry in Patient Consent List (1 anomaly):** `patients.json` record `PAT-2026-000001` contains `None` inside `permitted_organizations` (`['hosp-001', 'clinic-001', 'hosp-002', None, 'hosp-004']`).
5. **Doctor Schema Drift & Unlinked Provider Logins:**
   - `doctors.json` (54 records) exhibits two incompatible schemas: 43 records use `name`/`organization_id`/`specialization`/`qualifications`/`available_slots`, while 21 records (from `admin.py:1225`) use `full_name`/`hospital_id`/`specialty`/`qualification`/`time_slots` (with overlap on normalized records), forcing `normalize_doctor()` (`doctors.py:528`) to patch fields at read time.
   - `hospitals.json` (43), `clinics.json` (18), and `pharmacies.json` (19) total 80 provider entities, yet `users.json` contains only 1 `hospital`, 1 `clinic`, and 1 `pharmacy` user account because `admin.py:745` creates organizations without user credentials.
6. **Normalization & Data Redundancy:** Denormalized attributes (`patient_name`, `patient_mobile`, `patient_health_id`, `doctor_name`, `organization_name`, `department`) are duplicated into `appointments.json`, `prescriptions.json`, `orders.json`, and `medical_records.json` with no cascade-update logic when a patient or doctor updates their profile (except partial `users` sync in `patients.py:242-249`). Mixed field types also exist (e.g., `patients.emergency_contact` is `object` in 54 records and `string` in 1; `prescriptions.vitals` is `object` or `string`; `doctors.consultation_fee` is `int` or `float`).

### 5.6 Data Security & Privacy Posture

- **Unencrypted PHI/PII at Rest:** All 18 JSON collections (containing patient names, DOBs, mobile numbers, addresses, allergies, chronic conditions, diagnoses, prescriptions, and `qr_token` values) and all 82 files in `backend/secure_documents/` are stored in plaintext on disk with OS default permissions.
- **Unauthenticated Static `/uploads` Mount (`main.py:60`):** Any files placed under `backend/uploads/` (`prescriptions/`, `reports/`, etc.) are served publicly without JWT or consent verification.
- **Compliance Document Exposure / Path Handling:** `admin.py:452-488` omits `os.path.basename` / `.resolve()` path traversal checks on `{filename}` (contrast with `data_management.py:417`) and allows any `hospital`/`clinic`/`pharmacy` role (via `check_authenticated_provider`) to view, download, or delete **any** file in `secure_documents/` regardless of tenant ownership.
- **Consent Bypass Edge Case (`patients.py:517`):** `if org_id in permitted or not permitted:` treats an empty `permitted_organizations: []` list as **granting** access rather than denying access (same in `patients.py:381`: `if not permitted or caller_org in permitted:`), meaning newly registered patients with `permitted_organizations: []` (`auth.py:157`) expose full EHR to any clinic/hospital/doctor by default!

### 5.7 Backup & Recovery Assessment (Configured vs. Verified)

- **Configured in Code (`backend/services/backup_service.py` & `routes/data_management.py`):**
  - Full-table backup copy + SHA-256 checksum manifest (`manifest.json`), post-copy hash verification, 7-day rolling retention preserving at least 1 backup, pre-destructive safeguard backups before file deletion or `.tmp` cleanup, and pre-restoration safety snapshots before overwriting `backend/database/*.json`.
- **Observed Artifacts (`backend/backups/`):** 21 verified backup directories created on `2026-11-19` during prior automated test cycles (`automated_test`, `pre_restore_safety`, `pre_delete_cleanup`).
- **Verification Status:** **Implemented in code** (`backup_service.py` and `data_management.py`). Live backup/restore execution and disaster recovery (e.g., restoration under concurrent API traffic, recovery of `secure_documents/` or `uploads/` — which `create_database_backup` does **not** back up) were **NOT executed** in this strictly read-only audit (`Implemented but not verified` for end-to-end disaster recovery).

---

## Contradictions

1. **Endpoint Count (`API-STATUS.md` vs. `DEVELOPMENT-STATUS.md` vs. Code):**
   - `development/API-STATUS.md` claims **58** endpoints; `development/DEVELOPMENT-STATUS.md` claims **98+ endpoints across 17 modules**.
   - Actual source inspection (`backend/main.py` + 15 `backend/routes/*.py` modules) reveals **141 route decorators** (**140 unique `(Method, Path)` pairs** due to duplicate `POST /api/admin/pharmacies/register` in `admin.py:1024, 1258`) across **15 route modules** + `main.py`.
2. **Non-Existent Documented Endpoint (`POST /api/clinics/dashboard/walkin`):**
   - Both `docs/20-API-DOCUMENTATION.md` and `development/API-STATUS.md` document `POST /api/clinics/dashboard/walkin` as implemented and verified; actual `backend/routes/clinics.py` has **no** `/walkin` route.
3. **Unused Schema vs. Documented Workflow (`PharmacySubmitQuotationRequest`):**
   - `backend/models/schemas.py:93-101` defines `PharmacySubmitQuotationRequest`, but no endpoint in `orders.py` or `pharmacies.py` accepts pharmacy-submitted quotations (quotations are simulated in `orders.py:30` from `sample_medicines.json`).
4. **Database Collection & Record Counts (`DATABASE-STATUS.md` vs. Disk):**
   - `development/DATABASE-STATUS.md` claims **14 active entities** and **~234 records**.
   - Actual `backend/database/` contains **18 JSON collections** totaling **1,956 records** (`1,225,492` bytes). Meanwhile, `seed.py` seeds **15** tables, and `GET /api/admin/system-health` (`admin.py:658`) checks only **14** tables (omitting `audit_logs`, `enquiries`, `sample_medicines`, `services`).
5. **Lock Type & Transaction Safety (`DATABASE-STATUS.md` & `admin.py:680` vs. `db.py`):**
   - Documentation and `/api/admin/system-health` claim `threading.RLock()` and atomic transaction/double-booking safety (`"Healthy (Atomic Lock)"`).
   - Actual `backend/database/db.py:8-9` uses non-reentrant `threading.Lock()` and releases the lock between `load_table()` and `save_table()` in `insert()`, `update()`, and `delete()`.
6. **Plan IDs (`DATABASE-STATUS.md` & `subscriptions.json` vs. `plans.json`):**
   - `DATABASE-STATUS.md` lists `plans.json` tiers as `clinic_starter`, `clinic_pro`, `hospital_standard`, `hospital_enterprise`, and 58 records in `subscriptions.json` reference those names + `pharmacy_pro`.
   - Actual `backend/database/plans.json` only contains `plan-starter`, `plan-professional`, and `plan-enterprise` (3 records).
7. **Offer Moderation Workflow (`docs/20-API-DOCUMENTATION.md` vs. `routes/offers.py:90`):**
   - `docs/20-API-DOCUMENTATION.md` states `POST /api/offers/create` "starts in review", whereas `backend/routes/offers.py:90` sets `"workflow_status": "published"` immediately with a comment that organizations publish without mandatory Super Admin approval.
8. **Admin Notification Delete RBAC (`notifications.py:85` vs. `users.json`):**
   - `notifications.py:85` checks `role != "Super Admin"`, whereas `users.json` and JWT payloads use `"super_admin"`.
9. **Backup Scope (`backup_service.py` vs. `data_management.py`):**
   - `backup_service.py` only backs up `backend/database/*.json` (18 JSON tables), NOT `backend/secure_documents/` (82 files) or `backend/uploads/`.

---

## Unverified / Missing Evidence

1. **Runtime Execution Under Read-Only Constraint:** In accordance with `SPEC.md` Section 1.2, no `backend/test_*.py` scripts or `TestClient(app)` invocations were executed against `c:\Antigravityyyyy\allconnect\all.connect` during M3; runtime behavior of individual endpoints is therefore classified as `Implemented in code` / `Partially functional` / `Broken or failing` / `Implemented but not verified` pending M4 integration of isolated `BASELINE_TESTS.md` results.
2. **WSGI Production Deployment (`backend/wsgi.py`):** `a2wsgi.ASGIMiddleware(fastapi_app)` behavior under PythonAnywhere / multi-worker WSGI servers is unverified at runtime, including multi-process JSON file contention and `_FAILED_LOGINS` rate-limiter isolation across workers.
3. **Live Database Restoration & Retention Execution:** `restore_database_backup()` and `enforce_rolling_retention()` in `backend/services/backup_service.py` were inspected in code and historical `backend/backups/` artifacts (dated `2026-11-19`) were observed, but live restore execution, rollback integrity under concurrent writes, and 7-day automatic purging were not executed during this audit.
4. **File System & OS Permissions:** Actual OS ACL/permission hardening on `backend/database/*.json` and `backend/secure_documents/` in a target production host environment is unassessed.
5. **Pre-Audit Dirty Working Tree State (`backend/database/audit_logs.json`):** `git diff --stat` confirms `+11` pre-existing insertions in `backend/database/audit_logs.json` predating this audit; origin of that prior run is external to this assessment.
