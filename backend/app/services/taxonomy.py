"""Research taxonomy shared by the pipeline, matching engine and UI."""
from __future__ import annotations

CLAIM_CATEGORIES = [
    "identity",
    "history",
    "ownership",
    "industry",
    "products_services",
    "branches_facilities",
    "markets",
    "financials",
    "leadership",
    "org_structure",
    "technology",
    "projects",
    "challenges",
    "expansion",
    "competitors",
    "trends",
    "social_presence",
    "linkedin",
    "youtube",
    "media",
    "documents",
    "contact_channels",
    "news",
    "recruitment",
]

CATEGORY_LABELS = {
    "identity": {"ar": "الهوية", "en": "Identity"},
    "history": {"ar": "التاريخ", "en": "History"},
    "ownership": {"ar": "الملكية", "en": "Ownership"},
    "industry": {"ar": "القطاع", "en": "Industry"},
    "products_services": {"ar": "المنتجات والخدمات", "en": "Products & services"},
    "branches_facilities": {"ar": "الفروع والمصانع", "en": "Branches & facilities"},
    "markets": {"ar": "الأسواق", "en": "Markets"},
    "financials": {"ar": "المعلومات المالية", "en": "Financials"},
    "leadership": {"ar": "القيادة", "en": "Leadership"},
    "org_structure": {"ar": "الهيكل التنظيمي", "en": "Org structure"},
    "technology": {"ar": "البنية التقنية", "en": "Technology"},
    "projects": {"ar": "المشاريع المعلنة", "en": "Announced projects"},
    "challenges": {"ar": "التحديات", "en": "Challenges"},
    "expansion": {"ar": "مؤشرات التوسع", "en": "Expansion signals"},
    "competitors": {"ar": "المنافسون", "en": "Competitors"},
    "trends": {"ar": "اتجاهات القطاع", "en": "Industry trends"},
    "social_presence": {"ar": "الحضور الاجتماعي", "en": "Social presence"},
    "linkedin": {"ar": "لينكدإن", "en": "LinkedIn"},
    "youtube": {"ar": "يوتيوب", "en": "YouTube"},
    "media": {"ar": "الصور والشعار", "en": "Images & logo"},
    "documents": {"ar": "المستندات", "en": "Documents"},
    "contact_channels": {"ar": "قنوات التواصل", "en": "Contact channels"},
    "news": {"ar": "الأخبار", "en": "Recent news"},
    "recruitment": {"ar": "التوظيف", "en": "Recruitment"},
}

KB_CATEGORIES = [
    "company_profile",
    "products_services",
    "technical_capabilities",
    "case_studies",
    "previous_projects",
    "pricing",
    "target_industries",
    "competitive_advantages",
    "marketing_materials",
    "technical_documentation",
]

KB_CATEGORY_LABELS = {
    "company_profile": {"ar": "ملف الشركة", "en": "Company profile"},
    "products_services": {"ar": "المنتجات والخدمات", "en": "Products & services"},
    "technical_capabilities": {"ar": "القدرات التقنية", "en": "Technical capabilities"},
    "case_studies": {"ar": "حالات دراسية", "en": "Case studies"},
    "previous_projects": {"ar": "مشاريع سابقة", "en": "Previous projects"},
    "pricing": {"ar": "التسعير", "en": "Pricing"},
    "target_industries": {"ar": "القطاعات المستهدفة", "en": "Target industries"},
    "competitive_advantages": {"ar": "الميزة التنافسية", "en": "Competitive advantages"},
    "marketing_materials": {"ar": "مواد تسويقية", "en": "Marketing materials"},
    "technical_documentation": {"ar": "توثيق تقني", "en": "Technical documentation"},
}

DEPARTMENTS = [
    "executive", "technology", "operations", "procurement", "maintenance",
    "engineering", "digital_transformation", "quality", "finance", "hr",
]

DEPTHS = {
    "quick": {"calls": 1, "max_tokens": 24000, "label": {"ar": "سريع", "en": "Quick"}},
    "deep": {"calls": 2, "max_tokens": 16000, "label": {"ar": "عميق", "en": "Deep"}},
    "advanced": {"calls": 3, "max_tokens": 16000, "label": {"ar": "متقدم", "en": "Advanced"}},
}

STAGES = [
    "identification",
    "planning",
    "grounding",
    "source_validation",
    "profile",
    "knowledge_retrieval",
    "matching",
    "decision_makers",
    "enrichment",
    "strategy",
    "report",
]

STAGE_LABELS = {
    "identification": {"ar": "تحديد هوية الشركة", "en": "Company identification"},
    "planning": {"ar": "تخطيط البحث", "en": "Research planning"},
    "grounding": {"ar": "البحث المدعوم بمصادر", "en": "Google Search grounding"},
    "source_validation": {"ar": "التحقق من المصادر", "en": "Source validation"},
    "profile": {"ar": "ملف الشركة", "en": "Company profile"},
    "knowledge_retrieval": {"ar": "استرجاع المعرفة", "en": "Knowledge retrieval"},
    "matching": {"ar": "المطابقة الذكية", "en": "AI business matching"},
    "decision_makers": {"ar": "جهات اتخاذ القرار", "en": "Decision makers"},
    "enrichment": {"ar": "إثراء جهات الاتصال", "en": "Contact enrichment"},
    "strategy": {"ar": "الاستراتيجية البيعية", "en": "Sales strategy"},
    "report": {"ar": "توليد التقرير", "en": "Report generation"},
}
