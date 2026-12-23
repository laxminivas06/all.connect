import smtplib
from email.message import EmailMessage
from typing import Dict, Any
from config import (
    SMTP_HOST,
    SMTP_PORT,
    SMTP_USER,
    SMTP_PASSWORD,
    SMTP_FROM_EMAIL,
    SMTP_FROM_NAME,
    SMTP_USE_TLS,
    APP_COMPANY_NAME,
    APP_COMPANY_ADDRESS,
    APP_SUPPORT_EMAIL,
)


def send_payment_receipt_email(to_email: str, payment: Dict[str, Any]) -> Dict[str, Any]:
    """
    Sends a payment confirmation and receipt email via configured SMTP server.
    Returns status metadata without crashing payment verification if SMTP is unconfigured.
    """
    if not to_email:
        return {"sent": False, "reason": "No recipient email address on file"}

    if not SMTP_HOST or not SMTP_USER or not SMTP_PASSWORD:
        return {"sent": False, "reason": "SMTP credentials not configured in environment"}

    txn_id = payment.get("razorpay_payment_id") or payment.get("transaction_id") or payment.get("id")
    amount = payment.get("amount", 0)
    currency = payment.get("currency", "INR")
    paid_at = payment.get("paid_at") or payment.get("updated_at") or payment.get("created_at", "")
    description = payment.get("description") or "Healthcare Payment"
    payer_name = payment.get("payer_name") or "Valued Customer"

    msg = EmailMessage()
    msg["Subject"] = f"Payment Receipt ({txn_id}) - {APP_COMPANY_NAME}"
    msg["From"] = f"{SMTP_FROM_NAME} <{SMTP_FROM_EMAIL}>"
    msg["To"] = to_email

    plain_body = (
        f"Dear {payer_name},\n\n"
        f"Thank you for your payment with {APP_COMPANY_NAME}.\n\n"
        f"--- PAYMENT RECEIPT ---\n"
        f"Transaction ID: {txn_id}\n"
        f"Order ID: {payment.get('razorpay_order_id', 'N/A')}\n"
        f"Amount Paid: {currency} {amount:.2f}\n"
        f"Payment Date: {paid_at}\n"
        f"Description: {description}\n"
        f"Payment Status: {payment.get('status', 'Successful')}\n"
        f"Payment Method: Online (Razorpay)\n\n"
        f"Company: {APP_COMPANY_NAME}\n"
        f"Address: {APP_COMPANY_ADDRESS}\n"
        f"Support: {APP_SUPPORT_EMAIL}\n"
    )

    html_body = f"""
    <html>
      <body style="font-family: Arial, sans-serif; color: #0f172a; background-color: #f8fafc; padding: 24px;">
        <div style="max-width: 560px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 24px;">
          <h2 style="margin: 0 0 8px 0; color: #1d4ed8;">{APP_COMPANY_NAME}</h2>
          <p style="margin: 0 0 16px 0; font-size: 13px; color: #64748b;">Official Online Payment Receipt</p>
          <p style="font-size: 14px;">Dear <strong>{payer_name}</strong>,</p>
          <p style="font-size: 14px;">Your online payment has been successfully verified.</p>
          <table style="width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 13px;">
            <tr><td style="padding: 8px 0; color: #64748b;">Transaction ID</td><td style="padding: 8px 0; font-weight: bold; text-align: right;">{txn_id}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">Amount Paid</td><td style="padding: 8px 0; font-weight: bold; text-align: right; color: #047857;">₹{amount:,.2f} ({currency})</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">Date</td><td style="padding: 8px 0; font-weight: bold; text-align: right;">{paid_at}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">Description</td><td style="padding: 8px 0; font-weight: bold; text-align: right;">{description}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">Status</td><td style="padding: 8px 0; font-weight: bold; text-align: right;">{payment.get('status', 'Successful')}</td></tr>
          </table>
          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 16px 0;" />
          <p style="font-size: 11px; color: #64748b; margin: 0;">
            {APP_COMPANY_NAME} • {APP_COMPANY_ADDRESS}<br/>
            Support: {APP_SUPPORT_EMAIL}
          </p>
        </div>
      </body>
    </html>
    """

    msg.set_content(plain_body)
    msg.add_alternative(html_body, subtype="html")

    try:
        if SMTP_PORT == 465:
            with smtplib.SMTP_SSL(SMTP_HOST, SMTP_PORT, timeout=15) as server:
                server.login(SMTP_USER, SMTP_PASSWORD)
                server.send_message(msg)
        else:
            with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=15) as server:
                if SMTP_USE_TLS:
                    server.starttls()
                server.login(SMTP_USER, SMTP_PASSWORD)
                server.send_message(msg)
        return {"sent": True, "to": to_email}
    except Exception as exc:
        return {"sent": False, "reason": str(exc)}
