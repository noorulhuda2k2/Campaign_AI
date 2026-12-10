import secrets
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import (
    Depends,
    FastAPI,
    File,
    HTTPException,
    Request,
    Response,
    UploadFile,
    status,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from jose import JWTError, jwt
from sqlalchemy.orm import Session

from .core.config import (
    BRAND_ASSET_DIR,
    COMPANY_LOGO_DIR,
    FRONTEND_URL,
    PRODUCT_IMAGE_DIR,
    SECRET_KEY,
    UPLOAD_DIR,
    UPLOADS_ROOT,
)
from .core.security import (
    create_access_token,
    create_refresh_token,
    hash_password,
    hash_refresh_token,
    refresh_token_expiry,
    verify_password,
)
from .database import Base, engine, ensure_product_schema, get_db
from .models import BrandAsset, Company, Product, ProductImage, User
from .models import Session as SessionModel
from .schemas import (
    ChangePasswordRequest,
    DeleteAccountRequest,
    EmailChangeRequest,
    LoginRequest,
    ProfileUpdate,
    ResetPasswordRequest,
    SignupRequest,
    UserResponse,
)

Base.metadata.create_all(bind=engine)
ensure_product_schema(Product.__table__, ProductImage.__table__)
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
UPLOADS_ROOT.mkdir(parents=True, exist_ok=True)
COMPANY_LOGO_DIR.mkdir(parents=True, exist_ok=True)
PRODUCT_IMAGE_DIR.mkdir(parents=True, exist_ok=True)
BRAND_ASSET_DIR.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="CampaignAI API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_URL, "http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.mount("/uploads", StaticFiles(directory=str(UPLOADS_ROOT)), name="uploads")

password_reset_tokens: dict[str, tuple[int, datetime]] = {}


def set_auth_cookies(response: Response, db: Session, user: User, remember_me: bool = False) -> None:
    access_token = create_access_token(user.id)
    refresh_token = create_refresh_token()
    db.add(SessionModel(
        user_id=user.id,
        token_hash=hash_refresh_token(refresh_token),
        expires_at=refresh_token_expiry(),
    ))
    db.commit()
    response.set_cookie("campaignai_access", access_token, httponly=True, samesite="lax", secure=False, max_age=30 * 60, path="/")
    response.set_cookie(
        "campaignai_refresh",
        refresh_token,
        httponly=True,
        samesite="lax",
        secure=False,
        max_age=(7 * 24 * 60 * 60 if remember_me else None),
        path="/api/v1/auth",
    )


def revoke_refresh_tokens(db: Session, user_id: int) -> None:
    now = datetime.now(timezone.utc)
    records = db.query(SessionModel).filter(
        SessionModel.user_id == user_id,
        SessionModel.revoked_at.is_(None),
    )
    for record in records:
        record.revoked_at = now
    db.commit()


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    token = request.cookies.get("campaignai_access")
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=["HS256"])
        if payload.get("type") != "access":
            raise JWTError()
        user_id = int(payload["sub"])
    except (JWTError, ValueError, KeyError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session")
    user = db.query(User).filter(User.id == user_id, User.is_active.is_(True)).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    return user


from .api_company import router as company_router
from .api_campaign import router as campaign_router

app.include_router(company_router)
app.include_router(campaign_router)


@app.get("/")
async def root():
    return {"message": "Welcome to CampaignAI!", "status": "Running"}


@app.get("/health")
async def health():
    return {"status": "healthy"}


@app.post("/api/v1/auth/signup", status_code=201, response_model=UserResponse)
async def signup(payload: SignupRequest, db: Session = Depends(get_db)):
    try:
        payload.validate_match()
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    existing = db.query(User).filter(User.email == str(payload.email).lower()).first()
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    user = User(
        full_name=payload.full_name,
        email=str(payload.email).lower(),
        hashed_password=hash_password(payload.password),
        company_name=payload.company_name,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@app.post("/api/v1/auth/login")
async def login(payload: LoginRequest, response: Response, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == str(payload.email).lower()).first()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is inactive")
    user.last_login = datetime.now(timezone.utc)
    db.commit()
    set_auth_cookies(response, db, user, payload.remember_me)
    return {"user": UserResponse.model_validate(user)}


@app.post("/api/v1/auth/logout")
async def logout(response: Response, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    revoke_refresh_tokens(db, user.id)
    response.delete_cookie("campaignai_access", path="/")
    response.delete_cookie("campaignai_refresh", path="/api/v1/auth")
    return {"message": "Logged out successfully"}


@app.post("/api/v1/auth/refresh")
async def refresh(request: Request, response: Response, db: Session = Depends(get_db)):
    raw_token = request.cookies.get("campaignai_refresh")
    if not raw_token:
        raise HTTPException(status_code=401, detail="Refresh session required")
    record = db.query(SessionModel).filter(
        SessionModel.token_hash == hash_refresh_token(raw_token),
        SessionModel.revoked_at.is_(None),
    ).first()
    if not record:
        raise HTTPException(status_code=401, detail="Invalid refresh session")
    expires = record.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    if expires <= datetime.now(timezone.utc):
        raise HTTPException(status_code=401, detail="Refresh session expired")
    record.revoked_at = datetime.now(timezone.utc)
    db.commit()
    user = db.query(User).filter(User.id == record.user_id, User.is_active.is_(True)).first()
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required")
    set_auth_cookies(response, db, user)
    return {"user": UserResponse.model_validate(user)}


@app.get("/api/v1/auth/me", response_model=UserResponse)
async def auth_me(user: User = Depends(get_current_user)):
    return user


@app.post("/api/v1/auth/forgot-password")
async def forgot_password(payload: dict, db: Session = Depends(get_db)):
    email = str(payload.get("email", "")).strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if user:
        token = secrets.token_urlsafe(32)
        password_reset_tokens[token] = (user.id, datetime.now(timezone.utc))
        return {"message": "If the account exists, password reset instructions have been sent", "development_token": token}
    return {"message": "If the account exists, password reset instructions have been sent"}


@app.post("/api/v1/auth/reset-password")
async def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    entry = password_reset_tokens.pop(payload.token, None)
    if not entry:
        raise HTTPException(status_code=400, detail="Invalid or expired reset token")
    user_id, issued = entry
    if (datetime.now(timezone.utc) - issued).total_seconds() > 3600:
        raise HTTPException(status_code=400, detail="Reset token expired")
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user.hashed_password = hash_password(payload.new_password)
    revoke_refresh_tokens(db, user.id)
    db.commit()
    return {"message": "Password reset successfully"}


@app.get("/api/v1/profile/me", response_model=UserResponse)
async def get_profile(user: User = Depends(get_current_user)):
    return user


@app.put("/api/v1/profile/me", response_model=UserResponse)
async def update_profile(payload: ProfileUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(user, field, value.strip() if isinstance(value, str) else value)
    db.commit()
    db.refresh(user)
    return user


@app.post("/api/v1/profile/me/avatar", response_model=UserResponse)
async def upload_avatar(file: UploadFile = File(...), db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    content = await file.read()
    if len(content) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Profile picture must be 5 MB or smaller")
    signatures = {b"\xff\xd8\xff": "jpg", b"\x89PNG\r\n\x1a\n": "png", b"GIF87a": "gif", b"GIF89a": "gif"}
    extension = next((value for signature, value in signatures.items() if content.startswith(signature)), None)
    if not extension:
        raise HTTPException(status_code=400, detail="Only JPEG, PNG, and GIF images are allowed")
    filename = f"{user.id}-{uuid.uuid4().hex}.{extension}"
    path = UPLOAD_DIR / filename
    path.write_bytes(content)
    if user.profile_picture:
        old_path = UPLOAD_DIR / Path(user.profile_picture).name
        if old_path.exists():
            old_path.unlink()
    user.profile_picture = f"/uploads/profiles/{filename}"
    db.commit()
    db.refresh(user)
    return user


@app.delete("/api/v1/profile/me/avatar", response_model=UserResponse)
async def remove_avatar(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if user.profile_picture:
        path = UPLOAD_DIR / Path(user.profile_picture).name
        if path.exists():
            path.unlink()
    user.profile_picture = None
    db.commit()
    db.refresh(user)
    return user


@app.patch("/api/v1/profile/me/email", response_model=UserResponse)
async def request_email_change(payload: EmailChangeRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    email = str(payload.email).lower()
    existing = db.query(User).filter(User.email == email, User.id != user.id).first()
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    user.email = email
    user.is_verified = False
    db.commit()
    db.refresh(user)
    return user


@app.post("/api/v1/settings/change-password")
async def change_password(payload: ChangePasswordRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if not verify_password(payload.current_password, user.hashed_password):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    if payload.new_password != payload.confirm_password:
        raise HTTPException(status_code=422, detail="New passwords do not match")
    if verify_password(payload.new_password, user.hashed_password):
        raise HTTPException(status_code=400, detail="New password must differ from the current password")
    user.hashed_password = hash_password(payload.new_password)
    revoke_refresh_tokens(db, user.id)
    db.commit()
    return {"message": "Password changed successfully"}


@app.get("/api/v1/settings/account", response_model=UserResponse)
async def account_settings(user: User = Depends(get_current_user)):
    return user


@app.delete("/api/v1/settings/account")
async def delete_account(payload: DeleteAccountRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=400, detail="Password is incorrect")
    if user.profile_picture:
        path = UPLOAD_DIR / Path(user.profile_picture).name
        if path.exists():
            path.unlink()
    db.delete(user)
    db.commit()
    return {"message": "Account deleted successfully"}
