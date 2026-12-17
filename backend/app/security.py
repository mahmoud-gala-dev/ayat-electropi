"""Password hashing, JWT auth, role checks and secret encryption."""
from __future__ import annotations

import base64
import datetime as dt
import hashlib
from typing import Iterable

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError, VerifyMismatchError
from cryptography.fernet import Fernet, InvalidToken
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .config import settings
from .db import get_db
from .models import User

_hasher = PasswordHasher()
ROLES = ("admin", "analyst", "viewer")
bearer = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except (VerifyMismatchError, VerificationError, Exception):
        return False


def _fernet() -> Fernet:
    digest = hashlib.sha256(settings.secret_key.encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt_secret(value: str) -> str:
    return _fernet().encrypt(value.encode("utf-8")).decode("ascii")


def decrypt_secret(value: str) -> str:
    if not value:
        return ""
    try:
        return _fernet().decrypt(value.encode("ascii")).decode("utf-8")
    except (InvalidToken, ValueError):
        return ""


def create_access_token(user: User) -> str:
    now = dt.datetime.now(dt.timezone.utc)
    payload = {
        "sub": user.id,
        "email": user.email,
        "role": user.role,
        "iat": int(now.timestamp()),
        "exp": int((now + dt.timedelta(minutes=settings.jwt_ttl_minutes)).timestamp()),
    }
    return jwt.encode(payload, settings.secret_key, algorithm="HS256")


def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, settings.secret_key, algorithms=["HS256"])
    except jwt.PyJWTError as exc:  # pragma: no cover - defensive
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token") from exc


def get_current_user(
    request: Request,
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    token = None
    if creds is not None:
        token = creds.credentials
    if not token:
        header = request.headers.get("authorization", "")
        if header.lower().startswith("bearer "):
            token = header[7:].strip()
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    payload = decode_token(token)
    user = db.get(User, payload.get("sub"))
    if user is None or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found or inactive")
    return user


def require_roles(*roles: Iterable[str]):
    allowed = {r for r in roles}

    def _dep(user: User = Depends(get_current_user)) -> User:
        if allowed and user.role not in allowed:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions")
        return user

    return _dep


require_admin = require_roles("admin")
require_writer = require_roles("admin", "analyst")
require_any = require_roles("admin", "analyst", "viewer")


def is_demo_account(db: Session, user: User) -> bool:
    """True when this user is the public demo login, which is published on the login screen."""
    from .services import settings_service

    configured = (settings_service.get(db, "demo_login_email", "") or "demo@ayat.local").strip().lower()
    return bool(configured) and (user.email or "").strip().lower() == configured


def require_write_access(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> User:
    """A writer who is not the published demo login.

    The demo account is handed out on the public login screen, so anything it can write is open to
    anyone with the URL. It is checked first, so a visitor sees why they cannot save anything
    instead of a bare permission error, and the check holds even if the role is changed back.
    """
    if is_demo_account(db, user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="The demo account is read-only. Sign in with an admin account to make changes.",
        )
    if user.role not in {"admin", "analyst"}:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions")
    return user


def enforce_demo_read_only(db: Session) -> bool:
    """Keep the published demo login on the read-only role, whatever its row says.

    It runs at startup so a demo account created before the role was tightened cannot keep writing.
    Returns True when the row had to be changed.
    """
    from .models import User as _User
    from .services import settings_service

    configured = (settings_service.get(db, "demo_login_email", "") or "demo@ayat.local").strip().lower()
    if not configured:
        return False
    user = db.query(_User).filter(_User.email == configured).first()
    if user is None or user.role == "viewer":
        return False
    user.role = "viewer"
    db.commit()
    return True
