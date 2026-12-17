import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import { AgentCard, Badge, Button, Card, Chips, EmptyState, ErrorState, PageHero, ProgressBar, RightRail, SectionTitle, Skeleton } from '../components/ui'
import CompanyContext from '../components/CompanyContext'
import { departmentLabel, depthLabel, pickText, PRIORITY_TEXT, serviceLabel, statusLabel, useI18n } from '../i18n'
import { useContextTarget } from '../components/ContextMenu'


/** What each factor is measured on, said in Arabic rather than as the stored formula. */
const MEASURE_AR: Record<string, string> = {
  requirement_fit: 'نسبة احتياجات الشركة التي يغطيها عرضك، وتصل إلى ١٠٠٪ عند التغطية الكاملة.',
  capability_evidence: 'قوة الأدلة من قاعدة معرفتك على أنك نفّذت هذا النوع من العمل من قبل.',
  department_reachability: 'مدى معرفتك بالجهة المسؤولة عن القرار وسهولة الوصول إليها.',
  commercial_signals: 'المؤشرات التجارية: الحجم والنمو والميزانية المحتملة.',
  data_confidence: 'جودة المصادر وحداثتها وتوافقها مع بعضها.',
  strategic_fit: 'جاهزية الشركة للشراء الآن مقابل كونها فرصة لمشروع لاحق.'
}

export default function Matching() {
  const { t, locale } = useI18n()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [runId, setRunId] = useState(params.get('run') || '')
  const [runs, setRuns] = useState<any[]>([])
  const [matches, setMatches] = useState<any[] | null>(null)
  const [weights, setWeights] = useState<Record<string, number>>({})
  const [criteria, setCriteria] = useState<any[]>([])
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')

  useEffect(() => {
    api.runs({ limit: 30 }).then((payload) => {
      setRuns(payload.runs)
      if (!runId && payload.runs[0]) setRunId(payload.runs[0].id)
    }).catch((err) => setError(err.message))
    api.criteria().then((payload) => { setWeights(payload.weights); setCriteria(payload.criteria) }).catch(() => undefined)
  }, [])

  useEffect(() => {
    if (!runId) return
    setMatches(null)
    api.matches(runId).then((payload) => { setMatches(payload.matches); setWeights(payload.weights) }).catch((err) => setError(err.message))
  }, [runId])

  const visible = (matches || []).filter((match) => filter === 'all' || match.priority === filter)
  const averageScore = matches && matches.length ? Math.round(matches.reduce((sum, match) => sum + (Number(match.score) || 0), 0) / matches.length) : null
  const topMatch = matches && matches.length ? [...matches].sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0))[0] : null

  const currentRun = runs.find((run: any) => run.id === runId) || runs[0]

  return (
    <div className="space-y-4">
      <PageHero
        ar={t('matching.title')}
        en="AI matching"
        hint={locale === 'ar'
          ? 'مطابقة خدمتك مع احتياجات الشركة، بدرجة من 100 وتفسير كامل لكل عامل وكل مصدر.'
          : 'Match your services to the company need, scored out of 100 with every factor and source explained.'}
        action={runId ? <Button variant="outline" onClick={() => api.rerunMatching(runId).then((payload) => setMatches(payload.matches))}>{t('common.retry')}</Button> : null}
      >
        <div className="flex flex-col gap-2 sm:flex-row">
          <select
            value={runId}
            onChange={(event) => setRunId(event.target.value)}
            className="min-h-11 flex-1 rounded-xl border border-line bg-panelSolid px-3 py-2 text-xs font-semibold"
            aria-label={locale === 'ar' ? 'الشركة' : 'Company'}
          >
            {runs.map((run) => <option key={run.id} value={run.id}>{run.company?.canonical_name || run.company?.name} · {depthLabel(run.depth, locale)}</option>)}
          </select>
        </div>
        <Chips
          value={filter}
          onChange={setFilter}
          items={[
            { id: 'all', ar: 'كل المطابقات', en: 'All' },
            { id: 'high', ar: 'أولوية عالية', en: 'High' },
            { id: 'medium', ar: 'أولوية متوسطة', en: 'Medium' },
            { id: 'low', ar: 'أولوية منخفضة', en: 'Low' }
          ]}
        />
      </PageHero>

      {currentRun ? (
        <CompanyContext
          company={currentRun.company?.canonical_name || currentRun.company?.name || ''}
          runId={currentRun.id}
          score={currentRun.score}
          runDate={currentRun.finished_at || currentRun.created_at}
          current="matching"
        />
      ) : null}

      {error ? <ErrorState message={error} /> : null}
      {!matches ? <div className="space-y-2">{[0, 1, 2].map((index) => <Skeleton key={index} className="h-24" />)}</div> : null}
      {matches && matches.length === 0 ? <EmptyState title={t('common.empty')} body={locale === 'ar' ? 'شغّل بحثاً وأضف مستندات للقاعدة المعرفية لتوليد المطابقات.' : 'Run research and add knowledge base documents to generate matches.'} action={<Button onClick={() => navigate('/research/new')}>{t('new.title')}</Button>} /> : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-4">
      {visible.map((match) => (
        <MatchCard key={match.id} match={match} weights={weights} locale={locale} t={t} />
      ))}
      </div>

      <RightRail ar="ملخص المطابقة" en="Match summary">
        <Card>
          <SectionTitle ar="ملخص المطابقة" en="Match summary" />
          <dl className="space-y-2 text-[11px]">
            <div className="flex items-center justify-between"><dt className="text-muted">{locale === 'ar' ? 'المطابقات' : 'Matches'}</dt><dd className="font-bold">{matches ? matches.length : '—'}</dd></div>
            <div className="flex items-center justify-between"><dt className="text-muted">{locale === 'ar' ? 'متوسط الدرجة' : 'Average score'}</dt><dd className="font-bold">{averageScore ?? '—'}</dd></div>
            <div className="flex items-center justify-between"><dt className="text-muted">{locale === 'ar' ? 'أعلى خدمة' : 'Top service'}</dt><dd className="max-w-[60%] truncate font-bold">{topMatch ? serviceLabel(topMatch.service, locale, topMatch.service_ar) : '—'}</dd></div>
          </dl>
        </Card>
        {criteria.length ? (
          <Card>
            <SectionTitle ar={t('matching.criteria')} en="Documented scoring criteria" />
            <ul className="space-y-2 text-[11px]">
              {criteria.map((item) => (
                <li key={item.key} className="rounded-xl border border-line px-3 py-2">
                  <p className="font-bold">
                    {locale === 'ar' ? (FACTOR_LABELS[item.key]?.ar || item.key.replace(/_/g, ' ')) : (FACTOR_LABELS[item.key]?.en || item.key.replace(/_/g, ' '))}
                    {' · '}{Math.round(item.weight * 100)}%
                  </p>
                  <p className="text-muted">{locale === 'ar' ? item.ar : item.en}</p>
                  <p className="text-[10px] text-muted">{locale === 'ar' ? (MEASURE_AR[item.key] || 'يُحسب هذا العامل من الأدلة المخزَّنة لهذا التشغيل.') : item.measure}</p>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
        <AgentCard
          ar="آية · المطابقة"
          en="Aya · Matching"
          statusAr={topMatch ? `أعلى تطابق: ${serviceLabel(topMatch.service, 'ar', topMatch.service_ar)}` : 'لا توجد مطابقات بعد'}
          statusEn={topMatch ? `Best fit: ${serviceLabel(topMatch.service, 'en')}` : 'No matches yet'}
        />
      </RightRail>
      </div>
    </div>
  )
}

/** The scoring factor keys in the reader's language, so the breakdown is not half English. */
const FACTOR_LABELS: Record<string, { ar: string; en: string }> = {
  requirement_fit: { ar: 'ملاءمة الاحتياج', en: 'Requirement fit' },
  capability_evidence: { ar: 'إثبات القدرة', en: 'Capability evidence' },
  department_reachability: { ar: 'الوصول إلى الإدارة', en: 'Department reachability' },
  commercial_signals: { ar: 'المؤشرات التجارية', en: 'Commercial signals' },
  data_confidence: { ar: 'ثقة البيانات', en: 'Data confidence' },
  strategic_fit: { ar: 'الملاءمة الاستراتيجية', en: 'Strategic fit' }
}

/** The seeded starter offerings, named in Arabic. A document of his keeps its own title. */
const SERVICE_LABELS: Record<string, { ar: string }> = {
  'Competitive advantages': { ar: 'المزايا التنافسية' },
  'Technical capabilities': { ar: 'القدرات التقنية' },
  'Case study: multi-site maintenance programme': { ar: 'دراسة حالة: برنامج صيانة لعدة مواقع' },
  'ElectroPi products and services': { ar: 'منتجات وخدمات ElectroPi' },
  'ElectroPi company profile': { ar: 'الملف التعريفي لشركة ElectroPi' }
}

const DEPARTMENT_LABELS: Record<string, { ar: string; en: string }> = {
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

function serviceName(match: any, locale: string): string {
  const base = String(match?.service || '').replace(/\s*\((?:starter content|starter|sample|demo)\)\s*$/i, '').trim()
  if (locale === 'ar') return match?.service_ar || SERVICE_LABELS[base]?.ar || base
  return base
}

function departmentName(value: string, locale: string): string {
  const entry = DEPARTMENT_LABELS[String(value || '').toLowerCase()]
  return entry ? (locale === 'ar' ? entry.ar : entry.en) : String(value || '')
}

const PRIORITY_LABELS: Record<string, { ar: string; en: string }> = {
  high: { ar: 'أولوية عالية', en: 'high' },
  medium: { ar: 'أولوية متوسطة', en: 'medium' },
  low: { ar: 'أولوية منخفضة', en: 'low' }
}

/** One scored service: the score and its priority lead, the weighted breakdown explains it. */
function MatchCard({ match, weights, locale, t }: { match: any; weights: Record<string, number>; locale: 'ar' | 'en'; t: (key: string) => string }) {
  const [open, setOpen] = useState(false)
  const factors = Object.entries(match.breakdown || {})
  const score = Number(match.score) || 0
  const tone = match.priority === 'high' ? 'text-ok' : match.priority === 'medium' ? 'text-warn' : 'text-muted'
  return (
    <Card className="lift">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-bold" title={match.service}>{serviceLabel(match.service, locale, match.service_ar)}</h2>
          <p className="text-[11px] text-muted">{departmentLabel(match.department, locale)} · {locale === 'ar' ? 'الأولوية' : 'priority'}: {locale === 'ar' ? PRIORITY_TEXT[match.priority]?.ar : PRIORITY_TEXT[match.priority]?.en}</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-end">
            <p className={`text-2xl font-extrabold tabular-nums ${tone}`}>{Math.round(score)}</p>
            <p className="text-[9px] font-semibold text-muted">{locale === 'ar' ? PRIORITY_TEXT[match.priority]?.ar : PRIORITY_TEXT[match.priority]?.en}</p>
            <p className="text-[9px] uppercase tracking-wide text-muted">/ 100</p>
          </div>
          <Badge tone={match.priority === 'high' ? 'ok' : match.priority === 'medium' ? 'warn' : 'neutral'}>
            {locale === 'ar' ? PRIORITY_TEXT[match.priority]?.ar : PRIORITY_TEXT[match.priority]?.en}
          </Badge>
        </div>
      </div>
      <div className="mt-3 space-y-1.5">
        {factors.slice(0, 4).map(([key, value]) => (
          <div key={key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <div className="min-w-0">
              <div className="flex items-center justify-between text-[10px] text-muted">
                <span className="truncate">{locale === 'ar' ? (FACTOR_LABELS[key]?.ar || key.replace(/_/g, ' ')) : (FACTOR_LABELS[key]?.en || key.replace(/_/g, ' '))}</span>
                <span className="tabular-nums">{Math.round((weights[key] || 0) * 100)}% · {Number(value).toFixed(2)}</span>
              </div>
              <ProgressBar value={Number(value) * 100} />
            </div>
          </div>
        ))}
        {factors.length > 4 ? (
          <button className="text-[10px] font-semibold text-cyan hover:underline" onClick={() => setOpen((value) => !value)}>
            {open
              ? (locale === 'ar' ? 'أقل' : 'Fewer factors')
              : (locale === 'ar' ? `عوامل أخرى (${factors.length - 4})` : `${factors.length - 4} more factors`)}
          </button>
        ) : null}
        {open ? factors.slice(4).map(([key, value]) => (
          <div key={key}>
            <div className="flex items-center justify-between text-[10px] text-muted">
              <span>{key.replace(/_/g, ' ')} · {Math.round((weights[key] || 0) * 100)}%</span>
              <span className="tabular-nums">{Number(value).toFixed(2)}</span>
            </div>
            <ProgressBar value={Number(value) * 100} />
          </div>
        )) : null}
      </div>
      <details className="mt-3 rounded-xl border border-line p-3">
        <summary className="cursor-pointer text-[11px] font-bold">
          {t('profile.evidence')} · {match.evidence?.length || 0} {locale === 'ar' ? 'دليل' : 'evidence'}
          {match.kb_refs?.length ? ` · ${match.kb_refs.length} ${locale === 'ar' ? 'مرجع داخلي' : 'KB refs'}` : ''}
        </summary>
        <ul className="mt-2 space-y-1 text-[11px]">
          {(match.evidence || []).map((item: any) => (
            <li key={item.claim_id} className="bidi-text text-muted">
              {pickText(item.statement, item.statement_ar, locale)}
              {item.source_url ? <a className="ms-1 text-cyan hover:underline" href={item.source_url} target="_blank" rel="noreferrer">source</a> : null}
              <Badge tone="neutral" className="ms-1">{item.type}</Badge>
            </li>
          ))}
        </ul>
        <ul className="mt-2 space-y-1 text-[11px] text-muted">
          {(match.kb_refs || []).map((ref: any) => <li key={ref.chunk_id}>{t('strategy.kbRefs')}: {ref.document_title} · chunk {ref.ordinal} · {ref.score}</li>)}
        </ul>
        {match.risks?.length ? <p className="mt-2 text-[11px] text-warn">{t('strategy.risks')}: {match.risks.join(' ')}</p> : null}
      </details>
    </Card>
  )
}
