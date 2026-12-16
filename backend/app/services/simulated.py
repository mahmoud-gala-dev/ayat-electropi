"""Deterministic simulated provider output for tests and offline demos.

Every item produced here is explicitly labelled ``simulated``: source URLs use the reserved
``simulation.local`` host and the run record carries ``simulated = True``. Nothing from this
module is ever presented as a verified fact.
"""
from __future__ import annotations

import hashlib
from typing import Any

INDUSTRIES = [
    ("food_and_beverage", {"ar": "الأغذية والمشروبات", "en": "Food & Beverage"}),
    ("healthcare", {"ar": "الرعاية الصحية", "en": "Healthcare"}),
    ("technology", {"ar": "التكنولوجيا", "en": "Technology"}),
    ("manufacturing", {"ar": "التصنيع", "en": "Manufacturing"}),
    ("retail", {"ar": "التجزئة", "en": "Retail"}),
]


def _pick(name: str, options: list, offset: int = 0):
    digest = hashlib.sha256(f"{name}:{offset}".encode("utf-8")).hexdigest()
    return options[int(digest[:8], 16) % len(options)]


def _source(name: str, slug: str, path: str) -> str:
    token = hashlib.sha256(f"{name}:{path}".encode("utf-8")).hexdigest()[:10]
    return f"https://simulation.local/{slug}/{path}/{token}"


def _claim(name: str, slug: str, category: str, statement: str, ctype: str, confidence: float) -> dict:
    return {
        "statement": statement,
        "source_url": _source(name, slug, category),
        "source_title": f"Simulated reference - {category}",
        "confidence": confidence,
        "type": ctype,
        "category": category,
    }


def research(name: str, country: str, website: str) -> dict[str, Any]:
    slug = "".join(ch for ch in name.lower() if ch.isalnum())[:24] or "company"
    industry_key, industry_label = _pick(name, INDUSTRIES)
    place = country or _pick(name, ["Egypt", "Saudi Arabia", "United Arab Emirates"], 1)
    claims: list[dict] = []
    sections: dict[str, list[dict]] = {}

    def add(category: str, statement: str, ctype: str = "inference", confidence: float = 0.55) -> None:
        item = _claim(name, slug, category, statement, ctype, confidence)
        claims.append(item)
        sections.setdefault(category, []).append(item)

    add("identity", f"{name} is a company active in the {industry_label['en']} sector, operating in {place}.",
        "inference", 0.6)
    add("industry", f"{name} is associated with the {industry_label['en']} industry.", "inference", 0.6)
    add("products_services", f"{name} appears to offer packaged consumer products in its home market.", "inference", 0.5)
    add("products_services", f"{name} product lines look comparable to regional competitors in {industry_label['en']}.", "inference", 0.45)
    add("branches_facilities", f"{name} likely operates production or distribution facilities in {place}.", "estimate", 0.4)
    add("markets", f"{name} appears to serve customers in {place} and neighbouring markets.", "inference", 0.45)
    add("financials", f"Public financial disclosure for {name} was not located in this simulated run.", "unavailable", 0.1)
    add("leadership", f"Named leadership for {name} could not be verified in this simulated run.", "unavailable", 0.1)
    add("technology", f"{name} may be modernising operational reporting and quality tracking.", "inference", 0.4)
    add("projects", f"No announced projects for {name} were verifiable in this simulated run.", "unavailable", 0.1)
    add("challenges", f"{name} likely faces pressure on operational cost and quality consistency.", "inference", 0.45)
    add("expansion", f"{name} shows possible expansion interest in additional distribution channels.", "inference", 0.4)
    add("competitors", f"{name} competes with regional players in {industry_label['en']}.", "inference", 0.45)
    add("trends", f"{industry_label['en']} buyers increasingly ask for digital quality and maintenance reporting.", "inference", 0.5)
    add("social_presence", f"{name} has a public web presence referenced in this simulated run.", "inference", 0.4)
    add("contact_channels", f"{name} publishes general contact channels on its website.", "inference", 0.35)
    add("news", f"No recent news items for {name} were verifiable in this simulated run.", "unavailable", 0.1)
    add("recruitment", f"{name} may be hiring for operations and technical roles.", "inference", 0.35)

    roles = [
        {"role_title": "Chief Executive Officer", "department": "executive", "seniority": "c_level",
         "why_relevant": "Commercial sponsor for cross-department improvement programs."},
        {"role_title": "Operations Director", "department": "operations", "seniority": "director",
         "why_relevant": "Owns plant throughput and cost outcomes."},
        {"role_title": "Maintenance Manager", "department": "maintenance", "seniority": "manager",
         "why_relevant": "Owns equipment reliability and maintenance planning."},
        {"role_title": "Head of Digital Transformation", "department": "digital_transformation", "seniority": "head",
         "why_relevant": "Owns digitisation roadmap and vendor selection."},
        {"role_title": "Procurement Manager", "department": "procurement", "seniority": "manager",
         "why_relevant": "Controls vendor onboarding and purchasing process."},
        {"role_title": "Quality Assurance Manager", "department": "quality", "seniority": "manager",
         "why_relevant": "Accountable for compliance and audit readiness."},
    ]
    for role in roles:
        role["source_url"] = _source(name, slug, "roles")
        role["verification_status"] = "simulated"

    return {
        "company": {
            "canonical_name": name,
            "website": website or _source(name, slug, "home"),
            "country": place,
            "industry": industry_label["en"],
            "summary": (
                f"Simulated profile for {name}: {industry_label['en']} company operating in {place}. "
                "Generated by the offline simulator because no Gemini API key is configured."
            ),
        },
        "claims": claims,
        "sections": sections,
        "decision_maker_roles": roles,
        "unavailable": [],
        "grounding_chunks": [
            {"url": item["source_url"], "title": item["source_title"]}
            for item in claims if item["type"] != "unavailable"
        ],
        "queries": [f"{name} {place} company profile"],
        "simulated": True,
        "usage": {"tokens_in": 0, "tokens_out": 0},
    }


def strategy(company: str, services: list[str]) -> dict[str, Any]:
    return {
        "executive_overview": f"Simulated strategy outline for {company}.",
        "why_prospect": [
            "Operational cost and quality pressure create demand for measured improvement programs.",
            "Multi-site operations usually need consistent reporting across plants.",
        ],
        "opportunities": [
            {"title": f"{service} readiness", "detail": "Simulated opportunity derived from the knowledge base match."}
            for service in services[:4]
        ],
        "recommended_services": services[:4],
        "target_departments": ["operations", "maintenance", "digital_transformation"],
        "conversation_starters": [
            "Ask how maintenance planning is measured across sites today.",
            "Ask which reporting the operations team still builds manually.",
        ],
        "email_drafts": [],
        "meeting_prep": ["Confirm plant count and current systems.", "Identify who signs off on vendor onboarding."],
        "objections": [
            {"objection": "We already have a system for this.", "response": "Ask what it does not cover today."}
        ],
        "follow_up": ["Share a relevant case study.", "Offer a short technical call."],
        "next_actions": ["Validate decision maker roles.", "Prepare a scoped pilot proposal."],
        "confidence": {"level": "low", "notes": "Simulated output; no live model or sources were used."},
        "simulated": True,
    }
