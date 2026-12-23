import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DATABASE_DIR = BASE_DIR / "database"
UPLOADS_DIR = BASE_DIR / "uploads"

# Load .env file from backend directory if present
_ENV_FILE = BASE_DIR / ".env"
if _ENV_FILE.exists():
    for _line in _ENV_FILE.read_text(encoding="utf-8").splitlines():
        _line = _line.strip()
        if not _line or _line.startswith("#") or "=" not in _line:
            continue
        _k, _v = _line.split("=", 1)
        os.environ.setdefault(_k.strip(), _v.strip().strip('"').strip("'"))

SECRET_KEY = os.getenv("SECRET_KEY", "allconnect_secret_key_super_secure_2026_prototype")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24  # 24 hours

# Razorpay Payment Gateway Credentials (Environment Variables)
RAZORPAY_KEY_ID = os.getenv("RAZORPAY_KEY_ID", "")
RAZORPAY_KEY_SECRET = os.getenv("RAZORPAY_KEY_SECRET", "")
RAZORPAY_WEBHOOK_SECRET = os.getenv("RAZORPAY_WEBHOOK_SECRET", "")

# SMTP Email Receipt Configuration (Environment Variables)
SMTP_HOST = os.getenv("SMTP_HOST", "")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USER = os.getenv("SMTP_USER", "")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
SMTP_FROM_EMAIL = os.getenv("SMTP_FROM_EMAIL", SMTP_USER or "no-reply@allconnect.health")
SMTP_FROM_NAME = os.getenv("SMTP_FROM_NAME", "All.Connect Healthcare")
SMTP_USE_TLS = os.getenv("SMTP_USE_TLS", "true").lower() in ("true", "1", "yes")

APP_COMPANY_NAME = os.getenv("APP_COMPANY_NAME", "All.Connect Healthcare Pvt. Ltd.")
APP_COMPANY_ADDRESS = os.getenv("APP_COMPANY_ADDRESS", "Hyderabad, Telangana, India")
APP_SUPPORT_EMAIL = os.getenv("APP_SUPPORT_EMAIL", "support@allconnect.health")

# Ensure upload directories exist
for sub in ["organization_logos", "advertisements"]:
    (UPLOADS_DIR / sub).mkdir(parents=True, exist_ok=True)
