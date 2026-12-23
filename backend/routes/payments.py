import hmac
import hashlib
import json
import threading
from datetime import datetime
from typing import Dict, Any, Optional
import httpx
from fastapi import APIRouter, HTTPException, Depends, Request, Header, Body
from config import (
    RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET,
    APP_COMPANY_NAME,
    APP_COMPANY_ADDRESS,
    APP_SUPPORT_EMAIL,
)
from database.db import find_all, find_one, insert, update
from services.auth_utils import get_current_user_payload, decode_access_token
from services.email_service import send_payment_receipt_email
from routes.admin import log_audit_event

router = APIRouter(prefix="/api/payments", tags=["Payments"])
_PAYMENT_LOCK = threading.Lock()
VALID_STATUSES = {"Pending", "Successful", "Failed", "Cancelled", "Refunded"}


def _get_optional_user(authorization: Optional[str] = Header(None)) -> Optional[Dict[str, Any]]:
    if not authorization or not authorization.startswith("Bearer "):
        return None
    try:
        return decode_access_token(authorization.split(" ")[1])
    except Exception:
        return None


def _next_payment_id() -> str:
    payments = find_all("payments")
    max_seq = len(payments)
    for p in payments:
        tail = str(p.get("id") or "").split("-")[-1]
        if tail.isdigit():
            max_seq = max(max_seq, int(tail))
    return f"PAY-2026-{max_seq + 1:06d}"


def _send_receipt_idempotent(payment: Dict[str, Any]) -> Dict[str, Any]:
    """Sends SMTP receipt only if not already sent; records attempt count and error for safe retry."""
    if payment.get("receipt_sent"):
        return payment

    attempts = int(payment.get("receipt_attempts") or 0) + 1
    email_result = send_payment_receipt_email(payment.get("payer_email", ""), payment)
    sent_ok = bool(email_result.get("sent"))
    updated = update("payments", payment["id"], {
        "receipt_sent": sent_ok,
        "receipt_attempts": attempts,
        "receipt_last_error": None if sent_ok else email_result.get("reason"),
        "receipt_email_status": email_result,
        "updated_at": datetime.now().isoformat()
    }, id_field="id")
    return updated or payment


def _activate_linked_entity(payment: Dict[str, Any]) -> None:
    purpose = payment.get("purpose")
    ref_id = payment.get("reference_id")
    meta = payment.get("metadata") or {}

    if purpose in ("package_registration", "subscription") and ref_id:
        plan_id = meta.get("plan_id") or "starter"
        plan = find_one("plans", lambda pl: pl.get("id") == plan_id)
        plan_name = plan.get("name") if plan else plan_id.replace("_", " ").title()
        org_table = "hospitals" if str(ref_id).startswith("hosp") else "clinics"
        org = find_one(org_table, lambda o: o.get("id") == ref_id)
        if org:
            update(org_table, ref_id, {
                "subscription_status": "active",
                "subscription_plan": plan_id,
                "payment_status": "Successful"
            }, id_field="id")

        existing_sub = find_one("subscriptions", lambda s: s.get("organization_id") == ref_id)
        now_iso = datetime.now().isoformat()
        if existing_sub:
            update("subscriptions", existing_sub["id"], {
                "plan_id": plan_id,
                "plan_name": plan_name,
                "status": "active",
                "amount_paid": payment.get("amount", 0),
                "publishing_allowed": True,
                "last_payment_id": payment["id"],
                "updated_at": now_iso
            }, id_field="id")
        else:
            subs = find_all("subscriptions")
            insert("subscriptions", {
                "id": f"sub-{len(subs) + 1:03d}",
                "organization_id": ref_id,
                "organization_name": org.get("name", "Healthcare Organization") if org else "Healthcare Organization",
                "organization_type": "hospital" if str(ref_id).startswith("hosp") else "clinic",
                "plan_id": plan_id,
                "plan_name": plan_name,
                "billing_cycle": meta.get("billing_cycle", "monthly"),
                "amount_paid": payment.get("amount", 0),
                "status": "active",
                "start_date": datetime.now().strftime("%Y-%m-%d"),
                "end_date": f"{datetime.now().year + 1}-{datetime.now().strftime('%m-%d')}",
                "auto_renew": True,
                "doctor_limit": plan.get("doctor_limit", 15) if plan else 15,
                "doctors_utilized": 0,
                "publishing_allowed": True,
                "last_payment_id": payment["id"],
                "updated_at": now_iso
            })

    elif purpose in ("appointment", "consultation") and ref_id:
        appt = find_one("appointments", lambda a: a.get("appointment_id") == ref_id or a.get("id") == ref_id)
        if appt:
            update("appointments", appt["id"], {
                "payment_status": "Paid (Online)",
                "payment_mode": "Online - Razorpay",
                "payment_id": payment["id"],
                "razorpay_payment_id": payment.get("razorpay_payment_id")
            }, id_field="id")

    elif purpose == "health_package" and (payment.get("package_id") or ref_id):
        pkg_id = payment.get("package_id") or ref_id
        pkg = find_one("offers", lambda o: o.get("id") == pkg_id)
        org_id = payment.get("organization_id") or (pkg.get("organization_id") if pkg else None)
        if org_id:
            is_hosp = str(org_id).startswith("hosp")
            insert("notifications", {
                "id": f"notif-pkg-org-{int(datetime.now().timestamp() * 1000)}",
                "user_id": None,
                "organization_id": org_id,
                "role": "hospital" if is_hosp else "clinic",
                "title": "Health Package Purchased Online",
                "message": f"{payment.get('payer_name', 'Patient')} purchased '{pkg.get('title') if pkg else pkg_id}' (₹{payment.get('amount')}).",
                "type": "payment",
                "link": f"/dashboard/{'hospital' if is_hosp else 'clinic'}/billing",
                "is_read": False,
                "created_at": datetime.now().isoformat()
            })


def _mark_payment_successful(payment: Dict[str, Any], razorpay_payment_id: str, razorpay_signature: str = "") -> Dict[str, Any]:
    """
    Idempotent completion of a payment (handles Pending, Cancelled, or Failed -> Successful for late webhook confirmations),
    entity activation, SMTP receipt delivery, and audit logging.
    """
    if payment.get("status") == "Successful":
        if not payment.get("receipt_sent"):
            return _send_receipt_idempotent(payment)
        return payment

    now_iso = datetime.now().isoformat()
    updates = {
        "status": "Successful",
        "razorpay_payment_id": razorpay_payment_id,
        "transaction_id": razorpay_payment_id,
        "razorpay_signature": razorpay_signature,
        "payment_method": "Online (Razorpay)",
        "paid_at": now_iso,
        "updated_at": now_iso
    }
    updated = update("payments", payment["id"], updates, id_field="id") or {**payment, **updates}

    _activate_linked_entity(updated)
    updated = _send_receipt_idempotent(updated)

    if updated.get("user_id"):
        insert("notifications", {
            "id": f"notif-pay-{int(datetime.now().timestamp() * 1000)}",
            "user_id": updated["user_id"],
            "role": updated.get("payer_role", "patient"),
            "title": "Payment Successful",
            "message": f"Payment of ₹{updated['amount']:.2f} ({updated['description']}) succeeded. Txn: {razorpay_payment_id}.",
            "type": "payment",
            "link": "/payments",
            "is_read": False,
            "created_at": now_iso
        })

    log_audit_event(
        actor=updated.get("payer_email") or updated.get("user_id") or "payer",
        action="PAYMENT_SUCCESSFUL",
        target=updated["id"],
        category="Payments",
        detail=f"Verified Razorpay payment {razorpay_payment_id} for {updated['purpose']} ({updated.get('reference_id')}) ₹{updated['amount']}"
    )
    return updated


@router.post("/create-order")
def create_razorpay_order(
    payload: Dict[str, Any] = Body(...),
    current_user: Optional[Dict[str, Any]] = Depends(_get_optional_user)
):
    method = str(payload.get("payment_method", "online")).lower()
    if "cash" in method or "manual" in method:
        raise HTTPException(status_code=400, detail="Only online payments are accepted. Cash payments are disabled.")

    purpose = payload.get("purpose", "consultation")
    reference_id = str(payload.get("reference_id") or "")
    amount = float(payload.get("amount") or 0)
    description = payload.get("description") or "All.Connect Healthcare Payment"
    currency = payload.get("currency", "INR")
    metadata = payload.get("metadata") or {}

    if amount <= 0:
        raise HTTPException(status_code=400, detail="Payment amount must be greater than zero")

    if not current_user and purpose != "package_registration":
        raise HTTPException(status_code=401, detail="Authentication required for this payment")

    is_live_razorpay = bool(RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET)
    effective_key_id = RAZORPAY_KEY_ID or "rzp_test_modular_sim"

    user_id = current_user.get("sub") if current_user else metadata.get("user_id")
    payer_role = current_user.get("role") if current_user else metadata.get("role", "hospital")
    patient_id = (current_user.get("entity_id") if current_user and payer_role == "patient" else None) or payload.get("patient_id") or metadata.get("patient_id")
    organization_id = payload.get("organization_id") or metadata.get("organization_id") or (current_user.get("organization_id") if current_user else None) or (reference_id if purpose == "package_registration" else None)
    package_id = payload.get("package_id") or metadata.get("package_id") or (reference_id if purpose == "health_package" else None)
    invoice_id = payload.get("invoice_id") or metadata.get("invoice_id") or (reference_id if purpose in ("appointment", "consultation", "invoice") else None)

    payer_name = (current_user.get("full_name") if current_user else None) or payload.get("payer_name") or "All.Connect User"
    payer_email = payload.get("payer_email") or (current_user.get("email") if current_user else "") or metadata.get("email", "")
    if not payer_email and user_id:
        u = find_one("users", lambda usr: usr.get("id") == user_id)
        if u:
            payer_email = u.get("email", "")
            payer_name = u.get("full_name", payer_name)

    with _PAYMENT_LOCK:
        if reference_id:
            already_paid = find_one("payments", lambda p: (
                p.get("purpose") == purpose and
                p.get("reference_id") == reference_id and
                p.get("status") == "Successful"
            ))
            if already_paid:
                raise HTTPException(status_code=400, detail="Payment has already been completed for this item.")

            existing_pending = find_one("payments", lambda p: (
                p.get("purpose") == purpose and
                p.get("reference_id") == reference_id and
                p.get("status") == "Pending" and
                float(p.get("amount", 0)) == amount
            ))
            if existing_pending and existing_pending.get("razorpay_order_id"):
                return {
                    "payment": existing_pending,
                    "razorpay_order_id": existing_pending["razorpay_order_id"],
                    "razorpay_key_id": effective_key_id,
                    "amount_paise": int(round(amount * 100)),
                    "currency": currency,
                    "gateway_mode": "live" if is_live_razorpay else "simulation",
                    "reused": True
                }

        payment_id = _next_payment_id()
        amount_paise = int(round(amount * 100))

        if is_live_razorpay:
            try:
                with httpx.Client(timeout=15.0) as http_client:
                    rzp_resp = http_client.post(
                        "https://api.razorpay.com/v1/orders",
                        auth=(RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET),
                        json={
                            "amount": amount_paise,
                            "currency": currency,
                            "receipt": payment_id,
                            "notes": {
                                "purpose": purpose,
                                "reference_id": reference_id,
                                "payment_id": payment_id,
                                "organization_id": organization_id or "",
                                "package_id": package_id or ""
                            }
                        }
                    )
            except Exception as exc:
                raise HTTPException(status_code=502, detail=f"Unable to reach Razorpay Orders API: {exc}")

            if rzp_resp.status_code not in (200, 201):
                raise HTTPException(
                    status_code=502,
                    detail=f"Razorpay order creation failed ({rzp_resp.status_code}): {rzp_resp.text}"
                )

            rzp_order = rzp_resp.json()
            rzp_order_id = rzp_order.get("id")
        else:
            rzp_order_id = f"order_sim_{payment_id.replace('-', '_')}"

        record = {
            "id": payment_id,
            "transaction_id": None,
            "razorpay_order_id": rzp_order_id,
            "razorpay_payment_id": None,
            "razorpay_refund_id": None,
            "user_id": user_id,
            "patient_id": patient_id,
            "organization_id": organization_id,
            "package_id": package_id,
            "invoice_id": invoice_id,
            "payer_role": payer_role,
            "payer_name": payer_name,
            "payer_email": payer_email,
            "purpose": purpose,
            "reference_id": reference_id,
            "description": description,
            "amount": amount,
            "currency": currency,
            "payment_method": "Online (Razorpay)",
            "status": "Pending",
            "receipt_sent": False,
            "receipt_attempts": 0,
            "receipt_last_error": None,
            "processed_webhook_events": [],
            "metadata": metadata,
            "created_at": datetime.now().isoformat(),
            "updated_at": datetime.now().isoformat()
        }
        insert("payments", record)

        return {
            "payment": record,
            "razorpay_order_id": rzp_order_id,
            "razorpay_key_id": effective_key_id,
            "amount_paise": amount_paise,
            "currency": currency,
            "gateway_mode": "live" if is_live_razorpay else "simulation",
            "reused": False
        }


@router.post("/simulate")
def simulate_modular_payment(
    payload: Dict[str, Any] = Body(...),
    current_user: Optional[Dict[str, Any]] = Depends(_get_optional_user)
):
    """
    Modular Razorpay-style test simulation endpoint used only when live Razorpay credentials
    are not configured in environment. Never collects or stores card details.
    """
    if RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET:
        raise HTTPException(status_code=400, detail="Simulation endpoint is disabled when live Razorpay credentials are active.")

    payment_id = payload.get("payment_id")
    outcome = str(payload.get("outcome", "success")).lower()
    selected_method = payload.get("selected_method", "Online UPI")

    with _PAYMENT_LOCK:
        payment = find_one("payments", lambda p: p.get("id") == payment_id)
        if not payment:
            raise HTTPException(status_code=404, detail="Payment order not found")

        if outcome == "success":
            sim_rzp_pay_id = f"pay_sim_{payment_id.replace('-', '_')}"
            updated = update("payments", payment_id, {"payment_method": f"Online ({selected_method})"}, id_field="id") or payment
            confirmed = _mark_payment_successful(updated, sim_rzp_pay_id, "sim_verified")
            return {"message": "Simulated payment verified and confirmed", "payment": confirmed}
        else:
            updated = update("payments", payment_id, {
                "status": "Failed",
                "payment_method": f"Online ({selected_method})",
                "failure_reason": payload.get("reason", "Simulated gateway payment failure"),
                "updated_at": datetime.now().isoformat()
            }, id_field="id")
            return {"message": "Simulated payment failure recorded", "payment": updated}


@router.post("/verify")
def verify_razorpay_payment(payload: Dict[str, Any] = Body(...)):
    order_id = payload.get("razorpay_order_id")
    payment_id = payload.get("razorpay_payment_id")
    signature = payload.get("razorpay_signature")

    if not order_id or not payment_id or not signature:
        raise HTTPException(status_code=400, detail="Missing Razorpay verification parameters")

    if not RAZORPAY_KEY_SECRET:
        raise HTTPException(status_code=503, detail="Razorpay key secret is not configured")

    with _PAYMENT_LOCK:
        payment = find_one("payments", lambda p: p.get("razorpay_order_id") == order_id)
        if not payment:
            raise HTTPException(status_code=404, detail="Payment order record not found")

        expected_sig = hmac.new(
            RAZORPAY_KEY_SECRET.encode("utf-8"),
            f"{order_id}|{payment_id}".encode("utf-8"),
            hashlib.sha256
        ).hexdigest()

        if not hmac.compare_digest(expected_sig, signature):
            update("payments", payment["id"], {
                "status": "Failed",
                "failure_reason": "Signature verification failed",
                "updated_at": datetime.now().isoformat()
            }, id_field="id")
            raise HTTPException(status_code=400, detail="Invalid Razorpay payment signature")

        updated = _mark_payment_successful(payment, payment_id, signature)
        return {
            "message": "Payment verified and confirmed successfully",
            "payment": updated
        }


@router.post("/webhook")
async def razorpay_webhook(
    request: Request,
    x_razorpay_signature: Optional[str] = Header(None),
    x_razorpay_event_id: Optional[str] = Header(None)
):
    raw_body = await request.body()
    secret = RAZORPAY_WEBHOOK_SECRET or RAZORPAY_KEY_SECRET
    if not secret:
        raise HTTPException(status_code=503, detail="Webhook secret not configured")
    if not x_razorpay_signature:
        raise HTTPException(status_code=400, detail="Missing X-Razorpay-Signature header")

    expected_sig = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected_sig, x_razorpay_signature):
        raise HTTPException(status_code=400, detail="Invalid webhook signature")

    event_payload = json.loads(raw_body.decode("utf-8"))
    event = event_payload.get("event")
    pay_entity = ((event_payload.get("payload") or {}).get("payment") or {}).get("entity") or {}
    ref_entity = ((event_payload.get("payload") or {}).get("refund") or {}).get("entity") or {}

    order_id = pay_entity.get("order_id")
    rzp_payment_id = pay_entity.get("id") or ref_entity.get("payment_id")
    event_key = x_razorpay_event_id or f"{event}:{rzp_payment_id or order_id}:{event_payload.get('created_at', '')}"

    with _PAYMENT_LOCK:
        payment = find_one("payments", lambda p: (
            (order_id and p.get("razorpay_order_id") == order_id) or
            (rzp_payment_id and p.get("razorpay_payment_id") == rzp_payment_id)
        ))
        if not payment:
            return {"status": "ignored", "reason": "Payment record not found"}

        processed = list(payment.get("processed_webhook_events") or [])
        if event_key in processed:
            return {"status": "duplicate_ignored", "event": event, "event_id": event_key}

        if event in ("payment.captured", "order.paid") and rzp_payment_id:
            # Handles both normal and late payment confirmations (even if previously Cancelled/Failed)
            payment = _mark_payment_successful(payment, rzp_payment_id, x_razorpay_signature)
        elif event == "payment.failed":
            if payment.get("status") != "Successful":
                update("payments", payment["id"], {
                    "status": "Failed",
                    "failure_reason": pay_entity.get("error_description") or "Payment failed at gateway",
                    "updated_at": datetime.now().isoformat()
                }, id_field="id")
        elif event in ("refund.processed", "refund.created"):
            refund_id = ref_entity.get("id") or payment.get("razorpay_refund_id")
            if event == "refund.processed":
                update("payments", payment["id"], {
                    "status": "Refunded",
                    "refund_status": "Processed",
                    "razorpay_refund_id": refund_id,
                    "refunded_at": datetime.now().isoformat(),
                    "updated_at": datetime.now().isoformat()
                }, id_field="id")
            else:
                update("payments", payment["id"], {
                    "refund_status": "Initiated",
                    "razorpay_refund_id": refund_id,
                    "updated_at": datetime.now().isoformat()
                }, id_field="id")

        processed.append(event_key)
        update("payments", payment["id"], {"processed_webhook_events": processed}, id_field="id")

    return {"status": "ok", "event": event, "event_id": event_key}


@router.post("/{payment_id}/fail")
def mark_payment_failed_or_cancelled(
    payment_id: str,
    payload: Dict[str, Any] = Body(default={}),
    current_user: Optional[Dict[str, Any]] = Depends(_get_optional_user)
):
    """Separates user-cancelled/abandoned checkouts ('Cancelled') from gateway-confirmed failures ('Failed')."""
    with _PAYMENT_LOCK:
        payment = find_one("payments", lambda p: p.get("id") == payment_id)
        if not payment:
            raise HTTPException(status_code=404, detail="Payment record not found")
        if payment.get("status") == "Successful":
            return {"message": "Payment is already successful", "payment": payment}

        requested_status = payload.get("status")
        if requested_status not in ("Cancelled", "Failed"):
            reason_lower = str(payload.get("reason", "")).lower()
            requested_status = "Cancelled" if ("cancel" in reason_lower or "abandon" in reason_lower or "dismiss" in reason_lower) else "Failed"

        reason = payload.get("reason") or ("Checkout cancelled by user" if requested_status == "Cancelled" else "Payment failed at gateway")
        updated = update("payments", payment_id, {
            "status": requested_status,
            "failure_reason": reason,
            "updated_at": datetime.now().isoformat()
        }, id_field="id")
        return {"message": f"Payment marked as {requested_status}; you may retry checkout", "payment": updated}


@router.post("/{payment_id}/retry-receipt")
def retry_payment_receipt_email(
    payment_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user_payload)
):
    with _PAYMENT_LOCK:
        payment = find_one("payments", lambda p: p.get("id") == payment_id)
        if not payment:
            raise HTTPException(status_code=404, detail="Payment record not found")
        if current_user.get("role") != "super_admin" and payment.get("user_id") != current_user.get("sub"):
            raise HTTPException(status_code=403, detail="Not authorized")
        if payment.get("status") != "Successful":
            raise HTTPException(status_code=400, detail="Receipts can only be sent for Successful payments")
        if payment.get("receipt_sent"):
            return {"message": "Receipt email already delivered", "already_sent": True, "payment": payment}
        updated = _send_receipt_idempotent(payment)
        return {
            "message": "Receipt email sent" if updated.get("receipt_sent") else f"Receipt delivery failed: {updated.get('receipt_last_error')}",
            "already_sent": False,
            "payment": updated
        }


@router.post("/admin/{payment_id}/refund")
def initiate_razorpay_refund(
    payment_id: str,
    payload: Dict[str, Any] = Body(default={}),
    current_user: Dict[str, Any] = Depends(get_current_user_payload)
):
    if current_user.get("role") != "super_admin":
        raise HTTPException(status_code=403, detail="Super Admin permission required")

    if not RAZORPAY_KEY_ID or not RAZORPAY_KEY_SECRET:
        raise HTTPException(status_code=503, detail="Razorpay credentials are not configured")

    with _PAYMENT_LOCK:
        payment = find_one("payments", lambda p: p.get("id") == payment_id)
        if not payment:
            raise HTTPException(status_code=404, detail="Payment record not found")
        if payment.get("status") != "Successful":
            raise HTTPException(status_code=400, detail="Only Successful payments can be refunded")

        rzp_pay_id = payment.get("razorpay_payment_id")
        if not rzp_pay_id:
            raise HTTPException(status_code=400, detail="Missing Razorpay payment ID for refund")

        refund_amount = float(payload.get("amount") or payment.get("amount") or 0)
        amount_paise = int(round(refund_amount * 100))

        try:
            with httpx.Client(timeout=15.0) as http_client:
                rzp_resp = http_client.post(
                    f"https://api.razorpay.com/v1/payments/{rzp_pay_id}/refund",
                    auth=(RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET),
                    json={
                        "amount": amount_paise,
                        "notes": {"reason": payload.get("reason", "Admin initiated refund"), "payment_id": payment_id}
                    }
                )
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"Unable to reach Razorpay Refunds API: {exc}")

        if rzp_resp.status_code not in (200, 201):
            raise HTTPException(status_code=502, detail=f"Razorpay refund failed ({rzp_resp.status_code}): {rzp_resp.text}")

        rzp_refund = rzp_resp.json()
        refund_status = rzp_refund.get("status", "pending")
        new_payment_status = "Refunded" if refund_status == "processed" else "Successful"

        updated = update("payments", payment_id, {
            "status": new_payment_status,
            "razorpay_refund_id": rzp_refund.get("id"),
            "refund_status": "Processed" if refund_status == "processed" else "Initiated",
            "refund_amount": refund_amount,
            "updated_at": datetime.now().isoformat()
        }, id_field="id")

        log_audit_event(
            actor=current_user.get("username", "super_admin"),
            action="RAZORPAY_REFUND_INITIATED",
            target=payment_id,
            category="Payments",
            detail=f"Razorpay refund {rzp_refund.get('id')} ({refund_status}) for ₹{refund_amount}"
        )
        return {"message": f"Refund {refund_status} via Razorpay", "refund": rzp_refund, "payment": updated}


@router.get("/my")
def get_my_payments(current_user: Dict[str, Any] = Depends(get_current_user_payload)):
    user_id = current_user.get("sub")
    role = current_user.get("role")
    entity_id = current_user.get("entity_id")

    payments = find_all("payments", lambda p: p.get("user_id") == user_id)
    pending_invoices = []

    if role == "patient":
        patient = find_one("patients", lambda pt: pt.get("user_id") == user_id or pt.get("patient_id") == entity_id)
        pid = patient.get("patient_id") if patient else entity_id
        appts = find_all("appointments", lambda a: a.get("patient_id") == pid and str(a.get("status", "")).lower() not in ("cancelled", "refunded"))
        for a in appts:
            pstat = str(a.get("payment_status", "")).lower()
            if "paid" not in pstat and "confirmed" not in pstat:
                pending_invoices.append({
                    "reference_id": a.get("appointment_id") or a.get("id"),
                    "invoice_id": a.get("appointment_id") or a.get("id"),
                    "organization_id": a.get("organization_id"),
                    "purpose": "appointment",
                    "description": f"OPD Consultation: {a.get('doctor_name')} ({a.get('organization_name')})",
                    "amount": float(a.get("consultation_fee") or 500),
                    "date": a.get("appointment_date"),
                    "status": "Pending"
                })

    return {
        "payments": sorted(payments, key=lambda x: x.get("created_at", ""), reverse=True),
        "pending_invoices": pending_invoices
    }


@router.get("/{payment_id}/receipt")
def get_payment_receipt(payment_id: str, current_user: Dict[str, Any] = Depends(get_current_user_payload)):
    payment = find_one("payments", lambda p: p.get("id") == payment_id)
    if not payment:
        raise HTTPException(status_code=404, detail="Payment record not found")
    if current_user.get("role") != "super_admin" and payment.get("user_id") != current_user.get("sub"):
        raise HTTPException(status_code=403, detail="Not authorized to view this receipt")

    return {
        "receipt_number": f"RCP-{payment['id']}",
        "transaction_id": payment.get("razorpay_payment_id") or payment.get("transaction_id") or payment["id"],
        "razorpay_order_id": payment.get("razorpay_order_id"),
        "amount": payment.get("amount"),
        "currency": payment.get("currency", "INR"),
        "description": payment.get("description"),
        "status": payment.get("status"),
        "payment_method": payment.get("payment_method", "Online (Razorpay)"),
        "payment_date": payment.get("paid_at") or payment.get("created_at"),
        "payer_name": payment.get("payer_name"),
        "payer_email": payment.get("payer_email"),
        "company_name": APP_COMPANY_NAME,
        "company_address": APP_COMPANY_ADDRESS,
        "support_email": APP_SUPPORT_EMAIL
    }


@router.get("/admin/all")
def list_all_payments_admin(
    status: Optional[str] = None,
    current_user: Dict[str, Any] = Depends(get_current_user_payload)
):
    if current_user.get("role") != "super_admin":
        raise HTTPException(status_code=403, detail="Super Admin permission required")
    items = find_all("payments")
    if status and status != "All":
        items = [p for p in items if p.get("status") == status]
    return sorted(items, key=lambda x: x.get("created_at", ""), reverse=True)


@router.put("/admin/{payment_id}/status")
def update_payment_status_admin(
    payment_id: str,
    payload: Dict[str, Any] = Body(...),
    current_user: Dict[str, Any] = Depends(get_current_user_payload)
):
    if current_user.get("role") != "super_admin":
        raise HTTPException(status_code=403, detail="Super Admin permission required")
    new_status = payload.get("status")
    if new_status not in VALID_STATUSES:
        raise HTTPException(status_code=400, detail=f"Status must be one of: {', '.join(sorted(VALID_STATUSES))}")
    payment = find_one("payments", lambda p: p.get("id") == payment_id)
    if not payment:
        raise HTTPException(status_code=404, detail="Payment record not found")
    updated = update("payments", payment_id, {
        "status": new_status,
        "updated_at": datetime.now().isoformat(),
        "admin_notes": payload.get("notes", "")
    }, id_field="id")
    log_audit_event(
        actor=current_user.get("username", "super_admin"),
        action="PAYMENT_STATUS_UPDATED",
        target=payment_id,
        category="Payments",
        detail=f"Super Admin updated payment {payment_id} status to {new_status}"
    )
    return {"message": f"Payment status updated to {new_status}", "payment": updated}
