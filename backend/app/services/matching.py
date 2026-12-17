"""Explainable AI business matching between external research and the ElectroPi knowledge base.

The score is a weighted sum of six documented components, each measured from stored records, so a
reviewer can reproduce it from the evidence shown in the UI.
"""
from __future__ import annotations

import re
from typing import Iterable, Optional

from sqlalchemy.orm import Session

from ..models import Claim, KbDocument, Match
from . import kb as kb_service
from .gemini import build_client, cosine, local_embed
from .labels import arabic_service_label

WEIGHTS = {
    "requirement_fit": 0.30,
    "capability_evidence": 0.20,
    "department_reachability": 0.15,
    "commercial_signals": 0.15,
    "data_confidence": 0.10,
    "strategic_fit": 0.10,
}

CRITERIA = [
    {
        "key": "requirement_fit",
        "weight": WEIGHTS["requirement_fit"],
        "en": "Requirement fit: how many researched customer challenges, technology signals, "
              "announced projects and expansion indicators have a strong semantic match with this offering.",
        "ar": "ملاءمة الاحتياج: عدد تحديات العميل والمؤشرات التقنية والمشاريع المعلنة ومؤشرات التوسع "
              "التي لها تطابق دلالي قوي مع هذا العرض.",
        "measure": "min(1, matched_requirement_claims / 3)",
    },
    {
        "key": "capability_evidence",
        "weight": WEIGHTS["capability_evidence"],
        "en": "Capability evidence: mean similarity of the three best matching knowledge-base chunks.",
        "ar": "إثبات القدرة: متوسط التشابه لأفضل ثلاث مقاطع من القاعدة المعرفية.",
        "measure": "min(1, mean(top3 chunk cosine similarity) / 0.35)",
    },
    {
        "key": "department_reachability",
        "weight": WEIGHTS["department_reachability"],
        "en": "Department reachability: share of departments named in the offering that also appear in "
              "the researched company's public structure.",
        "ar": "إمكانية الوصول للأقسام: نسبة الأقسام المذكورة في العرض والتي تظهر أيضاً في هيكل الشركة.",
        "measure": "matched_departments / offering_departments",
    },
    {
        "key": "commercial_signals",
        "weight": WEIGHTS["commercial_signals"],
        "en": "Commercial signals: count of verified expansion, recruitment, project or financial signals.",
        "ar": "المؤشرات التجارية: عدد مؤشرات التوسع والتوظيف والمشاريع أو المعلومات المالية الموثقة.",
        "measure": "min(1, commercial_claims / 3)",
    },
    {
        "key": "data_confidence",
        "weight": WEIGHTS["data_confidence"],
        "en": "Data confidence: average confidence of supporting claims, weighted by source validation.",
        "ar": "ثقة البيانات: متوسط ثقة الأدلة المدعومة، مرجحاً بحالة التحقق من المصدر.",
        "measure": "mean(claim confidence x validation weight)",
    },
    {
        "key": "strategic_fit",
        "weight": WEIGHTS["strategic_fit"],
        "en": "Strategic fit: overlap between the offering's target industries/tags and the company's industry.",
        "ar": "التوافق الاستراتيجي: التقاء القطاعات المستهدفة في العرض مع قطاع الشركة.",
        "measure": "token overlap(target_industries + tags, company industry)",
    },
]

REQUIREMENT_CATEGORIES = ("challenges", "expansion", "technology", "projects", "products_services")
COMMERCIAL_CATEGORIES = ("expansion", "news", "recruitment", "financials", "projects")
OFFERING_CATEGORIES = (
    "products_services",
    "technical_capabilities",
    "case_studies",
    "previous_projects",
    "competitive_advantages",
)

DEPARTMENT_KEYWORDS = {
    "operations": ["operation", "production", "throughput", "plant", "line", "shift", "تشغيل", "إنتاج"],
    "maintenance": ["maintenance", "reliability", "asset", "spare", "cmms", "breakdown", "صيانة", "أعطال"],
    "engineering": ["engineering", "design", "process", "automation", "هندسة", "تصميم"],
    "quality": ["quality", "qa", "qc", "compliance", "audit", "جودة", "مطابقة"],
    "technology": ["it ", "software", "platform", "data", "api", "integration", "تقنية", "بيانات"],
    "digital_transformation": ["digital", "transformation", "digitisation", "digitization", "تحول رقمي"],
    "procurement": ["procurement", "purchasing", "vendor", "supplier", "مشتريات", "موردين"],
    "executive": ["executive", "ceo", "board", "strategy", "قيادة", "استراتيجية"],
    "finance": ["finance", "cost", "budget", "roi", "مالية", "تكلفة"],
    "hr": ["hr", "human resources", "training", "موارد بشرية", "تدريب"],
}

VALIDATION_WEIGHT = {"validated": 1.0, "simulated": 0.5, "unverified": 0.35, "rejected": 0.0, "unvalidated": 0.4}


def score_components(
    *,
    requirement_matches: int,
    capability_similarity: float,
    department_coverage: float,
    commercial_signals: int,
    data_confidence: float,
    strategic_fit: float,
) -> dict:
    return {
        "requirement_fit": round(min(1.0, requirement_matches / 3.0), 4),
        "capability_evidence": round(max(0.0, min(1.0, capability_similarity)), 4),
        "department_reachability": round(max(0.0, min(1.0, department_coverage)), 4),
        "commercial_signals": round(min(1.0, commercial_signals / 3.0), 4),
        "data_confidence": round(max(0.0, min(1.0, data_confidence)), 4),
        "strategic_fit": round(max(0.0, min(1.0, strategic_fit)), 4),
    }


def compute_score(components: dict) -> float:
    total = sum(WEIGHTS[key] * float(components.get(key, 0.0)) for key in WEIGHTS)
    return round(total * 100, 1)


def priority_for(score: float) -> str:
    if score >= 75:
        return "high"
    if score >= 55:
        return "medium"
    return "low"


def _tokens(text: str) -> set[str]:
    return {t for t in re.findall(r"[\w\u0600-\u06FF]+", (text or "").lower()) if len(t) > 3}


def _service_name(title: str) -> str:
    """The offering's name without a marker that only made sense inside the document list."""
    cleaned = re.sub(r"\s*\((?:starter content|starter|sample|demo)\)\s*$", "", title or "", flags=re.I)
    return (cleaned or title or "").strip()


def _departments_in(text: str) -> set[str]:
    lowered = f" {(text or '').lower()} "
    found = set()
    for department, keywords in DEPARTMENT_KEYWORDS.items():
        if any(keyword in lowered for keyword in keywords):
            found.add(department)
    return found


def build_matches(
    db: Session,
    *,
    run_id: str,
    company_id: str,
    company_industry: str,
    claims: list[Claim],
    client=None,
    top_documents: int = 6,
) -> list[Match]:
    client = client or build_client(db)
    requirement_claims = [c for c in claims if c.category in REQUIREMENT_CATEGORIES]
    commercial_claims = [c for c in claims if c.category in COMMERCIAL_CATEGORIES]
    requirement_text = " ".join(c.statement for c in requirement_claims)[:4000]
    if not requirement_text:
        requirement_text = " ".join(c.statement for c in claims)[:4000]

    documents = (
        db.query(KbDocument)
        .filter(KbDocument.status == "ready")
        .filter(KbDocument.category.in_(OFFERING_CATEGORIES))
        .all()
    )
    if not documents:
        documents = db.query(KbDocument).filter(KbDocument.status == "ready").all()
    if not documents:
        return []

    try:
        requirement_vector = client.embed([requirement_text])[0]
    except Exception:  # noqa: BLE001
        requirement_vector = local_embed([requirement_text])[0]

    claim_vectors: dict[str, list[float]] = {}
    if requirement_claims:
        try:
            vectors = client.embed([c.statement for c in requirement_claims])
        except Exception:  # noqa: BLE001
            vectors = local_embed([c.statement for c in requirement_claims])
        claim_vectors = {c.id: v for c, v in zip(requirement_claims, vectors)}

    company_departments = set()
    for claim in claims:
        company_departments |= _departments_in(claim.statement)

    results: list[Match] = []
    for document in documents[:top_documents]:
        chunks = kb_service.latest_chunks(db, document.id)
        if not chunks:
            continue
        similarities = []
        for chunk in chunks:
            try:
                vector = chunk.embedding or []
                similarities.append(cosine(requirement_vector, vector))
            except Exception:  # noqa: BLE001
                similarities.append(0.0)
        similarities.sort(reverse=True)
        capability_similarity = (sum(similarities[:3]) / max(1, len(similarities[:3]))) / 0.35

        matched_requirements = []
        for claim in requirement_claims:
            claim_vector = claim_vectors.get(claim.id)
            if not claim_vector:
                continue
            best = max((cosine(claim_vector, chunk.embedding or []) for chunk in chunks), default=0.0)
            if best >= 0.20:
                matched_requirements.append(claim)
        if not matched_requirements:
            matched_requirements = [c for c in requirement_claims if _overlap(c.statement, document.title)][:3]

        doc_text = " ".join(chunk.text for chunk in chunks)[:6000]
        offering_departments = _departments_in(doc_text) or {"operations"}
        shared = offering_departments & company_departments
        if company_departments:
            coverage = len(shared) / max(1, len(offering_departments))
        else:
            coverage = 0.3  # no department evidence in research: neutral, documented uncertainty

        evidence_claims = matched_requirements[:3] or requirement_claims[:2]
        confidence_values = [
            (claim.confidence or 0.0) * VALIDATION_WEIGHT.get(claim.validation_status, 0.4)
            for claim in evidence_claims
        ]
        data_confidence = sum(confidence_values) / len(confidence_values) if confidence_values else 0.2

        target_tokens = _tokens(f"{document.title} {document.description} {' '.join(document.tags or [])}")
        industry_tokens = _tokens(company_industry or "")
        strategic_fit = (len(target_tokens & industry_tokens) / len(industry_tokens)) if industry_tokens else 0.3

        components = score_components(
            requirement_matches=len(matched_requirements),
            capability_similarity=capability_similarity,
            department_coverage=coverage,
            commercial_signals=len(commercial_claims),
            data_confidence=data_confidence,
            strategic_fit=strategic_fit,
        )
        score = compute_score(components)
        department = sorted(shared)[0] if shared else (sorted(offering_departments)[0] if offering_departments else "")

        top_chunks = sorted(zip(similarities, chunks), key=lambda item: item[0], reverse=True)[:2]
        match = Match(
            run_id=run_id,
            company_id=company_id,
            service=_service_name(document.title),
            document_id=document.id,
            score=score,
            breakdown=components,
            evidence=[
                {
                    "claim_id": claim.id,
                    "statement": claim.statement,
                    "source_url": claim.source_url,
                    "confidence": claim.confidence,
                    "type": claim.claim_type,
                    "validation_status": claim.validation_status,
                    "category": claim.category,
                }
                for claim in evidence_claims
            ],
            kb_refs=[
                {
                    "document_id": document.id,
                    "document_title": document.title,
                    "chunk_id": chunk.id,
                    "ordinal": chunk.ordinal,
                    "score": round(float(similarity), 4),
                    "excerpt": chunk.text[:400],
                }
                for similarity, chunk in top_chunks
            ],
            department=department,
            priority=priority_for(score),
            rationale=(
                f"{document.title} scored {score}/100: requirement fit {components['requirement_fit']:.2f}, "
                f"capability evidence {components['capability_evidence']:.2f}, "
                f"department reachability {components['department_reachability']:.2f}, "
                f"commercial signals {components['commercial_signals']:.2f}, "
                f"data confidence {components['data_confidence']:.2f}, "
                f"strategic fit {components['strategic_fit']:.2f}."
            ),
            rationale_ar=(
                f"{arabic_service_label(document.title)}: النتيجة {score}/100 — ملاءمة الاحتياج {components['requirement_fit']:.2f}، "
                f"إثبات القدرة {components['capability_evidence']:.2f}، "
                f"الوصول إلى الإدارة {components['department_reachability']:.2f}، "
                f"المؤشرات التجارية {components['commercial_signals']:.2f}، "
                f"ثقة البيانات {components['data_confidence']:.2f}، "
                f"الملاءمة الاستراتيجية {components['strategic_fit']:.2f}."
            ),
            risks=_risks(components, evidence_claims),
            missing_info=_missing_info(claims),
        )
        db.add(match)
        results.append(match)

    db.commit()
    results.sort(key=lambda m: m.score or 0, reverse=True)
    return results


def _overlap(statement: str, title: str) -> bool:
    return bool(_tokens(statement) & _tokens(title))


def _risks(components: dict, evidence: Iterable[Claim]) -> list[str]:
    risks = []
    if components["data_confidence"] < 0.5:
        risks.append("Supporting evidence is weak or unverified; validate before quoting externally.")
    if components["requirement_fit"] < 0.34:
        risks.append("Few researched requirements map to this offering; the need may be hypothetical.")
    if not any((claim.validation_status == "validated") for claim in evidence):
        risks.append("No claim behind this match carries a validated source.")
    return risks


def _missing_info(claims: list[Claim]) -> list[str]:
    missing = sorted({c.category for c in claims if c.claim_type == "unavailable"})
    if not any(c.category == "leadership" for c in claims if c.claim_type != "unavailable"):
        missing.append("leadership")
    return sorted(set(missing))
