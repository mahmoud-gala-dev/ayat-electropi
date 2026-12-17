import { useEffect, useMemo, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { api } from '../api/client'
import { Badge, Button, Card, ErrorState, ProgressBar, Skeleton, statusTone } from '../components/ui'
import { pickText, useI18n, depthLabel } from '../i18n'

// The search stage is named after the service that supplied this run's sources.
const SEARCH_STAGE_LABELS: Record<string, { ar: string; en: string }> = {
  tavily: { ar: 'بحث Tavily', en: 'Tavily search' },
  google: { ar: 'Google Search grounding', en: 'Google Search grounding' }
}

const STAGE_LABELS: Record<string, { ar: string; en: string }> = {
  identification: { ar: 'تحديد هوية الشركة', en: 'Company identification' },
  planning: { ar: 'تخطيط البحث', en: 'Research planning' },
  grounding: { ar: 'البحث عبر الويب', en: 'Web search' },
  source_validation: { ar: 'التحقق من المصادر', en: 'Source validation' },
  profile: { ar: 'ملف الشركة', en: 'Company profile' },
  knowledge_retrieval: { ar: 'استرجاع المعرفة', en: 'Knowledge retrieval' },
  matching: { ar: 'المطابقة الذكية', en: 'AI business matching' },
  decision_makers: { ar: 'جهات اتخاذ القرار', en: 'Decision makers' },
  enrichment: { ar: 'إثراء جهات الاتصال', en: 'Contact enrichment' },
  strategy: { ar: 'الاستراتيجية البيعية', en: 'Sales strategy' },
  report: { ar: 'توليد التقرير', en: 'Report generation' }
}

// The stage statuses in the reader's language: this page used to show "pending"/"done" in both.
const STATUS_LABELS: Record<string, { ar: string; en: string }> = {
  pending: { ar: 'قيد الانتظار', en: 'Pending' },
  running: { ar: 'جاري', en: 'Running' },
  done: { ar: 'تم', en: 'Done' },
  warning: { ar: 'تم مع ملاحظة', en: 'Done with a warning' },
  failed: { ar: 'فشل', en: 'Failed' },
  blocked: { ar: 'متوقف', en: 'Blocked' },
  skipped: { ar: 'لم يُنفَّذ', en: 'Skipped' }
}

const RUN_STATUS_LABELS: Record<string, { ar: string; en: string }> = {
  queued: { ar: 'في الانتظار', en: 'Queued' },
  running: { ar: 'جاري', en: 'Running' },
  completed: { ar: 'اكتمل', en: 'Completed' },
  completed_with_warnings: { ar: 'اكتمل مع ملاحظات', en: 'Completed with warnings' },
  failed: { ar: 'فشل', en: 'Failed' },
  blocked: { ar: 'متوقف', en: 'Blocked' },
  canceled: { ar: 'أُلغي', en: 'Canceled' }
}

function elapsedSince(iso: string | null | undefined, now: number): string {
  if (!iso) return ''
  const started = new Date(iso).getTime()
  if (!Number.isFinite(started)) return ''
  const seconds = Math.max(0, Math.round((now - started) / 1000))
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`
}

/** A stage's detail line, with an internal error message kept out of the Arabic sentence.

An old run can hold a Python error as its stored detail ("name 'X' is not defined"). That is a fault
of the run, not something to print as Arabic prose, so the line says the stage failed and the exact
message stays in the tooltip for whoever debugs it.
*/
function stageDetail(stage: any, locale: string): { text: string; raw: string } {
  const raw = pickText(stage?.detail, stage?.detail_ar, locale) || ''
  const looksInternal = /is not defined|Traceback|AttributeError|TypeError|KeyError|ValueError|NoneType/i.test(raw)
  if (!looksInternal) return { text: raw, raw }
  const cleaned = raw.replace(/^\s*(?:فشل|Failed|FAILED)\s*:\s*/i, '')
  return {
    text: locale === 'ar'
      ? 'تعذّر إكمال هذه المرحلة بسبب خطأ داخلي — التفصيل في التلميح'
      : `This stage hit an internal error (${cleaned})`,
    raw
  }
}

export default function ResearchProgress() {
  const { runId = '' } = useParams()
  const { t, locale } = useI18n()
  const [run, setRun] = useState<any>(null)
  const [error, setError] = useState('')
  const [now, setNow] = useState(() => Date.now())

  const load = () => {
    api.run(runId).then(setRun).catch((err) => setError(err.message))
  }

  useEffect(() => {
    load()
    const timer = setInterval(load, 2500)
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => { clearInterval(timer); clearInterval(tick) }
  }, [runId])

  const finished = useMemo(
    () => run && ['completed', 'completed_with_warnings', 'failed', 'blocked', 'canceled'].includes(run.status),
    [run]
  )

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!run) return <div className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-40" /></div>

  const company = run.company || {}

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold">{company.canonical_name || company.name}</h1>
          <p className="text-xs text-muted">
            {t('progress.title')} · {depthLabel(run.depth, locale)} · {run.model || (run.simulated ? (locale === 'ar' ? 'محاكاة' : 'simulated') : (locale === 'ar' ? 'بانتظار الموديل' : 'model pending'))}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {run.simulated ? <Badge tone="warn">SIMULATED · محاكاة</Badge> : null}
          {run.search_fallback === 'google_not_enabled' ? (
            <Badge tone="warn">
              {locale === 'ar' ? 'Google غير مُفعّل — الاستمرار عبر Tavily' : 'Google not enabled — continuing with Tavily'}
            </Badge>
          ) : null}
          {run.search_fallback === 'google_unusable' ? (
            <Badge tone="warn">
              {locale === 'ar' ? 'ردّ Google بلا مصادر — الاستمرار عبر Tavily' : 'Google returned no usable sources — continuing with Tavily'}
            </Badge>
          ) : null}
          <Badge tone={statusTone(run.status)}>
            {locale === 'ar' ? RUN_STATUS_LABELS[run.status]?.ar : RUN_STATUS_LABELS[run.status]?.en}
          </Badge>
          {!finished ? <Button size="sm" variant="outline" onClick={() => api.cancelRun(run.id)}>{t('progress.cancel')}</Button> : null}
          {finished ? (
            <>
              <Button size="sm" variant="outline" onClick={() => api.retryRun(run.id).then(load)}>{t('common.retry')}</Button>
              <Link to={`/companies/${run.company_id}`}><Button size="sm">{t('profile.title')}</Button></Link>
            </>
          ) : null}
        </div>
      </div>

      <Card>
        {(() => {
          const stages: any[] = run.stages || []
          const total = stages.length || 11
          const done = stages.filter((stage: any) => ['done', 'warning'].includes(stage.status)).length
          const current = stages.find((stage: any) => stage.status === 'running')
            || stages.find((stage: any) => stage.status === 'pending')
          const blockedAt = stages.find((stage: any) => ['failed', 'blocked'].includes(stage.status))
          const stopped = ['failed', 'blocked', 'canceled'].includes(run.status)
          const stageName = (stage: any) => locale === 'ar'
            ? ((stage?.name === 'grounding' && SEARCH_STAGE_LABELS[run.search_provider]?.ar) || STAGE_LABELS[stage?.name]?.ar || stage?.name || '')
            : ((stage?.name === 'grounding' && SEARCH_STAGE_LABELS[run.search_provider]?.en) || STAGE_LABELS[stage?.name]?.en || stage?.name || '')
          const lastDetail = [...stages].reverse().find((stage: any) => stage.detail && stage.detail.trim())
          const percent = Math.max(0, Math.min(100, Number(run.progress) || 0))
          return (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-extrabold">{locale === 'ar' ? 'تقدم التشغيل' : 'Run progress'}</p>
                <Badge tone={statusTone(run.status)}>
                  {locale === 'ar' ? RUN_STATUS_LABELS[run.status]?.ar : RUN_STATUS_LABELS[run.status]?.en}
                </Badge>
              </div>

              <div className="relative mt-3 h-6 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full rounded-full bg-gradient-to-r transition-all duration-700 ease-out ${stopped ? 'from-warn to-pink' : 'from-violet to-cyan'}`}
                  style={{ width: `${percent}%` }}
                />
                <span className="absolute inset-0 flex items-center justify-center text-[11px] font-extrabold tabular-nums text-white drop-shadow">
                  {percent}%
                </span>
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                <span>
                  {current ? `${locale === 'ar' ? 'المرحلة الحالية' : 'Current stage'}: ${stageName(current)}` : (locale === 'ar' ? 'لا مرحلة جارية' : 'No stage running')}
                </span>
                <span className="tabular-nums">{locale === 'ar' ? `${done} من ${total} مرحلة` : `${done} of ${total} stages`}</span>
              </div>

              <div className="mt-3 flex items-center gap-1" aria-hidden>
                {stages.map((stage: any) => (
                  <span
                    key={stage.name}
                    title={`${stageName(stage)} · ${locale === 'ar' ? STATUS_LABELS[stage.status]?.ar : STATUS_LABELS[stage.status]?.en}`}
                    className={`h-1.5 flex-1 rounded-full transition-colors duration-500 ${
                      stage.status === 'done' ? 'bg-ok'
                        : stage.status === 'warning' ? 'bg-warn'
                        : ['failed', 'blocked'].includes(stage.status) ? 'bg-bad'
                        : stage.status === 'running' ? 'animate-pulse bg-violet'
                        : stage.status === 'skipped' ? 'bg-white/20'
                        : 'bg-white/10'
                    }`}
                  />
                ))}
              </div>

              <div className="mt-3 rounded-xl border border-line bg-white/[0.02] px-3 py-2 text-[11px]">
                {stopped ? (
                  <p className="text-bad">
                    {locale === 'ar' ? 'توقف عند: ' : 'Stopped at: '}
                    <b>{blockedAt ? stageName(blockedAt) : (locale === 'ar' ? 'مرحلة غير معروفة' : 'unknown stage')}</b>
                    {run.error ? <span className="text-muted"> — {run.error}</span> : null}
                  </p>
                ) : (
                  <p className="text-muted">
                    <span className="me-2 inline-block h-2 w-2 animate-pulse rounded-full bg-ok align-middle" />
                    {current
                      ? (locale === 'ar'
                          ? `يعمل الآن على ${stageName(current)}${current.started_at ? ` منذ ${elapsedSince(current.started_at, now)}` : ''}`
                          : `Working on ${stageName(current)}${current.started_at ? ` for ${elapsedSince(current.started_at, now)}` : ''}`)
                      : (locale === 'ar' ? 'جارٍ تجهيز المرحلة التالية' : 'Preparing the next stage')}
                    {' · '}
                    {locale === 'ar'
                      ? `${run.counts?.sources ?? 0} مصدر و${run.counts?.claims ?? 0} معلومة حتى الآن`
                      : `${run.counts?.sources ?? 0} sources and ${run.counts?.claims ?? 0} claims so far`}
                    {lastDetail ? <span className="block truncate pt-1 text-[10px] opacity-80" title={stageDetail(lastDetail, locale).raw}>{stageDetail(lastDetail, locale).text}</span> : null}
                  </p>
                )}
              </div>
            </>
          )
        })()}
      </Card>

      <Card>
        <ol className="space-y-2">
          {(run.stages || []).map((stage: any) => (
            <li key={stage.name} className="flex items-start justify-between gap-3 rounded-xl border border-line px-3 py-2">
              <div className="min-w-0">
                <p className="text-xs font-bold">
                  {locale === 'ar'
                    ? (stage.name === 'grounding' && SEARCH_STAGE_LABELS[run.search_provider]?.ar) || STAGE_LABELS[stage.name]?.ar
                    : (stage.name === 'grounding' && SEARCH_STAGE_LABELS[run.search_provider]?.en) || STAGE_LABELS[stage.name]?.en}
                </p>
                <p className="truncate text-[11px] text-muted" title={stageDetail(stage, locale).raw}>{stageDetail(stage, locale).text || '—'}</p>
              </div>
              <Badge tone={statusTone(stage.status)}>
                {locale === 'ar' ? STATUS_LABELS[stage.status]?.ar : STATUS_LABELS[stage.status]?.en}
              </Badge>
            </li>
          ))}
        </ol>
      </Card>

      {finished ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Card>
            <p className="text-xs font-bold">{t('common.score')}</p>
            <p className="mt-1 text-3xl font-extrabold text-violet">{run.score ?? 0}<span className="text-xs text-muted"> /100</span></p>
            <p className="mt-1 text-[11px] text-muted">{locale === 'ar' ? `${run.counts?.claims ?? 0} معلومة · ${run.counts?.sources ?? 0} مصدر` : `${run.counts?.claims ?? 0} claims · ${run.counts?.sources ?? 0} sources`}</p>
          </Card>
          <Card>
            <p className="text-xs font-bold">{locale === 'ar' ? 'التكلفة' : 'Cost'}</p>
            <p className="mt-1 text-3xl font-extrabold text-cyan">${(run.cost_usd ?? 0).toFixed(4)}</p>
            <p className="mt-1 text-[11px] text-muted">{(run.tokens_in || 0) + (run.tokens_out || 0)} {locale === 'ar' ? 'وحدة رموز' : 'tokens'}</p>
          </Card>
        </div>
      ) : null}
    </div>
  )
}
