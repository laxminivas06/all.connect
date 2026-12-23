from datetime import datetime, timedelta
import time
from typing import Dict, Any, List
from fastapi import APIRouter, HTTPException, status, Depends, Body
from models.schemas import LoginRequest, PatientRegisterRequest, OrgRegisterRequest
from database.db import find_one, find_all, insert, update
from services.auth_utils import hash_password, verify_password, create_access_token, get_current_user_payload
from services.doctor_identity import get_doctor_associations
from routes.admin import log_audit_event

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

# In-memory brute-force tracker: username_key -> list of timestamp floats
_FAILED_LOGINS: Dict[str, List[float]] = {}
MAX_FAILED_ATTEMPTS = 5
LOCKOUT_WINDOW_SECONDS = 900  # 15 minutes

def check_login_rate_limit(key: str):
    now = time.time()
    failures = _FAILED_LOGINS.get(key, [])
    # Keep only failures within window
    failures = [t for t in failures if now - t < LOCKOUT_WINDOW_SECONDS]
    _FAILED_LOGINS[key] = failures
    if len(failures) >= MAX_FAILED_ATTEMPTS:
        remaining_secs = int(LOCKOUT_WINDOW_SECONDS - (now - failures[0]))
        remaining_mins = max(1, remaining_secs // 60)
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many failed login attempts. Account temporarily locked for {remaining_mins} minutes to protect against brute-force attacks."
        )

def record_failed_login(key: str):
    now = time.time()
    if key not in _FAILED_LOGINS:
        _FAILED_LOGINS[key] = []
    _FAILED_LOGINS[key].append(now)

def clear_failed_logins(key: str):
    if key in _FAILED_LOGINS:
        _FAILED_LOGINS.pop(key, None)

@router.post("/login")
def login(req: LoginRequest):
    user_key = req.username.strip().lower()
    check_login_rate_limit(user_key)

    user = find_one("users", lambda u: u.get("username") == req.username.strip() or u.get("email") == req.username.strip().lower())
    if not user:
        record_failed_login(user_key)
        log_audit_event(
            actor="Anonymous",
            action="LOGIN_FAILED",
            target=user_key,
            category="Authentication",
            detail=f"Failed login attempt for nonexistent user identifier: {user_key}",
            severity="warning"
        )
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password")
    
    if not verify_password(req.password, user.get("hashed_password", "")):
        record_failed_login(user_key)
        log_audit_event(
            actor=user.get("username", "Unknown"),
            action="LOGIN_FAILED",
            target=user.get("id", "Unknown"),
            category="Authentication",
            detail=f"Incorrect password attempt for user {user.get('username')}",
            severity="warning"
        )
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password")
    
    if not user.get("is_active", True):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account has been suspended. Please contact platform admin.")

    # Successful login: reset failed counter
    clear_failed_logins(user_key)

    log_audit_event(
        actor=user.get("username", "User"),
        action="LOGIN_SUCCESS",
        target=user.get("id", ""),
        category="Authentication",
        detail=f"User {user.get('username')} ({user.get('role')}) logged in successfully",
        severity="info"
    )

    doctor_master_id = user.get("doctor_master_id")
    hospital_doctor_id = user.get("hospital_doctor_id")
    hospital_associations: List[Dict[str, Any]] = []
    requires_hospital_selection = False
    selected_org_id = user.get("organization_id")
    selected_entity_id = user.get("entity_id")
    selected_hospital_name = None

    if user["role"] == "doctor":
        if not doctor_master_id and selected_entity_id:
            doc_rec = find_one("doctors", lambda d: d.get("id") == selected_entity_id)
            if doc_rec:
                doctor_master_id = doc_rec.get("doctor_master_id")
        hospital_associations = get_doctor_associations(doctor_master_id)
        if len(hospital_associations) == 1:
            assoc = hospital_associations[0]
            selected_org_id = assoc["organization_id"]
            hospital_doctor_id = assoc["hospital_doctor_id"]
            selected_entity_id = assoc["doctor_profile_id"]
            selected_hospital_name = assoc["organization_name"]
        elif len(hospital_associations) > 1:
            requires_hospital_selection = True
            # Default fallback context until doctor picks a hospital
            default_assoc = next((a for a in hospital_associations if a.get("organization_id") == selected_org_id), hospital_associations[0])
            selected_org_id = default_assoc["organization_id"]
            hospital_doctor_id = default_assoc["hospital_doctor_id"]
            selected_entity_id = default_assoc["doctor_profile_id"]
            selected_hospital_name = default_assoc["organization_name"]

    token_data = {
        "sub": user["id"],
        "username": user["username"],
        "role": user["role"],
        "organization_id": selected_org_id,
        "entity_id": selected_entity_id,
        "doctor_master_id": doctor_master_id,
        "hospital_doctor_id": hospital_doctor_id,
        "full_name": user.get("full_name")
    }
    access_token = create_access_token(token_data)

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "requires_hospital_selection": requires_hospital_selection,
        "doctor_master_id": doctor_master_id,
        "hospital_associations": hospital_associations,
        "user": {
            "id": user["id"],
            "username": user["username"],
            "email": user.get("email"),
            "role": user["role"],
            "full_name": user.get("full_name"),
            "name": user.get("full_name") or user.get("username"),
            "phone": user.get("phone"),
            "organization_id": selected_org_id,
            "hospital_name": selected_hospital_name,
            "entity_id": selected_entity_id,
            "doctor_master_id": doctor_master_id,
            "hospital_doctor_id": hospital_doctor_id,
            "hospital_associations": hospital_associations
        }
    }

@router.post("/select-hospital")
@router.post("/switch-hospital")
def select_or_switch_hospital(
    payload: Dict[str, Any] = Body(...),
    current_user: Dict[str, Any] = Depends(get_current_user_payload)
):
    if current_user.get("role") != "doctor":
        raise HTTPException(status_code=403, detail="Only doctors can select or switch hospitals")

    user = find_one("users", lambda u: u.get("id") == current_user["sub"])
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    doctor_master_id = current_user.get("doctor_master_id") or user.get("doctor_master_id")
    if not doctor_master_id and user.get("entity_id"):
        doc_rec = find_one("doctors", lambda d: d.get("id") == user.get("entity_id"))
        doctor_master_id = doc_rec.get("doctor_master_id") if doc_rec else None

    associations = get_doctor_associations(doctor_master_id)
    if not associations:
        raise HTTPException(status_code=404, detail="No active hospital associations found for this doctor")

    target_org_id = payload.get("organization_id")
    target_hosp_doc_id = payload.get("hospital_doctor_id")
    chosen = next(
        (
            a for a in associations
            if (target_hosp_doc_id and a.get("hospital_doctor_id") == target_hosp_doc_id)
            or (target_org_id and a.get("organization_id") == target_org_id)
        ),
        None
    )
    if not chosen:
        raise HTTPException(status_code=403, detail="Doctor is not associated with the selected hospital")

    token_data = {
        "sub": user["id"],
        "username": user["username"],
        "role": "doctor",
        "organization_id": chosen["organization_id"],
        "entity_id": chosen["doctor_profile_id"],
        "doctor_master_id": doctor_master_id,
        "hospital_doctor_id": chosen["hospital_doctor_id"],
        "full_name": user.get("full_name")
    }
    new_token = create_access_token(token_data)

    log_audit_event(
        actor=user.get("username", "Doctor"),
        action="DOCTOR_HOSPITAL_SWITCHED",
        target=f"{doctor_master_id} -> {chosen['hospital_doctor_id']} ({chosen['organization_name']})",
        category="Authentication",
        detail=f"Switched active hospital context to {chosen['organization_name']} ({chosen['hospital_doctor_id']})",
        severity="info"
    )

    return {
        "access_token": new_token,
        "token_type": "bearer",
        "user": {
            "id": user["id"],
            "username": user["username"],
            "email": user.get("email"),
            "role": "doctor",
            "full_name": user.get("full_name"),
            "name": user.get("full_name") or user.get("username"),
            "phone": user.get("phone"),
            "organization_id": chosen["organization_id"],
            "hospital_name": chosen["organization_name"],
            "entity_id": chosen["doctor_profile_id"],
            "doctor_master_id": doctor_master_id,
            "hospital_doctor_id": chosen["hospital_doctor_id"],
            "hospital_associations": associations
        }
    }

@router.post("/register-patient")
def register_patient(req: PatientRegisterRequest):
    existing_user = find_one("users", lambda u: u.get("username") == req.email or u.get("email") == req.email.lower())
    if existing_user:
        raise HTTPException(status_code=400, detail="An account with this email already exists")

    patients = find_all("patients")
    max_seq = len(patients)
    for p in patients:
        pid_str = str(p.get("patient_id") or p.get("id") or "")
        tail = pid_str.split("-")[-1]
        if tail.isdigit():
            max_seq = max(max_seq, int(tail))
    next_num = max_seq + 1
    patient_id = f"AC-PAT-{next_num:06d}"

    user_id = f"usr-patient-{next_num:02d}"

    user_record = {
        "id": user_id,
        "username": req.email.split("@")[0].lower(),
        "email": req.email.lower(),
        "role": "patient",
        "full_name": req.full_name,
        "phone": req.mobile,
        "hashed_password": hash_password(req.password),
        "organization_id": None,
        "entity_id": patient_id,
        "notification_preferences": {"booking_notifications": True, "promotional_notifications": False, "nearby_offers_push": False},
        "is_active": True,
        "created_at": datetime.now().isoformat()
    }
    insert("users", user_record)

    patient_record = {
        "id": patient_id,
        "patient_id": patient_id,
        "user_id": user_id,
        "full_name": req.full_name,
        "email": req.email.lower() if req.email else "",
        "mobile": req.mobile,
        "phone": req.mobile,
        "dob": req.dob or "",
        "age": 2026 - int(req.dob.split("-")[0]) if req.dob and "-" in req.dob else None,
        "gender": req.gender or "",
        "profile_photo_url": "",
        "notification_preferences": {"booking_notifications": True, "promotional_notifications": False, "nearby_offers_push": False},
        "created_at": datetime.now().isoformat()
    }
    insert("patients", patient_record)

    # Welcome notification
    insert("notifications", {
        "id": f"notif-welcome-{next_num}",
        "user_id": user_id,
        "role": "patient",
        "title": "Welcome to All.Connect Healthcare",
        "message": f"Your All.Connect Patient ID {patient_id} has been generated.",
        "type": "system",
        "link": "/dashboard/patient",
        "is_read": False,
        "created_at": datetime.now().isoformat()
    })

    token_data = {
        "sub": user_id,
        "username": user_record["username"],
        "role": "patient",
        "organization_id": None,
        "entity_id": patient_id,
        "full_name": req.full_name
    }
    access_token = create_access_token(token_data)

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "patient_id": patient_id,
        "user": user_record
    }

@router.post("/register-organization")
def register_organization(req: OrgRegisterRequest):
    table_name = "hospitals" if req.organization_type == "hospital" else "clinics"
    orgs = find_all(table_name)
    next_num = len(orgs) + 1
    prefix = "hosp" if req.organization_type == "hospital" else "clinic"
    org_id = f"{prefix}-{next_num:03d}"

    selected_plan_id = getattr(req, "subscription_plan", None) or "starter"
    plan = find_one("plans", lambda pl: pl.get("id") == selected_plan_id)
    plan_amount = float((plan or {}).get("monthly_price", 2999))
    plan_name = (plan or {}).get("name", "Starter Plan")

    org_record = {
        "id": org_id,
        "name": req.organization_name,
        "organization_type": req.organization_type,
        "tagline": "Healthcare Services",
        "address": req.address,
        "area": req.area,
        "city": "Hyderabad",
        "pincode": req.pincode,
        "coordinates": {"lat": 17.4399, "lng": 78.4983},
        "contact_phone": req.phone,
        "emergency_phone": req.phone,
        "email": req.email.lower(),
        "website": "",
        "rating": 4.5,
        "reviews_count": 0,
        "departments": req.departments,
        "operating_hours": "09:00 AM - 08:00 PM",
        "subscription_plan": selected_plan_id,
        "subscription_status": "pending_payment",
        "verification_status": "under_review",
        "publishing_status": "unpublished",
        "created_at": datetime.now().isoformat()
    }
    insert(table_name, org_record)

    user_id = f"usr-{prefix}-{next_num:02d}"
    user_record = {
        "id": user_id,
        "username": req.email.split("@")[0].lower(),
        "email": req.email.lower(),
        "role": req.organization_type,
        "full_name": f"{req.organization_name} Administrator",
        "hashed_password": hash_password(req.password),
        "organization_id": org_id,
        "entity_id": org_id,
        "is_active": True,
        "created_at": datetime.now().isoformat()
    }
    insert("users", user_record)

    # Super admin notification
    insert("notifications", {
        "id": f"notif-new-org-{org_id}",
        "user_id": "usr-admin-01",
        "role": "super_admin",
        "title": f"New {req.organization_type.capitalize()} Registration Pending Approval",
        "message": f"{req.organization_name} ({req.area}) submitted registration. Verification required.",
        "type": "organization",
        "link": "/dashboard/admin/organizations",
        "is_read": False,
        "created_at": datetime.now().isoformat()
    })

    return {
        "message": "Registration submitted. Please complete online package payment to activate your plan.",
        "organization_id": org_id,
        "user_id": user_id,
        "email": req.email.lower(),
        "plan_id": selected_plan_id,
        "plan_name": plan_name,
        "amount": plan_amount,
        "requires_payment": True,
        "verification_status": "under_review",
        "publishing_status": "unpublished"
    }

@router.get("/me")
def get_me(current_user: Dict[str, Any] = Depends(get_current_user_payload)):
    user = find_one("users", lambda u: u.get("id") == current_user["sub"])
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    extra_details = {}
    if user["role"] == "patient":
        patient = find_one("patients", lambda p: p.get("patient_id") == user.get("entity_id") or p.get("user_id") == user["id"])
        extra_details["patient_profile"] = patient
    elif user["role"] in ["hospital", "clinic"]:
        table = "hospitals" if user["role"] == "hospital" else "clinics"
        org = find_one(table, lambda o: o.get("id") == user.get("organization_id"))
        extra_details["organization_profile"] = org
    elif user["role"] == "doctor":
        active_entity_id = current_user.get("entity_id") or user.get("entity_id")
        active_org_id = current_user.get("organization_id") or user.get("organization_id")
        active_hosp_doc_id = current_user.get("hospital_doctor_id") or user.get("hospital_doctor_id")
        master_id = current_user.get("doctor_master_id") or user.get("doctor_master_id")
        doc = find_one("doctors", lambda d: d.get("id") == active_entity_id)
        if doc and not master_id:
            master_id = doc.get("doctor_master_id")
        if doc and not active_hosp_doc_id:
            active_hosp_doc_id = doc.get("hospital_doctor_id")
        associations = get_doctor_associations(master_id)
        extra_details["doctor_profile"] = doc
        extra_details["hospital_associations"] = associations

        return {
            "user": {
                "id": user["id"],
                "username": user["username"],
                "email": user.get("email"),
                "role": user["role"],
                "full_name": user.get("full_name"),
                "name": user.get("full_name") or user.get("username"),
                "phone": user.get("phone"),
                "organization_id": active_org_id,
                "hospital_name": doc.get("organization_name") if doc else None,
                "entity_id": active_entity_id,
                "doctor_master_id": master_id,
                "hospital_doctor_id": active_hosp_doc_id,
                "hospital_associations": associations
            },
            **extra_details
        }

    return {
        "user": {
            "id": user["id"],
            "username": user["username"],
            "email": user.get("email"),
            "role": user["role"],
            "full_name": user.get("full_name"),
            "name": user.get("full_name") or user.get("username"),
            "phone": user.get("phone"),
            "organization_id": user.get("organization_id"),
            "entity_id": user.get("entity_id")
        },
        **extra_details
    }

@router.get("/demo-accounts")
def get_demo_accounts():
    return [
        {"role": "Super Admin", "role_key": "super_admin", "username": "admin", "password": "Admin@123", "description": "Platform owner, approvals, SaaS subscriptions, publishing controls"},
        {"role": "Patient", "role_key": "patient", "username": "patient", "password": "Patient@123", "description": "All.Connect Patient ID, hospital/clinic discovery, OPD booking, health packages"},
        {"role": "Hospital", "role_key": "hospital", "username": "hospital", "password": "Hospital@123", "description": "Hospital SaaS: OPD queue, doctors, availability, billing, health packages & promotions"},
        {"role": "Independent Clinic", "role_key": "clinic", "username": "clinic", "password": "Clinic@123", "description": "Independent Clinic SaaS: walk-in queue, doctor schedules, clinic packages"},
        {"role": "Doctor", "role_key": "doctor", "username": "doctor", "password": "Doctor@123", "description": "Doctor Console: live queue, appointment management, availability & leave"}
    ]

@router.get("/compliance")
def get_compliance_policies():
    return {
        "framework": "Digital Personal Data Protection (DPDP) Act, 2023 & Rules (India)",
        "last_updated": "2026-12-01",
        "privacy_policy": "All.Connect collects only basic identification and appointment-booking details (Name, Mobile Number, optional Email/DOB/Gender, and booking metadata). We do not store electronic medical records, diagnoses, or prescriptions.",
        "terms_and_conditions": "All.Connect is a healthcare discovery and appointment-booking marketplace. Clinical decisions, consultations, and package fulfillment are provided solely by the respective registered hospital, clinic, or doctor.",
        "data_collection_notice": "Location access is requested only on explicit user action to sort nearby facilities and is never tracked continuously in the background. Promotional notifications require explicit opt-in.",
        "data_retention_policy": "Active account and booking audit logs are retained for regulatory compliance and cancelled/deleted accounts are anonymized upon verified deletion requests.",
        "data_breach_response": "In the event of a personal data breach, All.Connect notifies the Data Protection Board of India and affected users in accordance with DPDP Act timelines, rotates compromised tokens, and logs incident remediation."
    }

@router.delete("/account")
def delete_my_account(current_user: Dict[str, Any] = Depends(get_current_user_payload)):
    user_id = current_user.get("sub")
    role = current_user.get("role")
    if role == "super_admin":
        raise HTTPException(status_code=400, detail="Super Admin account cannot be self-deleted")
    user = find_one("users", lambda u: u.get("id") == user_id)
    if not user:
        raise HTTPException(status_code=404, detail="Account not found")

    update("users", user_id, {
        "is_active": False,
        "deleted_at": datetime.now().isoformat(),
        "email": f"deleted_{user_id}@anonymized.local",
        "full_name": "Deleted User"
    }, id_field="id")

    if role == "patient" and user.get("entity_id"):
        update("patients", user["entity_id"], {
            "account_status": "deleted",
            "full_name": "Deleted Patient",
            "email": "",
            "mobile": "",
            "phone": "",
            "qr_token_status": "REVOKED"
        }, id_field="patient_id")
    elif role == "doctor" and user.get("entity_id"):
        update("doctors", user["entity_id"], {
            "is_active": False,
            "is_available": False,
            "account_status": "deleted"
        }, id_field="id")

    log_audit_event(
        actor=user.get("username", "user"),
        action="ACCOUNT_DELETED_DPDP",
        target=user_id,
        category="Data Privacy & Compliance",
        detail=f"User {user_id} ({role}) exercised account deletion & anonymization under DPDP Act",
        severity="warning"
    )
    return {"message": "Your account and personal identification data have been anonymized and deactivated."}

@router.post("/change-password")
def change_password(
    payload: Dict[str, Any],
    current_user: Dict[str, Any] = Depends(get_current_user_payload)
):
    user_id = current_user.get("sub")
    user = find_one("users", lambda u: u.get("id") == user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    old_pw = payload.get("old_password")
    new_pw = payload.get("new_password")
    if not new_pw or len(new_pw) < 6:
        raise HTTPException(status_code=400, detail="New password must be at least 6 characters")

    if not verify_password(old_pw, user.get("hashed_password", "")):
        raise HTTPException(status_code=400, detail="Incorrect current password")

    update("users", user["id"], {"hashed_password": hash_password(new_pw)}, id_field="id")
    return {"message": "Password updated successfully"}

