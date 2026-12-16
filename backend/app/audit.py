"""Audit logging helper."""
from __future__ import annotations

from typing import Any, Optional

from fastapi import Request
from sqlalchemy.orm import Session

from .models import AuditLog, User


def log(
    db: Session,
    action: str,
    *,
    user: Optional[User] = None,
    entity_type: str = "",
    entity_id: str = "",
    request: Optional[Request] = None,
    status: str = "ok",
    meta: Optional[dict[str, Any]] = None,
    commit: bool = True,
) -> AuditLog:
    entry = AuditLog(
        action=action,
        user_id=getattr(user, "id", "") or "",
        user_email=getattr(user, "email", "") or "",
        entity_type=entity_type,
        entity_id=str(entity_id or ""),
        ip=(request.client.host if request and request.client else ""),
        status=status,
        meta=meta or {},
    )
    db.add(entry)
    if commit:
        db.commit()
    return entry
