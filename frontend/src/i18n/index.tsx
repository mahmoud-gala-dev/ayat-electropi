import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { getLocale, setLocale } from '../api/client'

type Locale = 'ar' | 'en'
type Dict = Record<string, [string, string]>

const DICT: Dict = {
  'app.name': ['آيات إلكتروبي', 'Ayat ElectroPi'],
  'app.tagline': ['من ذكاء الشركات إلى الفرص البيعية', 'From Company Intelligence to Sales Opportunities'],
  'nav.dashboard': ['الرئيسية', 'Dashboard'],
  'nav.research': ['بحث عن شركة', 'Company Research'],
  'nav.knowledge': ['القاعدة المعرفية', 'Knowledge Base'],
  'nav.matching': ['المقارنة والتحليل', 'AI Matching'],
  'nav.contacts': ['جهات الاتصال', 'Contacts'],
  'nav.reports': ['التقارير والتصدير', 'Reports & Export'],
  'nav.settings': ['الإعدادات', 'Settings'],
  'nav.history': ['سجل الأبحاث', 'Research History'],
  'nav.compare': ['مقارنة الشركات', 'Company Comparison'],
  'nav.opportunities': ['الفرص البيعية', 'Sales Opportunities'],
  'nav.strategist': ['الاستراتيجية البيعية', 'Sales Strategist'],
  'nav.usage': ['الاستخدام والتكلفة', 'Usage & Cost'],
  'nav.audit': ['سجل النشاط', 'Activity & Audit'],
  'nav.documents': ['إدارة المستندات', 'Document Management'],
  'common.search': ['بحث', 'Search'],
  'common.save': ['حفظ', 'Save'],
  'common.cancel': ['إلغاء', 'Cancel'],
  'common.delete': ['حذف', 'Delete'],
  'common.close': ['إغلاق', 'Close'],
  'common.retry': ['إعادة المحاولة', 'Retry'],
  'common.loading': ['جارٍ التحميل…', 'Loading…'],
  'common.empty': ['لا توجد بيانات بعد', 'Nothing here yet'],
  'common.error': ['حدث خطأ', 'Something went wrong'],
  'common.open': ['فتح', 'Open'],
  'common.copy': ['نسخ', 'Copy'],
  'common.export': ['تصدير', 'Export'],
  'common.rerun': ['إعادة التحليل', 'Re-run research'],
  'common.all': ['الكل', 'All'],
  'common.score': ['الدرجة', 'Score'],
  'common.status': ['الحالة', 'Status'],
  'common.company': ['الشركة', 'Company'],
  'common.country': ['الدولة', 'Country'],
  'common.website': ['الموقع', 'Website'],
  'common.industry': ['القطاع', 'Industry'],
  'common.date': ['التاريخ', 'Date'],
  'common.actions': ['إجراءات', 'Actions'],
  'common.simulated': ['بيانات محاكاة', 'Simulated data'],
  'common.blocked': ['متوقف (BLOCKED)', 'Blocked'],
  'common.done': ['تم', 'Done'],
  'common.warning': ['تحذير', 'Warning'],
  'common.failed': ['فشل', 'Failed'],
  'splash.launching': ['جاري تشغيل آيات إلكتروني …', 'Launching Ayat ElectroPi …'],
  'splash.skip': ['تخطي', 'Skip'],
  'splash.connecting': ['الاتصال بالخدمة', 'Connecting to the service'],
  'splash.session': ['التحقق من الجلسة', 'Checking your session'],
  'splash.catalogue': ['تحميل قائمة القدرات', 'Loading capabilities'],
  'splash.ready': ['جاهز', 'Ready'],
  'login.title': ['تسجيل الدخول', 'Sign in'],
  'login.email': ['البريد الإلكتروني', 'Email'],
  'login.password': ['كلمة المرور', 'Password'],
  'login.submit': ['دخول', 'Sign in'],
  'login.api': ['عنوان الخدمة', 'Service URL'],
  'login.hint': ['استخدم حساب العرض للقراءة فقط، أو حسابك الإداري', 'Use the read-only demo account, or your own admin account'],
  'dash.overview': ['نظرة عامة', 'Overview'],
  'dash.companies': ['الشركات التي تم تحليلها', 'Researched Companies'],
  'dash.contacts': ['جهات الاتصال', 'Discovered Contacts'],
  'dash.opportunities': ['الفرص البيعية', 'Sales Opportunities'],
  'dash.avgScore': ['متوسط التطابق', 'Avg Match Score'],
  'dash.bySector': ['الفرص حسب القطاع', 'Opportunities by Sector'],
  'dash.byService': ['الفرص حسب الخدمة', 'Opportunities by Service'],
  'dash.recent': ['أحدث التقارير', 'Recent Reports'],
  'dash.activity': ['النشاط الأخير', 'Recent activity'],
  'dash.costs': ['التكلفة', 'Research costs'],
  'dash.workflow': ['مراحل العمل الذكية', 'Research Workflow'],
  'dash.researchCta': ['ابحث عن شركة', 'Research a Company'],
  'dash.start': ['بدء البحث', 'Start Research'],
  'dash.placeholder': ['أدخل اسم الشركة (مثال: شركة ليبتون للشاي)', 'Enter company name (e.g., Lipton Tea Company)'],
  'dash.emptyTitle': ['ابدأ أول بحث', 'Start your first research'],
  'dash.emptyBody': ['أدخل اسم شركة لبناء أول ملف مبيعات مبني على أدلة.', 'Enter a company name to build your first evidence-based sales profile.'],
  'new.title': ['بحث جديد', 'New company research'],
  'new.depth': ['عمق البحث', 'Research depth'],
  'new.submit': ['ابدأ البحث', 'Start research'],
  'progress.title': ['تقدم البحث', 'Research progress'],
  'progress.stages': ['المراحل', 'Stages'],
  'progress.cancel': ['إلغاء البحث', 'Cancel research'],
  'profile.title': ['ملف الشركة', 'Company profile'],
  'profile.evidence': ['الأدلة حسب الفئة', 'Evidence by category'],
  'profile.sources': ['المصادر', 'Sources'],
  'profile.identity': ['حالة الهوية', 'Identity status'],
  'matching.title': ['المطابقة الذكية', 'AI business matching'],
  'matching.breakdown': ['تفصيل الدرجة', 'Score breakdown'],
  'matching.criteria': ['معايير التقييم', 'Scoring criteria'],
  'contacts.title': ['جهات اتخاذ القرار', 'Decision makers'],
  'contacts.approval': ['الموافقة على الإثراء المدفوع', 'Approve paid enrichment'],
  'contacts.policy': ['لا يتم جمع بيانات اتصال إلا بعد موافقتك.', 'Contact details are only requested after your approval.'],
  'strategy.title': ['الاستراتيجية البيعية', 'Sales strategy'],
  'strategy.generate': ['توليد الاستراتيجية', 'Generate strategy'],
  'strategy.approve': ['اعتماد المسودة', 'Approve draft'],
  'login.demo': ['دخول العرض بضغطة واحدة', 'Enter the demo in one click'],
  'login.demoHint': ['حساب العرض جاهز، لا حاجة لكتابة أي شيء', 'Demo account ready, nothing to type'],
  'common.approve': ['اعتماد', 'Approve'],
  'common.completion': ['نسبة الإكمال', 'Completion'],
  'usage.limitRun': ['الحد لكل تشغيل', 'Limit per run'],
  'usage.limitMonth': ['الحد لكل شهر', 'Limit per month'],
  'settings.approvalAlways': ['الموافقة مطلوبة دائمًا', 'Always require approval'],
  'settings.approvalAllow': ['السماح بدون موافقة', 'Allow without approval'],
  'new.hint': ['أدخل اسم الشركة والدولة، والباقي يعمل تلقائيًا', 'Name the company and country; the rest runs automatically'],
  'reports.title': ['مركز التصدير', 'Export center'],
  'col.file': ['الملف', 'File'],
  'col.format': ['الصيغة', 'Format'],
  'col.locale': ['اللغة', 'Locale'],
  'col.size': ['الحجم', 'Size'],
  'col.provider': ['المزود', 'Provider'],
  'col.operation': ['العملية', 'Operation'],
  'col.tokens': ['الرموز', 'Tokens'],
  'col.credits': ['الاعتمادات', 'Credits'],
  'col.cost': ['التكلفة', 'Cost'],
  'col.when': ['الوقت', 'When'],
  'col.action': ['الإجراء', 'Action'],
  'col.user': ['المستخدم', 'User'],
  'col.entity': ['العنصر', 'Entity'],
  'col.status': ['الحالة', 'Status'],
  'common.download': ['تنزيل', 'Download'],
  'common.reject': ['رفض', 'Reject'],
  'common.includeContacts': ['إدراج بيانات الاتصال (وفق صلاحيات بيانات الاتصال)', 'Include contact details (respects contact-data permissions)'],
  'strategy.toRole': ['الدور المستهدف', 'To role'],
  'strategy.risks': ['المخاطر', 'Risks'],
  'strategy.kbRefs': ['مراجع القاعدة المعرفية', 'Knowledge base references'],
  'reports.generate': ['تصدير', 'Export'],
  'settings.title': ['الإعدادات', 'Settings'],
  'settings.gemini': ['Gemini', 'Gemini'],
  'settings.signalhire': ['SignalHire', 'SignalHire'],
  'settings.test': ['اختبار الاتصال', 'Test connection'],
  'settings.saveKey': ['حفظ المفتاح', 'Save key'],
  'settings.clearKey': ['مسح المفتاح', 'Clear key'],
  'settings.general': ['إعدادات عامة', 'General settings'],
  'usage.title': ['الاستخدام والتكلفة', 'Usage and cost'],
  'audit.title': ['سجل النشاط', 'Activity and audit log'],
  'kb.title': ['القاعدة المعرفية', 'Knowledge base'],
  'kb.upload': ['رفع مستند', 'Upload document'],
  'kb.importUrl': ['استيراد من رابط', 'Import from URL'],
  'kb.reindex': ['إعادة الفهرسة', 'Re-index'],
  'kb.chunks': ['المقاطع', 'Chunks'],
  'kb.versions': ['الإصدارات', 'Versions'],
  'kb.addText': ['إضافة نص', 'Add text']
}

interface I18nValue {
  locale: Locale
  setLocale: (locale: Locale) => void
  t: (key: string) => string
  dir: 'rtl' | 'ltr'
  bi: (ar: string, en: string) => string
}

const I18nContext = createContext<I18nValue>({
  locale: 'ar',
  setLocale: () => undefined,
  t: (key: string) => key,
  dir: 'rtl',
  bi: (ar: string) => ar
})

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(getLocale())

  useEffect(() => {
    const dir = locale === 'ar' ? 'rtl' : 'ltr'
    document.documentElement.lang = locale
    document.documentElement.dir = dir
    setLocale(locale)
  }, [locale])

  const t = useCallback((key: string) => {
    const entry = DICT[key]
    if (!entry) return key
    return locale === 'ar' ? entry[0] : entry[1]
  }, [locale])

  const bi = useCallback((ar: string, en: string) => (locale === 'ar' ? ar : en), [locale])

  const value = useMemo<I18nValue>(() => ({
    locale,
    setLocale: setLocaleState,
    t,
    dir: locale === 'ar' ? 'rtl' : 'ltr',
    bi
  }), [locale, t, bi])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nValue {
  return useContext(I18nContext)
}

export function label(value: { ar: string; en: string } | undefined, locale: Locale): string {
  if (!value) return ''
  return locale === 'ar' ? value.ar : value.en
}


/** The generated content in the reader's language, falling back to the other one when missing. */
export function pickText(english: any, arabic: any, locale: string): any {
  if (locale === 'ar') return stripForeignParens(arabic || english)
  return english || arabic
}

/**
 * Arabic prose that carries the source's English title in brackets reads as a leak to an Arabic
 * reader: «مدير المشتريات (Head of Procurement)». The Arabic part is kept and the bracketed English
 * is dropped; a bracket that holds Arabic is left alone.
 */
export function stripForeignParens(value: any): any {
  if (Array.isArray(value)) return value.map((item) => stripForeignParens(item))
  if (value && typeof value === 'object') return value
  if (typeof value !== 'string') return value
  return value
    .replace(/\s*\(([^)]*)\)/g, (match, inner) => (/[\u0600-\u06FF]/.test(inner) ? match : ''))
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}


/** The run and stage statuses in the reader's language, shared by every screen. */
const STATUS_TEXT: Record<string, { ar: string; en: string }> = {
  queued: { ar: 'في الانتظار', en: 'Queued' },
  running: { ar: 'جاري', en: 'Running' },
  completed: { ar: 'اكتمل', en: 'Completed' },
  completed_with_warnings: { ar: 'اكتمل مع ملاحظات', en: 'Completed with warnings' },
  blocked: { ar: 'متوقف', en: 'Blocked' },
  failed: { ar: 'فشل', en: 'Failed' },
  canceled: { ar: 'أُلغي', en: 'Canceled' },
  pending: { ar: 'قيد الانتظار', en: 'Pending' },
  done: { ar: 'تم', en: 'Done' },
  warning: { ar: 'تم مع ملاحظة', en: 'Done with a warning' },
  skipped: { ar: 'لم يُنفَّذ', en: 'Skipped' },
  ready: { ar: 'جاهز', en: 'Ready' },
  verified: { ar: 'مؤكد', en: 'Verified' },
  unverified: { ar: 'غير مؤكد', en: 'Unverified' },
  simulated: { ar: 'محاكاة', en: 'Simulated' },
  unvalidated: { ar: 'غير مُتحقَّق', en: 'Unvalidated' },
  validated: { ar: 'مُتحقَّق', en: 'Validated' },
  rejected: { ar: 'مرفوض', en: 'Rejected' },
  processing: { ar: 'قيد المعالجة', en: 'Processing' },
  indexed: { ar: 'مُفهرَس', en: 'Indexed' },
  draft: { ar: 'مسودة', en: 'Draft' },
  approved: { ar: 'معتمد', en: 'Approved' },
  sent: { ar: 'مُرسل', en: 'Sent' }
}

export function statusLabel(status: string | null | undefined, locale: string): string {
  const entry = STATUS_TEXT[String(status || '').toLowerCase()]
  if (!entry) return String(status || '')
  return locale === 'ar' ? entry.ar : entry.en
}


/** Offering names and departments are stored as machine values; the screen shows them in Arabic. */
const SERVICE_NAMES_AR: Record<string, string> = {
  'Competitive advantages': 'المزايا التنافسية',
  'Technical capabilities': 'القدرات التقنية',
  'Case study: multi-site maintenance programme': 'دراسة حالة: برنامج صيانة لعدة مواقع',
  'ElectroPi products and services': 'منتجات وخدمات ElectroPi',
  'ElectroPi company profile': 'الملف التعريفي لشركة ElectroPi'
}

const DEPARTMENT_NAMES: Record<string, { ar: string; en: string }> = {
  operations: { ar: 'العمليات', en: 'operations' },
  maintenance: { ar: 'الصيانة', en: 'maintenance' },
  engineering: { ar: 'الهندسة', en: 'engineering' },
  quality: { ar: 'الجودة', en: 'quality' },
  technology: { ar: 'التقنية', en: 'technology' },
  digital_transformation: { ar: 'التحول الرقمي', en: 'digital transformation' },
  procurement: { ar: 'المشتريات', en: 'procurement' },
  executive: { ar: 'الإدارة العليا', en: 'executive' },
  finance: { ar: 'المالية', en: 'finance' },
  hr: { ar: 'الموارد البشرية', en: 'HR' }
}

/** An offering's name without the marker that only made sense inside the document list. */
export function serviceLabel(title: string | null | undefined, locale: string, arabic?: string): string {
  const base = String(title || '').replace(/\s*\((?:starter content|starter|sample|demo)\)\s*$/i, '').trim()
  if (locale === 'ar') return arabic || SERVICE_NAMES_AR[base] || base
  return base
}

/**
 * The part of a stored value written in this language.

Some fields hold both languages in one string ("Arabic / English"). An Arabic screen must not print
the English half, so the reader's own half is returned; a value with nothing in the reader's language
comes back empty and the caller decides what to say instead.
*/
export function fitText(value: string | null | undefined, locale: string): string {
  const body = String(value || '').trim()
  if (!body) return ''
  const hasArabic = /[\u0600-\u06FF]/.test(body)
  const hasLatin = /[A-Za-z]/.test(body)
  const arabicShare = (body.match(/[\u0600-\u06FF]/g) || []).length
  const latinShare = (body.match(/[A-Za-z]/g) || []).length
  const total = arabicShare + latinShare
  const own = total ? (locale === 'ar' ? arabicShare / total >= 0.6 : latinShare / total >= 0.6) : true
  if (own) return body
  for (const piece of body.split(/\s+\/\s+|\n+/)) {
    const part = piece.trim()
    if (!part) continue
    const ar = (part.match(/[\u0600-\u06FF]/g) || []).length
    const la = (part.match(/[A-Za-z]/g) || []).length
    const sum = ar + la
    if (!sum) continue
    if ((locale === 'ar' ? ar / sum >= 0.6 : la / sum >= 0.6)) return part
  }
  return hasArabic || hasLatin ? '' : body
}

/** A knowledge-base document title as the reader should see it.

The five offerings the app seeds ship with English titles and a "(starter content)" marker. In Arabic
they are named in Arabic, and the marker is dropped in both languages because it only described where
the document came from. A document the user uploaded keeps its own title exactly as it is.
*/
export function documentLabel(title: string | null | undefined, locale: string): string {
  const raw = String(title || '')
  const starter = /\(\s*(?:starter content|starter|sample|demo)\s*\)\s*$/i.test(raw)
  const base = raw.replace(/\s*\((?:starter content|starter|sample|demo)\)\s*$/i, '').trim()
  if (!starter) return base || raw
  return locale === 'ar' ? SERVICE_NAMES_AR[base] || base : base
}

const PROVIDER_NAMES_AR: Record<string, string> = {
  gemini: 'جيميناي', tavily: 'تافلي', signalhire: 'سيجنال هاير', openai: 'أوبن إيه آي',
  railway: 'ريلواي', system: 'النظام', internal: 'داخلي', local: 'محلي', hash: 'محلي'
}

const OPERATION_NAMES: Record<string, { ar: string; en: string }> = {
  research: { ar: 'بحث عن شركة', en: 'research' },
  search: { ar: 'بحث في الويب', en: 'web search' },
  embedding: { ar: 'تضمين نصي', en: 'embedding' },
  matching: { ar: 'مطابقة', en: 'matching' },
  strategy: { ar: 'استراتيجية بيعية', en: 'strategy' },
  draft: { ar: 'مسودة بريد', en: 'email draft' },
  email_draft: { ar: 'مسودة بريد', en: 'email draft' },
  translate: { ar: 'ترجمة', en: 'translation' },
  backfill: { ar: 'استكمال النسخة العربية', en: 'Arabic backfill' },
  enrichment: { ar: 'إثراء بيانات', en: 'enrichment' },
  export: { ar: 'تصدير', en: 'export' },
  chat: { ar: 'محادثة', en: 'chat' },
  classify: { ar: 'تصنيف', en: 'classification' },
  extraction: { ar: 'استخلاص', en: 'extraction' }
}

/** The model provider behind a usage line, named in Arabic so the column never shows a raw key. */
export function providerLabel(value: string | null | undefined, locale: string): string {
  const key = String(value || '').toLowerCase().trim()
  if (!key) return '—'
  if (locale === 'ar') return PROVIDER_NAMES_AR[key] || 'مزود الخدمة'
  return key
}

/** What a usage line paid for. */
export function operationLabel(value: string | null | undefined, locale: string): string {
  const key = String(value || '').toLowerCase().trim()
  if (!key) return '—'
  const entry = OPERATION_NAMES[key]
  if (entry) return locale === 'ar' ? entry.ar : entry.en
  return locale === 'ar' ? 'عملية' : key.replace(/_/g, ' ')
}

export function departmentLabel(value: string | null | undefined, locale: string): string {
  const raw = String(value || '')
  const key = raw.toLowerCase().trim()
  const entry = DEPARTMENT_NAMES[key]
  if (entry) return locale === 'ar' ? entry.ar : entry.en
  if (locale !== 'ar') return raw
  // The model sometimes writes a phrase ("Procurement Director / Head") instead of the fixed key.
  // Match the words it contains so the line still reads Arabic rather than English.
  for (const [name, labels] of Object.entries(DEPARTMENT_NAMES)) {
    const needle = name.replace(/_/g, ' ')
    if (key.includes(needle) || key.includes(name)) return labels.ar
  }
  const extra: Record<string, string> = {
    procurement: 'المشتريات', purchasing: 'المشتريات', supply: 'الإمداد', chain: 'الإمداد',
    operations: 'العمليات', operational: 'العمليات', engineering: 'الهندسة', technical: 'التقنية',
    management: 'الإدارة', digital: 'التحول الرقمي', transformation: 'التحول الرقمي',
    quality: 'الجودة', maintenance: 'الصيانة', finance: 'المالية', executive: 'الإدارة العليا'
  }
  const words = key.split(/[^a-z\u0600-\u06FF]+/).filter(Boolean)
  const mapped = words.map((word) => extra[word]).filter(Boolean)
  if (mapped.length) return Array.from(new Set(mapped)).join(' · ')
  return raw
}

export const PRIORITY_TEXT: Record<string, { ar: string; en: string }> = {
  high: { ar: 'أولوية عالية', en: 'high' },
  medium: { ar: 'أولوية متوسطة', en: 'medium' },
  low: { ar: 'أولوية منخفضة', en: 'low' }
}


export const DEPTH_TEXT: Record<string, { ar: string; en: string }> = {
  quick: { ar: 'سريع', en: 'quick' },
  deep: { ar: 'عميق', en: 'deep' },
  advanced: { ar: 'متقدم', en: 'advanced' }
}

export function depthLabel(value: string | null | undefined, locale: string): string {
  const entry = DEPTH_TEXT[String(value || '').toLowerCase()]
  if (!entry) return String(value || '')
  return locale === 'ar' ? entry.ar : entry.en
}


/** A date the way the reader's language writes it: Arabic month names and Arabic digits in Arabic. */
export function formatDay(iso: string | null | undefined, locale: string): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return String(iso).slice(0, 10)
  return date.toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-GB', {
    day: 'numeric', month: 'short', year: 'numeric'
  })
}


const INDUSTRY_NAMES: Record<string, { ar: string; en: string }> = {
  'food and beverage manufacturing': { ar: 'تصنيع الأغذية والمشروبات', en: 'Food and beverage manufacturing' },
  'food and beverage': { ar: 'الأغذية والمشروبات', en: 'Food and beverage' },
  'food & beverage': { ar: 'الأغذية والمشروبات', en: 'Food & beverage' },
  packaging: { ar: 'التعبئة والتغليف', en: 'Packaging' },
  services: { ar: 'الخدمات', en: 'Services' },
  technology: { ar: 'التقنية', en: 'Technology' },
  retail: { ar: 'التجزئة', en: 'Retail' },
  manufacturing: { ar: 'التصنيع', en: 'Manufacturing' },
  unclassified: { ar: 'غير مصنف', en: 'Unclassified' }
}

/** An industry as this reader names it: the Arabic view never prints the stored English label. */
export function industryLabel(value: string | null | undefined, locale: string): string {
  const raw = String(value || '').trim()
  const key = raw.toLowerCase()
  const direct = INDUSTRY_NAMES[key]
  if (direct) return locale === 'ar' ? direct.ar : direct.en
  if (locale !== 'ar') return raw || 'Unclassified'
  for (const [name, labels] of Object.entries(INDUSTRY_NAMES)) {
    if (name && key.includes(name)) return labels.ar
  }
  const words: Record<string, string> = {
    food: 'الأغذية', beverage: 'المشروبات', beverages: 'المشروبات', dairy: 'الألبان',
    packaging: 'التعبئة والتغليف', services: 'الخدمات', technology: 'التقنية',
    retail: 'التجزئة', manufacturing: 'التصنيع', industrial: 'الصناعي', chemicals: 'الكيماويات',
    pharmaceutical: 'الأدوية', textiles: 'المنسوجات', agriculture: 'الزراعة', energy: 'الطاقة'
  }
  const mapped = key.split(/[^a-z]+/).filter(Boolean).map((word) => words[word]).filter(Boolean)
  if (mapped.length) return Array.from(new Set(mapped)).join(' و')
  return raw
}


/**
 * A job title as the Arabic view shows it.
 *
 * The stored title often carries the source's own English title in brackets, e.g.
 * "مدير المشتريات وسلاسل التوريد (Head of Procurement)". The Arabic reader gets the Arabic part; the
 * English view keeps the full stored title.
 */
const FUNCTION_NAMES_AR: Record<string, string> = {
  operations: 'العمليات', operation: 'العمليات', operational: 'العمليات',
  maintenance: 'الصيانة', engineering: 'الهندسة', quality: 'الجودة',
  procurement: 'المشتريات', purchasing: 'المشتريات', 'supply chain': 'سلسلة الإمداد',
  technology: 'التقنية', 'information technology': 'تقنية المعلومات', it: 'تقنية المعلومات',
  'digital transformation': 'التحول الرقمي', digitization: 'التحول الرقمي',
  production: 'الإنتاج', manufacturing: 'التصنيع', plant: 'المصنع', factory: 'المصنع',
  finance: 'المالية', 'human resources': 'الموارد البشرية', hr: 'الموارد البشرية',
  sales: 'المبيعات', marketing: 'التسويق', executive: 'الإدارة العليا', commercial: 'التجاري',
  technical: 'الفني', reliability: 'الموثوقية', 'health and safety': 'الصحة والسلامة', hse: 'الصحة والسلامة'
}

function functionInArabic(text: string): string {
  const key = text.toLowerCase().replace(/\s+/g, ' ').trim()
  if (FUNCTION_NAMES_AR[key]) return FUNCTION_NAMES_AR[key]
  for (const [word, arabic] of Object.entries(FUNCTION_NAMES_AR)) {
    if (key.includes(word)) return arabic
  }
  return ''
}

/** A job title the Arabic screen can print.

An English title is not left in the Arabic view: the known shape ("Chief Operating Officer", "Head of
Maintenance", "Operations Manager") is rebuilt in Arabic from the function it names, and an unfamiliar
title falls back to a neutral Arabic word rather than showing English inside an Arabic sentence.
*/
export function roleLabel(value: string | null | undefined, locale: string): string {
  const raw = String(value || '').trim()
  if (!raw) return '—'
  if (locale !== 'ar') return raw
  const stripped = raw
    .replace(/\s*\(([^)]*)\)\s*/g, (match, inner) => (/[\u0600-\u06FF]/.test(inner) ? match : ' '))
    .replace(/\s{2,}/g, ' ')
    .trim()
  if (/[\u0600-\u06FF]/.test(stripped)) return stripped
  const base = stripped || raw
  let match = /^chief\s+(.+?)\s+officer$/i.exec(base)
  if (match) {
    const fn = functionInArabic(match[1])
    return fn ? `المدير التنفيذي ل${fn}` : 'مسؤول تنفيذي'
  }
  match = /^(?:head|director|vp|vice president|leader)\s+of\s+(.+)$/i.exec(base)
  if (match) {
    const fn = functionInArabic(match[1])
    return fn ? `رئيس ${fn}` : 'مسؤول'
  }
  match = /^(.+?)\s+(?:manager|director|lead|head|supervisor)$/i.exec(base)
  if (match) {
    const fn = functionInArabic(match[1])
    return fn ? `مدير ${fn}` : 'مدير'
  }
  const whole = functionInArabic(base)
  if (whole) return `مسؤول ${whole}`
  return 'مسؤول'
}
