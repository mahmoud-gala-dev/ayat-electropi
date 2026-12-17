import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import { Badge, Button, Card, EmptyState, ErrorState, SectionTitle, Skeleton, statusTone, PageHead } from '../components/ui'
import CompanyContext from '../components/CompanyContext'
import { useI18n, pickText, providerLabel, statusLabel, roleLabel } from '../i18n'
import { formatNumber } from '../components/format'

export default function Strategist() {
  const { t, locale } = useI18n()
  const [params] = useSearchParams()
  const [runId, setRunId] = useState(params.get('run') || '')
  const [runs, setRuns] = useState<any[]>([])
  const [strategy, setStrategy] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    api.runs({ limit: 30 }).then((payload) => {
      setRuns(payload.runs)
      if (!runId && payload.runs[0]) setRunId(payload.runs[0].id)
    }).catch((err) => setError(err.message))
  }, [])

  const load = () => {
    if (!runId) return
    setLoading(true)
    api.strategy(runId).then((payload) => setStrategy(payload.strategy)).catch((err) => setError(err.message)).finally(() => setLoading(false))
  }
  useEffect(load, [runId])

  const generate = async () => {
    setLoading(true)
    try {
      const payload = await api.generateStrategy(runId)
      setStrategy(payload.strategy)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const content = strategy?.content || {}
  const noteText = String(content.confidence?.notes || '')
  // The stored note is an English working sentence; the Arabic page keeps the number and drops it.
  const confidenceNote = locale === 'ar'
    ? (/[\u0600-\u06FF]/.test(noteText) ? noteText : '')
    : noteText

  const currentRun = runs.find((run: any) => run.id === runId) || runs[0]

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <PageHead ar={t('strategy.title')} en="Sales strategy" />

      {currentRun ? (
        <CompanyContext
          company={currentRun.company?.canonical_name || currentRun.company?.name || ''}
          runId={currentRun.id}
          score={currentRun.score}
          runDate={currentRun.finished_at || currentRun.created_at}
          current="strategist"
        />
      ) : null}
          {strategy?.generated_by ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge tone="violet">{providerLabel(strategy.generated_by, locale)}</Badge>
              {content.confidence?.level ? <Badge tone="cyan">{content.confidence.level}</Badge> : null}
            </div>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <select value={runId} onChange={(event) => setRunId(event.target.value)} className="min-h-11 rounded-xl border border-line bg-panelSolid px-3 py-2 text-xs font-semibold">
            {runs.map((run) => <option key={run.id} value={run.id}>{run.company?.canonical_name || run.company?.name}</option>)}
          </select>
          <Button onClick={generate} disabled={!runId || loading}>{t('strategy.generate')}</Button>
        </div>
      </Card>

      {error ? <ErrorState message={error} /> : null}
      {loading ? <Skeleton className="h-40" /> : null}
      {!loading && !strategy ? <EmptyState title={t('common.empty')} body={locale === 'ar' ? 'ولّد استراتيجية بعد اكتمال تشغيل بحث.' : 'Generate a strategy after a research run completes.'} action={<Button onClick={generate} disabled={!runId}>{t('strategy.generate')}</Button>} /> : null}

      {strategy ? (
        <>
          <Card className="p-5 sm:p-7">
            <SectionTitle size="lg" ar="ملخص تنفيذي" en="Executive overview" action={<Badge tone="violet">{providerLabel(strategy.generated_by, locale)}</Badge>} />
            <p className="bidi-text text-[17px] leading-9 text-ink sm:text-[18px] sm:leading-[2.1]">{pickText(content.executive_overview, content.executive_overview_ar, locale)}</p>
            {content.confidence ? (
              <p className="mt-4 flex flex-wrap items-center gap-2 text-[13px] text-muted">
                <span className="font-semibold text-ink">{locale === 'ar' ? 'الثقة' : 'Confidence'}:</span>
                <span className="tabular-nums">{formatNumber(content.confidence.level, locale, 2)}</span>
                {confidenceNote ? <span>· {confidenceNote}</span> : null}
              </p>
            ) : null}
          </Card>

          <div className="grid items-stretch gap-4 lg:grid-cols-2">
            <Card className="p-5 sm:p-7">
              <SectionTitle size="lg" ar="لماذا عميل محتمل" en="Why this company" />
              <ul className="space-y-3 text-[15px] leading-8 text-muted">{(pickText(content.why_prospect, content.why_prospect_ar, locale) || []).map((item: string) => <li key={item} dir="auto" className="flex gap-2.5"><span className="text-violet">•</span><span className="bidi-text">{item}</span></li>)}</ul>
            </Card>
            <Card className="p-5 sm:p-7">
              <SectionTitle size="lg" ar="الخدمات المقترحة" en="Recommended services" />
              <ul className="space-y-3 text-[15px] leading-8">{(pickText(content.recommended_services, content.recommended_services_ar, locale) || []).map((item: string) => <li key={item} dir="auto" className="flex gap-2.5"><span className="text-violet">•</span><span className="bidi-text">{item}</span></li>)}</ul>
            </Card>
            <Card className="p-5 sm:p-7">
              <SectionTitle size="lg" ar="بدايات المحادثة" en="Conversation starters" />
              <ul className="space-y-3 text-[15px] leading-8 text-muted">{(pickText(content.conversation_starters, content.conversation_starters_ar, locale) || []).map((item: string) => <li key={item} dir="auto" className="flex gap-2.5"><span className="text-violet">•</span><span className="bidi-text">{item}</span></li>)}</ul>
            </Card>
            <Card className="p-5 sm:p-7">
              <SectionTitle size="lg" ar="الاعتراضات المتوقعة" en="Objections" />
              <ul className="space-y-3 text-[15px] leading-8 text-muted">{(pickText(content.objections, content.objections_ar, locale) || []).map((item: any) => <li key={item.objection} className="bidi-text"><b>{pickText(item.objection, item.objection_ar, locale)}</b> — {pickText(item.response, item.response_ar, locale)}</li>)}</ul>
            </Card>
          </div>

          <Card className="p-5 sm:p-7">
            <SectionTitle size="lg" ar="مسودات البريد" en="Email drafts (approval required)" />
            {(strategy.email_drafts || []).filter((draft: any) => !draft.language || draft.language === locale || !(strategy.email_drafts || []).some((other: any) => other.language === locale)).length === 0 ? <p className="text-[11px] text-muted">{t('common.empty')}</p> : null}
            <ul className="space-y-2">
              {(strategy.email_drafts || []).filter((draft: any) => !draft.language || draft.language === locale || !(strategy.email_drafts || []).some((other: any) => other.language === locale)).map((draft: any) => (
                <li key={draft.id} className="rounded-2xl border border-line p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[16px] font-bold">{draft.subject}</p>
                    <Badge tone={statusTone(draft.status)}>{statusLabel(draft.status, locale)}</Badge>
                  </div>
                  <p className="text-[12px] text-muted">{t('strategy.toRole')}: {roleLabel(draft.to_role, locale)}{draft.language ? ` · ${draft.language === 'ar' ? (locale === 'ar' ? 'العربية' : 'Arabic') : (locale === 'ar' ? 'الإنجليزية' : 'English')}` : ''}</p>
                  <pre className="bidi-text mt-3 whitespace-pre-wrap font-sans text-[15px] leading-8">{draft.body}</pre>
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" onClick={() => api.approveDraft(draft.id).then(load)}>{t('strategy.approve')}</Button>
                    <Button size="sm" variant="outline" onClick={() => api.rejectDraft(draft.id).then(load)}>{t('common.reject')}</Button>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </>
      ) : null}
    </div>
  )
}
