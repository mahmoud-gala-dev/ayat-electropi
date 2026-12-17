import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import { Badge, Button, Card, EmptyState, ErrorState, Skeleton, PageHead, Toolbar } from '../components/ui'
import { departmentLabel, PRIORITY_TEXT, serviceLabel, statusLabel, useI18n } from '../i18n'
import { useContextTarget } from '../components/ContextMenu'
import { copyText, referenceFor } from '../components/clipboard'
import { formatNumber } from '../components/format'

export default function Opportunities() {
  const { t, locale } = useI18n()
  const navigate = useNavigate()
  const [rows, setRows] = useState<any[] | null>(null)
  const [error, setError] = useState('')
  const [priority, setPriority] = useState('')
  const [company, setCompany] = useState('')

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

  const companies = [...new Set((rows || []).map((row) => row.company).filter(Boolean))].sort()
  const filtered = (rows || []).filter((row) =>
    (!priority || row.priority === priority) && (!company || row.company === company)
  )
  const topScore = filtered.reduce((best, row) => Math.max(best, Number(row.score) || 0), 0)
  const grouped = (() => {
    const map = new Map<string, { company: string; runId: string; rows: any[]; top: number }>()
    for (const row of filtered) {
      const name = row.company || (locale === 'ar' ? 'شركة غير مسجلة' : 'Unknown company')
      const entry = map.get(name) || { company: name, runId: row.runId, rows: [] as any[], top: 0 }
      entry.rows.push(row)
      entry.top = Math.max(entry.top, Number(row.score) || 0)
      map.set(name, entry)
    }
    return [...map.values()].sort((a, b) => b.top - a.top)
  })()
  const activeFilters = [
    company ? { key: 'company', label: company, clear: () => setCompany('') } : null,
    priority ? { key: 'priority', label: locale === 'ar' ? PRIORITY_TEXT[priority]?.ar : PRIORITY_TEXT[priority]?.en, clear: () => setPriority('') } : null
  ].filter(Boolean) as { key: string; label: string; clear: () => void }[]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageHead ar={t('nav.opportunities')} en="Sales opportunities" />
        <Badge tone="cyan">
          {locale === 'ar' ? `${formatNumber(filtered.length, locale)} فرصة` : `${filtered.length} opportunities`}
        </Badge>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        <div className="rounded-2xl border border-line bg-white/[0.02] px-3 py-2.5">
          <p className="text-[10px] uppercase tracking-[0.12em] text-muted">{locale === 'ar' ? 'الشركات المشمولة' : 'Companies covered'}</p>
          <p className="mt-0.5 text-lg font-extrabold tabular-nums text-ink">{formatNumber(companies.length, locale)} <span className="text-[11px] font-semibold text-muted">{locale === 'ar' ? 'شركات' : 'companies'}</span></p>
        </div>
        <div className="rounded-2xl border border-line bg-white/[0.02] px-3 py-2.5">
          <p className="text-[10px] uppercase tracking-[0.12em] text-muted">{locale === 'ar' ? 'أعلى درجة ملاءمة' : 'Top match score'}</p>
          <p className="mt-0.5 text-lg font-extrabold tabular-nums text-violet">{topScore ? formatNumber(topScore, locale, 1) : '—'}</p>
        </div>
        <div className="rounded-2xl border border-line bg-white/[0.02] px-3 py-2.5">
          <p className="text-[10px] uppercase tracking-[0.12em] text-muted">{locale === 'ar' ? 'مصدر البيانات' : 'Data source'}</p>
          <p className="mt-0.5 text-[12px] font-semibold text-ink">{locale === 'ar' ? 'مطابقات محفوظة من سجل الأبحاث' : 'Stored matches from the research history'}</p>
        </div>
      </div>

      <Toolbar actions={<Button onClick={() => navigate('/research/new')}>{t('new.title')}</Button>}>
        <select
          value={company}
          onChange={(event) => setCompany(event.target.value)}
          className="min-h-11 rounded-xl border border-line bg-panelSolid px-3 text-xs font-semibold"
          aria-label={locale === 'ar' ? 'الشركة' : 'Company'}
        >
          <option value="">{locale === 'ar' ? 'كل الشركات' : 'All companies'}</option>
          {companies.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
        <select
          value={priority}
          onChange={(event) => setPriority(event.target.value)}
          className="min-h-11 rounded-xl border border-line bg-panelSolid px-3 text-xs font-semibold"
          aria-label={locale === 'ar' ? 'الأولوية' : 'Priority'}
        >
          <option value="">{locale === 'ar' ? 'كل الأولويات' : 'All priorities'}</option>
          {['high', 'medium', 'low'].map((value) => (
            <option key={value} value={value}>{locale === 'ar' ? PRIORITY_TEXT[value]?.ar : PRIORITY_TEXT[value]?.en}</option>
          ))}
        </select>
      </Toolbar>

      {activeFilters.length ? (
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="text-muted">{locale === 'ar' ? 'التصفية النشطة:' : 'Active filters:'}</span>
          {activeFilters.map((filter) => (
            <button key={filter.key} type="button" onClick={filter.clear} className="flex items-center gap-1.5 rounded-full border border-violet/50 bg-violet/15 px-2.5 py-1 font-semibold text-ink">
              <span>{filter.label}</span>
              <span aria-hidden className="text-muted">✕</span>
            </button>
          ))}
          <button type="button" onClick={() => { setCompany(''); setPriority('') }} className="rounded-full border border-line px-2.5 py-1 font-semibold text-muted hover:text-ink">
            {locale === 'ar' ? 'مسح الكل' : 'Clear all'}
          </button>
        </div>
      ) : null}

      {error ? <ErrorState message={error} /> : null}
      {!rows ? <div className="space-y-2">{[0, 1, 2].map((index) => <Skeleton key={index} className="h-16" />)}</div> : null}
      {rows && filtered.length === 0 ? <EmptyState title={t('common.empty')} body={locale === 'ar' ? 'شغّل بحثاً لشركة لتوليد الفرص المقيَّمة.' : 'Run research to generate scored opportunities.'} action={<Button onClick={() => navigate('/research/new')}>{t('new.title')}</Button>} /> : null}

      {grouped.map((group) => (
        <section key={group.company} className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-white/[0.04] px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-violet to-cyan text-[15px] font-black text-white">
                {group.company.slice(0, 1)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[15px] font-extrabold text-ink">{group.company}</p>
                <p className="text-[11px] text-muted">
                  {locale === 'ar' ? `${formatNumber(group.rows.length, locale)} فرصة` : `${group.rows.length} opportunities`}
                  {' · '}
                  {locale === 'ar' ? 'أعلى درجة' : 'top score'} {formatNumber(group.top, locale, 1)}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button type="button" className="min-h-9 rounded-lg border border-line px-2.5 text-[11px] font-semibold text-muted hover:text-ink" onClick={() => navigate(`/matching?run=${group.runId}`)}>
                {locale === 'ar' ? 'المطابقة' : 'Matching'}
              </button>
              <button type="button" className="min-h-9 rounded-lg border border-line px-2.5 text-[11px] font-semibold text-muted hover:text-ink" onClick={() => navigate(`/contacts?run=${group.runId}`)}>
                {locale === 'ar' ? 'جهات الاتصال' : 'Contacts'}
              </button>
              <button type="button" className="min-h-9 rounded-lg border border-line px-2.5 text-[11px] font-semibold text-muted hover:text-ink" onClick={() => navigate(`/strategist?run=${group.runId}`)}>
                {locale === 'ar' ? 'الاستراتيجية' : 'Strategy'}
              </button>
              <button type="button" className="min-h-9 rounded-lg border border-line px-2.5 text-[11px] font-semibold text-muted hover:text-ink" onClick={() => navigate(`/reports?run=${group.runId}`)}>
                {locale === 'ar' ? 'التقرير' : 'Report'}
              </button>
            </div>
          </div>
          {group.rows.map((row: any) => (
            <OpportunityRow key={`${row.runId}-${row.id}`} row={row} navigate={navigate} openLabel={t('common.open')} locale={locale} />
          ))}
        </section>
      ))}
    </div>
  )
}

/** One scored opportunity. Right click offers the same three things as the buttons. */
function OpportunityRow({ row, navigate, openLabel, locale }: { row: any; navigate: (path: string) => void; openLabel: string; locale: 'ar' | 'en' }) {
  const target = useContextTarget([
    { id: 'open', ar: 'فتح المطابقة', en: 'Open matching', action: () => navigate(`/matching?run=${row.runId}`) },
    { id: 'copy', ar: 'نسخ الدرجة', en: 'Copy score', action: () => copyText(referenceFor([row.service, row.company, row.score])) },
    { id: 'export', ar: 'تصدير تقرير', en: 'Export a report', action: () => navigate(`/reports?run=${row.runId}`) }
  ])
  return (
    <Card {...target} data-row="opportunity" className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[15px] font-extrabold text-ink">{serviceLabel(row.service, locale)}</p>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-muted">
          <span className="rounded-full border border-line px-2 py-0.5 font-semibold text-ink">{departmentLabel(row.department, locale)}</span>
          {row.simulated ? <span className="rounded-full border border-warn/40 bg-warn/10 px-2 py-0.5 font-semibold text-warn">{locale === 'ar' ? 'محاكاة' : 'Simulated'}</span> : null}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="min-h-9 rounded-lg border border-line px-2.5 text-[11px] font-semibold text-muted hover:text-ink" onClick={() => navigate(`/matching?run=${row.runId}`)}>
          {locale === 'ar' ? 'المطابقة' : 'Matching'}
        </button>
        <button type="button" className="min-h-9 rounded-lg border border-line px-2.5 text-[11px] font-semibold text-muted hover:text-ink" onClick={() => navigate(`/contacts?run=${row.runId}`)}>
          {locale === 'ar' ? 'جهات الاتصال' : 'Contacts'}
        </button>
        <button type="button" className="min-h-9 rounded-lg border border-line px-2.5 text-[11px] font-semibold text-muted hover:text-ink" onClick={() => navigate(`/strategist?run=${row.runId}`)}>
          {locale === 'ar' ? 'الاستراتيجية' : 'Strategy'}
        </button>
        <button type="button" className="min-h-9 rounded-lg border border-line px-2.5 text-[11px] font-semibold text-muted hover:text-ink" onClick={() => navigate(`/reports?run=${row.runId}`)}>
          {locale === 'ar' ? 'التقرير' : 'Report'}
        </button>
        <Badge tone={row.priority === 'high' ? 'ok' : row.priority === 'medium' ? 'warn' : 'neutral'}>
          {locale === 'ar'
            ? ({ high: 'أولوية عالية', medium: 'أولوية متوسطة', low: 'أولوية منخفضة' } as Record<string, string>)[row.priority] || row.priority
            : row.priority}
        </Badge>
        <span className="text-lg font-extrabold text-violet">{formatNumber(row.score, locale, 1)}</span>
        <Button size="sm" variant="outline" onClick={() => navigate(`/matching?run=${row.runId}`)}>{openLabel}</Button>
      </div>
    </Card>
  )
}
