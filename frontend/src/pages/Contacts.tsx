import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import { AgentCard, Badge, Button, Card, Chips, EmptyState, ErrorState, PageHero, RightRail, SectionTitle, Skeleton, statusTone } from '../components/ui'
import CompanyContext from '../components/CompanyContext'
import { departmentLabel, pickText, statusLabel, useI18n, roleLabel } from '../i18n'
import { useContextTarget } from '../components/ContextMenu'
import { copyText, referenceFor } from '../components/clipboard'
import { useCanWrite } from '../components/useViewer'

export default function Contacts() {
  const { t, locale } = useI18n()
  const [params] = useSearchParams()
  const [runId, setRunId] = useState(params.get('run') || '')
  const [runs, setRuns] = useState<any[]>([])
  const [makers, setMakers] = useState<any[] | null>(null)
  const [requests, setRequests] = useState<any[]>([])
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [filter, setFilter] = useState('all')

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
      setMessage(`Enrichment ${statusLabel(result.status, locale)}. Contacts created: ${result.response_meta?.contacts_created ?? 0}.`)
      load()
    } catch (err: any) {
      setError(err.message)
    }
  }

  const visible = (makers || []).filter((maker) => filter === 'all' || (filter === 'verified' ? maker.verification_status === 'verified' : maker.verification_status !== 'verified'))

  const currentRun = runs.find((run: any) => run.id === runId) || runs[0]

  return (
    <div className="space-y-4">
      <PageHero
        ar={t('contacts.title')}
        en="Contacts and enrichment"
        hint={locale === 'ar'
          ? 'صنّاع القرار في الشركة، مع حالة التحقق وموافقة صريحة قبل أي إثراء مدفوع.'
          : 'Company decision makers with verification state and explicit approval before any paid enrichment.'}
        action={<Button onClick={request} disabled={!runId}>{t('contacts.approval')}</Button>}
      >
        <div className="flex flex-col gap-2 sm:flex-row">
          <select
            value={runId}
            onChange={(event) => setRunId(event.target.value)}
            className="min-h-11 flex-1 rounded-xl border border-line bg-panelSolid px-3 py-2 text-xs font-semibold"
            aria-label={locale === 'ar' ? 'الشركة' : 'Company'}
          >
            {runs.map((run) => <option key={run.id} value={run.id}>{run.company?.canonical_name || run.company?.name}</option>)}
          </select>
        </div>
        <Chips
          value={filter}
          onChange={setFilter}
          items={[
            { id: 'all', ar: 'كل الأدوار', en: 'All roles' },
            { id: 'verified', ar: 'موثّق', en: 'Verified' },
            { id: 'unverified', ar: 'غير موثّق', en: 'Unverified' }
          ]}
        />
      </PageHero>

      {currentRun ? (
        <CompanyContext
          company={currentRun.company?.canonical_name || currentRun.company?.name || ''}
          runId={currentRun.id}
          score={currentRun.score}
          runDate={currentRun.finished_at || currentRun.created_at}
          current="contacts"
        />
      ) : null}

      {error ? <ErrorState message={error} /> : null}
      {message ? <Card className="text-[11px] text-ok">{message}</Card> : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold">{locale === 'ar' ? 'أدوار الشركة' : 'Company roles'}</h2>
              <p className="text-[10px] uppercase tracking-[0.12em] text-muted">{locale === 'ar' ? 'أدوار الشركة' : 'Company roles'}</p>
            </div>
            <Badge tone="cyan">{visible.length}</Badge>
          </div>
          {!makers ? <div className="space-y-2">{[0, 1, 2].map((index) => <Skeleton key={index} className="h-20" />)}</div> : null}
          {makers && makers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line px-4 py-10 text-center text-[11px] text-muted">
              {locale === 'ar' ? 'تظهر أدوار صنّاع القرار بعد اكتمال بحث.' : 'Decision-maker roles appear after a research run completes.'}
            </div>
          ) : null}
          {makers && makers.length > 0 && visible.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line px-4 py-10 text-center text-[11px] text-muted">
              {locale === 'ar' ? 'لا يوجد دور بهذه الحالة.' : 'No role with this state.'}
            </div>
          ) : null}
          {visible.map((maker) => <MakerRow key={maker.id} maker={maker} onChange={load} labelDelete={t('common.delete')} />)}
        </div>

        <RightRail ar="سجل الإثراء" en="Enrichment activity">
          <Card>
            <SectionTitle ar="سجل الإثراء" en="Enrichment activity" action={<Badge tone="neutral">{requests.length}</Badge>} />
            {requests.length ? (
              <ul className="space-y-2">
                {requests.map((entry) => (
                  <li key={entry.id} className="rounded-xl border border-line px-3 py-2 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone={statusTone(entry.status)}>{statusLabel(entry.status, locale)}</Badge>
                      <span className="text-muted">{entry.created_at?.slice(0, 16).replace('T', ' ')}</span>
                    </div>
                    <p className="mt-1 text-muted">{entry.estimated_credits} credits estimated</p>
                    {entry.error ? <p className="mt-1 text-bad">{entry.error}</p> : null}
                    {entry.status === 'pending_approval' ? (
                      <div className="mt-2 flex gap-2">
                        <Button size="sm" onClick={() => approve(entry.id)}>{t('common.approve')}</Button>
                        <Button size="sm" variant="outline" onClick={() => api.rejectEnrichment(entry.id).then(load)}>{t('common.reject')}</Button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="rounded-xl border border-dashed border-line px-3 py-8 text-center text-[11px] text-muted">
                {locale === 'ar' ? 'لا توجد طلبات إثراء بعد.' : 'No enrichment requests yet.'}
              </div>
            )}
          </Card>
          <AgentCard
            ar="آية · جهات الاتصال"
            en="Aya · Contacts"
            statusAr={makers ? `${makers.length} دور محفوظ` : 'جارٍ التحميل'}
            statusEn={makers ? `${makers.length} roles stored` : 'Loading'}
          />
        </RightRail>
      </div>
    </div>
  )
}

/** Seniority values are stored as machine words; the screen names them in Arabic. */
const SENIORITY_TEXT: Record<string, string> = {
  head: 'رئيس قسم', director: 'مدير', manager: 'مدير', lead: 'قائد فريق',
  vp: 'نائب رئيس', c_level: 'إدارة عليا', executive: 'تنفيذي', senior: 'أول', mid: 'متوسط', junior: 'مبتدئ'
}

function MakerRow({ maker, onChange, labelDelete }: { maker: any; onChange: () => void; labelDelete: string }) {
  const { locale } = useI18n()
  const canWrite = useCanWrite()
  const first = maker.contacts?.[0]
  const target = useContextTarget([
    { id: 'copy-role', ar: 'نسخ الدور', en: 'Copy role', action: () => copyText(referenceFor([pickText(maker.role_title, maker.role_title_ar, locale), maker.department])) },
    { id: 'copy-email', ar: 'نسخ البريد', en: 'Copy email', disabled: !maker.contacts?.some((c: any) => c.kind === 'email'), action: () => copyText(maker.contacts?.find((c: any) => c.kind === 'email')?.value || '') },
    { id: 'copy-phone', ar: 'نسخ الهاتف', en: 'Copy phone', disabled: !maker.contacts?.some((c: any) => c.kind === 'phone'), action: () => copyText(maker.contacts?.find((c: any) => c.kind === 'phone')?.value || '') },
    { id: 'open-company', ar: 'فتح الشركة', en: 'Open company', disabled: !first?.company_id, action: () => first?.company_id && (window.location.hash = `#/companies/${first.company_id}`) },
    // Deleting and opting out change records, so the read-only demo never sees them.
    ...(canWrite ? [{ id: 'delete', ar: 'حذف جهة الاتصال', en: 'Delete contacts', danger: true, action: () => Promise.all((maker.contacts || []).map((contact: any) => api.deleteContact(contact.id))).then(onChange) }] : [])
  ])
  return (
    <Card {...target} data-row="contact">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold">{roleLabel(pickText(maker.role_title, maker.role_title_ar, locale), locale)}{maker.full_name ? ` · ${maker.full_name}` : ''}</h2>
          <p className="text-[11px] text-muted">
            {departmentLabel(maker.department, locale)}
            {maker.seniority ? ` · ${locale === 'ar' ? (SENIORITY_TEXT[maker.seniority] || maker.seniority) : maker.seniority}` : ''}
          </p>
          {maker.relevance_notes ? <p className="mt-1 text-[11px] text-muted">{pickText(maker.relevance_notes, maker.relevance_notes_ar, locale)}</p> : null}
        </div>
        <div className="text-end">
          <p className="text-lg font-extrabold text-cyan">{Math.round((maker.relevance_score || 0) * 100)}%</p>
          <Badge tone={statusTone(maker.verification_status)}>{statusLabel(maker.verification_status, locale)}</Badge>
        </div>
      </div>
      {maker.contacts?.length ? (
        <ul className="mt-3 space-y-1 text-[11px]">
          {maker.contacts.map((contact: any) => (
            <li key={contact.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-2 py-1">
              <span>{contact.kind}: <b>{contact.value}</b> · {contact.verification_status}{contact.opted_out ? ' · opted out' : ''}</span>
              <span className="flex gap-2">
                {canWrite ? (
                  <>
                    <button className="text-muted hover:text-ink" onClick={() => api.optOutContact(contact.id).then(onChange)}>Opt-out</button>
                    <button className="text-bad" onClick={() => api.deleteContact(contact.id).then(onChange)}>{labelDelete}</button>
                  </>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-[11px] text-muted">{locale === 'ar' ? 'لا توجد بيانات اتصال محفوظة. الإثراء يحتاج موافقة صريحة.' : 'No contact details stored. Enrichment requires approval.'}</p>}
    </Card>
  )
}
