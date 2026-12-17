import { useEffect, useMemo, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { api } from '../api/client'
import { Badge, Button, Card, ErrorState, ProgressBar, Skeleton, statusTone } from '../components/ui'
import { useI18n } from '../i18n'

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

export default function ResearchProgress() {
  const { runId = '' } = useParams()
  const { t, locale } = useI18n()
  const [run, setRun] = useState<any>(null)
  const [error, setError] = useState('')

  const load = () => {
    api.run(runId).then(setRun).catch((err) => setError(err.message))
  }

  useEffect(() => {
    load()
    const timer = setInterval(load, 2500)
    return () => clearInterval(timer)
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
            {t('progress.title')} · {run.depth} · {run.model || (run.simulated ? (locale === 'ar' ? 'محاكاة' : 'simulated') : (locale === 'ar' ? 'بانتظار الموديل' : 'model pending'))}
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
          <Badge tone={statusTone(run.status)}>{run.status}</Badge>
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
        <div className="mb-2 flex items-center justify-between text-xs">
          <span>{t('progress.stages')}</span>
          <span className="font-bold">{run.progress}%</span>
        </div>
        <ProgressBar value={run.progress} tone={run.status === 'failed' || run.status === 'blocked' ? 'warn' : 'violet'} />
        {run.error ? <p className="mt-3 rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 text-xs text-bad">{run.error}</p> : null}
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
                <p className="truncate text-[11px] text-muted">{stage.detail || '—'}</p>
              </div>
              <Badge tone={statusTone(stage.status)}>{stage.status}</Badge>
            </li>
          ))}
        </ol>
      </Card>

      {finished ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Card>
            <p className="text-xs font-bold">{t('common.score')}</p>
            <p className="mt-1 text-3xl font-extrabold text-violet">{run.score ?? 0}<span className="text-xs text-muted"> /100</span></p>
            <p className="mt-1 text-[11px] text-muted">{run.counts?.claims ?? 0} claims · {run.counts?.sources ?? 0} sources</p>
          </Card>
          <Card>
            <p className="text-xs font-bold">Cost · التكلفة</p>
            <p className="mt-1 text-3xl font-extrabold text-cyan">${(run.cost_usd ?? 0).toFixed(4)}</p>
            <p className="mt-1 text-[11px] text-muted">{(run.tokens_in || 0) + (run.tokens_out || 0)} tokens</p>
          </Card>
        </div>
      ) : null}
    </div>
  )
}
