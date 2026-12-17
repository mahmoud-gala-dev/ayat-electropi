import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import { Badge, Button, Card, EmptyState, ErrorState, Input, Skeleton, statusTone, PageHead } from '../components/ui'
import { useI18n } from '../i18n'
import { useContextTarget } from '../components/ContextMenu'
import { copyText, referenceFor } from '../components/clipboard'
import { useCanWrite } from '../components/useViewer'

export default function History() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [runs, setRuns] = useState<any[] | null>(null)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')

  const load = () => {
    setError('')
    api.runs({ q: query, status }).then((payload) => setRuns(payload.runs)).catch((err) => setError(err.message))
  }
  useEffect(load, [status])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <PageHead ar={t('nav.history')} en="Research history" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && load()} placeholder={t('common.search')} className="w-44" />
          <select value={status} onChange={(event) => setStatus(event.target.value)} className="rounded-xl border border-line bg-panelSolid px-3 py-2 text-xs">
            <option value="">{t('common.all')}</option>
            {['queued', 'running', 'completed', 'completed_with_warnings', 'blocked', 'failed', 'canceled'].map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
          <Button variant="outline" onClick={load}>{t('common.search')}</Button>
          <Button onClick={() => navigate('/research/new')}>{t('new.title')}</Button>
        </div>
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!runs ? <div className="space-y-2">{[0, 1, 2].map((index) => <Skeleton key={index} className="h-16" />)}</div> : null}

      {runs && runs.length === 0 ? <EmptyState title={t('common.empty')} body="Run a company research to see it here." action={<Button onClick={() => navigate('/research/new')}>{t('new.title')}</Button>} /> : null}

      {runs && runs.length > 0 ? (
        <div className="grid gap-2 lg:hidden">
          {runs.map((run) => <RunCard key={run.id} run={run} navigate={navigate} />)}
        </div>
      ) : null}

      {runs && runs.length > 0 ? (
        <Card className="hidden overflow-x-auto p-0 lg:block">
          <table className="w-full min-w-[640px] text-xs">
            <thead className="text-[10px] uppercase tracking-wide text-muted">
              <tr>
                <th className="p-3 text-start">{t('common.company')}</th>
                <th className="p-3 text-start">{t('common.status')}</th>
                <th className="p-3 text-start">{t('common.score')}</th>
                <th className="p-3 text-start">{t('common.date')}</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((run) => <RunRow key={run.id} run={run} navigate={navigate} />)}
            </tbody>
          </table>
        </Card>
      ) : null}
    </div>
  )
}

function useRunMenu(run: any, navigate: (path: string) => void) {
  const canWrite = useCanWrite()
  const name = run.company?.canonical_name || run.company?.name || ''
  return useContextTarget([
    { id: 'open', ar: 'فتح البحث', en: 'Open research', action: () => navigate(`/research/${run.id}`) },
    { id: 'company', ar: 'ملف الشركة', en: 'Company profile', action: () => navigate(`/companies/${run.company_id}`) },
    { id: 'copy', ar: 'نسخ اسم الشركة', en: 'Copy company name', action: () => copyText(referenceFor([name, run.company?.country])) },
    { id: 'export', ar: 'تصدير تقرير', en: 'Export a report', action: () => navigate(`/reports?run=${run.id}`) },
    // Only a writer can start work; the demo sees the reading commands alone.
    ...(canWrite ? [{ id: 'retry', ar: 'إعادة التحليل', en: 'Re-run research', action: () => api.retryRun(run.id) }] : [])
  ])
}

/** Phone layout: one card per run instead of a table that has to scroll sideways. */
function RunCard({ run, navigate }: { run: any; navigate: (path: string) => void }) {
  const target = useRunMenu(run, navigate)
  return (
    <div {...target} data-row="run" className="glass lift rounded-2xl p-3">
      <div className="flex items-start justify-between gap-2">
        <button className="min-w-0 text-start" onClick={() => navigate(`/research/${run.id}`)}>
          <span className="block truncate text-sm font-bold">{run.company?.canonical_name || run.company?.name || '—'}</span>
          <span className="block text-[10px] text-muted">{run.company?.country} · {run.depth}</span>
        </button>
        <span className="text-lg font-extrabold text-violet">{run.score ?? '—'}</span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Badge tone={statusTone(run.status)}>{run.status}</Badge>
        {run.simulated ? <Badge tone="warn">SIM</Badge> : null}
        <span className="text-[10px] text-muted">{run.created_at?.slice(0, 16).replace('T', ' ')}</span>
      </div>
    </div>
  )
}

function RunRow({ run, navigate }: { run: any; navigate: (path: string) => void }) {
  const target = useRunMenu(run, navigate)
  return (
    <tr {...target} data-row="run" className="border-t border-line hover:bg-white/[0.03]">
      <td className="p-3 font-semibold">
        <button className="text-start hover:underline" onClick={() => navigate(`/research/${run.id}`)}>{run.company?.canonical_name || run.company?.name || '—'}</button>
        <span className="block text-[10px] text-muted">{run.company?.country} · {run.depth}</span>
      </td>
      <td className="p-3">
        <Badge tone={statusTone(run.status)}>{run.status}</Badge>
        {run.simulated ? <Badge tone="warn" className="ms-1">SIM</Badge> : null}
      </td>
      <td className="p-3 font-bold">{run.score ?? '—'}</td>
      <td className="p-3 text-muted">{run.created_at?.slice(0, 16).replace('T', ' ')}</td>
    </tr>
  )
}
