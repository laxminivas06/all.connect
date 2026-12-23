from datetime import datetime, timedelta
from typing import Dict, Any, List, Optional
from fastapi import APIRouter, HTTPException, Depends, Query
from database.db import find_all, find_one, insert, update, load_table
from services.auth_utils import get_current_user_payload, hash_password
from services.doctor_identity import (
    get_doctor_associations,
    get_next_master_id,
    generate_hospital_doctor_id,
    resolve_doctor_for_org
)
from routes.admin import log_audit_event

router = APIRouter(prefix="/api/doctors", tags=["Doctors"])

DEPARTMENT_SYNONYMS = {
    "Cardiology": [
        "heart", "chest pain", "palpitations", "cardiac", "bp", "blood pressure",
        "cholesterol", "angina", "ecg", "bypass", "hypertension", "heart attack", "cardiologist"
    ],
    "General Medicine": [
        "fever", "cough", "cold", "weakness", "fatigue", "infection", "headache",
        "flu", "chills", "viral", "malaise", "body ache", "temperature", "physician", "checkup"
    ],
    "General Surgery": [
        "hernia", "appendix", "appendicitis", "gallstones", "piles", "fistula",
        "fissure", "biopsy", "swelling", "cyst", "abscess", "laparoscopy", "surgeon"
    ],
    "Orthopedics": [
        "bone", "joint", "knee", "fracture", "back pain", "arthritis", "sprain",
        "spine", "shoulder", "disc", "ortho", "ligament", "hip", "spondylitis", "orthopedic"
    ],
    "Pediatrics": [
        "child", "infant", "baby", "newborn", "vaccination", "pediatric",
        "growth", "immunization", "kids", "pediatrician"
    ],
    "Dermatology": [
        "skin", "acne", "rash", "itching", "hair fall", "dandruff", "eczema",
        "psoriasis", "dermatologist", "allergy", "pigmentation", "fungal"
    ],
    "Neurology": [
        "brain", "nerve", "migraine", "stroke", "paralysis", "seizure",
        "epilepsy", "numbness", "dizziness", "tremors", "neuropathy", "headache", "neurologist"
    ],
    "Ophthalmology": [
        "eye", "vision", "cataract", "glaucoma", "squint", "blurry",
        "specs", "retina", "cornea", "lasik", "dry eye", "eye checkup", "ophthalmologist"
    ],
    "ENT": [
        "ear", "nose", "throat", "sinusitis", "tonsils", "hearing",
        "tinnitus", "hoarseness", "dizziness", "ear pain", "nasal polyps", "ent specialist"
    ],
    "Gastroenterology": [
        "stomach", "acidity", "digestion", "liver", "jaundice", "endoscopy",
        "gas", "gastritis", "reflux", "ibs", "ulcer", "abdominal pain", "gastroenterologist"
    ],
    "Gynecology": [
        "pregnancy", "periods", "menstrual", "pcod", "pcos", "uterine",
        "delivery", "cramps", "infertility", "fibroid", "obstetrics", "gynecologist", "womens health"
    ],
    "Urology": [
        "kidney", "stone", "urine", "prostate", "urinary tract", "uti",
        "bladder", "hematuria", "dysuria", "urologist"
    ],
    "Pulmonology": [
        "asthma", "breathing", "lungs", "bronchitis", "pneumonia",
        "wheezing", "shortness of breath", "respiratory", "pulmonary", "inhaler", "pulmonologist"
    ],
    "Psychiatry": [
        "anxiety", "depression", "sleep", "stress", "mental health",
        "mood", "insomnia", "panic", "bipolar", "psychiatrist"
    ]
}

# Auto-generate SYMPTOM_SPECIALTY_MAP from DEPARTMENT_SYNONYMS
SYMPTOM_SPECIALTY_MAP = {}
for dept, keywords in DEPARTMENT_SYNONYMS.items():
    for kw in keywords:
        if kw not in SYMPTOM_SPECIALTY_MAP:
            SYMPTOM_SPECIALTY_MAP[kw] = []
        if dept not in SYMPTOM_SPECIALTY_MAP[kw]:
            SYMPTOM_SPECIALTY_MAP[kw].append(dept)

# Additional mappings for common query variations
SYMPTOM_SPECIALTY_MAP["sugar"] = ["Endocrinology", "General Medicine"]
SYMPTOM_SPECIALTY_MAP["diabetes"] = ["Endocrinology", "General Medicine"]
SYMPTOM_SPECIALTY_MAP["thyroid"] = ["Endocrinology", "General Medicine"]
SYMPTOM_SPECIALTY_MAP["full body checkup"] = ["General Medicine", "Pathology", "Preventive Care"]

PROCEDURE_CATALOG = {
    "cataract surgery": {
        "title": "Cataract Extraction & Foldable IOL Implantation",
        "category": "Ophthalmology / Eye Surgery",
        "department": "Ophthalmology",
        "avg_cost": "₹18,000 - ₹45,000",
        "duration": "Daycare (20-30 mins)",
        "description": "Micro-incision phacoemulsification surgery replacing clouded natural lenses with premium hydrophobic intraocular lenses for restored crystal-clear vision.",
        "benefits": ["Painless topical anaesthesia", "No-stitch, no-patch daycare", "Rapid recovery in 24-48 hours"],
        "eligibility_disclaimer": "Surgical suitability, corneal topography, and lens power must be clinically determined by an accredited ophthalmologist.",
        "relevant_departments": ["Ophthalmology"]
    },
    "cataract": {
        "title": "Cataract Extraction & Foldable IOL Implantation",
        "category": "Ophthalmology / Eye Surgery",
        "department": "Ophthalmology",
        "avg_cost": "₹18,000 - ₹45,000",
        "duration": "Daycare (20-30 mins)",
        "description": "Micro-incision phacoemulsification surgery replacing clouded natural lenses with premium hydrophobic intraocular lenses for restored crystal-clear vision.",
        "benefits": ["Painless topical anaesthesia", "No-stitch, no-patch daycare", "Rapid recovery in 24-48 hours"],
        "eligibility_disclaimer": "Surgical suitability, corneal topography, and lens power must be clinically determined by an accredited ophthalmologist.",
        "relevant_departments": ["Ophthalmology"]
    },
    "knee replacement": {
        "title": "Total / Partial Knee Arthroplasty",
        "category": "Orthopedics / Joint Reconstruction",
        "department": "Orthopedics",
        "avg_cost": "₹1,20,000 - ₹2,40,000",
        "duration": "1 - 2 hours (2-3 days inpatient)",
        "description": "State-of-the-art joint reconstruction replacing worn cartilage with biocompatible cobalt-chromium implants for severe arthritis relief and mobility.",
        "benefits": ["Robotic-assisted precision alignment", "Long-lasting 20+ year implants", "Physiotherapy guided recovery"],
        "eligibility_disclaimer": "Clinical imaging (weight-bearing X-rays/MRI) and orthopaedic specialist evaluation required to determine surgical candidacy.",
        "relevant_departments": ["Orthopedics"]
    },
    "hip replacement": {
        "title": "Total Hip Replacement (Arthroplasty)",
        "category": "Orthopedics / Joint Reconstruction",
        "department": "Orthopedics",
        "avg_cost": "₹1,40,000 - ₹2,60,000",
        "duration": "2 hours (3-4 days inpatient)",
        "description": "Advanced hip articulation replacement relieving chronic debilitating joint pain caused by avascular necrosis or severe osteoarthritis.",
        "benefits": ["Ceramic-on-polyethylene bearings", "Minimal tissue disruption", "Comprehensive post-op rehab"],
        "eligibility_disclaimer": "Surgical eligibility and implant type determined upon orthopaedic consultation and bone density evaluation.",
        "relevant_departments": ["Orthopedics"]
    },
    "general surgery": {
        "title": "Elective & Daycare General Surgery",
        "category": "General Surgery",
        "department": "General Surgery",
        "avg_cost": "₹25,000 - ₹85,000",
        "duration": "Daycare to 2 days inpatient",
        "description": "Comprehensive surgical procedures covering hernia repairs, cyst excisions, soft-tissue masses, and wound debridement by certified general surgeons.",
        "benefits": ["Experienced surgical team", "Modern modular OT suites", "Strict sterilization protocols"],
        "eligibility_disclaimer": "Clinical pre-anesthetic checkup and surgical consultation mandatory.",
        "relevant_departments": ["General Surgery"]
    },
    "laparoscopy": {
        "title": "Minimally Invasive Keyhole Laparoscopic Surgery",
        "category": "General & GI Surgery",
        "department": "General Surgery",
        "avg_cost": "₹45,000 - ₹95,000",
        "duration": "1 - 2 hours",
        "description": "High-definition camera-guided keyhole surgery for gallbladder stones, hernia, and diagnostic laparoscopy ensuring minimal post-op pain.",
        "benefits": ["Tiny 5-10mm incisions", "Zero blood loss", "Discharge within 24-48 hours"],
        "eligibility_disclaimer": "Requires clinical examination and ultrasound confirmation by a GI/general surgeon.",
        "relevant_departments": ["General Surgery", "Gastroenterology"]
    },
    "appendectomy": {
        "title": "Laparoscopic Appendectomy (Appendix Removal)",
        "category": "General Surgery / Emergency",
        "department": "General Surgery",
        "avg_cost": "₹35,000 - ₹75,000",
        "duration": "45 - 60 mins",
        "description": "Emergency or elective keyhole appendix excision preventing perforation and acute abdomen complications.",
        "benefits": ["Rapid emergency triage", "Minimally invasive keyhole entry", "Quick resumption of daily routine"],
        "eligibility_disclaimer": "Immediate clinical evaluation and imaging required for acute abdominal pain.",
        "relevant_departments": ["General Surgery"]
    },
    "lasik": {
        "title": "Femto-LASIK / PRK Refractive Vision Correction",
        "category": "Ophthalmology / Refractive",
        "department": "Ophthalmology",
        "avg_cost": "₹35,000 - ₹70,000",
        "duration": "15 - 20 mins (Daycare)",
        "description": "Blade-free femtosecond laser corneal sculpting eliminating myopia, hyperopia, and astigmatism without pain.",
        "benefits": ["Spectacle-free vision", "Blade-free laser precision", "Clear vision within 4-6 hours"],
        "eligibility_disclaimer": "Mandatory corneal pachymetry, topography, and dilated eye examination to verify eligibility.",
        "relevant_departments": ["Ophthalmology"]
    },
    "angioplasty": {
        "title": "Coronary Angioplasty & Stent Placement (PTCA)",
        "category": "Cardiology / Interventional",
        "department": "Cardiology",
        "avg_cost": "₹1,20,000 - ₹2,50,000",
        "duration": "1 - 2 hours (Cath Lab)",
        "description": "Emergency and elective catheterization restoring blood flow in occluded coronary vessels with bioabsorbable drug-eluting stents.",
        "benefits": ["24x7 Cath Lab availability", "Radial artery approach (wrist puncture)", "Immediate ischemia relief"],
        "eligibility_disclaimer": "Requires diagnostic coronary angiogram and interventional cardiologist evaluation.",
        "relevant_departments": ["Cardiology"]
    }
}

@router.get("/discovery-search")
def discovery_search(
    query: Optional[str] = Query(None),
    q: Optional[str] = Query(None),
    facility_type: Optional[str] = Query(None)
):
    search_term = query or q or ""
    if len(search_term.strip()) < 2:
        return {
            "query": search_term,
            "disclaimer": "All Connect provides discovery and appointment scheduling services only. Search results, symptom correlations, and procedure listings are informational and do not constitute formal medical diagnosis or advice.",
            "matched_specializations": [],
            "matched_departments": [],
            "is_procedure": False,
            "procedure_info": None,
            "doctors": [],
            "hospitals": [],
            "clinics": [],
            "services": [],
            "packages": []
        }
    
    q_str = search_term.lower().strip()
    q = q_str
    matched_specs = set()
    matched_departments = set()
    query_type = "general"
    procedure_info = None

    # 1. Check if query matches a surgical procedure
    for proc_key, proc_data in PROCEDURE_CATALOG.items():
        if proc_key in q_str or q_str in proc_key:
            query_type = "procedure"
            procedure_info = {**proc_data, "query_term": proc_key}
            matched_departments.add(proc_data["department"])
            matched_specs.add(proc_data["department"])
            for rd in proc_data.get("relevant_departments", []):
                matched_departments.add(rd)
                matched_specs.add(rd)
            break

    # 2. Check if query matches a known symptom or concern
    if not procedure_info:
        for symptom, specs in SYMPTOM_SPECIALTY_MAP.items():
            if symptom in q_str or q_str in symptom:
                query_type = "symptom"
                matched_specs.update(specs)
                matched_departments.update(specs)

    # 3. Check direct matches against doctor names, specializations, departments
    all_docs = find_all("doctors")
    for d in all_docs:
        doc_name = d.get("name", "").lower()
        spec = d.get("specialization", "")
        dept = d.get("department", "")
        if q in doc_name:
            query_type = "doctor"
            matched_specs.add(spec)
            matched_departments.add(dept)
        elif q in spec.lower() or q in dept.lower():
            if query_type == "general":
                query_type = "specialty"
            matched_specs.add(spec)
            matched_departments.add(dept)

    # 4. Check if matches hospital or clinic name
    all_hospitals = find_all("hospitals", lambda h: h.get("publishing_status") == "published")
    all_clinics = find_all("clinics", lambda c: c.get("publishing_status") == "published")
    
    for h in all_hospitals:
        if q in h.get("name", "").lower() or q in h.get("area", "").lower():
            if query_type == "general":
                query_type = "hospital"
            for d in h.get("departments", []):
                matched_departments.add(d)
                matched_specs.add(d)

    for c in all_clinics:
        if q in c.get("name", "").lower() or q in c.get("area", "").lower():
            if query_type == "general":
                query_type = "clinic"
            for d in c.get("departments", []):
                matched_departments.add(d)
                matched_specs.add(d)

    # Default fallback
    if not matched_specs and not matched_departments:
        matched_specs.add("General Medicine")
        matched_departments.add("General Medicine")

    # 5. Retrieve published packages from offers.json
    all_offers = find_all("offers", lambda o: o.get("workflow_status") == "published")
    matched_packages = []
    for off in all_offers:
        title = off.get("title", "").lower()
        desc = off.get("description", "").lower()
        depts = [dep.lower() for dep in off.get("applicable_departments", [])]
        if q in title or q in desc or any(s.lower() in title or s.lower() in desc for s in matched_specs) or any(d.lower() in depts for d in matched_departments):
            matched_packages.append(off)
            if query_type == "general" and (q in title or "package" in q or "checkup" in q):
                query_type = "package"

    # 6. Retrieve clinical services from services.json
    all_services = find_all("services", lambda s: s.get("is_active", True))
    matched_services = []
    for srv in all_services:
        s_name = srv.get("name", "").lower()
        s_dept = srv.get("department", "").lower()
        s_cat = srv.get("category", "").lower()
        if q in s_name or q in s_cat or any(s.lower() in s_dept or s.lower() in s_name for s in matched_specs):
            matched_services.append(srv)
            if query_type == "general" and q in s_name:
                query_type = "service"

    # 7. Pull active, available doctors matching specs/departments
    hospitals_map = {h["id"]: h for h in all_hospitals}
    clinics_map = {c["id"]: c for c in all_clinics}

    matched_doctors = []
    for d in all_docs:
        if not d.get("is_active", True):
            continue
        if d.get("is_on_leave", False) or not d.get("is_available", True):
            continue

        doc_spec = d.get("specialization", "")
        doc_dept = d.get("department", "")
        doc_keywords = [k.lower() for k in d.get("medical_keywords", []) if isinstance(k, str)]
        doc_conditions = [c.lower() for c in d.get("conditions_treated", []) if isinstance(c, str)]

        score = 0
        is_exact_keyword = any(q == k for k in doc_keywords)
        is_partial_keyword = any(q in k or k in q for k in doc_keywords)
        is_exact_condition = any(q == c for c in doc_conditions)
        is_partial_condition = any(q in c or c in q for c in doc_conditions)
        is_name_match = q in d.get("name", "").lower()
        is_spec_match = doc_spec in matched_specs or any(s.lower() in doc_spec.lower() for s in matched_specs)
        is_dept_match = doc_dept in matched_departments or any(s.lower() in doc_dept.lower() for s in matched_departments)

        if is_exact_keyword:
            score += 40
        elif is_partial_keyword:
            score += 25
        
        if is_exact_condition:
            score += 35
        elif is_partial_condition:
            score += 20

        if is_name_match:
            score += 30
        if is_spec_match:
            score += 15
        if is_dept_match:
            score += 10

        if score > 0 or is_name_match or is_spec_match or is_dept_match:
            org_id = d.get("organization_id")
            org = hospitals_map.get(org_id) or clinics_map.get(org_id)
            if org:
                # Calculate bookable slots
                avail_hours = d.get("consultation_hours") or d.get("working_hours") or "09:00 AM - 01:00 PM"
                matched_doctors.append({
                    **d,
                    "match_score": score,
                    "available_today": True,
                    "sample_slots": ["10:00 AM", "10:30 AM", "11:15 AM", "04:30 PM", "05:15 PM"],
                    "organization_details": {
                        "id": org.get("id"),
                        "name": org.get("name"),
                        "area": org.get("area"),
                        "city": org.get("city", "Hyderabad"),
                        "type": org.get("organization_type", "hospital" if str(org_id).startswith("hosp") else "clinic"),
                        "rating": org.get("rating", 4.8),
                        "reviews_count": org.get("reviews_count", 150),
                        "address": org.get("address", "")
                    }
                })

    # Sort doctors by match score first (exact match priority), then rating & experience
    matched_doctors.sort(key=lambda x: (x.get("match_score", 0), x.get("rating", 0), x.get("experience_years", 0)), reverse=True)

    # 8. Filter relevant participating hospitals & clinics
    relevant_org_ids = set(d.get("organization_id") for d in matched_doctors if d.get("organization_id"))
    matched_hospitals = [
        h for h in all_hospitals
        if h["id"] in relevant_org_ids
        or any(s.lower() in [dep.lower() for dep in h.get("departments", [])] for s in matched_departments)
        or q in h.get("name", "").lower()
        or q in h.get("area", "").lower()
    ]
    matched_clinics = [
        c for c in all_clinics
        if c["id"] in relevant_org_ids
        or any(s.lower() in [dep.lower() for dep in c.get("departments", [])] for s in matched_departments)
        or q in c.get("name", "").lower()
        or q in c.get("area", "").lower()
    ]

    # Enrich hospitals with relevant_doctors, consultation_fee, sample_slots, relevant_packages
    enriched_hospitals = []
    for h in matched_hospitals:
        h_docs = [d for d in matched_doctors if d.get("organization_id") == h["id"]]
        if not h_docs:
            h_docs = [
                d for d in all_docs
                if d.get("organization_id") == h["id"] and d.get("is_active", True)
                and (not matched_departments or any(dept.lower() in (d.get("department") or "").lower() for dept in matched_departments))
            ]
        h_packages = [p for p in matched_packages if p.get("organization_id") == h["id"]]
        fees = [d.get("consultation_fee") for d in h_docs if d.get("consultation_fee")]
        min_fee = min(fees) if fees else 600

        enriched_hospitals.append({
            **h,
            "relevant_doctors": h_docs[:4],
            "relevant_doctors_count": len(h_docs),
            "consultation_fee": min_fee,
            "sample_slots": ["10:00 AM", "11:30 AM", "02:30 PM", "04:30 PM"],
            "relevant_packages": h_packages[:2]
        })

    # Enrich clinics with available_doctors, specialisations, consultation_fee, sample_slots, relevant_packages
    enriched_clinics = []
    for c in matched_clinics:
        c_docs = [d for d in matched_doctors if d.get("organization_id") == c["id"]]
        if not c_docs:
            c_docs = [
                d for d in all_docs
                if d.get("organization_id") == c["id"] and d.get("is_active", True)
            ]
        c_packages = [p for p in matched_packages if p.get("organization_id") == c["id"]]
        fees = [d.get("consultation_fee") for d in c_docs if d.get("consultation_fee")]
        min_fee = min(fees) if fees else 450
        specs = list(set(d.get("specialization") for d in c_docs if d.get("specialization"))) or c.get("departments", [])

        enriched_clinics.append({
            **c,
            "available_doctors": c_docs[:4],
            "available_doctors_count": len(c_docs),
            "specialisations": specs,
            "consultation_fee": min_fee,
            "sample_slots": ["09:30 AM", "11:00 AM", "05:00 PM", "06:30 PM"],
            "relevant_packages": c_packages[:2]
        })

    # Enforce facility_type filter on backend if specified
    if facility_type:
        ftype = facility_type.lower().strip()
        if ftype in ["hospital", "hospitals"]:
            enriched_clinics = []
        elif ftype in ["clinic", "clinics"]:
            enriched_hospitals = []

    return {
        "query": query,
        "query_type": query_type,
        "facility_type": facility_type,
        "matched_specializations": list(matched_specs),
        "matched_departments": list(matched_departments),
        "is_procedure": procedure_info is not None,
        "procedure_info": procedure_info,
        "disclaimer": "Healthcare discovery suggestions, not a medical diagnosis. Actual clinical diagnosis, surgical candidacy, and treatment suitability must be determined by a qualified medical professional.",
        "doctors": matched_doctors,
        "hospitals": enriched_hospitals,
        "clinics": enriched_clinics,
        "services": matched_services,
        "packages": matched_packages,
        "total_matches": len(matched_doctors) + len(matched_hospitals) + len(matched_clinics) + len(matched_packages)
    }

@router.post("/procedures/enquire")
def enquire_procedure(payload: Dict[str, Any]):
    patient_name = payload.get("patient_name")
    patient_phone = payload.get("patient_phone")
    procedure_name = payload.get("procedure_name", "Clinical Procedure")

    if not patient_name or not patient_phone:
        raise HTTPException(status_code=400, detail="Patient name and phone number are required.")

    all_enquiries = find_all("enquiries")
    enquiry_id = f"ENQ-2026-{len(all_enquiries) + 1:06d}"
    org_id = payload.get("organization_id", "hosp-001")
    target_org = find_one("hospitals", lambda h: h.get("id") == org_id) or find_one("clinics", lambda c: c.get("id") == org_id)
    org_name = target_org.get("name") if target_org else "Yashoda Hospitals"

    enquiry_record = {
        "id": enquiry_id,
        "enquiry_id": enquiry_id,
        "patient_name": patient_name,
        "patient_phone": patient_phone,
        "patient_email": payload.get("patient_email", ""),
        "procedure_name": procedure_name,
        "organization_id": org_id,
        "organization_name": org_name,
        "doctor_id": payload.get("doctor_id", ""),
        "preferred_date": payload.get("preferred_date", datetime.now().strftime("%Y-%m-%d")),
        "notes": payload.get("notes", "Procedure consultation enquiry"),
        "status": "pending_coordinator_call",
        "created_at": datetime.now().isoformat()
    }

    insert("enquiries", enquiry_record)

    # Insert notification for provider
    insert("notifications", {
        "id": f"notif-enq-{datetime.now().timestamp()}",
        "user_id": payload.get("organization_id", "hosp-001"),
        "role": "hospital",
        "title": f"New Surgical Enquiry: {procedure_name}",
        "message": f"Patient {patient_name} ({patient_phone}) requested consultation for {procedure_name}.",
        "type": "procedure_enquiry",
        "link": "/dashboard/hospital/appointments",
        "is_read": False,
        "created_at": datetime.now().isoformat()
    })

    return {
        "message": f"Procedure enquiry {enquiry_id} submitted successfully. A healthcare coordinator will call you to schedule clinical evaluation.",
        "enquiry": enquiry_record
    }

def is_doctor_on_leave(doc: Dict[str, Any], target_date: Optional[str] = None):
    """
    Checks if doctor is on leave on target_date (defaulting to today).
    Returns (is_on_leave, leave_start, leave_end, leave_reason).
    Automatically restores availability if target_date is outside the leave period.
    """
    if not doc:
        return False, None, None, None

    today_str = datetime.now().strftime("%Y-%m-%d")
    date_to_check = target_date or today_str

    leave_start = doc.get("leave_start") or doc.get("leave_start_date")
    leave_end = doc.get("leave_end") or doc.get("leave_end_date")
    leave_reason = doc.get("leave_reason") or "Doctor on scheduled leave"

    # 1. Check leave history for approved leaves
    for l in doc.get("leave_history", []):
        if str(l.get("status", "Approved")).lower() in ["approved", "confirmed"]:
            s = l.get("start_date") or l.get("leave_start")
            e = l.get("end_date") or l.get("leave_end")
            if s and e and s <= date_to_check <= e:
                return True, s, e, l.get("reason", leave_reason)

    # 2. Check direct leave_start and leave_end
    if leave_start and leave_end:
        if leave_start <= date_to_check <= leave_end:
            return True, leave_start, leave_end, leave_reason
        else:
            return False, leave_start, leave_end, leave_reason

    # 3. Direct boolean flag is_on_leave without dates
    if doc.get("is_on_leave"):
        return True, leave_start or today_str, leave_end, leave_reason

    return False, None, None, None

def normalize_doctor(d: Dict[str, Any]) -> Dict[str, Any]:
    if not d:
        return d
    item = dict(d)
    name = item.get("name") or item.get("full_name") or "Doctor"
    item["name"] = name
    item["full_name"] = item.get("full_name") or name
    org_id = item.get("organization_id") or item.get("hospital_id") or ""
    item["organization_id"] = org_id
    if "hospital_id" in item and not item.get("organization_id"):
        item["organization_id"] = item["hospital_id"]
    spec = item.get("specialization") or item.get("specialty") or item.get("department") or "General Medicine"
    item["specialization"] = spec
    item["specialty"] = spec
    item["department"] = item.get("department") or spec
    item["qualifications"] = item.get("qualifications") or item.get("qualification") or "MBBS, MD"
    item["qualification"] = item["qualifications"]
    item["organization_name"] = item.get("organization_name") or item.get("hospital_name") or "Healthcare Facility"
    item["hospital_name"] = item["organization_name"]
    item["available_slots"] = item.get("available_slots") or item.get("time_slots") or ["09:30 AM", "10:30 AM", "11:30 AM", "02:30 PM", "04:30 PM"]
    item["time_slots"] = item["available_slots"]
    item["is_active"] = item.get("is_active", True) if item.get("account_status") != "inactive" else False

    on_leave_today, s_date, e_date, reason = is_doctor_on_leave(item)
    item["is_on_leave"] = on_leave_today
    item["is_available"] = (not on_leave_today) and item.get("is_active", True)
    item["leave_start"] = s_date
    item["leave_end"] = e_date
    item["leave_reason"] = reason
    item["leave_message"] = "Currently Unavailable – On Leave" if on_leave_today else None
    return item

@router.get("")
def list_doctors(
    specialization: Optional[str] = None,
    organization_id: Optional[str] = None,
    area: Optional[str] = None,
    search: Optional[str] = None
):
    raw_doctors = find_all("doctors", lambda d: d.get("is_active", True) or d.get("account_status") == "active")
    results = []
    for raw in raw_doctors:
        d = normalize_doctor(raw)
        if specialization and specialization.lower() != "all" and d.get("specialization", "").lower() != specialization.lower():
            continue
        if organization_id:
            doc_org = d.get("organization_id") or d.get("hospital_id")
            if doc_org != organization_id:
                continue
        if search:
            q = search.lower()
            name_match = q in d.get("name", "").lower()
            spec_match = q in d.get("specialization", "").lower()
            org_match = q in d.get("organization_name", "").lower()
            if not (name_match or spec_match or org_match):
                continue
        results.append(d)
    return results

@router.get("/available-at")
def get_available_doctors_at(
    date: str = Query(..., description="Appointment date YYYY-MM-DD"),
    time: str = Query(..., description="Appointment slot e.g. 10:00 AM"),
    specialty: Optional[str] = None
):
    try:
        date_obj = datetime.strptime(date, "%Y-%m-%d")
        day_name = date_obj.strftime("%A")
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD.")

    hospitals_map = {h["id"]: h for h in load_table("hospitals") if h.get("id")}
    clinics_map = {c["id"]: c for c in load_table("clinics") if c.get("id")}
    active_appts = find_all(
        "appointments",
        lambda a: a.get("appointment_date") == date and str(a.get("status", "")).lower() not in ["cancelled", "refunded"]
    )

    spec_q = (specialty or "").strip().lower()
    raw_doctors = find_all("doctors", lambda d: d.get("is_active", True) or d.get("account_status") == "active")
    available_results = []

    for raw in raw_doctors:
        d = normalize_doctor(raw)
        if spec_q and spec_q != "all":
            doc_spec = (d.get("specialization") or "").lower()
            doc_dept = (d.get("department") or "").lower()
            if spec_q not in doc_spec and doc_spec not in spec_q and spec_q not in doc_dept and doc_dept not in spec_q:
                continue

        on_leave, _, _, _ = is_doctor_on_leave(d, date)
        if on_leave:
            continue

        avail_days = d.get("available_days") or ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
        if day_name not in avail_days:
            continue

        doc_slots = d.get("available_slots") or ["09:30 AM", "10:00 AM", "10:30 AM", "11:00 AM", "11:30 AM", "02:30 PM", "04:00 PM", "04:30 PM", "05:00 PM", "05:30 PM"]
        if time not in doc_slots:
            continue

        org_id = d.get("organization_id") or ""
        doc_day_appts = [
            a for a in active_appts
            if a.get("doctor_id") == d["id"] and (not org_id or a.get("organization_id") == org_id)
        ]
        max_cap = int(d.get("slot_limits") or d.get("max_daily_patients") or 20)
        if len(doc_day_appts) >= max_cap:
            continue
        if any(a.get("appointment_time") == time for a in doc_day_appts):
            continue

        org = hospitals_map.get(org_id) or clinics_map.get(org_id) or {}
        d["organization_name"] = org.get("name") or d.get("organization_name") or "Healthcare Facility"
        d["organization_address"] = org.get("address") or ""
        d["organization_area"] = org.get("area") or ""
        available_results.append(d)

    return available_results


@router.get("/{doctor_id}")
def get_doctor_profile(doctor_id: str, organization_id: Optional[str] = None):
    raw_doc, _ = resolve_doctor_for_org(doctor_id, organization_id)
    if not raw_doc:
        raw_doc = find_one("doctors", lambda d: d.get("id") == doctor_id)
    if not raw_doc:
        raise HTTPException(status_code=404, detail="Doctor not found")
    doc = normalize_doctor(raw_doc)
    affiliations = get_doctor_associations(doc.get("doctor_master_id"))

    org_id = organization_id or doc.get("organization_id")
    org = None
    if org_id:
        if org_id.startswith("hosp"):
            org = find_one("hospitals", lambda h: h.get("id") == org_id)
        else:
            org = find_one("clinics", lambda c: c.get("id") == org_id)

    # Associated clinical services
    services = find_all("services", lambda s: s.get("associated_doctor_id") == doc["id"] or (s.get("organization_id") == org_id and s.get("department") == doc.get("department")))

    # Existing bookings to calculate actual available slots (strictly isolated to this doctor + org)
    appts = find_all(
        "appointments",
        lambda a: a.get("doctor_id") == doc["id"]
        and (not org_id or a.get("organization_id") == org_id)
        and a.get("status") not in ["Cancelled", "Refunded"]
    )
    booked_slots = set((a.get("appointment_date"), a.get("appointment_time")) for a in appts)

    # Generate next 7 days slot calendar
    slot_calendar = []
    today = datetime.now()
    base_times = ["09:30 AM", "10:00 AM", "10:30 AM", "11:00 AM", "11:30 AM", "12:00 PM", "04:00 PM", "04:30 PM", "05:00 PM", "05:30 PM"]

    for i in range(1, 8):
        day_date = today + timedelta(days=i)
        day_str = day_date.strftime("%Y-%m-%d")
        day_name = day_date.strftime("%A")

        avail_days = doc.get("available_days", ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"])
        if day_name in avail_days and not doc.get("is_on_leave", False):
            day_slots = []
            for t in base_times:
                is_booked = (day_str, t) in booked_slots
                day_slots.append({
                    "time": t,
                    "available": not is_booked
                })
            slot_calendar.append({
                "date": day_str,
                "day_name": day_name,
                "display": day_date.strftime("%d %b (%a)"),
                "slots": day_slots,
                "available_slots": [s["time"] for s in day_slots if s["available"]]
            })

    return {
        "doctor": doc,
        "organization": org,
        "affiliations": affiliations,
        "services": services,
        "slot_calendar": slot_calendar
    }

@router.get("/{doctor_id}/schedule")
def get_doctor_schedule_info(doctor_id: str):
    raw_doc = find_one("doctors", lambda d: d.get("id") == doctor_id)
    if not raw_doc:
        raise HTTPException(status_code=404, detail="Doctor not found")
    doc = normalize_doctor(raw_doc)
    
    org_id = doc.get("organization_id")
    org = None
    if org_id:
        tbl = "hospitals" if org_id.startswith("hosp") else "clinics"
        org = find_one(tbl, lambda o: o.get("id") == org_id)

    raw_type = doc.get("consultation_type", "Both")
    if isinstance(raw_type, list):
        modes = raw_type
    elif "both" in str(raw_type).lower():
        modes = ["In-Person Consultation", "Video Consultation"]
    elif "video" in str(raw_type).lower() or "tele" in str(raw_type).lower():
        modes = ["Video Consultation"]
    else:
        modes = ["In-Person Consultation"]

    return {
        "doctor_id": doc["id"],
        "name": doc.get("name") or doc.get("full_name"),
        "specialization": doc.get("specialization"),
        "qualifications": doc.get("qualifications"),
        "experience_years": doc.get("experience_years"),
        "organization_id": org_id,
        "organization_name": org.get("name") if org else doc.get("organization_name"),
        "available_days": doc.get("available_days", ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]),
        "consultation_modes": modes,
        "consultation_hours": doc.get("consultation_hours", "09:00 AM - 01:00 PM"),
        "break_time": {"start": "11:00 AM", "end": "11:30 AM"},
        "slot_duration_minutes": int(doc.get("slot_duration_minutes") or 15),
        "max_daily_capacity": int(doc.get("slot_limits") or doc.get("max_daily_patients") or 20),
        "in_person_fee": float(doc.get("consultation_fee") or 500),
        "video_fee": float(doc.get("video_consultation_fee") or round(float(doc.get("consultation_fee") or 500) * 0.9, 2)),
        "is_on_leave": doc.get("is_on_leave", False),
        "is_active": doc.get("is_active", True)
    }

@router.get("/{doctor_id}/daily-slots")
def get_doctor_daily_slots(
    doctor_id: str,
    date: str = Query(..., description="Date in YYYY-MM-DD format"),
    mode: Optional[str] = Query("In-Person", description="Consultation mode")
):
    raw_doc = find_one("doctors", lambda d: d.get("id") == doctor_id)
    if not raw_doc:
        raise HTTPException(status_code=404, detail="Doctor not found")
    doc = normalize_doctor(raw_doc)

    try:
        req_date = datetime.strptime(date, "%Y-%m-%d")
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD.")

    today_str = datetime.now().strftime("%Y-%m-%d")
    is_past = date < today_str
    day_name = req_date.strftime("%A")
    avail_days = doc.get("available_days", ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"])
    on_leave, s_date, e_date, reason = is_doctor_on_leave(doc, date)
    is_working_day = (day_name in avail_days) and not on_leave

    max_capacity = int(doc.get("slot_limits") or doc.get("max_daily_patients") or 20)

    # Existing active bookings on this date
    appts = find_all(
        "appointments",
        lambda a: a.get("doctor_id") == doctor_id 
        and a.get("appointment_date") == date 
        and a.get("status") not in ["Cancelled", "Refunded"]
    )
    booked_slots = set(a.get("appointment_time") for a in appts)
    booked_count = len(appts)
    is_fully_booked = (booked_count >= max_capacity) or not is_working_day or is_past or on_leave

    configured_slots = doc.get("available_slots")
    if not configured_slots:
        configured_slots = [
            "09:00 AM", "09:15 AM", "09:30 AM", "09:45 AM",
            "10:00 AM", "10:15 AM", "10:30 AM", "10:45 AM",
            "11:30 AM", "11:45 AM", "12:00 PM", "12:15 PM",
            "12:30 PM", "12:45 PM", "04:00 PM", "04:30 PM",
            "05:00 PM", "05:30 PM", "06:00 PM", "06:30 PM"
        ]

    slots_output = []
    available_count = 0 if on_leave else max(0, max_capacity - booked_count)

    for slot_time in configured_slots:
        is_booked = slot_time in booked_slots
        if is_past:
            status = "Past"
            avail = False
        elif on_leave:
            status = "Doctor On Leave"
            avail = False
        elif not is_working_day:
            status = "Doctor Off"
            avail = False
        elif is_booked:
            status = "Booked"
            avail = False
        elif is_fully_booked:
            status = "Fully Booked"
            avail = False
        elif available_count <= 3:
            status = "Limited"
            avail = True
        else:
            status = "Available"
            avail = True

        slots_output.append({
            "time": slot_time,
            "status": status,
            "available": avail
        })

    day_status = "Unavailable"
    if is_past:
        day_status = "Past Date"
    elif on_leave:
        day_status = "Doctor on Leave"
    elif not is_working_day:
        day_status = "Doctor Off"
    elif booked_count >= max_capacity:
        day_status = "Fully Booked"
    elif available_count <= 3:
        day_status = "Limited Slots"
    else:
        day_status = "Available"

    return {
        "doctor_id": doctor_id,
        "date": date,
        "day_name": day_name,
        "total_capacity": max_capacity,
        "booked_count": booked_count,
        "available_count": available_count,
        "day_status": day_status,
        "is_available": is_working_day and not is_past and booked_count < max_capacity and not on_leave,
        "is_on_leave": on_leave,
        "leave_message": "Doctor Currently Unavailable – On Leave" if on_leave else None,
        "leave_start": s_date,
        "leave_end": e_date,
        "leave_reason": reason,
        "slots": slots_output
    }

@router.get("/{doctor_id}/month-availability")
def get_doctor_month_availability(
    doctor_id: str,
    year: int = Query(...),
    month: int = Query(...)
):
    raw_doc = find_one("doctors", lambda d: d.get("id") == doctor_id)
    if not raw_doc:
        raise HTTPException(status_code=404, detail="Doctor not found")
    doc = normalize_doctor(raw_doc)

    import calendar
    _, num_days = calendar.monthrange(year, month)
    today_str = datetime.now().strftime("%Y-%m-%d")

    avail_days = doc.get("available_days", ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"])
    max_capacity = int(doc.get("slot_limits") or doc.get("max_daily_patients") or 20)
    is_on_leave = doc.get("is_on_leave", False)

    start_date = f"{year:04d}-{month:02d}-01"
    end_date = f"{year:04d}-{month:02d}-{num_days:02d}"
    appts = find_all(
        "appointments",
        lambda a: a.get("doctor_id") == doctor_id 
        and start_date <= a.get("appointment_date", "") <= end_date 
        and a.get("status") not in ["Cancelled", "Refunded"]
    )
    
    appts_by_date = {}
    for a in appts:
        d = a.get("appointment_date")
        appts_by_date[d] = appts_by_date.get(d, 0) + 1

    days_map = {}
    for day in range(1, num_days + 1):
        dt_str = f"{year:04d}-{month:02d}-{day:02d}"
        dt_obj = datetime(year, month, day)
        day_name = dt_obj.strftime("%A")

        is_past = dt_str < today_str
        on_leave, s_date, e_date, reason = is_doctor_on_leave(doc, dt_str)
        is_working_day = (day_name in avail_days) and not on_leave
        booked_count = appts_by_date.get(dt_str, 0)
        remaining = 0 if on_leave else max(0, max_capacity - booked_count)

        if is_past:
            status = "past"
            avail = False
        elif on_leave:
            status = "on_leave"
            avail = False
        elif not is_working_day:
            status = "off"
            avail = False
        elif booked_count >= max_capacity:
            status = "fully_booked"
            avail = False
        elif remaining <= 3:
            status = "limited"
            avail = True
        else:
            status = "available"
            avail = True

        days_map[dt_str] = {
            "date": dt_str,
            "day": day,
            "day_name": day_name,
            "status": status,
            "available": avail,
            "booked_count": booked_count,
            "remaining": remaining,
            "capacity": max_capacity,
            "is_on_leave": on_leave,
            "leave_message": "Doctor Currently Unavailable – On Leave" if on_leave else None
        }

    return {
        "doctor_id": doctor_id,
        "year": year,
        "month": month,
        "days": days_map
    }

@router.get("/dashboard/overview")
def get_doctor_dashboard_overview(current_user: Dict[str, Any] = Depends(get_current_user_payload)):
    if current_user["role"] not in ["doctor", "super_admin"]:
        raise HTTPException(status_code=403, detail="Doctor dashboard permission required")

    doc_id = current_user.get("entity_id") or "doc-001"
    active_org_id = current_user.get("organization_id")
    raw_doc = find_one("doctors", lambda d: d.get("id") == doc_id)
    if not raw_doc:
        raw_doc = find_one("doctors", lambda d: d.get("id") == "doc-001")
        doc_id = raw_doc["id"]
    doctor = normalize_doctor(raw_doc)
    effective_org_id = active_org_id or doctor.get("organization_id")
    hospital_associations = get_doctor_associations(doctor.get("doctor_master_id") or current_user.get("doctor_master_id"))

    all_doc_appts = find_all(
        "appointments",
        lambda a: (
            a.get("doctor_id") == doc_id
            or (doctor.get("hospital_doctor_id") and a.get("hospital_doctor_id") == doctor.get("hospital_doctor_id"))
        )
        and (not effective_org_id or a.get("organization_id") == effective_org_id)
    )
    today_str = datetime.now().strftime("%Y-%m-%d")

    today_appts = [a for a in all_doc_appts if a.get("appointment_date") == today_str]
    sorted_today = sorted(today_appts, key=lambda x: (x.get("appointment_time", ""), x.get("created_at", "")))

    today_queue = []
    for idx, a in enumerate(sorted_today):
        stat = a.get("status", "Waiting")
        token = a.get("token_number") or f"T-{idx+1:02d}"
        wait_text = f"~{max(5, (idx + 1) * 10)} mins" if stat in ["Waiting", "Checked In", "Next in Line"] else (
            "In Consultation" if stat == "In Consultation" else ("Completed" if stat == "Completed" else "Scheduled")
        )
        today_queue.append({
            **a,
            "token_number": token,
            "queue_position": idx + 1,
            "waiting_duration": wait_text
        })

    waiting_outside = [a for a in today_queue if a.get("status") in ["Waiting", "Checked In", "Next in Line"]]
    in_consult = [a for a in today_queue if a.get("status") == "In Consultation"]
    completed_today = [a for a in today_queue if a.get("status") == "Completed"]
    completed_all = [a for a in all_doc_appts if a.get("status") == "Completed"]
    cancelled_all = [a for a in all_doc_appts if a.get("status") in ["Cancelled", "cancelled"]]
    upcoming_all = [a for a in all_doc_appts if a.get("appointment_date") >= today_str and a.get("status") not in ["Completed", "Cancelled", "cancelled", "Refunded"]]

    unique_patients = len(set(a.get("patient_id") for a in all_doc_appts if a.get("patient_id")))

    # Retrieve patient booking records for doctor's patients (booking info only)
    patient_ids = set(a.get("patient_id") for a in all_doc_appts if a.get("patient_id"))
    all_patients = find_all("patients", lambda p: p.get("patient_id") in patient_ids or p.get("id") in patient_ids)
    
    enriched_patients = []
    for p in all_patients:
        p_appts = [a for a in all_doc_appts if a.get("patient_id") == p.get("patient_id") or a.get("patient_id") == p.get("id")]
        latest_appt = sorted(p_appts, key=lambda x: x.get("appointment_date", ""), reverse=True)[0] if p_appts else None
        enriched_patients.append({
            "id": p.get("id") or p.get("patient_id"),
            "patient_id": p.get("patient_id") or p.get("id"),
            "full_name": p.get("full_name") or p.get("name"),
            "gender": p.get("gender"),
            "age": p.get("age"),
            "phone": p.get("phone") or p.get("mobile"),
            "email": p.get("email"),
            "total_visits": len(p_appts),
            "latest_appointment": latest_appt
        })

    return {
        "doctor": doctor,
        "hospital_associations": hospital_associations,
        "kpis": {
            "total_appointments": len(all_doc_appts),
            "today_appointments": len(today_appts),
            "patients_waiting_outside": len(waiting_outside),
            "patients_in_consultation": len(in_consult),
            "completed_consultations": len(completed_all),
            "total_patients_treated": max(unique_patients, len(completed_all)),
            "cancelled_appointments": len(cancelled_all),
            "upcoming_appointments": len(upcoming_all),
            "today_appointments_count": len(today_appts),
            "waiting_queue_count": len(waiting_outside),
            "in_consultation_count": len(in_consult)
        },
        "today_queue": today_queue,
        "patients": enriched_patients,
        "all_appointments": sorted(all_doc_appts, key=lambda x: (x.get("appointment_date", ""), x.get("appointment_time", "")), reverse=True)
    }

@router.post("")
def create_organization_doctor(
    payload: Dict[str, Any],
    current_user: Dict[str, Any] = Depends(get_current_user_payload)
):
    if current_user["role"] not in ["hospital", "clinic", "super_admin"]:
        raise HTTPException(status_code=403, detail="Permission denied")

    org_id = current_user.get("organization_id") or payload.get("organization_id") or "hosp-001"
    org_table = "hospitals" if str(org_id).startswith("hosp") else "clinics"
    org = find_one(org_table, lambda o: o.get("id") == org_id)

    # Check doctor limit from subscription
    sub = find_one("subscriptions", lambda s: s.get("organization_id") == org_id)
    doc_limit = sub.get("doctor_limit", 20) if sub else 20
    current_docs = find_all("doctors", lambda d: d.get("organization_id") == org_id)
    if len(current_docs) >= doc_limit:
        raise HTTPException(status_code=400, detail=f"Doctor limit ({doc_limit}) reached for your current subscription. Please upgrade.")

    docs = find_all("doctors")
    masters = load_table("doctor_masters")
    assocs = load_table("doctor_hospital_associations")

    req_master_id = (payload.get("doctor_master_id") or "").strip()
    req_reg = (payload.get("medical_registration_number") or "").strip()
    req_email = (payload.get("email") or "").strip().lower()

    existing_master = None
    for m in masters:
        if req_master_id and m.get("doctor_master_id") == req_master_id:
            existing_master = m
            break
        if req_reg and (m.get("medical_registration_number") or "").strip().lower() == req_reg.lower():
            existing_master = m
            break
        if req_email and (m.get("email") or "").strip().lower() == req_email:
            existing_master = m
            break

    if existing_master:
        doctor_master_id = existing_master["doctor_master_id"]
        duplicate_assoc = next(
            (a for a in assocs if a.get("doctor_master_id") == doctor_master_id and a.get("organization_id") == org_id),
            None
        )
        if duplicate_assoc:
            raise HTTPException(
                status_code=400,
                detail=f"Doctor {existing_master.get('name')} ({doctor_master_id}) is already associated with this hospital ({duplicate_assoc.get('hospital_doctor_id')})."
            )
    else:
        doctor_master_id = get_next_master_id(masters)

    next_num = len(docs) + 1
    new_doc_id = f"doc-{next_num:03d}"
    while any(d.get("id") == new_doc_id for d in docs):
        next_num += 1
        new_doc_id = f"doc-{next_num:03d}"

    org_name = org.get("name", "Medical Centre") if org else "Medical Centre"
    hospital_doctor_id = generate_hospital_doctor_id(org_id, org_name, assocs)

    doc_name = payload.get("name") or (existing_master.get("name") if existing_master else "Dr. Specialist")
    if not doc_name.startswith("Dr."):
        doc_name = f"Dr. {doc_name}"

    email = req_email or (existing_master.get("email") if existing_master else "") or f"{new_doc_id}@{org_id}.health"
    phone = payload.get("phone") or payload.get("contact_number") or (existing_master.get("phone") if existing_master else "+91 98490 00000")
    password = payload.get("password") or "Doctor@123"
    reg_number = req_reg or (existing_master.get("medical_registration_number") if existing_master else f"TSMC-{next_num:05d}")

    keywords_raw = payload.get("medical_keywords", [])
    if isinstance(keywords_raw, str):
        keywords = [k.strip() for k in keywords_raw.split(",") if k.strip()]
    elif isinstance(keywords_raw, list):
        keywords = [str(k).strip() for k in keywords_raw if str(k).strip()]
    else:
        keywords = []

    conditions_raw = payload.get("conditions_treated", [])
    if isinstance(conditions_raw, str):
        conditions = [c.strip() for c in conditions_raw.split(",") if c.strip()]
    elif isinstance(conditions_raw, list):
        conditions = [str(c).strip() for c in conditions_raw if str(c).strip()]
    else:
        conditions = []

    consultation_type = payload.get("consultation_type", "In-Person")
    consultation_hours = payload.get("consultation_hours") or payload.get("working_hours", "09:30 AM - 05:30 PM")

    record = {
        "id": new_doc_id,
        "doctor_master_id": doctor_master_id,
        "hospital_doctor_id": hospital_doctor_id,
        "name": doc_name,
        "full_name": doc_name,
        "profile_photo_url": payload.get("profile_photo_url") or (existing_master.get("profile_photo_url") if existing_master else None) or "https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&w=400&q=80",
        "qualifications": payload.get("qualifications") or (existing_master.get("qualifications") if existing_master else "MBBS, MD"),
        "specialization": payload.get("specialization") or (existing_master.get("specialization") if existing_master else "General Medicine"),
        "department": payload.get("department", payload.get("specialization", existing_master.get("specialization", "General Medicine") if existing_master else "General Medicine")),
        "medical_registration_number": reg_number,
        "experience_years": int(payload.get("experience_years", existing_master.get("experience_years", 5) if existing_master else 5)),
        "organization_id": org_id,
        "organization_name": org_name,
        "consultation_fee": float(payload.get("consultation_fee", 600)),
        "medical_keywords": keywords,
        "conditions_treated": conditions,
        "consultation_type": consultation_type,
        "consultation_hours": consultation_hours,
        "contact_number": phone,
        "phone": phone,
        "email": email,
        "available_days": payload.get("available_days", ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]),
        "working_hours": payload.get("working_hours", "09:30 AM - 05:30 PM"),
        "appointment_duration": int(payload.get("appointment_duration", 15)),
        "slot_limits": int(payload.get("slot_limits", 25)),
        "break_times": payload.get("break_times", "01:00 PM - 02:00 PM"),
        "services_offered": payload.get("services_offered", "Outpatient clinical consultation, evaluation, and follow-up"),
        "description": payload.get("description", "Dedicated healthcare specialist committed to compassionate clinical excellence."),
        "bio": payload.get("description", "Dedicated healthcare specialist committed to compassionate clinical excellence."),
        "rating": 5.0,
        "reviews_count": 0,
        "is_active": True,
        "is_available": True,
        "is_on_leave": False,
        "available_slots": payload.get("available_slots", ["09:30 AM", "10:30 AM", "11:30 AM", "02:30 PM", "03:30 PM", "04:30 PM"]),
        "created_at": datetime.now().isoformat()
    }
    insert("doctors", record)

    if not existing_master:
        insert("doctor_masters", {
            "doctor_master_id": doctor_master_id,
            "name": doc_name,
            "full_name": doc_name,
            "email": email,
            "phone": phone,
            "qualifications": record["qualifications"],
            "specialization": record["specialization"],
            "medical_registration_number": reg_number,
            "experience_years": record["experience_years"],
            "profile_photo_url": record["profile_photo_url"],
            "bio": record["bio"],
            "is_active": True,
            "created_at": datetime.now().isoformat()
        })

    insert("doctor_hospital_associations", {
        "id": f"assoc-{doctor_master_id.lower()}-{org_id}",
        "doctor_master_id": doctor_master_id,
        "hospital_doctor_id": hospital_doctor_id,
        "organization_id": org_id,
        "organization_name": org_name,
        "doctor_profile_id": new_doc_id,
        "consultation_fee": record["consultation_fee"],
        "available_days": record["available_days"],
        "working_hours": record["working_hours"],
        "permissions": ["appointments", "queue", "availability", "leave", "profile"],
        "is_active": True,
        "created_at": datetime.now().isoformat()
    })

    # Reuse existing doctor login account if already registered; never create duplicate doctor accounts
    existing_user = find_one("users", lambda u: u.get("role") == "doctor" and (
        u.get("doctor_master_id") == doctor_master_id
        or (u.get("email") or "").strip().lower() == email.lower()
    ))
    if existing_user:
        username = existing_user.get("username")
    else:
        user_id = f"usr-doc-{next_num:03d}"
        username = email.split("@")[0].lower()
        insert("users", {
            "id": user_id,
            "username": username,
            "email": email,
            "role": "doctor",
            "full_name": doc_name,
            "hashed_password": hash_password(password),
            "organization_id": org_id,
            "entity_id": new_doc_id,
            "doctor_master_id": doctor_master_id,
            "hospital_doctor_id": hospital_doctor_id,
            "is_active": True,
            "created_at": datetime.now().isoformat()
        })

    log_audit_event(
        actor=current_user.get("role", "organization"),
        action="DOCTOR_CREATED",
        target=f"{doctor_master_id} / {hospital_doctor_id} ({doc_name})",
        category="Doctor Management",
        detail=f"Registered doctor {doc_name} (Master: {doctor_master_id}, Hospital ID: {hospital_doctor_id}) in {record['organization_name']}"
    )

    return {
        "message": f"Doctor {doc_name} successfully registered (Master ID: {doctor_master_id}, Hospital ID: {hospital_doctor_id})",
        "doctor": record,
        "doctor_master_id": doctor_master_id,
        "hospital_doctor_id": hospital_doctor_id,
        "account": {"username": username, "email": email}
    }

@router.put("/{doctor_id}/availability")
def update_doctor_availability(
    doctor_id: str,
    payload: Dict[str, Any],
    current_user: Dict[str, Any] = Depends(get_current_user_payload)
):
    raw_doc = find_one("doctors", lambda d: d.get("id") == doctor_id)
    if not raw_doc:
        raise HTTPException(status_code=404, detail="Doctor not found")
    doc = normalize_doctor(raw_doc)

    if current_user["role"] not in ["super_admin", "doctor"] and current_user.get("organization_id") != doc.get("organization_id"):
        raise HTTPException(status_code=403, detail="Permission denied")

    updates = {}
    if "is_available" in payload:
        updates["is_available"] = bool(payload["is_available"])
    if "is_on_leave" in payload:
        updates["is_on_leave"] = bool(payload["is_on_leave"])
    if "available_days" in payload:
        updates["available_days"] = payload["available_days"]
    if "working_hours" in payload:
        updates["working_hours"] = payload["working_hours"]
        updates["consultation_hours"] = payload["working_hours"]
    if "consultation_hours" in payload:
        updates["consultation_hours"] = payload["consultation_hours"]
        updates["working_hours"] = payload["consultation_hours"]
    if "break_times" in payload:
        updates["break_times"] = payload["break_times"]
    if "break_start" in payload:
        updates["break_start"] = payload["break_start"]
    if "break_end" in payload:
        updates["break_end"] = payload["break_end"]
    if "appointment_duration" in payload:
        updates["appointment_duration"] = int(payload["appointment_duration"])
        updates["slot_duration_minutes"] = int(payload["appointment_duration"])
    if "slot_duration_minutes" in payload:
        updates["slot_duration_minutes"] = int(payload["slot_duration_minutes"])
        updates["appointment_duration"] = int(payload["slot_duration_minutes"])
    if "slot_limits" in payload:
        updates["slot_limits"] = int(payload["slot_limits"])
        updates["max_daily_patients"] = int(payload["slot_limits"])
    if "max_daily_patients" in payload:
        updates["max_daily_patients"] = int(payload["max_daily_patients"])
        updates["slot_limits"] = int(payload["max_daily_patients"])
    if "available_slots" in payload:
        updates["available_slots"] = payload["available_slots"]
    if "leave_start" in payload:
        updates["leave_start"] = payload["leave_start"]
    if "leave_end" in payload:
        updates["leave_end"] = payload["leave_end"]
    if "leave_reason" in payload:
        updates["leave_reason"] = payload["leave_reason"]
    if "leave_status" in payload:
        updates["leave_status"] = payload["leave_status"]

    updated = update("doctors", doctor_id, updates, id_field="id")

    log_audit_event(
        actor=current_user.get("role", "doctor"),
        action="DOCTOR_AVAILABILITY_UPDATED",
        target=f"{doctor_id} ({doc.get('name')})",
        category="Schedule Management",
        detail=f"Updated availability status: available={updates.get('is_available')}, on_leave={updates.get('is_on_leave')}"
    )

    return {"message": "Doctor schedule and availability updated successfully", "doctor": normalize_doctor(updated)}

@router.post("/{doctor_id}/leave")
def apply_doctor_leave(
    doctor_id: str,
    payload: Dict[str, Any],
    current_user: Dict[str, Any] = Depends(get_current_user_payload)
):
    raw_doc = find_one("doctors", lambda d: d.get("id") == doctor_id)
    if not raw_doc:
        raise HTTPException(status_code=404, detail="Doctor not found")
    doc = normalize_doctor(raw_doc)

    if current_user["role"] not in ["super_admin", "doctor", "hospital", "clinic"] and current_user.get("organization_id") != doc.get("organization_id"):
        raise HTTPException(status_code=403, detail="Permission denied")

    start_date = payload.get("start_date") or payload.get("leave_start")
    end_date = payload.get("end_date") or payload.get("leave_end")
    reason = payload.get("reason") or payload.get("leave_reason") or "Doctor on scheduled leave"
    status = payload.get("status") or "Approved"

    if not start_date or not end_date:
        raise HTTPException(status_code=400, detail="Leave start_date and end_date are required (YYYY-MM-DD)")

    leave_entry = {
        "id": f"lev-{int(datetime.now().timestamp())}",
        "start_date": start_date,
        "end_date": end_date,
        "reason": reason,
        "status": status,
        "applied_by": current_user.get("role", "doctor"),
        "created_at": datetime.now().isoformat()
    }

    history = doc.get("leave_history", [])
    history.append(leave_entry)

    today_str = datetime.now().strftime("%Y-%m-%d")
    is_currently_on_leave = (start_date <= today_str <= end_date) if status.lower() == "approved" else False

    updates = {
        "is_on_leave": is_currently_on_leave,
        "leave_start": start_date,
        "leave_end": end_date,
        "leave_reason": reason,
        "leave_status": status,
        "leave_history": history
    }

    updated = update("doctors", doctor_id, updates, id_field="id")

    log_audit_event(
        actor=current_user.get("role", "doctor"),
        action="DOCTOR_LEAVE_APPLIED",
        target=f"{doctor_id} ({doc.get('name')})",
        category="Schedule Management",
        detail=f"Applied leave for Dr. {doc.get('name')}: {start_date} to {end_date} ({status})"
    )

    return {
        "success": True,
        "message": f"Leave recorded successfully for Dr. {doc.get('name')}",
        "leave": leave_entry,
        "doctor": normalize_doctor(updated)
    }

@router.put("/{doctor_id}/leave/cancel")
def cancel_doctor_leave(
    doctor_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user_payload)
):
    raw_doc = find_one("doctors", lambda d: d.get("id") == doctor_id)
    if not raw_doc:
        raise HTTPException(status_code=404, detail="Doctor not found")
    doc = normalize_doctor(raw_doc)

    history = raw_doc.get("leave_history", [])
    updated_history = []
    for h in history:
        entry = dict(h)
        if str(entry.get("status", "Approved")).lower() in ["approved", "confirmed", "pending"]:
            entry["status"] = "Cancelled"
        updated_history.append(entry)

    updates = {
        "is_on_leave": False,
        "is_available": True,
        "leave_start": None,
        "leave_end": None,
        "leave_reason": None,
        "leave_status": "Cancelled",
        "leave_history": updated_history
    }

    updated = update("doctors", doctor_id, updates, id_field="id")

    log_audit_event(
        actor=current_user.get("role", "doctor"),
        action="DOCTOR_LEAVE_CANCELLED",
        target=f"{doctor_id} ({doc.get('name')})",
        category="Schedule Management",
        detail=f"Cancelled leave and restored availability for Dr. {doc.get('name')}"
    )

    return {
        "success": True,
        "message": f"Leave cancelled and availability restored for Dr. {doc.get('name')}",
        "doctor": normalize_doctor(updated)
    }

@router.get("/{doctor_id}/leaves")
def get_doctor_leaves(
    doctor_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user_payload)
):
    raw_doc = find_one("doctors", lambda d: d.get("id") == doctor_id)
    if not raw_doc:
        raise HTTPException(status_code=404, detail="Doctor not found")
    doc = normalize_doctor(raw_doc)

    return {
        "doctor_id": doctor_id,
        "name": doc.get("name"),
        "is_on_leave": doc.get("is_on_leave", False),
        "leave_start": doc.get("leave_start"),
        "leave_end": doc.get("leave_end"),
        "leave_reason": doc.get("leave_reason"),
        "leave_status": doc.get("leave_status"),
        "leave_history": doc.get("leave_history", [])
    }

@router.put("/{doctor_id}")
def update_doctor_profile(
    doctor_id: str,
    payload: Dict[str, Any],
    current_user: Dict[str, Any] = Depends(get_current_user_payload)
):
    raw_doc = find_one("doctors", lambda d: d.get("id") == doctor_id)
    if not raw_doc:
        raise HTTPException(status_code=404, detail="Doctor not found")
    doc = normalize_doctor(raw_doc)

    if current_user["role"] not in ["super_admin", "doctor"] and current_user.get("organization_id") != doc.get("organization_id"):
        raise HTTPException(status_code=403, detail="Permission denied")

    sanitized = {k: v for k, v in payload.items() if k not in ["id", "created_at"]}
    if "consultation_fee" in sanitized:
        sanitized["consultation_fee"] = float(sanitized["consultation_fee"])

    updated = update("doctors", doctor_id, sanitized, id_field="id")

    log_audit_event(
        actor=current_user.get("role", "user"),
        action="DOCTOR_PROFILE_UPDATED",
        target=f"{doctor_id} ({doc.get('name')})",
        category="Doctor Management",
        detail=f"Updated profile fields for Dr. {doc.get('name')}"
    )

    return {"message": "Doctor profile updated successfully", "doctor": updated}

