import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Cell, Pie, PieChart, Tooltip } from 'recharts'
import { ArrowRight, Building2, Search, Sparkles } from 'lucide-react'
import { api } from '../api/client'
import { Badge, Button, Card, EmptyState, ErrorState, Input, ProgressBar, SectionTitle, Skeleton, Stat, statusTone, useNarrow } from '../components/ui'
import { useI18n, depthLabel , formatDay, industryLabel, serviceLabel } from '../i18n'
import { useContextMenu, useContextTarget } from '../components/ContextMenu'
import { useCanWrite } from '../components/useViewer'

const WORKFLOW = [
  { ar: 'البحث وجمع المعلومات', en: 'Research & Data Collection' },
  { ar: 'القاعدة المعرفية', en: 'Knowledge Base' },
  { ar: 'المقارنة والتحليل', en: 'AI Matching' },
  { ar: 'جهات الاتصال', en: 'Contacts' },
  { ar: 'التقرير والتصدير', en: 'Report & Export' }
]
const COLORS = ['#7c5cff', '#22d3ee', '#f472b6', '#34d399', '#fbbf24', '#818cf8', '#fb7185', '#38bdf8']

function RecentRow({ row, navigate }: { row: any; navigate: (path: string) => void }) {
  const { locale } = useI18n()
  const target = useContextTarget([
    { id: 'open', ar: 'فتح البحث', en: 'Open research', action: () => navigate(`/research/${row.run_id}`) },
    { id: 'company', ar: 'ملف الشركة', en: 'Company profile', action: () => navigate(`/companies/${row.company_id}`) },
    { id: 'copy', ar: 'نسخ الاسم', en: 'Copy name', action: () => navigator.clipboard?.writeText(row.company) }
  ])
  return (
    <li {...target} className="flex items-center justify-between gap-2 rounded-xl border border-line px-2 py-2">
      <div className="min-w-0">
        <p className="truncate text-[11px] font-bold">{row.company}</p>
        <p className="text-[9px] text-muted">{formatDay(row.created_at, locale)} · {depthLabel(row.depth, locale)}</p>
      </div>
      <div className="flex items-center gap-1">
        {row.simulated ? <Badge tone="warn">SIM</Badge> : null}
        <Badge tone={statusTone(row.status)}>{row.score ?? 0}%</Badge>
      </div>
    </li>
  )
}

/** The integration names on the status card, in the reader's language. */
const INTEGRATION_NAMES: Record<string, { ar: string; en: string }> = {
  search_provider: { ar: 'مزوّد البحث', en: 'Search provider' },
  search: { ar: 'مزوّد البحث', en: 'Search provider' },
  llm: { ar: 'موديل اللغة', en: 'Language model' },
  model: { ar: 'موديل اللغة', en: 'Language model' },
  gemini: { ar: 'جيميناي', en: 'Gemini' },
  tavily: { ar: 'تافلي', en: 'Tavily' },
  signalhire: { ar: 'سيجنال هاير', en: 'SignalHire' },
  embeddings: { ar: 'التضمين النصي', en: 'Embeddings' },
  database: { ar: 'قاعدة البيانات', en: 'Database' },
  storage: { ar: 'التخزين', en: 'Storage' },
  railway: { ar: 'ريلواي', en: 'Railway' },
  email: { ar: 'البريد', en: 'Email' }
}

function integrationLabel(key: string, locale: string): string {
  const entry = INTEGRATION_NAMES[String(key || '').toLowerCase()]
  if (entry) return locale === 'ar' ? entry.ar : entry.en
  return locale === 'ar' ? 'تكامل' : String(key || '').replace(/_/g, ' ')
}

/** The machine name a blocked integration is waiting on, such as GEMINI_API_KEY. */
function keyForReason(reason: string): string {
  const match = String(reason || '').match(/[A-Z][A-Z0-9_]{3,}/)
  return match ? match[0] : '—'
}

export default function Dashboard() {
  const { t, locale } = useI18n()
  const narrow = useNarrow()
  const companyPlaceholder = narrow ? (locale === 'ar' ? 'اسم الشركة' : 'Company name') : t('dash.placeholder')
  const navigate = useNavigate()
  const { open } = useContextMenu()
  const [data, setData] = useState<any>(null)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const rowTarget = useContextTarget([
    { id: 'new', ar: 'بحث جديد', en: 'New research', action: () => navigate('/research/new') },
    { id: 'history', ar: 'سجل الأبحاث', en: 'Research history', action: () => navigate('/history') },
    { id: 'reload', ar: 'تحديث', en: 'Refresh', action: () => load() }
  ])

  const load = () => {
    setError('')
    api.dashboard().then(setData).catch((err) => setError(err.message))
  }
  useEffect(load, [])

  const start = () => navigate(query.trim().length >= 2 ? `/research/new?company=${encodeURIComponent(query.trim())}` : '/research/new')
  const totals = data?.totals || {}
  const donut = (data?.opportunities_by_industry || []).map((row: any, index: number) => ({
    name: industryLabel(row.industry, locale),
    value: Number(row.count) || 0,
    fill: COLORS[index % COLORS.length]
  }))

  return (
    <div className="space-y-4">
      <section className="hero-band rise relative overflow-hidden rounded-3xl">
        {/* the owner's artwork as the banner: same scene, same background, cut wide */}
        <picture>
          <source media="(max-width: 767px)" srcSet="./scene/splash-scene.jpg" />
          <img src="./scene/hero-wide.jpg" alt="" className="absolute inset-0 h-full w-full object-cover object-center" draggable={false} />
        </picture>
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: 'radial-gradient(75% 130% at 50% 0%, rgba(8,12,36,0.88) 0%, rgba(8,12,36,0.52) 38%, rgba(8,12,36,0.12) 64%), linear-gradient(180deg, rgba(8,12,36,0.62) 0%, rgba(8,12,36,0.12) 42%, rgba(8,12,36,0.70) 100%)' }}
        />
        <div className="relative flex flex-col items-center gap-4 px-5 pb-5 pt-6 sm:px-8 sm:pb-6">
          <div className="text-center">
            <h1 className="text-lg font-extrabold text-white drop-shadow-[0_2px_12px_rgba(6,10,32,0.95)] sm:text-2xl">
              {locale === 'ar' ? 'آيات إلكتروبي' : 'Ayat ElectroPi'}
            </h1>
            <p className="mt-1 text-[11px] text-white/85 drop-shadow-[0_1px_6px_rgba(6,10,32,0.9)] sm:text-xs">
              {locale === 'ar' ? 'من ذكاء الشركات إلى الفرص البيعية' : 'From Company Intelligence to Sales Opportunities'}
            </p>
          </div>

          {/* the characters live inside the artwork; their name pills ride on top of it */}
          <div dir="ltr" className="mt-1 flex min-h-[120px] w-full flex-1 items-end justify-center gap-2 pb-1 sm:min-h-[200px] sm:gap-6 lg:min-h-[260px] lg:gap-10">
            {[
              { ar: 'آيه تسويق', en: 'Aya Marketing', tone: 'pill-marketing' },
              { ar: 'آيه محتوى', en: 'Aya Content', tone: 'pill-content' },
              { ar: 'آيه بيزنس', en: 'Aya Business', tone: 'pill-business' }
            ].map((character) => (
              <span key={character.en} className={`rounded-lg px-2 py-1 text-[9px] font-extrabold text-white shadow-glow sm:px-3 sm:text-[10px] ${character.tone}`}>
                {locale === 'ar' ? character.ar : character.en}
              </span>
            ))}
          </div>

          <ExampleCompanies />

          <div className="flex w-full max-w-3xl flex-col gap-2 sm:flex-row">
            <div className="flex flex-1 items-center gap-2 rounded-xl border border-white/20 bg-[#0b1030]/55 px-3 py-2 backdrop-blur">
              <Building2 size={16} className="text-muted" />
              <Input value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && start()}
                placeholder={companyPlaceholder} className="border-0 bg-transparent px-0 py-1" aria-label={t('dash.researchCta')} />
            </div>
            <Button onClick={start} className="sm:px-6"><Search size={16} /> {t('dash.start')}</Button>
          </div>
        </div>
      </section>

      <Card {...rowTarget} className="lift">
        <SectionTitle ar={t('dash.workflow')} en="Research Workflow" />
        <ol className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
          {WORKFLOW.map((step, index) => (
            <li key={step.en} className="flex flex-1 items-center gap-2">
              <div className="chain-step flex-1">
                <span className="me-1 font-black text-violet">{index + 1}</span>
                <span className="text-[11px] font-semibold">{locale === 'ar' ? step.ar : step.en}</span>

              </div>
              {index < WORKFLOW.length - 1 ? <ArrowRight size={14} className="chain-arrow hidden sm:block" /> : null}
            </li>
          ))}
        </ol>
      </Card>

      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!data && !error ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div> : null}

      {data ? (
        <>
          <Card className="lift">
            <SectionTitle ar={t('dash.overview')} en="Overview" />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat labelAr={t('dash.companies')} labelEn="Researched Companies" value={totals.companies_researched ?? 0} tone="violet" />
              <Stat labelAr={t('dash.contacts')} labelEn="Discovered Contacts" value={totals.contacts_discovered ?? 0} tone="cyan" />
              <Stat labelAr={t('dash.opportunities')} labelEn="Sales Opportunities" value={totals.qualified_opportunities ?? 0} tone="pink" />
              <Stat labelAr={t('dash.avgScore')} labelEn="Avg Match Score" value={`${Math.round(totals.avg_match_score ?? 0)}%`} tone="ok" />
            </div>
          </Card>

          {!data.has_data ? (
            <EmptyState title={t('dash.emptyTitle')} body={t('dash.emptyBody')}
              action={<Button onClick={() => navigate('/research/new')}>{t('dash.start')}</Button>}
              art={<Sparkles className="text-violet" size={28} />} />
          ) : null}

          <div className="grid gap-3 lg:grid-cols-3">
            <Card className="lift">
              <SectionTitle ar={t('dash.bySector')} en="Opportunities by Sector" />
              {donut.length ? (
                <div className="flex h-52 items-center justify-center">
                  <PieChart width={200} height={200}>
                    <Pie data={donut} dataKey="value" nameKey="name" innerRadius={46} outerRadius={82} paddingAngle={3} stroke="none">
                      {donut.map((entry: any) => <Cell key={entry.name} fill={entry.fill} />)}
                    </Pie>
                    <Tooltip contentStyle={{ background: '#101736', border: '1px solid rgba(255,255,255,.12)', borderRadius: 12, fontSize: 12 }} />
                  </PieChart>
                </div>
              ) : <p className="py-8 text-center text-xs text-muted">{t('common.empty')}</p>}
              <ul className="mt-2 space-y-1 text-[11px]">
                {donut.slice(0, 5).map((row: any) => (
                  <li key={row.name} className="flex items-center justify-between">
                    <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: row.fill }} />{row.name}</span>
                    <span className="font-bold">{row.value}</span>
                  </li>
                ))}
              </ul>
            </Card>

            <Card className="lift">
              <SectionTitle ar={t('dash.byService')} en="Opportunities by Service" />
              {(data.opportunities_by_service || []).length ? (
                <ul className="space-y-2">
                  {data.opportunities_by_service.slice(0, 6).map((row: any) => (
                    <li key={row.service} className="text-[11px]">
                      <div className="flex items-center justify-between gap-2"><span className="truncate font-semibold">{serviceLabel(row.service, locale)}</span><span className="text-muted">{row.count}</span></div>
                      <ProgressBar value={Math.min(100, row.count * 20)} />
                    </li>
                  ))}
                </ul>
              ) : <p className="py-8 text-center text-xs text-muted">{t('common.empty')}</p>}
              <div className="mt-4 grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-lg border border-line p-2"><p className="text-muted">{t('dash.costs')}</p><p className="font-bold">${(data.costs?.total_usd ?? 0).toFixed(4)}</p></div>
                <div className="rounded-lg border border-line p-2"><p className="text-muted">{t('common.completion')}</p><p className="font-bold">{data.completion_rate}%</p></div>
              </div>
            </Card>

            <Card className="lift">
              <SectionTitle ar={t('dash.recent')} en="Recent Reports"
                action={<Link to="/history" className="flex items-center gap-1 text-[11px] text-muted hover:text-ink">{t('common.all')} <ArrowRight size={12} /></Link>} />
              {(data.recent_activity || []).length ? (
                <ul className="space-y-2">
                  {data.recent_activity.slice(0, 6).map((row: any) => <RecentRow key={row.run_id} row={row} navigate={navigate} />)}
                </ul>
              ) : <p className="py-8 text-center text-xs text-muted">{t('common.empty')}</p>}
            </Card>
          </div>

          {data.integrations ? (
            <Card onContextMenu={(event) => open(event, [
              { id: 'settings', ar: 'فتح الإعدادات', en: 'Open settings', action: () => navigate('/settings') },
              { id: 'reload', ar: 'تحديث', en: 'Refresh', action: load }
            ])}>
              <SectionTitle ar="حالة التكاملات" en="Integration status" />
              <div className="grid gap-2 sm:grid-cols-2">
                {Object.entries(data.integrations).map(([key, value]: [string, any]) => (
                  <div key={key} className="flex items-center justify-between rounded-xl border border-line px-3 py-2 text-[11px]">
                    <div>
                      <p className="font-bold">{integrationLabel(key, locale)}</p>
                      <p className="text-muted" dir="auto">
                        {value.configured
                          ? (value.model || (locale === 'ar' ? 'مفعّل' : 'configured'))
                          : (locale === 'ar' ? `يحتاج مفتاحاً: ${keyForReason(value.blocked_reason)}` : value.blocked_reason)}
                      </p>
                    </div>
                    <Badge tone={value.configured ? 'ok' : 'bad'}>
                      {value.configured ? (locale === 'ar' ? 'جاهز' : 'ready') : (locale === 'ar' ? 'محجوب' : 'blocked')}
                    </Badge>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}
        </>
      ) : null}
    </div>
  )
}

/**
 * One-click example companies for a demo. A click starts a real research run with live sources;
 * nothing here is stored or canned, and a failed run says why instead of showing anything pre-baked.
 */
const EXAMPLES = [
  { name: 'Lipton Tea Company', ar: 'ليبتون للشاي', country: 'Egypt' },
  { name: 'Vezeeta', ar: 'فيزيتا', country: 'Egypt' },
  { name: 'ElectroPi', ar: 'إلكتروبي', country: 'Egypt' },
  { name: 'Juhayna Food Industries', ar: 'جهينة للصناعات الغذائية', country: 'Egypt' },
  { name: 'Elsewedy Electric', ar: 'السويدي إليكتريك', country: 'Egypt' },
  { name: 'Oriental Weavers', ar: 'النساجون الشرقيون', country: 'Egypt' },
  { name: 'Ezz Steel', ar: 'حديد عز', country: 'Egypt' },
  { name: 'Talaat Moustafa Group', ar: 'مجموعة طلعت مصطفى', country: 'Egypt' },
  { name: 'SODIC', ar: 'سوديك', country: 'Egypt' },
  { name: 'Edita Food Industries', ar: 'إيديتا للصناعات الغذائية', country: 'Egypt' },
  { name: 'Domty', ar: 'دومتي', country: 'Egypt' },
  { name: 'Raya Holding', ar: 'راية القابضة', country: 'Egypt' },
  { name: 'Fawry', ar: 'فوري', country: 'Egypt' },
  { name: 'Alexandria Mineral Oils', ar: 'الإسكندرية للزيوت المعدنية', country: 'Egypt' },
]

export function ExampleCompanies() {
  const { locale } = useI18n()
  const canWrite = useCanWrite()
  const navigate = useNavigate()
  const [busy, setBusy] = useState('')
  const [failure, setFailure] = useState('')

  const run = async (example: { name: string; country: string }) => {
    setBusy(example.name)
    setFailure('')
    try {
      const result = await api.createResearch({ company_name: example.name, country: example.country, website: '', depth: 'quick' })
      navigate(`/research/${result.run.id}`)
    } catch (err: any) {
      setFailure(err?.message || (locale === 'ar' ? 'تعذر بدء البحث' : 'Could not start the research'))
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="flex w-full max-w-3xl flex-wrap items-center gap-2">
      <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/60">
        {locale === 'ar' ? 'أمثلة جاهزة' : 'Try one'}
      </span>
      {EXAMPLES.map((example) => (
        <button
          key={example.name}
          onClick={() => (canWrite ? run(example) : setFailure(locale === 'ar'
            ? 'هذا الحساب للقراءة فقط — سجّل الدخول بحسابك لبدء بحث'
            : 'This account is read-only - sign in with your own account to start a run'))}
          disabled={!!busy}
          className="min-h-9 rounded-full border border-white/25 bg-white/10 px-3 text-[11px] font-semibold text-white backdrop-blur transition hover:border-white/45 hover:bg-white/20 disabled:opacity-50"
        >
          {busy === example.name ? (locale === 'ar' ? 'جارٍ البدء…' : 'Starting…') : (locale === 'ar' ? example.ar : example.name)}
        </button>
      ))}
      {failure ? <span className="text-[11px] font-semibold text-amber-300">{failure}</span> : null}
    </div>
  )
}
