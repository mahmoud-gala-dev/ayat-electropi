import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import { Badge, Button, Card, EmptyState, ErrorState, Skeleton } from '../components/ui'
import { useI18n } from '../i18n'

export default function Opportunities() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [rows, setRows] = useState<any[] | null>(null)
  const [error, setError] = useState('')
  const [priority, setPriority] = useState('')

  useEffect(() => {
    api.runs({ limit: 40 })
      .then(async (payload) => {
        const collected: any[] = []
        for (const run of payload.runs.slice(0, 12)) {
          try {
            const matches = await api.matches(run.id)
            for (const match of matches.matches) {
              collected.push({ ...match, company: run.company?.canonical_name || run.company?.name, runId: run.id, simulated: run.simulated })
            }
          } catch { /* skip runs without matches */ }
        }
        collected.sort((a, b) => b.score - a.score)
        setRows(collected)
      })
      .catch((err) => setError(err.message))
  }, [])

  const filtered = (rows || []).filter((row) => !priority || row.priority === priority)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold">{t('nav.opportunities')}</h1>
          <p className="text-xs text-muted">Ranked opportunities across every researched company · مرتبة حسب الأولوية</p>
        </div>
        <select value={priority} onChange={(event) => setPriority(event.target.value)} className="rounded-xl border border-line bg-panelSolid px-3 py-2 text-xs">
          <option value="">{t('common.all')}</option>
          {['high', 'medium', 'low'].map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
      </div>

      {error ? <ErrorState message={error} /> : null}
      {!rows ? <div className="space-y-2">{[0, 1, 2].map((index) => <Skeleton key={index} className="h-16" />)}</div> : null}
      {rows && filtered.length === 0 ? <EmptyState title={t('common.empty')} body="Run research to generate scored opportunities." action={<Button onClick={() => navigate('/research/new')}>{t('new.title')}</Button>} /> : null}

      {filtered.map((row) => (
        <Card key={`${row.runId}-${row.id}`} className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-bold">{row.service}</p>
            <p className="text-[11px] text-muted">{row.company} · {row.department} {row.simulated ? '· SIMULATED' : ''}</p>
          </div>
          <div className="flex items-center gap-3">
            <Badge tone={row.priority === 'high' ? 'ok' : row.priority === 'medium' ? 'warn' : 'neutral'}>{row.priority}</Badge>
            <span className="text-lg font-extrabold text-violet">{row.score}</span>
            <Button size="sm" variant="outline" onClick={() => navigate(`/matching?run=${row.runId}`)}>{t('common.open')}</Button>
          </div>
        </Card>
      ))}
    </div>
  )
}
