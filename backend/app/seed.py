"""Database seeding: users, settings defaults and starter knowledge base content."""
from __future__ import annotations

import logging

from sqlalchemy.orm import Session

from .config import settings
from .models import KbDocument, User
from .security import hash_password
from .services import kb as kb_service
from .services import settings_service

logger = logging.getLogger("ayat.seed")

SAMPLE_DOCUMENTS = [
    {
        "title": "ElectroPi company profile (starter content)",
        "category": "company_profile",
        "description": "Sample content shipped with the app. Replace it with approved ElectroPi material before relying on matching output.",
        "tags": ["electropi", "profile", "industrial"],
        "text": (
            "ElectroPi is an industrial technology partner that helps manufacturers and asset-heavy "
            "organisations digitise operations. We combine industrial engineering, software delivery and "
            "data analytics, working with plant, maintenance, quality and IT teams.\n\n"
            "Typical engagement model: a short operational assessment, a scoped pilot on one line or site, "
            "then a rollout programme with measurable KPIs agreed up front. Delivery teams are mixed "
            "engineering and software squads that work on site during assessment and remotely during build.\n\n"
            "We are strongest where operational data exists but is not used: maintenance history, quality "
            "records, energy meters, production logs and spreadsheet planning."
        ),
    },
    {
        "title": "ElectroPi products and services (starter content)",
        "category": "products_services",
        "description": "Sample content shipped with the app. Replace with approved service descriptions.",
        "tags": ["cmms", "maintenance", "quality", "energy", "dashboard"],
        "text": (
            "Service lines:\n"
            "1. Maintenance transformation: CMMS selection and implementation, preventive maintenance "
            "programme design, spare parts strategy, technician planning and mobile work execution.\n"
            "2. Operational intelligence: production and OEE dashboards, shift reporting, downtime "
            "analytics, and integration between shop-floor systems and management reporting.\n"
            "3. Quality and compliance: digital inspection and audit workflows, non-conformance tracking, "
            "traceability and document control.\n"
            "4. Energy and sustainability monitoring: metering data capture, consumption baselines, "
            "variance alerts and reporting for cost and compliance.\n"
            "5. Industrial data platform: data modelling, integration layer and API strategy for plant systems."
        ),
    },
    {
        "title": "Technical capabilities (starter content)",
        "category": "technical_capabilities",
        "description": "Sample content shipped with the app.",
        "tags": ["integration", "api", "data", "cloud", "on-premise"],
        "text": (
            "Engineering capabilities include solution architecture, backend services, web and mobile "
            "applications, integration with ERP and plant historians, and reporting layers. We deploy both "
            "on-premise for plants with strict network constraints and in cloud environments where the "
            "client allows it. We design for intermittent connectivity on the shop floor, offline-first "
            "mobile workflows and role-based access to operational data.\n\n"
            "Data work covers metric definition, data quality rules, master data alignment and dashboards "
            "built with the client's chosen BI tooling."
        ),
    },
    {
        "title": "Case study: multi-site maintenance programme (starter content)",
        "category": "case_studies",
        "description": "Sample case study shipped with the app. Replace with a real, approved case study.",
        "tags": ["case study", "maintenance", "multi-site"],
        "text": (
            "A multi-site food manufacturer ran maintenance on paper and spreadsheets. After a four-week "
            "assessment we implemented a CMMS across three plants, standardised asset registers and "
            "introduced preventive plans for critical equipment. The programme started with one pilot line, "
            "then rolled out plant by plant with a shared reporting model.\n\n"
            "Reported outcomes in the pilot: maintenance planning moved from reactive to scheduled work, "
            "spare parts visibility improved, and downtime reporting became consistent across shifts. "
            "All figures in a real case study must be verified with the client before external use."
        ),
    },
    {
        "title": "Competitive advantages (starter content)",
        "category": "competitive_advantages",
        "description": "Sample content shipped with the app.",
        "tags": ["positioning", "industrial", "engineering"],
        "text": (
            "ElectroPi differentiators: engineers who have worked in plants rather than only in software; "
            "delivery that starts from an operational assessment instead of a product pitch; measurable KPIs "
            "agreed before build; and systems designed to run with the client's existing teams and tools.\n\n"
            "We deliberately avoid large multi-year platform rewrites as a first step. The recommended path "
            "is a scoped pilot that proves value on one line, one site or one workflow."
        ),
    },
]


def seed_users(db: Session) -> None:
    if db.query(User).count():
        return
    db.add(User(
        email=settings.seed_admin_email,
        full_name="Ayat Administrator",
        password_hash=hash_password(settings.seed_admin_password),
        role="admin",
    ))
    db.add(User(
        email=settings.seed_analyst_email,
        full_name="Ayat Analyst",
        password_hash=hash_password(settings.seed_analyst_password),
        role="analyst",
    ))
    db.commit()
    logger.info("seeded default users")


def seed_knowledge_base(db: Session) -> None:
    if db.query(KbDocument).count():
        return
    admin = db.query(User).filter(User.role == "admin").first()
    for document in SAMPLE_DOCUMENTS:
        kb_service.create_document(
            db,
            user_id=admin.id if admin else "",
            title=document["title"],
            category=document["category"],
            text=document["text"],
            description=document["description"],
            tags=document["tags"],
            source_type="text",
        )
    logger.info("seeded starter knowledge base documents")


def seed_all(db: Session) -> None:
    settings.ensure_dirs()
    settings_service.seed_defaults(db)
    seed_users(db)
    try:
        seed_knowledge_base(db)
    except Exception:  # noqa: BLE001 - seeding must never block startup
        logger.exception("knowledge base seeding failed")
