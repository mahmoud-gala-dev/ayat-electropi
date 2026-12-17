"""Fill a company's city from its own cited claims.

The map must never invent a location, so this reads the claims already stored for the company's runs
and only sets a city when the text names exactly one city we know. Anything ambiguous stays empty and
the company is listed as unknown on the map.
"""
from __future__ import annotations

import re

from sqlalchemy.orm import Session

from ..models import Claim, Company, ResearchRun

# The same city set the frontend plots, so a value written here always lands on the map.
CITY_NAMES: dict[str, tuple[str, ...]] = {
    "Cairo": ("cairo", "القاهرة"),
    "New Cairo": ("new cairo", "القاهرة الجديدة"),
    "Giza": ("giza", "الجيزة"),
    "6th of October": ("6th of october", "sixth of october", "السادس من أكتوبر"),
    "Sheikh Zayed": ("sheikh zayed", "الشيخ زايد"),
    "Alexandria": ("alexandria", "الإسكندرية", "الاسكندرية"),
    "Borg El Arab": ("borg el arab", "برج العرب"),
    "Tanta": ("tanta", "طنطا"),
    "Mansoura": ("mansoura", "المنصورة"),
    "Damietta": ("damietta", "دمياط"),
    "Kafr El Dawwar": ("kafr el dawwar", "كفر الدوار"),
    "Damanhour": ("damanhour", "دمنهور"),
    "Kafr El Sheikh": ("kafr el sheikh", "كفر الشيخ"),
    "Zagazig": ("zagazig", "الزقازيق"),
    "Banha": ("banha", "بنها"),
    "Menouf": ("menouf", "منوف"),
    "10th of Ramadan": ("10th of ramadan", "tenth of ramadan", "العاشر من رمضان"),
    "Sadat City": ("sadat city", "مدينة السادات"),
    "El Obour": ("el obour", "العبور"),
    "Ismailia": ("ismailia", "الإسماعيلية"),
    "Suez": ("suez", "السويس"),
    "Port Said": ("port said", "بورسعيد"),
    "Beni Suef": ("beni suef", "بني سويف"),
    "Fayoum": ("fayoum", "الفيوم"),
    "Minya": ("minya", "المنيا"),
    "Assiut": ("assiut", "أسيوط"),
    "Sohag": ("sohag", "سوهاج"),
    "Qena": ("qena", "قنا"),
    "Luxor": ("luxor", "الأقصر"),
    "Aswan": ("aswan", "أسوان"),
    "Hurghada": ("hurghada", "الغردقة"),
    "Sharm El Sheikh": ("sharm el sheikh", "شرم الشيخ"),
    "Marsa Matrouh": ("marsa matrouh", "مرسى مطروح"),
}


def _cities_in(text: str) -> set[str]:
    found: set[str] = set()
    lowered = (text or "").lower()
    if not lowered:
        return found
    for city, names in CITY_NAMES.items():
        for name in names:
            if re.search(rf"(?<![\w]){re.escape(name)}(?![\w])", lowered):
                found.add(city)
                break
    return found


def backfill_company_city(db: Session, company: Company) -> str:
    """Set the city when the company's own claims name exactly one. Returns the value written."""
    if (company.city or "").strip():
        return company.city
    runs = db.query(ResearchRun).filter(ResearchRun.company_id == company.id).all()
    run_ids = [run.id for run in runs]
    if not run_ids:
        return ""
    claims = db.query(Claim).filter(Claim.run_id.in_(run_ids)).all()
    found: set[str] = set()
    for claim in claims:
        found |= _cities_in(claim.statement or "")
        found |= _cities_in(getattr(claim, "statement_ar", "") or "")
        if len(found) > 1:
            break
    if len(found) == 1:
        company.city = next(iter(found))
        db.commit()
        return company.city
    return ""
