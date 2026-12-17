"""Authentication and user administration."""
from __future__ import annotations

import datetime as dt
import secrets
import string

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from ..audit import log
from ..db import get_db
from ..models import User
from ..ratelimit import rate_limit
from ..schemas import LoginRequest, PasswordChange, ProfileUpdate, UserCreate, UserUpdate
from ..services import settings_service
from ..security import (
    is_demo_account,
    create_access_token,
    get_current_user,
    hash_password,
    require_admin,
    verify_password,
)
from ..serializers import user as serialize_user

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login")
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    rate_limit(request, "login", limit=20)
    user = db.query(User).filter(User.email == payload.email.strip().lower()).first()
    if user is None or not user.is_active or not verify_password(user.password_hash, payload.password):
        log(db, "auth.login_failed", request=request, status="failed", meta={"email": payload.email[:120]})
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    user.last_login_at = dt.datetime.now(dt.timezone.utc)
    db.commit()
    log(db, "auth.login", user=user, request=request)
    return {"token": create_access_token(user), "user": serialize_user(user)}


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return serialize_user(user)


@router.patch("/me")
def update_me(payload: ProfileUpdate, request: Request, user: User = Depends(get_current_user),
              db: Session = Depends(get_db)):
    if is_demo_account(db, user):
        raise HTTPException(status_code=403, detail="The demo account is read-only. Sign in with an admin account to make changes.")
    for field, value in payload.model_dump(exclude_none=True).items():
        setattr(user, field, value)
    db.commit()
    log(db, "auth.profile_updated", user=user, request=request, entity_type="user", entity_id=user.id)
    return serialize_user(user)


@router.post("/change-password")
def change_password(payload: PasswordChange, request: Request, user: User = Depends(get_current_user),
                    db: Session = Depends(get_db)):
    if is_demo_account(db, user):
        # Its password is published on the login screen; letting it be changed would lock everyone out.
        raise HTTPException(status_code=403, detail="The demo account is read-only. Sign in with an admin account to make changes.")
    if not verify_password(user.password_hash, payload.current_password):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    user.password_hash = hash_password(payload.new_password)
    db.commit()
    log(db, "auth.password_changed", user=user, request=request, entity_type="user", entity_id=user.id)
    return {"ok": True}


@router.get("/users")
def list_users(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.query(User).order_by(User.created_at).all()
    return {"users": [serialize_user(u) for u in rows]}


@router.post("/users", status_code=201)
def create_user(payload: UserCreate, request: Request, admin: User = Depends(require_admin),
                db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="A user with this email already exists")
    user = User(
        email=email,
        full_name=payload.full_name,
        password_hash=hash_password(payload.password),
        role=payload.role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    log(db, "users.created", user=admin, request=request, entity_type="user", entity_id=user.id,
        meta={"role": user.role})
    return serialize_user(user)


@router.patch("/users/{user_id}")
def update_user(user_id: str, payload: UserUpdate, request: Request, admin: User = Depends(require_admin),
                db: Session = Depends(get_db)):
    target = db.get(User, user_id)
    if target is None:
        raise HTTPException(status_code=404, detail="User not found")
    for field, value in payload.model_dump(exclude_none=True).items():
        setattr(target, field, value)
    db.commit()
    log(db, "users.updated", user=admin, request=request, entity_type="user", entity_id=target.id,
        meta=payload.model_dump(exclude_none=True))
    return serialize_user(target)


def _demo_password() -> str:
    """A fresh password for the public demo account. Nobody types it: the login screen fetches it."""
    alphabet = string.ascii_letters + string.digits
    return "D" + "".join(secrets.choice(alphabet) for _ in range(19))


@router.get("/demo")
def demo_credentials(db: Session = Depends(get_db)):
    """The public demo login. It is meant to be readable: the login screen pre-fills it, and the
    account is read-only. Returns enabled=false when no demo account has been provisioned."""
    email = settings_service.get(db, "demo_login_email", "") or ""
    password = settings_service.get(db, "demo_login_password", "") or ""
    if not email or not password:
        return {"enabled": False}
    user = db.query(User).filter(User.email == email.strip().lower()).first()
    if user is None or not user.is_active:
        return {"enabled": False}
    return {"enabled": True, "email": email, "password": password, "role": user.role}


@router.post("/demo-account")
def provision_demo_account(request: Request, admin: User = Depends(require_admin),
                           db: Session = Depends(get_db)):
    """Create or rotate the read-only demo account. The password is generated here and stored
    encrypted; the public endpoint above is the only place it is handed out."""
    email = (settings_service.get(db, "demo_login_email", "") or "demo@ayat.local").strip().lower()
    password = _demo_password()
    user = db.query(User).filter(User.email == email).first()
    if user is None:
        user = User(email=email, full_name="Demo Viewer", role="viewer", is_active=True,
                    password_hash=hash_password(password))
        db.add(user)
    else:
        user.role = "viewer"
        user.is_active = True
        user.password_hash = hash_password(password)
    settings_service.set_value(db, "demo_login_password", password)
    db.commit()
    log(db, "auth.demo_account_provisioned", user=admin, request=request, entity_type="user",
        entity_id=user.id, meta={"email": email, "role": "viewer"})
    return {"ok": True, "email": email, "role": "viewer", "rotated": True}
