import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import { Badge, Button, Card, DateField, EmptyState, ErrorState, Input, Pager, RightRail, SectionTitle, Select, Skeleton, Toolbar } from '../components/ui'
import CompanyContext from '../components/CompanyContext'
import { useI18n } from '../i18n'
import { useContextTarget } from '../components/ContextMenu'
import { copyText, referenceFor } from '../components/clipboard'
import { useCanWrite } from '../components/useViewer'
import { FileTypeIcon } from '../components/fileType'
import { formatBytes, formatDate, formatDateTime, shortDate, formatNumber } from '../components/format'
import { Check, ChevronLeft, FileCode2, FileJson, FileSpreadsheet, FileText, FileType, Folder, FolderOpen } from 'lucide-react'

const FORMATS = ['html', 'pdf', 'xlsx', 'docx', 'json']

const FORMAT_WORD: Record<string, { ar: string; en: string }> = {
  html: { ar: 'صفحة HTML', en: 'HTML page' },
  pdf: { ar: 'ملف PDF', en: 'PDF file' },
  xlsx: { ar: 'جدول XLSX', en: 'XLSX sheet' },
  docx: { ar: 'مستند Word', en: 'Word document' },
  json: { ar: 'ملف JSON', en: 'JSON file' }
}

function formatMime(format: string): string {
  if (format === 'xlsx') return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  if (format === 'pdf') return 'application/pdf'
  if (format === 'json') return 'application/json'
  if (format === 'docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  return 'text/html'
}

function FormatIcon({ format, size = 17, className }: { format: string; size?: number; className?: string }) {
  if (format === 'pdf') return <FileText size={size} className={className} />
  if (format === 'xlsx') return <FileSpreadsheet size={size} className={className} />
  if (format === 'json') return <FileJson size={size} className={className} />
  if (format === 'docx') return <FileType size={size} className={className} />
  return <FileCode2 size={size} className={className} />
}

/**
 * The export center: every generated report, grouped into a folder per company, with filters and a
 * search over the whole set, paging at whichever level is open, and an export that saves the file to
 * the device in one click.
 */
export default function Reports() {
  const { t, locale } = useI18n()
  const [params] = useSearchParams()
  const [runId, setRunId] = useState(params.get('run') || '')
  const [languages, setLanguages] = useState<any>(null)
  const [backfilling, setBackfilling] = useState(false)
  const [saved, setSaved] = useState('')
  const [runs, setRuns] = useState<any[]>([])
  const [reports, setReports] = useState<any[] | null>(null)
  const [format, setFormat] = useState('html')
  const [reportLocale, setReportLocale] = useState<'ar' | 'en'>(locale)
  const [includeContacts, setIncludeContacts] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // filters
  const [query, setQuery] = useState('')
  const [companyFilter, setCompanyFilter] = useState('')
  const [localeFilter, setLocaleFilter] = useState('')
  const [formatFilter, setFormatFilter] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')

  // paging and the folder that is open
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [openFolder, setOpenFolder] = useState('')

  const load = () => {
    api.reports().then((payload) => setReports(payload.reports)).catch((err) => setError(err.message))
  }

  useEffect(() => {
    api.runs({ limit: 30 }).then((payload) => {
      setRuns(payload.runs)
      if (!runId && payload.runs[0]) setRunId(payload.runs[0].id)
    }).catch((err) => setError(err.message))
    load()
  }, [])

  useEffect(() => {
    if (!runId) { setLanguages(null); return }
    api.exportLanguages(runId).then(setLanguages).catch(() => setLanguages(null))
  }, [runId, reports])

  const buildArabic = async () => {
    setBackfilling(true)
    setError('')
    try {
      await api.backfillArabic(runId)
      load()
      api.exportLanguages(runId).then(setLanguages).catch(() => undefined)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setBackfilling(false)
    }
  }

  // Export means download: the file lands in his downloads folder, no new tab and no second click.
  const create = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    setSaved('')
    try {
      const created = await api.createExport(runId, { format, locale: reportLocale, include_contacts: includeContacts })
      const report = created?.report ?? created
      if (report?.id) {
        await api.download(report.id, report.filename)
        setSaved(report.filename)
      }
      load()
      api.exportLanguages(runId).then(setLanguages).catch(() => undefined)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const allReports = reports || []
  const companyNames = useMemo(
    () => [...new Set(allReports.map((report) => report.company_name).filter(Boolean))].sort(),
    [allReports]
  )

  // Search and filters run over the whole set, before paging, so the counts and the pages agree.
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return allReports.filter((report) => {
      if (companyFilter && report.company_name !== companyFilter) return false
      if (localeFilter && report.locale !== localeFilter) return false
      if (formatFilter && report.format !== formatFilter) return false
      const created = String(report.run_created_at || report.created_at || '').slice(0, 10)
      if (fromDate && created < fromDate) return false
      if (toDate && created > toDate) return false
      if (!needle) return true
      const haystack = [
        report.company_name || '',
        report.filename || '',
        FORMAT_WORD[String(report.format)] ? FORMAT_WORD[String(report.format)].ar : report.format,
        FORMAT_WORD[String(report.format)] ? FORMAT_WORD[String(report.format)].en : report.format,
        report.locale === 'ar' ? 'العربية arabic' : 'الإنجليزية english',
        created
      ].join(' ').toLowerCase()
      return haystack.includes(needle)
    })
  }, [allReports, query, companyFilter, localeFilter, formatFilter, fromDate, toDate])

  // Any filter, search or folder change puts him back on the first page of the new result.
  useEffect(() => { setPage(1) }, [query, companyFilter, localeFilter, formatFilter, fromDate, toDate, pageSize, openFolder])

  const searching = Boolean(query.trim() || companyFilter || localeFilter || formatFilter || fromDate || toDate)

  const folders = useMemo(() => {
    const map = new Map<string, { name: string; files: any[]; newest: string }>()
    for (const report of filtered) {
      const name = report.company_name || (locale === 'ar' ? 'شركة غير مسجلة' : 'Unknown company')
      const when = String(report.run_created_at || report.created_at || '')
      const entry = map.get(name) || { name, files: [] as any[], newest: '' }
      entry.files.push(report)
      if (when > entry.newest) entry.newest = when
      map.set(name, entry)
    }
    return [...map.values()].sort((a, b) => (a.newest < b.newest ? 1 : -1))
  }, [filtered, locale])

  // Which level is open: a folder, or the folder list, or the flat result list when searching.
  const insideFolder = openFolder ? folders.find((folder) => folder.name === openFolder) : undefined
  const levelItems: any[] = searching && !openFolder
    ? filtered
    : insideFolder
      ? insideFolder.files
      : folders
  const total = levelItems.length
  // One page number drives the slice, the range line and the page buttons, and it is clamped to a
  // page that exists, so the three can never disagree after a filter or a level change.
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const currentPage = Math.min(Math.max(1, page), pageCount)
  const pagedItems = levelItems.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  const activeFilters = [
    companyFilter ? { key: 'company', label: companyFilter, clear: () => setCompanyFilter('') } : null,
    localeFilter ? { key: 'locale', label: localeFilter === 'ar' ? (locale === 'ar' ? 'العربية' : 'Arabic') : (locale === 'ar' ? 'الإنجليزية' : 'English'), clear: () => setLocaleFilter('') } : null,
    formatFilter ? { key: 'format', label: FORMAT_WORD[formatFilter] ? (locale === 'ar' ? FORMAT_WORD[formatFilter].ar : FORMAT_WORD[formatFilter].en) : formatFilter, clear: () => setFormatFilter('') } : null,
    fromDate ? { key: 'from', label: `${locale === 'ar' ? 'من' : 'from'} ${shortDate(fromDate, locale)}`, clear: () => setFromDate('') } : null,
    toDate ? { key: 'to', label: `${locale === 'ar' ? 'إلى' : 'to'} ${shortDate(toDate, locale)}`, clear: () => setToDate('') } : null,
    query.trim() ? { key: 'q', label: `«${query.trim()}»`, clear: () => setQuery('') } : null
  ].filter(Boolean) as { key: string; label: string; clear: () => void }[]

  const clearAll = () => {
    setCompanyFilter(''); setLocaleFilter(''); setFormatFilter(''); setFromDate(''); setToDate(''); setQuery('')
  }

  const currentRun = runs.find((run: any) => run.id === runId)

  return (
    <div className="space-y-4">

      {currentRun ? (
        <CompanyContext
          company={currentRun.company?.canonical_name || currentRun.company?.name || ''}
          runId={currentRun.id}
          score={currentRun.score}
          runDate={currentRun.finished_at || currentRun.created_at}
          current="report"
        />
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="display-face text-xl font-extrabold">{t('reports.title')}</h1>
          <p className="mt-0.5 text-[11px] text-muted">
            {locale === 'ar'
              ? 'تقارير عربية وإنجليزية بصيغ HTML و PDF و XLSX و Word و JSON، تُنشأ من السجلات المحفوظة فقط.'
              : 'Arabic and English reports as HTML, PDF, XLSX, Word and JSON, generated from stored records only.'}
          </p>
        </div>
        <Badge tone="cyan">
          {locale === 'ar' ? `${filtered.length} ملف` : `${filtered.length} files`}
        </Badge>
      </div>

      <Toolbar actions={<Button onClick={() => { setOpenFolder(''); clearAll() }} variant="outline">{locale === 'ar' ? 'عرض المجلدات' : 'Folders'}</Button>}>
        <div className="w-full sm:w-72">
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={locale === 'ar' ? 'ابحث في كل الملفات…' : 'Search every file…'}
            aria-label={locale === 'ar' ? 'بحث في التقارير' : 'Search the reports'}
          />
        </div>
        <select
          value={companyFilter}
          onChange={(event) => setCompanyFilter(event.target.value)}
          className="min-h-11 rounded-xl border border-line bg-panelSolid px-3 text-xs font-semibold"
          aria-label={locale === 'ar' ? 'الشركة' : 'Company'}
        >
          <option value="">{locale === 'ar' ? 'كل الشركات' : 'All companies'}</option>
          {companyNames.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
        <select
          value={localeFilter}
          onChange={(event) => setLocaleFilter(event.target.value)}
          className="min-h-11 rounded-xl border border-line bg-panelSolid px-3 text-xs font-semibold"
          aria-label={locale === 'ar' ? 'اللغة' : 'Language'}
        >
          <option value="">{locale === 'ar' ? 'كل اللغات' : 'All languages'}</option>
          <option value="ar">{locale === 'ar' ? 'العربية' : 'Arabic'}</option>
          <option value="en">{locale === 'ar' ? 'الإنجليزية' : 'English'}</option>
        </select>
        <select
          value={formatFilter}
          onChange={(event) => setFormatFilter(event.target.value)}
          className="min-h-11 rounded-xl border border-line bg-panelSolid px-3 text-xs font-semibold"
          aria-label={locale === 'ar' ? 'الصيغة' : 'Format'}
        >
          <option value="">{locale === 'ar' ? 'كل الصيغ' : 'All formats'}</option>
          {FORMATS.map((item) => <option key={item} value={item}>{locale === 'ar' ? FORMAT_WORD[item].ar : FORMAT_WORD[item].en}</option>)}
        </select>
        <div className="flex items-center gap-1.5">
          <DateField value={fromDate} onChange={setFromDate} locale={locale} label={locale === 'ar' ? 'من تاريخ' : 'From date'} placeholder={locale === 'ar' ? 'من تاريخ' : 'From'} />
          <span className="text-[11px] text-muted">{locale === 'ar' ? 'إلى' : 'to'}</span>
          <DateField value={toDate} onChange={setToDate} locale={locale} label={locale === 'ar' ? 'إلى تاريخ' : 'To date'} placeholder={locale === 'ar' ? 'إلى تاريخ' : 'To'} />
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
            </button>
          ))}
          <button type="button" onClick={clearAll} className="rounded-full border border-line px-2.5 py-1 font-semibold text-muted hover:text-ink">
            {locale === 'ar' ? 'مسح الكل' : 'Clear all'}
          </button>
        </div>
      ) : null}

      {error ? <ErrorState message={error} /> : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-bold">
                {insideFolder
                  ? insideFolder.name
                  : searching
                    ? (locale === 'ar' ? 'نتائج البحث' : 'Search results')
                    : (locale === 'ar' ? 'مجلدات الشركات' : 'Company folders')}
              </h2>
              <p className="text-[10px] uppercase tracking-[0.12em] text-muted">
                {insideFolder
                  ? (locale === 'ar' ? `${insideFolder.files.length} ملف في هذا المجلد` : `${insideFolder.files.length} files in this folder`)
                  : searching
                    ? (locale === 'ar' ? `${filtered.length} ملف مطابق` : `${filtered.length} matching files`)
                    : (locale === 'ar' ? `${formatNumber(total, locale)} مجلد` : `${total} folders`)}
              </p>
            </div>
            {insideFolder ? (
              <button
                type="button"
                onClick={() => setOpenFolder('')}
                className="flex min-h-11 items-center gap-1.5 rounded-xl border border-line px-3 text-[11px] font-semibold text-ink"
              >
                <ChevronLeft size={15} className="rtl:rotate-180" />
                {locale === 'ar' ? 'رجوع إلى المجلدات' : 'Back to folders'}
              </button>
            ) : null}
          </div>

          {!reports ? <Skeleton className="h-40" /> : null}

          {reports && allReports.length === 0 ? (
            <EmptyState
              title={locale === 'ar' ? 'لا يوجد تقرير بعد' : 'No report yet'}
              body={locale === 'ar' ? 'أنشئ تقريراً من اللوحة على الجانب ليظهر هنا.' : 'Generate a report from the panel to see it here.'}
            />
          ) : null}

          {reports && allReports.length > 0 && filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line px-4 py-10 text-center text-[12px] text-muted">
              <p className="font-semibold text-ink">{locale === 'ar' ? 'لا يوجد ملف مطابق للبحث أو التصفية' : 'No file matches this search or filter'}</p>
              <button type="button" onClick={clearAll} className="mt-2 rounded-full border border-line px-3 py-1.5 font-semibold text-ink">
                {locale === 'ar' ? 'مسح البحث والتصفية' : 'Clear the search and filters'}
              </button>
            </div>
          ) : null}

          {/* folder level */}
          {!searching && !insideFolder && pagedItems.length ? (
            <div className="space-y-2">
              {pagedItems.map((folder: any) => (
                <button
                  key={folder.name}
                  type="button"
                  onClick={() => setOpenFolder(folder.name)}
                  className="flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white/[0.02] p-3 text-start hover:border-violet/40"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet/15 text-violet">
                      <Folder size={19} />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-bold text-ink">{folder.name}</span>
                      <span className="block text-[10px] text-muted">
                        {locale === 'ar' ? `${folder.files.length} ملف` : `${folder.files.length} files`}
                        {' · '}
                        {locale === 'ar' ? 'أحدث تصدير' : 'newest export'} {folder.newest ? formatDate(folder.newest, locale) : '—'}
                      </span>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5 text-muted">
                    {[...new Set(folder.files.map((file: any) => file.format))].map((item: any) => (
                      <span key={item} className="grid h-7 w-7 place-items-center rounded-lg border border-line">
                        <FormatIcon format={item} size={14} />
                      </span>
                    ))}
                    <FolderOpen size={16} className="ms-1" />
                  </span>
                </button>
              ))}
            </div>
          ) : null}

          {/* file level */}
          {(searching || insideFolder) && pagedItems.length ? (
            <div className="space-y-2">
              {pagedItems.map((report: any) => (
                <ReportRow key={report.id} report={report} load={load} showCompany={Boolean(searching && !insideFolder)} />
              ))}
            </div>
          ) : null}

          {total > 0 ? (
            <Pager page={currentPage} pageSize={pageSize} total={total} onPage={setPage} onPageSize={setPageSize} />
          ) : null}
        </div>

        <RightRail ar="إعدادات التصدير" en="Export settings">
          <Card>
            <SectionTitle ar="إعدادات التصدير" en="Export settings" />
            <div className="space-y-3">
              <div>
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">{locale === 'ar' ? 'الشركة' : 'Company'}</p>
                <select value={runId} onChange={(event) => setRunId(event.target.value)} className="min-h-11 w-full rounded-xl border border-line bg-panelSolid px-3 py-2 text-xs font-semibold" aria-label={locale === 'ar' ? 'الشركة' : 'Company'}>
                  {runs.map((run) => <option key={run.id} value={run.id}>{run.company?.canonical_name || run.company?.name}</option>)}
                </select>
              </div>
              <div>
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">{locale === 'ar' ? 'الصيغة' : 'Format'}</p>
                <div className="grid grid-cols-2 gap-2">
                  {FORMATS.map((item) => {
                    const selected = format === item
                    return (
                      <button
                        key={item}
                        onClick={() => setFormat(item)}
                        aria-pressed={selected}
                        className={selected
                          ? 'flex items-center justify-between gap-2 rounded-2xl border border-violet/70 bg-violet/20 px-3 py-3 text-[12px] font-bold text-ink shadow-glow'
                          : 'flex items-center justify-between gap-2 rounded-2xl border border-line bg-white/[0.02] px-3 py-3 text-[12px] font-semibold text-muted hover:border-violet/40 hover:text-ink'}
                      >
                        <span className="flex items-center gap-2">
                          <FormatIcon format={item} className={selected ? 'text-cyan' : ''} />
                          {FORMAT_WORD[item] ? (locale === 'ar' ? FORMAT_WORD[item].ar : FORMAT_WORD[item].en) : item.toUpperCase()}
                        </span>
                        {selected ? <Check size={15} className="text-cyan" /> : null}
                      </button>
                    )
                  })}
                </div>
              </div>
              <div className="grid grid-cols-2 items-end gap-2">
                <div>
                  <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">{locale === 'ar' ? 'لغة التقرير' : 'Report language'}</p>
                  <Select value={reportLocale} onChange={(event) => setReportLocale(event.target.value as 'ar' | 'en')}>
                    <option value="ar">{locale === 'ar' ? 'العربية' : 'Arabic'}</option>
                    <option value="en">{locale === 'ar' ? 'الإنجليزية' : 'English'}</option>
                  </Select>
                </div>
                <div>
                  <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">{locale === 'ar' ? 'بيانات الاتصال' : 'Contact data'}</p>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={includeContacts}
                    onClick={() => setIncludeContacts(!includeContacts)}
                    className={includeContacts
                      ? 'flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-ok/50 bg-ok/15 px-3 text-[11px] font-bold text-ink'
                      : 'flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-line bg-white/[0.02] px-3 text-[11px] font-semibold text-muted'}
                  >
                    <span>{includeContacts ? (locale === 'ar' ? 'مُضمَّنة' : 'Included') : (locale === 'ar' ? 'غير مُضمَّنة' : 'Left out')}</span>
                    <span aria-hidden className={includeContacts ? 'flex h-5 w-9 items-center justify-end rounded-full bg-ok/70 p-0.5' : 'flex h-5 w-9 items-center rounded-full bg-white/15 p-0.5'}>
                      <span className="h-4 w-4 rounded-full bg-white" />
                    </span>
                  </button>
                </div>
              </div>
              <p className="-mt-1 text-[10px] text-muted">
                {locale === 'ar' ? 'إدراج بيانات الاتصال (وفق صلاحيات الاتصال)' : 'Include contact data (subject to contact permissions)'}
              </p>

              {languages ? (
                <div className="rounded-xl border border-line bg-white/[0.02] p-3 text-[11px]">
                  <p className="font-semibold">{locale === 'ar' ? 'النسخ الموجودة لهذا التشغيل' : 'Versions this run has'}</p>
                  <p className="mt-1 text-muted">
                    {locale === 'ar' ? 'عربي: ' : 'Arabic: '}
                    {languages.locales?.ar ? (locale === 'ar' ? 'موجود' : 'available') : (locale === 'ar' ? 'غير موجود' : 'missing')}
                    {' · '}
                    {locale === 'ar' ? 'إنجليزي: ' : 'English: '}
                    {languages.locales?.en ? (locale === 'ar' ? 'موجود' : 'available') : (locale === 'ar' ? 'غير موجود' : 'missing')}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(['ar', 'en'] as const).filter((code) => languages.locales?.[code]).map((code) => {
                      const newest = allReports.find((item) => item.locale === code && item.format === format)
                      const fallback = allReports.find((item) => item.locale === code)
                      const target = newest || fallback
                      if (!target) return null
                      return (
                        <Button
                          key={code}
                          size="sm"
                          variant="outline"
                          className="min-h-11 flex-1"
                          onClick={() => api.download(target.id, target.filename).catch((err: any) => setError(err.message))}
                        >
                          {locale === 'ar'
                            ? `تنزيل النسخة ${code === 'ar' ? 'العربية' : 'الإنجليزية'} (${String(target.format).toUpperCase()})`
                            : `Download ${code === 'ar' ? 'Arabic' : 'English'} (${String(target.format).toUpperCase()})`}
                        </Button>
                      )
                    })}
                  </div>
                  {!languages.locales?.ar ? (
                    <>
                      <p className="mt-1 text-muted">
                        {locale === 'ar'
                          ? `محتوى هذا التشغيل محفوظ بالإنجليزية (${languages.content?.claims_with_arabic ?? 0} من ${languages.content?.claims ?? 0} معلومة بالعربية). يمكن توليد النسخة العربية الآن.`
                          : `This run's content is stored in English (${languages.content?.claims_with_arabic ?? 0} of ${languages.content?.claims ?? 0} claims have Arabic). The Arabic version can be generated now.`}
                      </p>
                      <Button className="mt-2 w-full" variant="outline" onClick={buildArabic} disabled={backfilling}>
                        {backfilling
                          ? (locale === 'ar' ? 'جارٍ التوليد…' : 'Generating…')
                          : (locale === 'ar' ? 'أنشئ النسخة العربية' : 'Generate the Arabic version')}
                      </Button>
                    </>
                  ) : null}
                </div>
              ) : null}

              <Button className="mt-1 min-h-12 w-full text-[13px] font-bold" onClick={create} disabled={busy || !runId}>
                {busy
                  ? (locale === 'ar' ? 'جارٍ إنشاء الملف وحفظه…' : 'Building and saving the file…')
                  : t('reports.generate')}
              </Button>
              {saved ? (
                <p className="break-words rounded-xl border border-ok/40 bg-ok/10 px-3 py-2 text-[11px] text-ink">
                  {locale === 'ar' ? 'تم حفظ الملف في جهازك: ' : 'Saved to your device: '}
                  <span dir="ltr" className="font-semibold">{saved}</span>
                </p>
              ) : null}
            </div>
          </Card>
        </RightRail>
      </div>
    </div>
  )
}

/**
 * One report as a labelled row: whose report it is, when the run finished, which language it is
 * written in, its format, its size and the run score.
 */
function ReportRow({ report, load, showCompany }: { report: any; load: () => void; showCompany?: boolean }) {
  const { t, locale } = useI18n()
  const canWrite = useCanWrite()
  const target = useContextTarget([
    { id: 'download', ar: 'تنزيل', en: 'Download', action: () => api.download(report.id, report.filename) },
    { id: 'copy', ar: 'نسخ المرجع', en: 'Copy reference', action: () => copyText(referenceFor([report.company_name, report.filename, report.format, report.locale])) },
    ...(canWrite ? [{ id: 'delete', ar: 'حذف التقرير', en: 'Delete report', danger: true, action: () => api.deleteReport(report.id).then(load) }] : [])
  ])
  const language = report.locale === 'ar'
    ? (locale === 'ar' ? 'العربية' : 'Arabic')
    : (locale === 'ar' ? 'الإنجليزية' : 'English')
  const formatName = FORMAT_WORD[String(report.format || '').toLowerCase()]
    ? (locale === 'ar' ? FORMAT_WORD[String(report.format).toLowerCase()].ar : FORMAT_WORD[String(report.format).toLowerCase()].en)
    : String(report.format || '').toUpperCase()
  const when = report.run_created_at || report.created_at
  const score = report.run_score
  const fields: { key: string; label: string; value: string }[] = [
    ...(showCompany ? [{ key: 'company', label: locale === 'ar' ? 'الشركة' : 'Company', value: report.company_name || '—' }] : []),
    { key: 'date', label: locale === 'ar' ? 'تاريخ التشغيل' : 'Run date', value: when ? formatDateTime(when, locale) : '—' },
    { key: 'lang', label: locale === 'ar' ? 'اللغة' : 'Language', value: language },
    { key: 'format', label: locale === 'ar' ? 'الصيغة' : 'Format', value: formatName },
    { key: 'size', label: locale === 'ar' ? 'الحجم' : 'Size', value: formatBytes(Number(report.size_bytes) || 0, locale) },
    { key: 'score', label: locale === 'ar' ? 'درجة الملاءمة' : 'Match score', value: score === null || score === undefined || score === '' ? (locale === 'ar' ? 'غير متاحة' : 'not available') : `${Number(score).toFixed(1)}/100` }
  ]
  return (
    <div {...target} data-row="report" className="rounded-2xl border border-line bg-white/[0.02] p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <FileTypeIcon name={report.filename} mime={formatMime(String(report.format || '').toLowerCase())} />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-bold text-ink">
              {showCompany
                ? (report.company_name || (locale === 'ar' ? 'شركة غير مسجلة' : 'Unknown company'))
                : formatName}
            </p>
            <p dir="ltr" className="mt-0.5 truncate text-[10px] text-muted">{report.filename}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button size="sm" variant="outline" className="min-h-11" onClick={() => api.download(report.id, report.filename)}>{t('common.download')}</Button>
          {canWrite ? <Button size="sm" variant="danger" className="min-h-11" onClick={() => api.deleteReport(report.id).then(load)}>{t('common.delete')}</Button> : null}
        </div>
      </div>
      <dl className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5 border-t border-line/60 pt-2 text-[10px]">
        {fields.map((field) => (
          <div key={field.key} className="flex items-baseline gap-1">
            <dt className="text-muted">{field.label}:</dt>
            <dd className="font-semibold text-ink">{field.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
