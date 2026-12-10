import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[3]
SECRET_KEY = os.getenv("SECRET_KEY", "development-only-change-this-secret")
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR / 'campaign_ai.db'}")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "30"))
REFRESH_TOKEN_EXPIRE_DAYS = int(os.getenv("REFRESH_TOKEN_EXPIRE_DAYS", "7"))
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")
UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", str(BASE_DIR / "Backend" / "uploads" / "profiles")))
COMPANY_LOGO_DIR = BASE_DIR / "Backend" / "uploads" / "company_logos"
PRODUCT_IMAGE_DIR = BASE_DIR / "Backend" / "uploads" / "products"
BRAND_ASSET_DIR = BASE_DIR / "Backend" / "uploads" / "brand_assets"
UPLOADS_ROOT = BASE_DIR / "Backend" / "uploads"
CAMPAIGN_ASSET_DIR = BASE_DIR / "Backend" / "campaign_storage" / "assets"
CAMPAIGN_DOWNLOAD_DIR = BASE_DIR / "Backend" / "campaign_storage" / "downloads"
