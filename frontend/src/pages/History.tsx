import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import { Badge, Button, Card, EmptyState, ErrorState, Input, Pager, Skeleton, Toolbar, statusTone, PageHead } from '../components/ui'
import { useI18n, statusLabel, depthLabel } from '../i18n'
import { useContextTarget } from '../components/ContextMenu'
import { copyText, referenceFor } from '../components/clipboard'
import { useCanWrite } from '../components/useViewer'
import { formatDate, formatDateTime, formatRelative, formatScore } from '../components/format'

const STATUSES = ['queued', 'running', 'completed', 'completed_with_warnings', 'blocked', 'failed', 'canceled']

/**
 * The research history: every run he has made, searchable and filterable across the whole set, with
 * paging that starts again whenever a filter changes. A row opens its run, so the history is a way
 * into a report rather than a dead table.
 */
export default function History() {
  const { t, locale } = useI18n()
  const navigate = useNavigate()
  const [runs, setRuns] = useState<any[] | null>(null)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [company, setCompany] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  // The whole history is loaded once, so the search and the filters work over all of it, not over
  // the page in front of him.
  const load = () => {
    setError('')
    api.runs({ limit: 200 }).then((payload) => setRuns(payload.runs)).catch((err) => setError(err.message))
  }
  useEffect(load, [])

  const companyNames = useMemo(
    () => [...new Set((runs || []).map((run) => run.company?.canonical_name || run.company?.name).filter(Boolean))].sort(),
    [runs]
  )

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return (runs || []).filter((run) => {
      const name = (run.company?.canonical_name || run.company?.name || '') as string
      if (company && name !== company) return false
      if (status && String(run.status) !== status) return false
      const created = run.created_at ? String(run.created_at).slice(0, 10) : ''
      if (fromDate && created < fromDate) return false
      if (toDate && created > toDate) return false
      if (!needle) return true
      const haystack = [
        name,
        run.company?.country || '',
        statusLabel(run.status, 'ar'),
        statusLabel(run.status, 'en'),
        depthLabel(run.depth, 'ar'),
        depthLabel(run.depth, 'en'),
        created,
        run.id || ''
      ].join(' ').toLowerCase()
      return haystack.includes(needle)
    })
  }, [runs, query, status, company, fromDate, toDate])

  // Any change to the search or a filter puts him back on the first page of the new result.
  useEffect(() => { setPage(1) }, [query, status, company, fromDate, toDate, pageSize])

  const visible = filtered.slice((page - 1) * pageSize, page * pageSize)
  const activeFilters = [
    company ? { key: 'company', label: company, clear: () => setCompany('') } : null,
    status ? { key: 'status', label: statusLabel(status, locale), clear: () => setStatus('') } : null,
    fromDate ? { key: 'from', label: `${locale === 'ar' ? 'من' : 'from'} ${formatDate(fromDate, locale)}`, clear: () => setFromDate('') } : null,
    toDate ? { key: 'to', label: `${locale === 'ar' ? 'إلى' : 'to'} ${formatDate(toDate, locale)}`, clear: () => setToDate('') } : null,
    query.trim() ? { key: 'q', label: `«${query.trim()}»`, clear: () => setQuery('') } : null
  ].filter(Boolean) as { key: string; label: string; clear: () => void }[]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageHead ar={t('nav.history')} en="Research history" />
        <Badge tone="cyan">
          {locale === 'ar'
            ? `${filtered.length} بحث`
            : `${filtered.length} runs`}
        </Badge>
      </div>

      <Toolbar actions={<Button onClick={() => navigate('/research/new')}>{t('new.title')}</Button>}>
        <div className="w-full sm:w-72">
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={locale === 'ar' ? 'ابحث بالشركة أو الحالة أو التاريخ…' : 'Search by company, status or date…'}
            aria-label={locale === 'ar' ? 'بحث في سجل الأبحاث' : 'Search the research history'}
          />
        </div>
        <select
          value={company}
          onChange={(event) => setCompany(event.target.value)}
          className="min-h-11 rounded-xl border border-line bg-panelSolid px-3 text-xs font-semibold"
          aria-label={locale === 'ar' ? 'الشركة' : 'Company'}
        >
          <option value="">{locale === 'ar' ? 'كل الشركات' : 'All companies'}</option>
          {companyNames.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          className="min-h-11 rounded-xl border border-line bg-panelSolid px-3 text-xs font-semibold"
          aria-label={locale === 'ar' ? 'الحالة' : 'Status'}
        >
          <option value="">{locale === 'ar' ? 'كل الحالات' : 'All statuses'}</option>
          {STATUSES.map((value) => <option key={value} value={value}>{statusLabel(value, locale)}</option>)}
        </select>
        <div className="flex items-center gap-1.5">
          <input
            type="date"
            lang={locale}
            value={fromDate}
            onChange={(event) => setFromDate(event.target.value)}
            className="min-h-11 rounded-xl border border-line bg-panelSolid px-2.5 text-xs"
            aria-label={locale === 'ar' ? 'من تاريخ' : 'From date'}
          />
          <span className="text-[11px] text-muted">{locale === 'ar' ? 'إلى' : 'to'}</span>
          <input
            type="date"
            lang={locale}
            value={toDate}
            onChange={(event) => setToDate(event.target.value)}
            className="min-h-11 rounded-xl border border-line bg-panelSolid px-2.5 text-xs"
            aria-label={locale === 'ar' ? 'إلى تاريخ' : 'To date'}
          />
        </div>
      </Toolbar>

      {activeFilters.length ? (
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="text-muted">{locale === 'ar' ? 'التصفية النشطة:' : 'Active filters:'}</span>
          {activeFilters.map((filter) => (
            <button
              key={filter.key}
              type="button"
              onClick={filter.clear}
              className="flex items-center gap-1.5 rounded-full border border-violet/50 bg-violet/15 px-2.5 py-1 font-semibold text-ink"
            >
              <span>{filter.label}</span>
              <span aria-hidden className="text-muted">✕</span>
              <span className="sr-only">{locale === 'ar' ? 'إزالة' : 'Remove'}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => { setCompany(''); setStatus(''); setFromDate(''); setToDate(''); setQuery('') }}
            className="rounded-full border border-line px-2.5 py-1 font-semibold text-muted hover:text-ink"
          >
            {locale === 'ar' ? 'مسح الكل' : 'Clear all'}
          </button>
        </div>
      ) : null}

      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!runs ? <div className="space-y-2">{[0, 1, 2].map((index) => <Skeleton key={index} className="h-16" />)}</div> : null}

      {runs && runs.length === 0 ? (
        <EmptyState
          title={locale === 'ar' ? 'لا يوجد بحث بعد' : 'No research yet'}
          body={locale === 'ar' ? 'شغّل بحثاً لشركة ليظهر هنا.' : 'Run a company research to see it here.'}
          action={<Button onClick={() => navigate('/research/new')}>{t('new.title')}</Button>}
        />
      ) : null}

      {runs && runs.length > 0 && filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line px-4 py-10 text-center text-[12px] text-muted">
          <p className="font-semibold text-ink">{locale === 'ar' ? 'لا يوجد بحث مطابق لهذه التصفية' : 'No run matches this filter'}</p>
          <button
            type="button"
            onClick={() => { setCompany(''); setStatus(''); setFromDate(''); setToDate(''); setQuery('') }}
            className="mt-2 rounded-full border border-line px-3 py-1.5 font-semibold text-ink"
          >
            {locale === 'ar' ? 'مسح التصفية' : 'Clear the filters'}
          </button>
        </div>
      ) : null}

      {visible.length > 0 ? (
        <div className="grid gap-2 lg:hidden">
          {visible.map((run) => <RunCard key={run.id} run={run} navigate={navigate} />)}
        </div>
      ) : null}

      {visible.length > 0 ? (
        <Card className="hidden overflow-x-auto p-0 lg:block">
          <table className="w-full text-xs">
            <thead className="sticky top-0 z-10 bg-panelSolid text-[10px] uppercase tracking-wide text-muted">
              <tr>
                <th className="p-3 text-start">{t('common.company')}</th>
                <th className="p-3 text-start">{t('common.status')}</th>
                <th className="p-3 text-end">{t('common.score')}</th>
                <th className="p-3 text-end">{t('common.date')}</th>
                <th className="p-3 text-end">{locale === 'ar' ? 'فتح' : 'Open'}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((run) => <RunRow key={run.id} run={run} navigate={navigate} />)}
            </tbody>
          </table>
        </Card>
      ) : null}

      {filtered.length > 0 ? (
        <Pager page={page} pageSize={pageSize} total={filtered.length} onPage={setPage} onPageSize={setPageSize} />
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
  const { locale } = useI18n()
  const target = useRunMenu(run, navigate)
  return (
    <div {...target} data-row="run" className="glass lift rounded-2xl p-3">
      <div className="flex items-start justify-between gap-2">
        <button className="min-w-0 text-start" onClick={() => navigate(`/research/${run.id}`)}>
          <span className="block truncate text-sm font-bold">{run.company?.canonical_name || run.company?.name || '—'}</span>
          <span className="block text-[10px] text-muted">{run.company?.country} · {depthLabel(run.depth, locale)}</span>
        </button>
        {run.score === null || run.score === undefined
          ? <span className="text-[10px] text-muted">{locale === 'ar' ? 'بلا درجة' : 'no score'}</span>
          : <span className="text-lg font-extrabold tabular-nums text-violet">{formatScore(run.score, locale)}</span>}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Badge tone={statusTone(run.status)}>{statusLabel(run.status, locale)}</Badge>
        {run.simulated ? <Badge tone="warn">{locale === 'ar' ? 'محاكاة' : 'Simulated'}</Badge> : null}
        <span className="text-[10px] text-muted">{formatRelative(run.created_at, locale)}</span>
      </div>
    </div>
  )
}

function RunRow({ run, navigate }: { run: any; navigate: (path: string) => void }) {
  const { locale } = useI18n()
  const target = useRunMenu(run, navigate)
  return (
    <tr {...target} data-row="run" className="border-t border-line hover:bg-white/[0.03]">
      <td className="max-w-[320px] p-3.5 font-semibold">
        <button className="block w-full truncate text-start hover:underline" title={run.company?.canonical_name || run.company?.name || ''} onClick={() => navigate(`/research/${run.id}`)}>
          {run.company?.canonical_name || run.company?.name || '—'}
        </button>
        <span className="block text-[10px] text-muted">{run.company?.country} · {depthLabel(run.depth, locale)}</span>
      </td>
      <td className="p-3.5">
        <Badge tone={statusTone(run.status)}>{statusLabel(run.status, locale)}</Badge>
        {run.simulated ? <Badge tone="warn" className="ms-1">{locale === 'ar' ? 'محاكاة' : 'Simulated'}</Badge> : null}
      </td>
      <td className="p-3.5 text-end font-bold tabular-nums">{formatScore(run.score, locale)}</td>
      <td className="p-3.5 text-end text-muted">
        <span className="block tabular-nums">{formatDateTime(run.created_at, locale)}</span>
        <span className="block text-[10px] text-muted/70">{formatRelative(run.created_at, locale)}</span>
      </td>
      <td className="p-3.5 text-end">
        <Button size="sm" variant="outline" className="min-h-9" onClick={() => navigate(`/research/${run.id}`)}>
          {locale === 'ar' ? 'فتح' : 'Open'}
        </Button>
      </td>
    </tr>
  )
}
