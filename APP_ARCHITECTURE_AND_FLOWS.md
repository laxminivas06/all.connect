# All.Connect Healthcare Platform — Architecture, Pages, Features & Flows

This document provides the updated reference of every portal, route, page file, UI element, user flow, shared component, backend API module, and database file in the **All.Connect Healthcare** marketplace.

---

## 1. High-Level Platform Architecture & Routing Flow

All.Connect operates as a **multi-hospital, multi-clinic, doctor, and patient healthcare discovery and OPD appointment-booking marketplace** (not an EHR, prescription, or pharmacy system).

- **Patient Portal**: Mobile-app-style interface (`PatientAppLayout`) with a sticky app header, 5-tab bottom navigation bar, centered mobile viewport frame on desktop, and installable PWA support.
- **Hospital Admin, Independent Clinic Admin, Doctor, Super Admin Portals**: Responsive desktop website-style interface (`ProtectedDashboardLayout`) with a persistent `Sidebar`, `Navbar`, and data-dense tables/cards.

```mermaid
flowchart TD
    Root["/ (LandingPageRoute)"] -->|Unauthenticated| Landing["LandingPage.jsx"]
    Root -->|Role = patient| PatDash["/dashboard/patient (PatientAppLayout)"]
    Landing --> Login["/login (LoginPage.jsx)"]
    Landing --> Register["/register (RegisterPage.jsx)"]

    Login -->|patient| PatDash
    Login -->|doctor| DocDash["/dashboard/doctor (DoctorDashboard.jsx)"]
    Login -->|hospital| HospDash["/dashboard/hospital (HospitalDashboard.jsx)"]
    Login -->|clinic| ClinicDash["/dashboard/clinic (ClinicDashboard.jsx)"]
    Login -->|super_admin| AdminDash["/dashboard/admin (SuperAdminRouter.jsx)"]
```

### Core Entry & Public Files
| Route | Component / File | Key Features & UI Elements |
|---|---|---|
| `/` | `frontend/src/pages/LandingPage.jsx` | Hero search bar, healthcare discovery overview, hospital & clinic links, auto-redirect for logged-in patients |
| `/login` | `frontend/src/pages/LoginPage.jsx` | Email & password form, 5-role demo login buttons, redirect preservation (`state.from`) |
| `/register` | `frontend/src/pages/RegisterPage.jsx` | Patient (`AC-PAT-XXXXXX`) & organization registration with `RegistrationDocumentsSection` & `InteractiveLocationPicker` |
| `/verify-patient` | `frontend/src/pages/patient/VerifyPatientPage.jsx` | Public All.Connect Patient ID QR verification; displays **only** Patient Name & All.Connect Patient ID |
| *(App Router)* | `frontend/src/App.jsx` | Central React Router v6 setup separating `PatientAppLayout`, `PublicLayout`, and `ProtectedDashboardLayout` |

---

## 2. Patient Portal (Mobile-App & PWA Experience)

### App Shell & PWA Infrastructure
- **Layout Wrapper**: `frontend/src/components/patient/PatientAppLayout.jsx`
  - Mobile (`<768px`): Full-screen app shell with `pb-20` bottom-nav clearance.
  - Desktop (`>=768px`): Centered `max-w-2xl` smartphone frame with soft borders and elevation shadow.
  - Hosts global `HealthIdCardModal` state.
- **Top Header**: `frontend/src/components/patient/PatientAppHeader.jsx`
  - Home mode: User initials avatar, greeting, location badge, All.Connect Patient ID QR button, and Notification bell with unread badge.
  - Sub-page mode: Back button (`ChevronLeft`), page title, subtitle, and Patient ID button.
- **Bottom Navigation Bar**: `frontend/src/components/patient/PatientBottomNav.jsx`
  - 5 fixed tabs: **Home** (`/dashboard/patient`), **Facilities** (`/hospitals`, `/clinics`), **Bookings** (`/my-appointments`, `/book-opd`), **My Doctors** (`/my-doctors`, `/doctors`, `/specialties`), **Profile** (`/profile`, `/settings`).
- **PWA Assets**: `frontend/public/manifest.webmanifest`, `frontend/public/sw.js` (caches UI shell only; never caches `/api/*` or private data), `frontend/public/pwa-icon.svg`, `frontend/index.html`.

### Patient Pages & Doctor-First Discovery Flow

```mermaid
flowchart LR
    Home["PatientDashboard.jsx"] -->|"Click Specialty (e.g. Cardiology)"| Spec["/specialties/:specialty (SpecialtyDoctorsPage.jsx)"]
    Spec -->|"Hospital-First Cards -> Book Appointment"| Book["/book-opd?doctorId=...&orgId=... (BookOpdPage.jsx)"]
    Spec -->|"View Profile"| DocProf["/doctors/:id (DoctorDetailPage.jsx)"]
    DocProf -->|"Click Book OPD"| Book
    Book -->|"Confirm Slot -> Proceed to Payment"| Pay["/payment (PaymentCheckoutPage.jsx)"]
    Home -->|"Click Package / Offer"| Pkg["/packages/:id (PackageDetailPage.jsx)"]
    Pkg -->|"Book This Package"| BookPkg["/book-package/:id (BookPackagePage.jsx)"]
    BookPkg -->|"Select Centre, Date, Slot & Method"| Pay
    Pay -->|"Success"| PayOk["/payment/success -> /booking-confirmation"]
    Pay -->|"Failure / Cancelled"| PayFail["/payment/failure (Retry / Dashboard)"]
```

| Route(s) | Page File | Features & Elements |
|---|---|---|
| `/dashboard/patient`, `/dashboard/patient/*` | `frontend/src/pages/patient/PatientDashboard.jsx` | Search bar; **Quick Services**; **Recently Added Packages Advertisement Slider**; **Search by Specialization** slider; **Next Appointment** card; **All.Connect Patient ID** QR preview; **Health Packages & Promotions** carousel; **Location-Based Nearby Hospitals & Clinics**; visible **Logout** & Back navigation in `PatientAppHeader.jsx` |
| `/specialties/:specialty` | `frontend/src/pages/SpecialtyDoctorsPage.jsx` | **Hospital-First Discovery**: groups doctors under each hospital/clinic (`affiliations` + primary org), showing hospital name, address, doctor photo/initials, qualifications, experience, hospital-specific fee, availability, days/timings, **View Profile**, and **Book Appointment** (`/book-opd?doctorId=...&orgId=...`) |
| `/doctors/:id` | `frontend/src/pages/DoctorDetailPage.jsx` | Dedicated doctor profile showing photo, name, specialization, qualifications, experience, bio, consultation fee, available dates/timings, and **Book OPD** button |
| `/book-opd` | `frontend/src/pages/BookOpdPage.jsx` | Dedicated OPD booking page (`?doctorId=...&orgId=...&date=...&time=...`): displays selected doctor, hospital-specific **Appointment Facility** info section, date picker, BookMyShow-style slot grid, consultation mode, confirmation card, and **Proceed to Payment** -> `/payment` |
| `/packages/:id` | `frontend/src/pages/PackageDetailPage.jsx` | Dedicated healthcare package details page with banner, price, validity, overview, highlights, offering facility, and **Book This Package** button navigating to `/book-package/:id` |
| `/book-package/:id` | `frontend/src/pages/BookPackagePage.jsx` | Dedicated Health Package booking page (no pop-up): hospital/diagnostic centre selector, appointment date, time slots, price breakdown (package price, additional charges, discounts, final payable), payment method selector (`Online UPI`, `Credit Card`, `Debit Card`, `NetBanking / Other`), and redirect to `/payment` |
| `/payment/success`, `/payment/failure`, `/booking-confirmation` | `PaymentSuccessPage.jsx`, `PaymentFailurePage.jsx`, `BookingConfirmationPage.jsx` | Dedicated payment outcome screens, receipt print/download, retry flow, and final booking confirmation summary |
| `/hospitals`, `/hospitals/:id` | `frontend/src/pages/HospitalsListPage.jsx`, `frontend/src/pages/HospitalDetailPage.jsx` | **Nearby Hospitals** discovery with GPS permission (`Use GPS Location`), manual area selector (`AREA_COORDS`), distance filter (`Within 2 km`, `5 km`, `10 km`, `20 km`, `50 km`), distance-sorted cards, specialities, contact info, and **View Hospital Details** |
| `/clinics`, `/clinics/:id` | `frontend/src/pages/ClinicsListPage.jsx`, `frontend/src/pages/ClinicDetailPage.jsx` | Independent clinic discovery, doctor schedules, leave banners, and slot booking |
| `/my-appointments`, `/appointments` | `frontend/src/pages/patient/MyAppointmentsPage.jsx` | Horizontal scrolling category tabs (`Upcoming`, `Completed`, `Cancelled`, `Pending`), chronological sorting, pagination, View Details, Reschedule, Cancel |
| `/my-doctors` | `frontend/src/pages/patient/MyDoctorsPage.jsx` | Associated & recommended doctors with availability/leave status |
| `/profile`, `/profile/*` | `frontend/src/pages/patient/PatientPortalPage.jsx` | Basic Profile (Full Name, Mobile, optional Email/DOB/Gender/Photo, All.Connect Patient ID) & QR Card modal |
| `/notifications` | `frontend/src/pages/patient/NotificationsPage.jsx` | Booking vs Promotional notification filters, mark read, delete |
| `/settings` | `frontend/src/pages/patient/PatientSettingsPage.jsx` | Password update, Booking/Promotional/Web Push notification preferences, DPDP Privacy/Terms/Notice modal, **Delete My Account** |
| `/offers` | `frontend/src/pages/OffersPage.jsx` | Healthcare packages & promotional campaigns directory |

---

## 3. Doctor Portal (`/dashboard/doctor/*`)

- **Shell**: `ProtectedDashboardLayout` (`requiredRole="doctor"`) with `Sidebar.jsx` and `Navbar.jsx`.
- **Router**: `frontend/src/pages/doctor/DoctorDashboard.jsx` (no earnings/revenue metrics, no prescriptions, no medical records).

| Sub-route | File | Features & Elements |
|---|---|---|
| `/dashboard/doctor` | `frontend/src/pages/doctor/DoctorOverviewTab.jsx` | Operational appointment KPIs (Total, Today's, Waiting, In Consultation, Completed, Patients Treated, Cancelled, Upcoming), Today's timeline, Live Queue controls (Call Bay, Complete) |
| `/dashboard/doctor/appointments` | `frontend/src/pages/doctor/DoctorAppointmentsTab.jsx` | Category tabs (`All`, `Upcoming`, `Pending`, `Completed`, `Cancelled`), accept/reject/reschedule/complete |
| `/dashboard/doctor/patients` | `frontend/src/pages/doctor/DoctorPatientsTab.jsx` | Booking-only Patient Directory & appointment history |
| `/dashboard/doctor/availability` | `frontend/src/pages/doctor/DoctorAvailabilityTab.jsx` | Working days, timings, break times, slot duration, daily limits, consultation modes |
| `/dashboard/doctor/leave` | `frontend/src/pages/doctor/DoctorLeaveTab.jsx` | Apply/cancel leave with automatic booking slot blocking |
| `/dashboard/doctor/notifications` | `frontend/src/pages/doctor/DoctorNotificationsTab.jsx` | Practice & schedule alerts |
| `/dashboard/doctor/profile` | `frontend/src/pages/doctor/DoctorProfileTab.jsx` | Doctor profile, qualifications, specialization, timings |

---

## 4. Hospital Admin (`/dashboard/hospital/*`) & Independent Clinic Admin (`/dashboard/clinic/*`)

- **Entry Wrappers**: `HospitalDashboard.jsx` and `ClinicDashboard.jsx` → shared light-themed `OrganisationDashboard.jsx` (`orgType="hospital"` or `"clinic"`).
- **Ordered 15-Item Navigation**:
  1. `overview` — `OverviewTab.jsx` (KPIs + paginated Doctor-wise Appointment Distribution)
  2. `appointments` — `AppointmentsTab.jsx` (paginated appointment management)
  3. `queue` — `AppointmentsTab.jsx` (Live Queue status cards, token management, Call Next, Check-in, Skip, Reschedule)
  4. `consultations` — `AppointmentsTab.jsx` (operational visit status overview & details; no clinical notes/prescriptions)
  5. `patients` — `PatientsTab.jsx` (Patient Directory with search, reg-date/status/doctor filters, sorting, pagination, mobile cards, and 4-section **Patient Details**: **A. Basic Information**, **B. Appointment Overview**, **C. Appointment History**, **D. Account Information**)
  6. `doctors` — `DoctorsTab.jsx` (Doctor Directory table & profile editor)
  7. `doctor-assignments` — `DoctorsTab.jsx` (Department & availability-aware doctor assignments)
  8. `doctor-availability` — `DoctorsTab.jsx` (Schedule, slots & leave management)
  9. `packages` — `ServicesPackagesTab.jsx` (Health Packages creation/editing, independent of SaaS subscriptions; Services/Procedures removed)
  10. `billing` — `BillingTab.jsx` (Organization Daily Collection & Billing)
  11. `promotions` — `PromotionsTab.jsx` (Promotional campaigns & featured offers)
  12. `subscription` — `SubscriptionTab.jsx` (Current SaaS plan, validity, doctor cap, Monthly Appointment Usage & Remaining Allowance when defined)
  13. `profile` — `ProfileDocumentsTab.jsx` (`mode="profile"` — Name, Logo, Contact, Address, Location)
  14. `documents` — `ProfileDocumentsTab.jsx` (`mode="documents"` — Compliance & verification document uploads only)
  15. `settings` — `SettingsTab.jsx` (Organization preferences & security)

---

## 5. Super Admin Portal (`/dashboard/admin/*`)

- **Router**: `frontend/src/pages/admin/SuperAdminRouter.jsx`
  - `SuperAdminOverview.jsx`, `UnifiedOrgRegisterPage.jsx`, `HospitalsListPage.jsx`, `HospitalDetailPage.jsx`, `HospitalApprovalsPage.jsx`, `HospitalSubscriptionsPage.jsx`, `ClinicsListPage.jsx`, `PatientsListPage.jsx`, `SubscriptionPlansPage.jsx`, `BillingRevenuePage.jsx`, `PromotionsManagerPage.jsx`, `DataManagementPage.jsx`, `AdminSettingsPage.jsx`.
  - All pharmacy management routes, pages, and metrics have been removed.

---

## 6. Backend API & Database Layer

### FastAPI Route Modules (`backend/routes/`)
- `auth.py` (`AC-PAT-XXXXXX` registration, login, DPDP `/compliance`, `DELETE /account`), `patients.py` (basic profile, QR token/verify, booking-only lookup), `hospitals.py` & `clinics.py` (Haversine `lat`/`lng` nearby discovery + dashboards + organization isolation), `doctors.py` (multi-organization schedules, availability, leave), `appointments.py` (thread-safe `_BOOKING_LOCK` concurrency protection, multi-org slot conflict prevention, `_authorize_appointment_access` RBAC, consistent status transitions `Pending` / `Confirmed` / `Checked-in` / `Waiting` / `In Consultation` / `Completed` / `Cancelled`, cancellation slot release, rescheduling & notifications), `offers.py` (non-expired active health packages & promotions), `services.py` (retained internally; Services/Procedures UI removed), `subscriptions.py`, `notifications.py` (booking vs promotional preferences), `admin.py`, `data_management.py`.
- **Decommissioned**: `prescriptions.py`, `pharmacies.py`, `orders.py`.

### JSON Database Store (`backend/database/`)
- **Retained**: `users.json` (5 demo role logins), `patients.json` (6 sample patients), `doctors.json` (12 sample doctors, max 2 per org), `hospitals.json` (5 sample hospitals), `clinics.json` (5 sample clinics), `appointments.json` (14 sample appointments), `offers.json` (6 sample packages, 2 within 48h), `plans.json` (3 plans), `subscriptions.json` (6 org subscriptions), `notifications.json` (10), `audit_logs.json` (10), `services.json`, `enquiries.json`.
  - *Sample-Data Limits (Dev/Testing Only)*: 5 hospitals, 5 clinics, 6 patients, max 2 doctors per organization, max 1–2 admin members per organization. These are sample-data curation caps only; `db.py` and registration endpoints remain unrestricted for production scaling.
- **Removed**: `prescriptions.json`, `medical_records.json`, `pharmacies.json`, `orders.json`, `sample_medicines.json`.

---

## 7. Role-Wise Permissions Matrix

Backend authorization is enforced on every route via `get_current_user_payload`, `check_super_admin`, `_authorize_appointment_access`, and organization/entity scoping.

| Resource / Action | Super Admin | Hospital Admin | Independent Clinic Admin | Doctor | Patient |
|---|---|---|---|---|---|
| **Discovery (Hospitals, Clinics, Doctors, Packages)** | View / Moderate | View | View | View | View / Search / Filter |
| **OPD Appointment Booking** | View All | Create / View (Own Hospital) | Create / View (Own Clinic) | View (Own) | Create / View (Own) |
| **Appointment Status / Queue / Reschedule / Cancel** | Full | Update (Own Hospital) | Update (Own Clinic) | Update Status (Own) | Cancel / Reschedule (Own) |
| **Doctor Assignments & Billing** | Full | Update (Own Hospital) | Update (Own Clinic) | Denied (`403`) | Denied (`403`) |
| **Doctor Availability & Leave** | Full | Update (Own Hospital Doctors) | Update (Own Clinic Doctors) | Update (Own) | View Only |
| **Patient Directory & Details** | View All | View (Own Hospital Bookings) | View (Own Clinic Bookings) | View (Own Bookings) | View / Update (Own Basic Profile) |
| **Health Packages & Promotions** | Moderate / View All | Create / Edit / Deactivate (Own) | Create / Edit / Deactivate (Own) | View | View / Book / Enquire |
| **SaaS Subscriptions & Plans** | Manage Plans / Override | View / Renew / Request Upgrade (Own) | View / Renew / Request Upgrade (Own) | Denied | Denied |
| **Organization Profile & Documents** | View / Verify / Approve | Edit Profile & Upload Docs (Own) | Edit Profile & Upload Docs (Own) | Denied | Denied |
| **Notifications** | View / Mark Read / Delete All | View / Mark Read / Delete (Own/Org) | View / Mark Read / Delete (Own/Org) | View / Mark Read / Delete (Own) | View / Mark Read / Delete (Own) + Preferences |
| **Account Deletion (`DELETE /api/auth/account`)** | Blocked (`400`) | Deactivate User | Deactivate User | Deactivate User + Doctor | Anonymize + Revoke QR + Deactivate |

---

## 8. Account Deletion & Data Retention (`DELETE /api/auth/account`)

Implemented in `backend/routes/auth.py` (`delete_my_account`):
- **Login Access**: `users.json` record is updated with `is_active: False`, `deleted_at` timestamp, `email` anonymized to `deleted_<user_id>@anonymized.local`, and `full_name` set to `"Deleted User"`. Subsequent logins are rejected (`401`/`403`).
- **Patient Accounts**: `patients.json` record is anonymized (`account_status: "deleted"`, `full_name: "Deleted Patient"`, `email`/`mobile`/`phone` cleared) and `qr_token_status` is set to `"REVOKED"`, invalidating QR scans.
- **Doctor Accounts**: `doctors.json` record is deactivated (`is_active: False`, `is_available: False`, `account_status: "deleted"`).
- **Organization Accounts**: The admin user login is deactivated; organization records and historical appointments/billing entries remain intact to preserve referential integrity and operational/audit records (`audit_logs.json` logs `ACCOUNT_DELETED_DPDP`).
- **Super Admin**: Self-deletion is blocked (`400`).

---

## 9. Verified Backend Protections & Test Status

- **Verified via Source Inspection & `FastAPI TestClient`**:
  - `_BOOKING_LOCK` (`threading.Lock`) in `appointments.py` serializes slot booking and rescheduling checks.
  - `_authorize_appointment_access` enforces role and organization/patient/doctor scoping on `status`, `cancel`, `reschedule`, `assign`, and `billing` endpoints.
  - `cancel_appointment_endpoint` sets `"status": "Cancelled"` and releases slots for re-booking.
  - `notifications.py` enforces user/organization ownership on `mark_notification_read` and `delete_notification`.
  - `patients.py` `/verify-card` returns only `patient_name` and `patient_id`.
  - Decommissioned `/api/prescriptions`, `/api/pharmacies`, `/api/orders` return `404`.
- **Frontend Production Build**: Verified (`vite build` succeeded).
- **Live Browser Responsive / PWA Visual Testing**: *Not Verified* in a headless browser session; responsive layouts rely on Tailwind breakpoints and `PatientAppLayout` CSS rules.


---

## 10. Online Payment Gateway (Razorpay), Webhook Verification & SMTP Receipts

All.Connect enforces **online payments only** (UPI, Credit/Debit Cards, NetBanking via Razorpay). Cash and manual cash payment entries are disabled on both frontend and backend.

```mermaid
sequenceDiagram
    participant U as User (Org Reg / Patient)
    participant FE as Checkout (/payment)
    participant API as FastAPI (/api/payments)
    participant RZP as Razorpay API & Webhook
    participant SMTP as SMTP Email Service

    U->>FE: Package (/packages/:id, /register) or OPD Fee (/book-opd, /payments)
    FE->>API: POST /api/payments/create-order (links user, patient, org, package/invoice)
    API->>RZP: POST /v1/orders (Basic Auth)
    RZP-->>API: razorpay_order_id
    API-->>FE: Pending order + order_id
    FE->>RZP: Open Razorpay Checkout
    alt User Cancels Modal
        FE->>API: POST /api/payments/{id}/fail (status=Cancelled)
    else Gateway Fails
        FE->>API: POST /api/payments/{id}/fail (status=Failed)
    else Payment Succeeds
        RZP-->>FE: payment_id + signature
        FE->>API: POST /api/payments/verify (HMAC-SHA256)
        API->>API: Activate package/subscription/appointment
        API->>SMTP: Send email receipt once (receipt_sent=true)
    end
    RZP-->>API: POST /api/payments/webhook (X-Razorpay-Signature + Event-Id dedup)
    Note over API,RZP: Handles late payment.captured, payment.failed, refund.created & refund.processed
```

### Key Payment Modules, Database & Routes
- **Backend Config**: `backend/config.py` & `backend/.env.example` (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`, `SMTP_FROM_NAME`).
- **Database (`backend/database/payments.json`)**: Stores `id`, `razorpay_order_id`, `razorpay_payment_id`, `razorpay_refund_id`, `user_id`, `patient_id`, `organization_id`, `package_id`, `invoice_id`, `purpose`, `reference_id`, `amount`, `status` (`Pending`, `Successful`, `Failed`, `Cancelled`, `Refunded`), `refund_status`, `receipt_sent`, `receipt_attempts`, `receipt_last_error`, and `processed_webhook_events`.
- **Payment API (`backend/routes/payments.py`)**:
  - `POST /api/payments/create-order` (modular: returns `gateway_mode: "live"` when `RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET` are configured, or `gateway_mode: "simulation"` for Razorpay-style test checkout when keys are absent; reuses active `Pending` order on retries; rejects `cash` with `400`; links `user_id`, `patient_id`, `organization_id`, `package_id`, `invoice_id`).
  - `POST /api/payments/simulate` (modular simulation completion endpoint for test mode without collecting/storing card details; supports `outcome: "success" | "failure"`).
  - `POST /api/payments/verify` (HMAC-SHA256 signature verification).
  - `POST /api/payments/webhook` (`X-Razorpay-Signature` verification + `X-Razorpay-Event-Id` deduplication; supports late `payment.captured` transitions from `Cancelled`/`Failed` -> `Successful`, `payment.failed`, `refund.created`, and `refund.processed`).
  - `POST /api/payments/{payment_id}/fail` (separates `Cancelled` vs `Failed` for clean retry).
  - `POST /api/payments/{payment_id}/retry-receipt` (owner or Super Admin; retries SMTP delivery only when `receipt_sent=false`).
  - `GET /api/payments/my` & `GET /api/payments/{payment_id}/receipt` (Patient pending invoices, payment history & receipt download).
  - `GET /api/payments/admin/all`, `PUT /api/payments/admin/{payment_id}/status`, & `POST /api/payments/admin/{payment_id}/refund` (Super Admin only: initiates actual Razorpay Refunds API call with webhook confirmation).
- **Email Service**: `backend/services/email_service.py` (`send_payment_receipt_email`).
- **Frontend Pages & Entry Points**:
  - `frontend/src/pages/PaymentCheckoutPage.jsx` (`/payment`) — Online payment method selector (`Online UPI`, `Credit Card`, `Debit Card`, `NetBanking / Other`), live Razorpay Checkout or modular Razorpay Test Mode simulation (`Simulate Payment Success` / `Simulate Payment Failure`), and redirect to `/payment/success` or `/payment/failure`.
  - `frontend/src/pages/PaymentSuccessPage.jsx` (`/payment/success`), `PaymentFailurePage.jsx` (`/payment/failure`), and `BookingConfirmationPage.jsx` (`/booking-confirmation`) — Dedicated outcome, retry, receipt print, and confirmation pages.
  - `frontend/src/pages/patient/PatientPaymentsPage.jsx` (`/payments`, `/dashboard/patient/payments`) — Patient pending consultation fees/invoices, payment history, retry payment, retry receipt email, and receipt modal.
  - `frontend/src/components/patient/PatientAppHeader.jsx` & `frontend/src/pages/patient/PatientDashboard.jsx` — Accessible Payments icon/card and visible **Logout** button on desktop & mobile.
  - `frontend/src/pages/PackageDetailPage.jsx` (`/packages/:id`) & `BookPackagePage.jsx` (`/book-package/:id`) — **Book This Package** routes to dedicated package slot & price confirmation page, then to `/payment` (`purpose=health_package`).
  - `frontend/src/pages/BookOpdPage.jsx` (`/book-opd`) — Confirmation card includes **Proceed to Payment** routing directly to `/payment` (`purpose=appointment`).
  - `frontend/src/pages/RegisterPage.jsx` — Organization package selection redirects automatically to `/payment` (`subscription_status: "pending_payment"` until verified).
  - `frontend/src/pages/admin/BillingRevenue/BillingRevenuePage.jsx` — Super Admin **Online Gateway** tab to view, update status, and trigger **Refund** via Razorpay.

### Payment Verification Status
- **Verified (Mocked Razorpay Orders/Refunds API & Mocked SMTP Transport via `TestClient`)**: Order creation with entity links, retry order reuse, cash rejection (`400`), `Cancelled` vs `Failed` separation, late `payment.captured` webhook confirmation, duplicate webhook event deduplication (`duplicate_ignored`), SMTP receipt retry without duplicate emails, Razorpay refund initiation + `refund.processed` webhook confirmation, and Super Admin RBAC (`403` for non-admin).
- **Not Verified**: Live Razorpay Test Mode / Live Mode transactions against Razorpay's external servers and live external SMTP inbox delivery (requires real `RAZORPAY_*` and `SMTP_*` credentials in `backend/.env`).
