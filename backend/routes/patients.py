import secrets
from datetime import datetime, timedelta
from typing import Dict, Any, Optional
from fastapi import APIRouter, HTTPException, Depends, Query, Header
from database.db import find_all, find_one, insert, update
from services.auth_utils import get_current_user_payload, decode_access_token
from routes.admin import log_audit_event

router = APIRouter(prefix="/api/patients", tags=["Patients"])

def get_optional_user_payload(authorization: Optional[str] = Header(None)) -> Optional[Dict[str, Any]]:
    if not authorization or not authorization.startswith("Bearer "):
        return None
    try:
        token = authorization.split(" ")[1]
        return decode_access_token(token)
    except Exception:
        return None

def _next_patient_id() -> str:
    patients = find_all("patients")
    max_seq = len(patients)
    for p in patients:
        pid_str = str(p.get("patient_id") or p.get("id") or "")
        tail = pid_str.split("-")[-1]
        if tail.isdigit():
            max_seq = max(max_seq, int(tail))
    return f"AC-PAT-{max_seq + 1:06d}"

def _sanitize_basic_patient(p: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": p.get("id") or p.get("patient_id"),
        "patient_id": p.get("patient_id") or p.get("id"),
        "user_id": p.get("user_id"),
        "full_name": p.get("full_name") or p.get("name", "Patient"),
        "mobile": p.get("mobile") or p.get("phone", ""),
        "phone": p.get("phone") or p.get("mobile", ""),
        "email": p.get("email", ""),
        "profile_photo_url": p.get("profile_photo_url", ""),
        "dob": p.get("dob", ""),
        "age": p.get("age"),
        "gender": p.get("gender", ""),
        "notification_preferences": p.get("notification_preferences") or {
            "booking_notifications": True,
            "promotional_notifications": False,
            "nearby_offers_push": False
        },
        "created_at": p.get("created_at"),
        "account_status": p.get("account_status", "active")
    }

@router.get("/me")
def get_my_patient_data(current_user: Dict[str, Any] = Depends(get_current_user_payload)):
    if current_user.get("role") != "patient":
        raise HTTPException(status_code=403, detail="Access reserved for patient role")

    user_id = current_user.get("sub")
    entity_id = current_user.get("entity_id")
    email = current_user.get("email")

    patient = find_one("patients", lambda p:
        (entity_id and (p.get("patient_id") == entity_id or p.get("id") == entity_id)) or
        (user_id and p.get("user_id") == user_id) or
        (email and p.get("email") and str(p.get("email")).lower() == str(email).lower())
    )
    if not patient:
        user = find_one("users", lambda u: u.get("id") == user_id)
        if user and user.get("role") == "patient":
            new_pid = user.get("entity_id") or _next_patient_id()
            patient = {
                "id": new_pid,
                "patient_id": new_pid,
                "user_id": user_id,
                "full_name": user.get("full_name") or user.get("username", "Patient"),
                "email": user.get("email", ""),
                "mobile": user.get("phone") or user.get("mobile", ""),
                "phone": user.get("phone") or user.get("mobile", ""),
                "profile_photo_url": "",
                "dob": "",
                "gender": "",
                "notification_preferences": {"booking_notifications": True, "promotional_notifications": False, "nearby_offers_push": False},
                "created_at": datetime.now().isoformat(),
                "account_status": "active"
            }
            insert("patients", patient)
            if not user.get("entity_id"):
                update("users", user_id, {"entity_id": new_pid}, id_field="id")
        else:
            raise HTTPException(status_code=404, detail="Patient profile not found for the authenticated user")

    pid = patient["patient_id"]
    appointments = find_all("appointments", lambda a: a.get("patient_id") == pid)

    hospitals = find_all("hospitals", lambda h: h.get("publishing_status") == "published")
    clinics = find_all("clinics", lambda c: c.get("publishing_status") == "published")
    all_orgs = [
        {"id": h["id"], "name": h["name"], "type": "Hospital", "area": h.get("area", "Hyderabad")}
        for h in hospitals
    ] + [
        {"id": c["id"], "name": c["name"], "type": "Clinic", "area": c.get("area", "Hyderabad")}
        for c in clinics
    ]

    return {
        "patient": _sanitize_basic_patient(patient),
        "metrics": {
            "upcoming_appointments": len([a for a in appointments if a.get("status") in ["Confirmed", "Pending", "Waiting", "Checked In", "In Consultation"]]),
            "completed_appointments": len([a for a in appointments if a.get("status") == "Completed"]),
            "total_appointments": len(appointments)
        },
        "appointments": sorted(appointments, key=lambda x: x.get("created_at", ""), reverse=True),
        "available_organizations": all_orgs
    }

@router.get("/me/doctors")
def get_my_doctors(current_user: Dict[str, Any] = Depends(get_current_user_payload)):
    if current_user.get("role") != "patient":
        raise HTTPException(status_code=403, detail="Access reserved for patient role")

    user_id = current_user.get("sub")
    entity_id = current_user.get("entity_id")
    email = current_user.get("email")

    patient = find_one("patients", lambda p:
        (entity_id and (p.get("patient_id") == entity_id or p.get("id") == entity_id)) or
        (user_id and p.get("user_id") == user_id) or
        (email and p.get("email") and str(p.get("email")).lower() == str(email).lower())
    )
    if not patient:
        return {"doctors": [], "total_associated_doctors": 0, "recommended_doctors": []}

    pid = patient.get("patient_id")
    appointments = find_all("appointments", lambda a: a.get("patient_id") == pid)

    from routes.doctors import normalize_doctor
    all_raw_docs = find_all("doctors")
    doc_map = {d["id"]: d for d in all_raw_docs}

    doc_appts = {}
    for a in appointments:
        d_id = a.get("doctor_id")
        if d_id:
            doc_appts.setdefault(d_id, []).append(a)

    my_doctors = []
    seen_doc_ids = set()
    for d_id, appts in doc_appts.items():
        raw_doc = doc_map.get(d_id)
        if raw_doc:
            doc = normalize_doctor(raw_doc)
            sorted_appts = sorted(appts, key=lambda x: (x.get("appointment_date", ""), x.get("appointment_time", "")), reverse=True)
            last_appt = sorted_appts[0] if sorted_appts else None
            has_upcoming = any(a.get("status") in ["Confirmed", "Pending", "Waiting", "In Consultation"] for a in appts)

            doc["total_consultations"] = len(appts)
            doc["last_consultation_date"] = last_appt.get("appointment_date") if last_appt else None
            doc["last_consultation_time"] = last_appt.get("appointment_time") if last_appt else None
            doc["last_consultation_status"] = last_appt.get("status") if last_appt else None
            doc["has_upcoming_appointment"] = has_upcoming
            doc["is_associated"] = True
            my_doctors.append(doc)
            seen_doc_ids.add(d_id)

    my_doctors.sort(key=lambda d: d.get("last_consultation_date") or "", reverse=True)

    recommended = []
    for raw_d in all_raw_docs:
        if raw_d["id"] not in seen_doc_ids:
            doc = normalize_doctor(raw_d)
            if doc.get("is_active", True):
                recommended.append(doc)

    return {
        "doctors": my_doctors,
        "total_associated_doctors": len(my_doctors),
        "recommended_doctors": recommended[:6]
    }

@router.put("/me")
def update_my_patient_profile(
    payload: Dict[str, Any],
    current_user: Dict[str, Any] = Depends(get_current_user_payload)
):
    if current_user["role"] != "patient":
        raise HTTPException(status_code=403, detail="Only patients can manage personal profile")

    user_id = current_user.get("sub")
    entity_id = current_user.get("entity_id")
    email = current_user.get("email")

    patient = find_one("patients", lambda p:
        (entity_id and (p.get("patient_id") == entity_id or p.get("id") == entity_id)) or
        (user_id and p.get("user_id") == user_id) or
        (email and p.get("email") and str(p.get("email")).lower() == str(email).lower())
    )
    if not patient:
        raise HTTPException(status_code=404, detail="Patient profile not found")

    allowed_fields = [
        "full_name", "phone", "mobile", "email", "dob", "gender",
        "profile_photo_url", "notification_preferences"
    ]
    updates = {}
    for k in allowed_fields:
        if k in payload:
            updates[k] = payload[k]

    if "phone" in updates and "mobile" not in updates:
        updates["mobile"] = updates["phone"]
    if "mobile" in updates and "phone" not in updates:
        updates["phone"] = updates["mobile"]

    if "dob" in updates and updates["dob"]:
        try:
            birth_year = int(str(updates["dob"]).split("-")[0])
            updates["age"] = max(0, 2026 - birth_year)
        except Exception:
            pass

    updated = update("patients", patient["id"], updates, id_field="id")

    user_updates = {}
    if "full_name" in updates:
        user_updates["full_name"] = updates["full_name"]
    if "email" in updates:
        user_updates["email"] = updates["email"]
    if "mobile" in updates:
        user_updates["phone"] = updates["mobile"]
    if "notification_preferences" in updates:
        user_updates["notification_preferences"] = updates["notification_preferences"]
    if user_updates and user_id:
        update("users", user_id, user_updates, id_field="id")

    return {
        "message": "Basic profile updated successfully",
        "patient": _sanitize_basic_patient(updated)
    }

@router.get("/me/qr-token")
def get_my_patient_qr_token(current_user: Dict[str, Any] = Depends(get_current_user_payload)):
    """Retrieves or generates a secure, unique All.Connect Patient ID verification token."""
    if current_user["role"] != "patient":
        raise HTTPException(status_code=403, detail="Only registered patients can retrieve their verification QR token")

    patient = find_one("patients", lambda p: p.get("patient_id") == current_user.get("entity_id") or p.get("user_id") == current_user["sub"])
    if not patient:
        raise HTTPException(status_code=404, detail="Patient profile not found")

    token = patient.get("qr_token")
    if not token or patient.get("qr_token_status") != "ACTIVE":
        token = secrets.token_urlsafe(32)
        created_at = datetime.now().isoformat()
        expires_at = (datetime.now() + timedelta(days=90)).isoformat()
        update("patients", patient["id"], {
            "qr_token": token,
            "qr_token_created_at": created_at,
            "qr_token_expires_at": expires_at,
            "qr_token_status": "ACTIVE"
        }, id_field="id")

    return {
        "patient_id": patient["patient_id"],
        "patient_name": patient["full_name"],
        "qr_token": token,
        "verification_path": f"/verify-patient?token={token}",
        "card_status": "ACTIVE",
        "created_at": patient.get("qr_token_created_at", datetime.now().isoformat()),
        "expires_at": patient.get("qr_token_expires_at")
    }

@router.post("/me/qr-token/refresh")
def refresh_my_patient_qr_token(current_user: Dict[str, Any] = Depends(get_current_user_payload)):
    """Allows patient to rotate/refresh their verification token, invalidating previous QR codes."""
    if current_user["role"] != "patient":
        raise HTTPException(status_code=403, detail="Only registered patients can refresh verification token")

    patient = find_one("patients", lambda p: p.get("patient_id") == current_user.get("entity_id") or p.get("user_id") == current_user["sub"])
    if not patient:
        raise HTTPException(status_code=404, detail="Patient profile not found")

    new_token = secrets.token_urlsafe(32)
    created_at = datetime.now().isoformat()
    expires_at = (datetime.now() + timedelta(days=90)).isoformat()

    update("patients", patient["id"], {
        "qr_token": new_token,
        "qr_token_created_at": created_at,
        "qr_token_expires_at": expires_at,
        "qr_token_status": "ACTIVE"
    }, id_field="id")

    log_audit_event(
        actor=current_user.get("username", "patient"),
        action="PATIENT_QR_TOKEN_ROTATED",
        target=patient["patient_id"],
        category="Patient Identity Security",
        detail=f"Patient {patient['patient_id']} rotated their All.Connect ID verification QR token",
        severity="info",
        ip_address="127.0.0.1"
    )

    return {
        "message": "All.Connect Patient ID QR token rotated successfully",
        "qr_token": new_token,
        "verification_path": f"/verify-patient?token={new_token}",
        "card_status": "ACTIVE",
        "created_at": created_at,
        "expires_at": expires_at
    }

@router.get("/verify-card")
def verify_patient_card(
    token: str = Query(..., description="Secure QR verification token"),
    caller: Optional[Dict[str, Any]] = Depends(get_optional_user_payload)
):
    """
    All.Connect Identity Verification Endpoint.
    Displays ONLY permitted basic identification information (Patient Name & All.Connect Patient ID).
    Never returns prescriptions, diagnoses, or medical records.
    """
    if not token or len(token) < 10:
        raise HTTPException(status_code=400, detail="Invalid verification token format")

    patient = find_one("patients", lambda p: p.get("qr_token") == token and p.get("qr_token_status") == "ACTIVE")
    if not patient:
        raise HTTPException(status_code=404, detail="Invalid, revoked, or expired All.Connect Patient ID verification token.")

    exp = patient.get("qr_token_expires_at")
    if exp and exp < datetime.now().isoformat():
        raise HTTPException(status_code=400, detail="Patient verification QR code has expired. Please ask patient to refresh their card in the portal.")

    if caller and caller.get("role") in ["doctor", "hospital", "clinic", "super_admin"]:
        log_audit_event(
            actor=caller.get("username", "provider"),
            action="PATIENT_ID_QR_VERIFIED",
            target=patient["patient_id"],
            category="Patient Identity Verification",
            detail=f"Provider {caller.get('username')} verified All.Connect Patient ID {patient['patient_id']}",
            severity="info",
            ip_address="127.0.0.1"
        )

    return {
        "status": "VALID",
        "card_status": "ACTIVE",
        "is_safe_public_view": True,
        "patient_id": patient["patient_id"],
        "patient_name": patient["full_name"],
        "verification_timestamp": datetime.now().isoformat(),
        "platform": "All.Connect Healthcare Marketplace",
        "message": "Authentic All.Connect Patient ID successfully verified."
    }

@router.get("/search")
def search_patients(
    query: str = Query("", description="Search by patient name, ID, or phone"),
    current_user: Dict[str, Any] = Depends(get_current_user_payload)
):
    role = current_user.get("role")
    if role not in ["doctor", "hospital", "clinic", "super_admin"]:
        raise HTTPException(status_code=403, detail="Practitioner permissions required to search patient booking registry")

    q = query.strip().lower()
    all_patients = find_all("patients")

    if not q:
        matches = all_patients[:50]
    else:
        matches = [
            p for p in all_patients
            if q in str(p.get("full_name", "")).lower()
            or q in str(p.get("name", "")).lower()
            or q in str(p.get("patient_id", "")).lower()
            or q in str(p.get("id", "")).lower()
            or q in str(p.get("phone", "")).lower()
            or q in str(p.get("mobile", "")).lower()
        ]

    results = []
    for p in matches:
        results.append({
            "id": p.get("id") or p.get("patient_id"),
            "patient_id": p.get("patient_id") or p.get("id"),
            "full_name": p.get("full_name") or p.get("name"),
            "name": p.get("full_name") or p.get("name"),
            "age": p.get("age"),
            "gender": p.get("gender", ""),
            "dob": p.get("dob", ""),
            "phone": p.get("phone") or p.get("mobile", ""),
            "email": p.get("email", "")
        })

    return {"patients": results, "total": len(results)}

@router.get("/{patient_id}")
def get_patient_profile(patient_id: str, current_user: Dict[str, Any] = Depends(get_current_user_payload)):
    patient = find_one("patients", lambda p: p.get("patient_id") == patient_id or p.get("id") == patient_id)
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found with provided ID")

    role = current_user.get("role")
    org_id = current_user.get("organization_id")

    if role == "patient" and (current_user.get("entity_id") != patient["patient_id"] and current_user["sub"] != patient.get("user_id")):
        raise HTTPException(status_code=403, detail="Access denied: Cross-patient data access is strictly forbidden")

    if role == "super_admin" or role == "patient":
        appointments = find_all("appointments", lambda a: a.get("patient_id") == patient["patient_id"])
    elif role in ["hospital", "clinic", "doctor"]:
        # Organization-level isolation: only return appointments belonging to this organization/doctor
        appointments = find_all("appointments", lambda a: a.get("patient_id") == patient["patient_id"] and (not org_id or a.get("organization_id") == org_id))
    else:
        raise HTTPException(status_code=403, detail="Access denied")

    return {
        **_sanitize_basic_patient(patient),
        "appointment_history": sorted(appointments, key=lambda x: x.get("created_at", ""), reverse=True)
    }
