"""Pydantic request models."""
from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=200)


class ProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, max_length=200)
    locale: Optional[Literal["ar", "en"]] = None
    theme: Optional[Literal["light", "dark", "system"]] = None


class PasswordChange(BaseModel):
    current_password: str
    new_password: str = Field(min_length=10, max_length=200)


class UserCreate(BaseModel):
    email: str = Field(min_length=5, max_length=255)
    password: str = Field(min_length=10, max_length=200)
    full_name: str = ""
    role: Literal["admin", "analyst", "viewer"] = "analyst"


class UserUpdate(BaseModel):
    role: Optional[Literal["admin", "analyst", "viewer"]] = None
    is_active: Optional[bool] = None
    full_name: Optional[str] = None


class ResearchCreate(BaseModel):
    company_name: str = Field(min_length=2, max_length=300)
    country: str = Field(default="", max_length=120)
    website: str = Field(default="", max_length=500)
    depth: Literal["quick", "deep", "advanced"] = "quick"


class RetryRequest(BaseModel):
    stage: Optional[str] = None


class KbTextCreate(BaseModel):
    title: str = Field(min_length=2, max_length=300)
    category: str = "company_profile"
    description: str = ""
    tags: list[str] = []
    language: Literal["ar", "en"] = "en"
    text: str = Field(min_length=20)


class KbUrlImport(BaseModel):
    url: str = Field(min_length=8, max_length=1000)
    title: str = ""
    category: str = "company_profile"
    description: str = ""
    tags: list[str] = []


class KbUpdate(BaseModel):
    title: Optional[str] = None
    category: Optional[str] = None
    description: Optional[str] = None
    tags: Optional[list[str]] = None


class EnrichmentCreate(BaseModel):
    decision_maker_ids: list[str] = []


class ExportRequest(BaseModel):
    format: Literal["html", "pdf", "xlsx", "docx", "json"] = "html"
    locale: Literal["ar", "en"] = "en"
    include_contacts: bool = False


class SettingsUpdate(BaseModel):
    values: dict[str, str] = {}


class KeyUpdate(BaseModel):
    api_key: str = Field(min_length=8, max_length=400)


class CompareRequest(BaseModel):
    company_ids: list[str] = Field(min_length=2, max_length=5)
