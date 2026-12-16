import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import { Badge, Button, Card, EmptyState, ErrorState, ProgressBar, SectionTitle, Skeleton, statusTone } from '../components/ui'
import { useI18n } from '../i18n'
import { useContextTarget } from '../components/ContextMenu'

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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold">{t('matching.title')}</h1>
          <p className="text-xs text-muted">Explainable 0-100 opportunity score · تحليل قابل للتفسير</p>
        </div>
        <div className="flex items-center gap-2">
          <select value={runId} onChange={(event) => setRunId(event.target.value)} className="rounded-xl border border-line bg-panelSolid px-3 py-2 text-xs">
            {runs.map((run) => <option key={run.id} value={run.id}>{run.company?.canonical_name || run.company?.name} · {run.depth}</option>)}
          </select>
          {runId ? <Button variant="outline" onClick={() => api.rerunMatching(runId).then((payload) => setMatches(payload.matches))}>{t('common.retry')}</Button> : null}
        </div>
      </div>

      {error ? <ErrorState message={error} /> : null}
      {!matches ? <div className="space-y-2">{[0, 1, 2].map((index) => <Skeleton key={index} className="h-24" />)}</div> : null}
      {matches && matches.length === 0 ? <EmptyState title={t('common.empty')} body="Run research and add knowledge base documents to generate matches." action={<Button onClick={() => navigate('/research/new')}>{t('new.title')}</Button>} /> : null}

      {matches?.map((match) => (
        <Card key={match.id}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-bold">{match.service}</h2>
              <p className="text-[11px] text-muted">{match.department} · {locale === 'ar' ? 'الأولوية' : 'priority'}: {match.priority}</p>
            </div>
            <div className="text-end">
              <p className="text-2xl font-extrabold text-violet">{match.score}</p>
              <Badge tone={match.priority === 'high' ? 'ok' : match.priority === 'medium' ? 'warn' : 'neutral'}>{match.priority}</Badge>
            </div>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {Object.entries(match.breakdown).map(([key, value]) => (
              <div key={key}>
                <div className="flex items-center justify-between text-[10px] text-muted">
                  <span>{key.replace(/_/g, ' ')} · {Math.round((weights[key] || 0) * 100)}%</span>
                  <span>{Number(value).toFixed(2)}</span>
                </div>
                <ProgressBar value={Number(value) * 100} />
              </div>
            ))}
          </div>
          <details className="mt-3 rounded-xl border border-line p-3">
            <summary className="cursor-pointer text-[11px] font-bold">{t('profile.evidence')} · evidence</summary>
            <ul className="mt-2 space-y-1 text-[11px]">
              {match.evidence.map((item: any) => (
                <li key={item.claim_id} className="bidi-text text-muted">
                  {item.statement}
                  {item.source_url ? <a className="ms-1 text-cyan hover:underline" href={item.source_url} target="_blank" rel="noreferrer">source</a> : null}
                  <Badge tone="neutral" className="ms-1">{item.type}</Badge>
                </li>
              ))}
            </ul>
            <ul className="mt-2 space-y-1 text-[11px] text-muted">
              {match.kb_refs.map((ref: any) => <li key={ref.chunk_id}>{t('strategy.kbRefs')}: {ref.document_title} · chunk {ref.ordinal} · {ref.score}</li>)}
            </ul>
            {match.risks?.length ? <p className="mt-2 text-[11px] text-warn">{t('strategy.risks')}: {match.risks.join(' ')}</p> : null}
          </details>
        </Card>
      ))}

      {criteria.length ? (
        <Card>
          <SectionTitle ar={t('matching.criteria')} en="Documented scoring criteria" />
          <ul className="space-y-2 text-[11px]">
            {criteria.map((item) => (
              <li key={item.key} className="rounded-xl border border-line px-3 py-2">
                <p className="font-bold">{item.key.replace(/_/g, ' ')} · {Math.round(item.weight * 100)}%</p>
                <p className="text-muted">{locale === 'ar' ? item.ar : item.en}</p>
                <p className="text-[10px] text-muted">{item.measure}</p>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  )
}
