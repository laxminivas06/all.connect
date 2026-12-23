import re
from datetime import datetime
from typing import Dict, Any, List, Optional, Tuple
from database.db import load_table, save_table, find_all, find_one


def _org_lookup(org_id: str, hospitals_map: Dict[str, Any], clinics_map: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    if not org_id:
        return None
    return hospitals_map.get(org_id) or clinics_map.get(org_id)


def _org_prefix(org_name: str, org_id: str) -> str:
    upper_name = (org_name or "").upper()
    if "APOLLO" in upper_name:
        return "A"
    if "YASHODA" in upper_name:
        return "Y"
    if "KIMS" in upper_name:
        return "K"
    cleaned = re.sub(r"[^A-Z0-9]", "", upper_name)
    if cleaned:
        return cleaned[0]
    cleaned_id = re.sub(r"[^A-Z0-9]", "", (org_id or "H").upper())
    return cleaned_id[0] if cleaned_id else "H"


def get_next_master_id(masters: List[Dict[str, Any]]) -> str:
    max_num = 0
    for m in masters:
        mid = str(m.get("doctor_master_id") or "")
        match = re.match(r"^DOC-M(\d+)$", mid)
        if match:
            max_num = max(max_num, int(match.group(1)))
    return f"DOC-M{max_num + 1:03d}"


def generate_hospital_doctor_id(
    org_id: str,
    org_name: str,
    existing_assocs: List[Dict[str, Any]]
) -> str:
    prefix = _org_prefix(org_name, org_id)
    used_ids = {str(a.get("hospital_doctor_id") or "") for a in existing_assocs}
    max_num = 0
    pattern = re.compile(rf"^DOC-{re.escape(prefix)}(\d+)$")
    for a in existing_assocs:
        hid = str(a.get("hospital_doctor_id") or "")
        match = pattern.match(hid)
        if match:
            max_num = max(max_num, int(match.group(1)))
    candidate_num = max_num + 1
    while f"DOC-{prefix}{candidate_num:03d}" in used_ids:
        candidate_num += 1
    return f"DOC-{prefix}{candidate_num:03d}"


def get_doctor_associations(doctor_master_id: str) -> List[Dict[str, Any]]:
    if not doctor_master_id:
        return []
    assocs = find_all(
        "doctor_hospital_associations",
        lambda a: a.get("doctor_master_id") == doctor_master_id and a.get("is_active", True)
    )
    hospitals = {h["id"]: h for h in load_table("hospitals") if h.get("id")}
    clinics = {c["id"]: c for c in load_table("clinics") if c.get("id")}
    doctors = {d["id"]: d for d in load_table("doctors") if d.get("id")}

    enriched = []
    for a in assocs:
        org_id = a.get("organization_id", "")
        org = _org_lookup(org_id, hospitals, clinics)
        doc_prof = doctors.get(a.get("doctor_profile_id")) or {}
        enriched.append({
            **a,
            "organization_name": org.get("name") if org else a.get("organization_name", "Medical Centre"),
            "organization_type": "hospital" if str(org_id).startswith("hosp") else "clinic",
            "area": org.get("area", "") if org else "",
            "address": org.get("address", "") if org else "",
            "consultation_fee": float(doc_prof.get("consultation_fee") or a.get("consultation_fee") or 500),
            "available_days": doc_prof.get("available_days") or a.get("available_days") or [],
            "working_hours": doc_prof.get("working_hours") or a.get("working_hours") or "09:30 AM - 05:30 PM",
            "is_on_leave": bool(doc_prof.get("is_on_leave", False)),
            "permissions": a.get("permissions") or ["appointments", "queue", "availability", "leave", "profile"]
        })
    return enriched


def resolve_doctor_for_org(
    doctor_identifier: str,
    organization_id: Optional[str] = None
) -> Tuple[Optional[Dict[str, Any]], Optional[Dict[str, Any]]]:
    """
    Resolves a doctor profile and its hospital association using either:
    - doctors.json id (e.g. 'doc-001' or 'doc-001-apollo')
    - hospital_doctor_id (e.g. 'DOC-Y001', 'DOC-A001')
    - doctor_master_id + organization_id
    """
    doctors = load_table("doctors")
    assocs = load_table("doctor_hospital_associations")

    matched_assoc = None
    if organization_id:
        matched_assoc = next(
            (
                a for a in assocs
                if a.get("organization_id") == organization_id and (
                    a.get("doctor_profile_id") == doctor_identifier
                    or a.get("hospital_doctor_id") == doctor_identifier
                    or a.get("doctor_master_id") == doctor_identifier
                )
            ),
            None
        )
    if not matched_assoc:
        matched_assoc = next(
            (
                a for a in assocs
                if a.get("hospital_doctor_id") == doctor_identifier
                or a.get("doctor_profile_id") == doctor_identifier
            ),
            None
        )

    matched_doc = None
    if matched_assoc and matched_assoc.get("doctor_profile_id"):
        matched_doc = next((d for d in doctors if d.get("id") == matched_assoc["doctor_profile_id"]), None)

    if not matched_doc and organization_id:
        matched_doc = next(
            (
                d for d in doctors
                if d.get("organization_id") == organization_id and (
                    d.get("id") == doctor_identifier
                    or d.get("hospital_doctor_id") == doctor_identifier
                    or d.get("doctor_master_id") == doctor_identifier
                )
            ),
            None
        )

    if not matched_doc:
        matched_doc = next(
            (
                d for d in doctors
                if d.get("id") == doctor_identifier
                or d.get("hospital_doctor_id") == doctor_identifier
            ),
            None
        )

    return matched_doc, matched_assoc


def ensure_doctor_identity_migration() -> None:
    """
    Idempotent startup migration:
    - Creates central doctor_masters.json identities (DOC-M001, ...)
    - Creates unique hospital-specific associations in doctor_hospital_associations.json (DOC-Y001, DOC-A001, ...)
    - Links existing doctors.json, users.json, and appointments.json without losing existing records.
    """
    doctors = load_table("doctors")
    users = load_table("users")
    hospitals = load_table("hospitals")
    clinics = load_table("clinics")
    masters = load_table("doctor_masters")
    assocs = load_table("doctor_hospital_associations")
    appointments = load_table("appointments")

    hospitals_map = {h["id"]: h for h in hospitals if h.get("id")}
    clinics_map = {c["id"]: c for c in clinics if c.get("id")}

    masters_changed = False
    assocs_changed = False
    doctors_changed = False
    users_changed = False
    appts_changed = False

    def _find_master(doc: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        mid = doc.get("doctor_master_id")
        if mid:
            m = next((x for x in masters if x.get("doctor_master_id") == mid), None)
            if m:
                return m
        reg = (doc.get("medical_registration_number") or "").strip().lower()
        email = (doc.get("email") or "").strip().lower()
        for x in masters:
            if reg and (x.get("medical_registration_number") or "").strip().lower() == reg:
                return x
            if email and (x.get("email") or "").strip().lower() == email:
                return x
        return None

    # 1. Migrate every existing doctors.json record into doctor_masters + doctor_hospital_associations
    for doc in doctors:
        master = _find_master(doc)
        if not master:
            mid = get_next_master_id(masters)
            master = {
                "doctor_master_id": mid,
                "name": doc.get("name") or doc.get("full_name") or "Doctor",
                "full_name": doc.get("full_name") or doc.get("name") or "Doctor",
                "email": doc.get("email") or "",
                "phone": doc.get("phone") or doc.get("contact_number") or "",
                "qualifications": doc.get("qualifications") or doc.get("qualification") or "MBBS, MD",
                "specialization": doc.get("specialization") or doc.get("department") or "General Medicine",
                "medical_registration_number": doc.get("medical_registration_number") or f"TSMC-{mid}",
                "experience_years": doc.get("experience_years") or 5,
                "profile_photo_url": doc.get("profile_photo_url") or "",
                "bio": doc.get("bio") or doc.get("description") or "",
                "is_active": doc.get("is_active", True),
                "created_at": doc.get("created_at") or datetime.now().isoformat(),
            }
            masters.append(master)
            masters_changed = True

        mid = master["doctor_master_id"]
        if doc.get("doctor_master_id") != mid:
            doc["doctor_master_id"] = mid
            doctors_changed = True

        org_id = doc.get("organization_id") or doc.get("hospital_id") or ""
        if org_id:
            org = _org_lookup(org_id, hospitals_map, clinics_map)
            org_name = org.get("name") if org else (doc.get("organization_name") or "Medical Centre")
            assoc = next(
                (a for a in assocs if a.get("doctor_master_id") == mid and a.get("organization_id") == org_id),
                None
            )
            if not assoc:
                hid = doc.get("hospital_doctor_id") or generate_hospital_doctor_id(org_id, org_name, assocs)
                assoc = {
                    "id": f"assoc-{mid.lower()}-{org_id}",
                    "doctor_master_id": mid,
                    "hospital_doctor_id": hid,
                    "organization_id": org_id,
                    "organization_name": org_name,
                    "doctor_profile_id": doc["id"],
                    "consultation_fee": float(doc.get("consultation_fee") or 500),
                    "available_days": doc.get("available_days") or ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
                    "working_hours": doc.get("working_hours") or "09:30 AM - 05:30 PM",
                    "permissions": ["appointments", "queue", "availability", "leave", "profile"],
                    "is_active": doc.get("is_active", True),
                    "created_at": doc.get("created_at") or datetime.now().isoformat(),
                }
                assocs.append(assoc)
                assocs_changed = True
            if doc.get("hospital_doctor_id") != assoc["hospital_doctor_id"]:
                doc["hospital_doctor_id"] = assoc["hospital_doctor_id"]
                doctors_changed = True

    # 2. Ensure demo multi-hospital association for DOC-M001 (Dr. Rajesh Sharma) if hosp-002 exists
    apollo = hospitals_map.get("hosp-002")
    dr_sharma_master = next((m for m in masters if m.get("doctor_master_id") == "DOC-M001"), None)
    if apollo and dr_sharma_master:
        apollo_assoc = next(
            (a for a in assocs if a.get("doctor_master_id") == "DOC-M001" and a.get("organization_id") == "hosp-002"),
            None
        )
        if not apollo_assoc:
            apollo_profile_id = "doc-001-apollo"
            apollo_hid = generate_hospital_doctor_id("hosp-002", apollo.get("name", "Apollo"), assocs)
            primary_doc = next((d for d in doctors if d.get("id") == "doc-001"), {})
            if not any(d.get("id") == apollo_profile_id for d in doctors):
                doctors.append({
                    **primary_doc,
                    "id": apollo_profile_id,
                    "doctor_master_id": "DOC-M001",
                    "hospital_doctor_id": apollo_hid,
                    "organization_id": "hosp-002",
                    "organization_name": apollo.get("name", "Apollo Spectra Hospital"),
                    "consultation_fee": 950,
                    "available_days": ["Tuesday", "Thursday", "Saturday"],
                    "available_slots": ["10:00 AM", "11:00 AM", "12:00 PM", "05:00 PM", "06:00 PM"],
                    "working_hours": "10:00 AM - 06:30 PM",
                    "consultation_hours": "10:00 AM - 06:30 PM",
                    "is_on_leave": False,
                    "leave_history": [],
                })
                doctors_changed = True
            assocs.append({
                "id": "assoc-doc-m001-hosp-002",
                "doctor_master_id": "DOC-M001",
                "hospital_doctor_id": apollo_hid,
                "organization_id": "hosp-002",
                "organization_name": apollo.get("name", "Apollo Spectra Hospital"),
                "doctor_profile_id": apollo_profile_id,
                "consultation_fee": 950,
                "available_days": ["Tuesday", "Thursday", "Saturday"],
                "working_hours": "10:00 AM - 06:30 PM",
                "permissions": ["appointments", "queue", "availability", "leave", "profile"],
                "is_active": True,
                "created_at": datetime.now().isoformat(),
            })
            assocs_changed = True

    # 3. Link doctor users to their doctor_master_id
    docs_by_id = {d["id"]: d for d in doctors if d.get("id")}
    for u in users:
        if u.get("role") == "doctor":
            doc_rec = docs_by_id.get(u.get("entity_id"))
            mid = u.get("doctor_master_id") or (doc_rec.get("doctor_master_id") if doc_rec else None)
            if mid and u.get("doctor_master_id") != mid:
                u["doctor_master_id"] = mid
                users_changed = True
            if doc_rec and doc_rec.get("hospital_doctor_id") and u.get("hospital_doctor_id") != doc_rec.get("hospital_doctor_id"):
                u["hospital_doctor_id"] = doc_rec.get("hospital_doctor_id")
                users_changed = True

    # 4. Backfill doctor_master_id and hospital_doctor_id on existing appointments
    for a in appointments:
        doc_rec = docs_by_id.get(a.get("doctor_id"))
        if doc_rec:
            if not a.get("doctor_master_id") and doc_rec.get("doctor_master_id"):
                a["doctor_master_id"] = doc_rec["doctor_master_id"]
                appts_changed = True
            if not a.get("hospital_doctor_id") and doc_rec.get("hospital_doctor_id"):
                a["hospital_doctor_id"] = doc_rec["hospital_doctor_id"]
                appts_changed = True

    if masters_changed:
        save_table("doctor_masters", masters)
    if assocs_changed:
        save_table("doctor_hospital_associations", assocs)
    if doctors_changed:
        save_table("doctors", doctors)
    if users_changed:
        save_table("users", users)
    if appts_changed:
        save_table("appointments", appointments)
