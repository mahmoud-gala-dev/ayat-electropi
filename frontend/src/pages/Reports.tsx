import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import { Badge, Button, Card, Chips, EmptyState, ErrorState, Input, PageHero, RightRail, SectionTitle, Select, Skeleton } from '../components/ui'
import { useI18n } from '../i18n'
import { useContextTarget } from '../components/ContextMenu'
import { copyText, referenceFor } from '../components/clipboard'
import { useCanWrite } from '../components/useViewer'
import { FileTypeIcon } from '../components/fileType'
import { formatBytes, formatDateTime } from '../components/format'
import { Check, FileJson, FileSpreadsheet, FileText, FileCode2 } from 'lucide-react'

const FORMATS = ['html', 'pdf', 'xlsx', 'json']

export default function Reports() {
  const { t, locale } = useI18n()
  const [params] = useSearchParams()
  const [runId, setRunId] = useState(params.get('run') || '')
  const [languages, setLanguages] = useState<any>(null)
  const [backfilling, setBackfilling] = useState(false)
  const [saved, setSaved] = useState('')
  const [companyFilter, setCompanyFilter] = useState('')
  const [runs, setRuns] = useState<any[]>([])
  const [reports, setReports] = useState<any[] | null>(null)
  const [format, setFormat] = useState('html')
  const [reportLocale, setReportLocale] = useState<'ar' | 'en'>(locale)
  const [includeContacts, setIncludeContacts] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [query, setQuery] = useState('')
  const [formatFilter, setFormatFilter] = useState('all')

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

  const companyNames = [...new Set((reports || []).map((report) => report.company_name).filter(Boolean))].sort()
  const visibleReports = (reports || []).filter((report) =>
    (formatFilter === 'all' || report.format === formatFilter)
    && (!companyFilter || report.company_name === companyFilter)
    && (!query.trim() || `${report.filename} ${report.company_name || ''}`.toLowerCase().includes(query.trim().toLowerCase()))
  )

  return (
    <div className="space-y-4">
      <PageHero
        ar={t('reports.title')}
        en="Export center"
        hint={locale === 'ar'
          ? 'تقارير عربية وإنجليزية بصيغ HTML و PDF و XLSX و JSON، تُنشأ من السجلات المحفوظة فقط.'
          : 'Arabic and English reports as HTML, PDF, XLSX and JSON, generated from stored records only.'}
      >
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input className="flex-1" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={locale === 'ar' ? 'ابحث في التقارير…' : 'Search reports…'} />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Badge tone="violet">{visibleReports.length} {locale === 'ar' ? 'تقرير' : 'reports'}</Badge>
          <Badge tone="cyan">{formatBytes((visibleReports || []).reduce((sum, report) => sum + (Number(report.size_bytes) || 0), 0), locale)}</Badge>
          {FORMATS.map((item) => {
            const count = (reports || []).filter((report) => report.format === item).length
            return count ? <Badge key={item} tone="neutral">{item.toUpperCase()} {count}</Badge> : null
          })}
        </div>
        <Chips
          value={formatFilter}
          onChange={setFormatFilter}
          items={[{ id: 'all', ar: 'كل الصيغ', en: 'All' }, ...FORMATS.map((item) => ({ id: item, ar: item.toUpperCase(), en: item.toUpperCase() }))]}
        />
        {companyNames.length ? (
          <div className="mt-2">
            <Select value={companyFilter} onChange={(event) => setCompanyFilter(event.target.value)} aria-label={locale === 'ar' ? 'تصفية حسب الشركة' : 'Filter by company'}>
              <option value="">{locale === 'ar' ? 'كل الشركات' : 'All companies'}</option>
              {companyNames.map((name) => <option key={name} value={name}>{name}</option>)}
            </Select>
          </div>
        ) : null}
      </PageHero>

      {error ? <ErrorState message={error} /> : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-bold">{locale === 'ar' ? 'التقارير المُنشأة' : 'Generated reports'}</h2>
              <p className="text-[10px] uppercase tracking-[0.12em] text-muted">
                {locale === 'ar' ? 'التقارير المُنشأة' : 'Generated reports'}
              </p>
              <p className="mt-1 text-[11px] text-muted">
                {companyNames.length > 1
                  ? (locale === 'ar'
                      ? `تخص ${companyNames.length} شركات — استخدم تصفية الشركة لعرض شركة واحدة.`
                      : `Across ${companyNames.length} companies — use the company filter to narrow it down.`)
                  : (companyNames[0]
                      ? (locale === 'ar' ? `كل هذه التقارير تخص ${companyNames[0]}.` : `Every report here belongs to ${companyNames[0]}.`)
                      : (locale === 'ar' ? 'لا تقارير بعد.' : 'No reports yet.'))}
              </p>
            </div>
            <Badge tone="cyan">{visibleReports.length}</Badge>
          </div>
          {reports && reports.length > 0 && visibleReports.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line px-4 py-10 text-center text-[11px] text-muted">
              {locale === 'ar' ? 'لا يوجد تقرير مطابق للتصفية.' : 'No report matches this filter.'}
            </div>
          ) : null}
          <div className="space-y-2">
            {visibleReports.map((report) => (
              <ReportRow key={report.id} report={report} load={load} />
            ))}
          </div>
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
                    const Icon = item === 'pdf' ? FileText : item === 'xlsx' ? FileSpreadsheet : item === 'json' ? FileJson : FileCode2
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
                          <Icon size={17} className={selected ? 'text-cyan' : ''} />
                          {item.toUpperCase()}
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
                    <option value="ar">العربية</option>
                    <option value="en">English</option>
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
                      const newest = (reports || []).find((item) => item.locale === code && item.format === format)
                      const fallback = (reports || []).find((item) => item.locale === code)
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

      {!reports ? <Skeleton className="h-40" /> : null}
      {reports && reports.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line px-4 py-10 text-center text-[11px] text-muted">
          {locale === 'ar' ? 'التقارير التي تنشئها تظهر هنا مع رابط تنزيل.' : 'Exports you generate appear here with a download link.'}
        </div>
      ) : null}
    </div>
  )
}

const FORMAT_WORD: Record<string, { ar: string; en: string }> = {
  html: { ar: 'صفحة HTML', en: 'HTML page' },
  pdf: { ar: 'ملف PDF', en: 'PDF file' },
  xlsx: { ar: 'جدول XLSX', en: 'XLSX sheet' },
  json: { ar: 'ملف JSON', en: 'JSON file' },
  docx: { ar: 'مستند Word', en: 'Word document' }
}

function formatMime(format: string): string {
  if (format === 'xlsx') return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  if (format === 'pdf') return 'application/pdf'
  if (format === 'json') return 'application/json'
  if (format === 'docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  return 'text/html'
}

/**
 * One report as a labelled row: whose report it is, when the run finished, which language it is
 * written in, its format, its size and the run score. Every field is written out, so a row never
 * reads as a stray file name.
 */
function ReportRow({ report, load }: { report: any; load: () => void }) {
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
            <p className="truncate text-[13px] font-bold text-ink">{report.company_name || (locale === 'ar' ? 'شركة غير مسجلة' : 'Unknown company')}</p>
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
