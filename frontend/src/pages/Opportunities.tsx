import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import { Badge, Button, Card, EmptyState, ErrorState, Skeleton, PageHead } from '../components/ui'
import { departmentLabel, PRIORITY_TEXT, serviceLabel, useI18n } from '../i18n'
import { useContextTarget } from '../components/ContextMenu'
import { copyText, referenceFor } from '../components/clipboard'

export default function Opportunities() {
  const { t, locale } = useI18n()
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
          <PageHead ar={t('nav.opportunities')} en="Sales opportunities" />
        </div>
        <select value={priority} onChange={(event) => setPriority(event.target.value)} className="rounded-xl border border-line bg-panelSolid px-3 py-2 text-xs">
          <option value="">{t('common.all')}</option>
          {['high', 'medium', 'low'].map((value) => (
            <option key={value} value={value}>{locale === 'ar' ? PRIORITY_TEXT[value]?.ar : PRIORITY_TEXT[value]?.en}</option>
          ))}
        </select>
      </div>

      {error ? <ErrorState message={error} /> : null}
      {!rows ? <div className="space-y-2">{[0, 1, 2].map((index) => <Skeleton key={index} className="h-16" />)}</div> : null}
      {rows && filtered.length === 0 ? <EmptyState title={t('common.empty')} body={locale === 'ar' ? 'شغّل بحثاً لشركة لتوليد الفرص المقيَّمة.' : 'Run research to generate scored opportunities.'} action={<Button onClick={() => navigate('/research/new')}>{t('new.title')}</Button>} /> : null}

      {filtered.map((row) => (
        <OpportunityRow key={`${row.runId}-${row.id}`} row={row} navigate={navigate} openLabel={t('common.open')} locale={locale} />
      ))}
    </div>
  )
}

/** One scored opportunity. Right click offers the same three things as the buttons. */
function OpportunityRow({ row, navigate, openLabel, locale }: { row: any; navigate: (path: string) => void; openLabel: string; locale: string }) {
  const target = useContextTarget([
    { id: 'open', ar: 'فتح المطابقة', en: 'Open matching', action: () => navigate(`/matching?run=${row.runId}`) },
    { id: 'copy', ar: 'نسخ الدرجة', en: 'Copy score', action: () => copyText(referenceFor([row.service, row.company, row.score])) },
    { id: 'export', ar: 'تصدير تقرير', en: 'Export a report', action: () => navigate(`/reports?run=${row.runId}`) }
  ])
  return (
    <Card {...target} data-row="opportunity" className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm font-bold">{serviceLabel(row.service, locale)}</p>
        <p className="text-[11px] text-muted">{row.company} · {departmentLabel(row.department, locale)}{row.simulated ? (locale === 'ar' ? ' · محاكاة' : ' · SIMULATED') : ''}</p>
      </div>
      <div className="flex items-center gap-3">
        <Badge tone={row.priority === 'high' ? 'ok' : row.priority === 'medium' ? 'warn' : 'neutral'}>
          {locale === 'ar'
            ? ({ high: 'أولوية عالية', medium: 'أولوية متوسطة', low: 'أولوية منخفضة' } as Record<string, string>)[row.priority] || row.priority
            : row.priority}
        </Badge>
        <span className="text-lg font-extrabold text-violet">{row.score}</span>
        <Button size="sm" variant="outline" onClick={() => navigate(`/matching?run=${row.runId}`)}>{openLabel}</Button>
      </div>
    </Card>
  )
}
