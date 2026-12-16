import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import { Badge, Button, Card, EmptyState, ErrorState, SectionTitle, Skeleton, statusTone } from '../components/ui'
import { useI18n } from '../i18n'
import { useContextTarget } from '../components/ContextMenu'

export default function Contacts() {
  const { t } = useI18n()
  const [params] = useSearchParams()
  const [runId, setRunId] = useState(params.get('run') || '')
  const [runs, setRuns] = useState<any[]>([])
  const [makers, setMakers] = useState<any[] | null>(null)
  const [requests, setRequests] = useState<any[]>([])
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const load = () => {
    if (!runId) return
    setError('')
    api.decisionMakers(runId).then((payload) => setMakers(payload.decision_makers)).catch((err) => setError(err.message))
    api.enrichments(runId).then((payload) => setRequests(payload.requests)).catch(() => undefined)
  }

  useEffect(() => {
    api.runs({ limit: 30 }).then((payload) => {
      setRuns(payload.runs)
      if (!runId && payload.runs[0]) setRunId(payload.runs[0].id)
    }).catch((err) => setError(err.message))
  }, [])

  useEffect(load, [runId])

  const request = async () => {
    try {
      const created = await api.requestEnrichment(runId)
      setMessage(`Approval requested (${created.estimated_credits} credits estimated). Nothing is spent until you approve.`)
      load()
    } catch (err: any) {
      setError(err.message)
    }
  }

  const approve = async (id: string) => {
    try {
      const result = await api.approveEnrichment(id)
      setMessage(`Enrichment ${result.status}. Contacts created: ${result.response_meta?.contacts_created ?? 0}.`)
      load()
    } catch (err: any) {
      setError(err.message)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold">{t('contacts.title')}</h1>
          <p className="text-xs text-muted">{t('contacts.policy')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={runId} onChange={(event) => setRunId(event.target.value)} className="rounded-xl border border-line bg-panelSolid px-3 py-2 text-xs">
            {runs.map((run) => <option key={run.id} value={run.id}>{run.company?.canonical_name || run.company?.name}</option>)}
          </select>
          <Button onClick={request} disabled={!runId}>{t('contacts.approval')}</Button>
        </div>
      </div>

      {error ? <ErrorState message={error} /> : null}
      {message ? <Card className="text-[11px] text-ok">{message}</Card> : null}

      {requests.length ? (
        <Card>
          <SectionTitle ar="طلبات الإثراء" en="Enrichment requests" />
          <ul className="space-y-2">
            {requests.map((request) => (
              <li key={request.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-[11px]">
                <span>
                  <Badge tone={statusTone(request.status)}>{request.status}</Badge>
                  <span className="ms-2 text-muted">{request.estimated_credits} credits · {request.created_at?.slice(0, 16).replace('T', ' ')}</span>
                  {request.error ? <span className="ms-2 text-bad">{request.error}</span> : null}
                </span>
                {request.status === 'pending_approval' ? (
                  <span className="flex gap-2">
                    <Button size="sm" onClick={() => approve(request.id)}>{t('common.approve')}</Button>
                    <Button size="sm" variant="outline" onClick={() => api.rejectEnrichment(request.id).then(load)}>{t('common.reject')}</Button>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {!makers ? <div className="space-y-2">{[0, 1, 2].map((index) => <Skeleton key={index} className="h-20" />)}</div> : null}
      {makers && makers.length === 0 ? <EmptyState title={t('common.empty')} body="Decision-maker roles appear after a research run completes." /> : null}

      {makers?.map((maker) => <MakerRow key={maker.id} maker={maker} onChange={load} labelDelete={t('common.delete')} />)}
    </div>
  )
}

function MakerRow({ maker, onChange, labelDelete }: { maker: any; onChange: () => void; labelDelete: string }) {
  const target = useContextTarget([
    { id: 'copy', ar: 'نسخ الدور', en: 'Copy role', action: () => navigator.clipboard?.writeText(maker.role_title) },
    { id: 'delete', ar: 'حذف جهة الاتصال', en: 'Delete contacts', danger: true, action: () => Promise.all((maker.contacts || []).map((contact: any) => api.deleteContact(contact.id))).then(onChange) }
  ])
  return (
    <Card {...target}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold">{maker.role_title}{maker.full_name ? ` · ${maker.full_name}` : ''}</h2>
          <p className="text-[11px] text-muted">{maker.department} · {maker.seniority} · {maker.source}</p>
          {maker.relevance_notes ? <p className="mt-1 text-[11px] text-muted">{maker.relevance_notes}</p> : null}
        </div>
        <div className="text-end">
          <p className="text-lg font-extrabold text-cyan">{Math.round((maker.relevance_score || 0) * 100)}%</p>
          <Badge tone={statusTone(maker.verification_status)}>{maker.verification_status}</Badge>
        </div>
      </div>
      {maker.contacts?.length ? (
        <ul className="mt-3 space-y-1 text-[11px]">
          {maker.contacts.map((contact: any) => (
            <li key={contact.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-2 py-1">
              <span>{contact.kind}: <b>{contact.value}</b> · {contact.verification_status}{contact.opted_out ? ' · opted out' : ''}</span>
              <span className="flex gap-2">
                <button className="text-muted hover:text-ink" onClick={() => api.optOutContact(contact.id).then(onChange)}>Opt-out</button>
                <button className="text-bad" onClick={() => api.deleteContact(contact.id).then(onChange)}>{labelDelete}</button>
              </span>
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-[11px] text-muted">No contact details stored. Enrichment requires approval.</p>}
    </Card>
  )
}
