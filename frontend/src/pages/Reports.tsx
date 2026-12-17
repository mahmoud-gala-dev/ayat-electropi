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

const FORMATS = ['html', 'pdf', 'xlsx', 'json']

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

  const visibleReports = (reports || []).filter((report) => (formatFilter === 'all' || report.format === formatFilter) && (!query.trim() || String(report.filename).toLowerCase().includes(query.trim().toLowerCase())))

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
      </PageHero>

      {error ? <ErrorState message={error} /> : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold">{locale === 'ar' ? 'التقارير المُنشأة' : 'Generated reports'}</h2>
              <p className="text-[10px] uppercase tracking-[0.12em] text-muted">{locale === 'ar' ? 'التقارير المُنشأة' : 'Generated reports'}</p>
            </div>
            <Badge tone="cyan">{visibleReports.length}</Badge>
          </div>
          {reports && reports.length > 0 && visibleReports.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line px-4 py-10 text-center text-[11px] text-muted">
              {locale === 'ar' ? 'لا يوجد تقرير مطابق للتصفية.' : 'No report matches this filter.'}
            </div>
          ) : null}
          {visibleReports.map((report) => (
            <ReportCard key={report.id} report={report} load={load} />
          ))}
          {visibleReports.length ? (
            <Card className="hidden overflow-x-auto p-0 lg:block">
              <table className="w-full min-w-[560px] text-xs">
                <thead className="sticky top-0 z-10 bg-panelSolid text-[10px] uppercase tracking-wide text-muted">
                  <tr><th className="p-3 text-start">{t('col.file')}</th><th className="p-3 text-start">{t('col.format')}</th><th className="p-3 text-start">{t('col.locale')}</th><th className="p-3 text-start">{t('col.size')}</th><th className="p-3" /></tr>
                </thead>
                <tbody>
                  {visibleReports.map((report) => (
                    <ReportRow key={report.id} report={report} load={load} />
                  ))}
                </tbody>
              </table>
            </Card>
          ) : null}
        </div>

        <RightRail ar="إعدادات التصدير" en="Export settings">
          <Card>
            <SectionTitle ar="إعدادات التصدير" en="Export settings" />
            <div className="space-y-2">
              <select value={runId} onChange={(event) => setRunId(event.target.value)} className="min-h-11 w-full rounded-xl border border-line bg-panelSolid px-3 py-2 text-xs font-semibold" aria-label={locale === 'ar' ? 'الشركة' : 'Company'}>
                {runs.map((run) => <option key={run.id} value={run.id}>{run.company?.canonical_name || run.company?.name}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                {FORMATS.map((item) => (
                  <button
                    key={item}
                    onClick={() => setFormat(item)}
                    className={format === item ? 'rounded-xl border border-violet/60 bg-violet/15 px-3 py-3 text-[11px] font-bold' : 'rounded-xl border border-line bg-white/[0.02] px-3 py-3 text-[11px] font-semibold text-muted'}
                    aria-pressed={format === item}
                  >
                    {item.toUpperCase()}
                  </button>
                ))}
              </div>
              <Select value={reportLocale} onChange={(event) => setReportLocale(event.target.value as 'ar' | 'en')}>
                <option value="ar">العربية</option>
                <option value="en">English</option>
              </Select>
              <label className="flex items-center gap-2 text-[11px] text-muted">
                <input type="checkbox" checked={includeContacts} onChange={(event) => setIncludeContacts(event.target.checked)} />
                {t('common.includeContacts')}
              </label>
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
              <Button className="w-full" onClick={create} disabled={busy || !runId}>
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

/** One report, with the same commands on right click as on the row itself. */
function ReportRow({ report, load }: { report: any; load: () => void }) {
  const { t } = useI18n()
  const canWrite = useCanWrite()
  const target = useContextTarget([
    { id: 'download', ar: 'تنزيل', en: 'Download', action: () => api.download(report.id, report.filename) },
    { id: 'copy', ar: 'نسخ المرجع', en: 'Copy reference', action: () => copyText(referenceFor([report.filename, report.format, report.locale])) },
    ...(canWrite ? [{ id: 'delete', ar: 'حذف التقرير', en: 'Delete report', danger: true, action: () => api.deleteReport(report.id).then(load) }] : [])
  ])
  return (
    <tr {...target} data-row="report" className="border-t border-line hover:bg-white/[0.03]">
      <td className="p-3 font-semibold">{report.filename}</td>
      <td className="p-3"><Badge tone="violet">{report.format}</Badge></td>
      <td className="p-3">{report.locale}</td>
      <td className="p-3 text-muted">{Math.round(report.size_bytes / 1024)} KB</td>
      <td className="p-3 text-end">
        <Button size="sm" variant="outline" onClick={() => api.download(report.id, report.filename)}>{t('common.download')}</Button>
        {canWrite ? <Button size="sm" variant="danger" className="ms-2" onClick={() => api.deleteReport(report.id).then(load)}>{t('common.delete')}</Button> : null}
      </td>
    </tr>
  )
}

/** A report on a phone: the file type at a glance, its size and time, then the actions. */
function ReportCard({ report, load }: { report: any; load: () => void }) {
  const { t, locale } = useI18n()
  const canWrite = useCanWrite()
  const target = useContextTarget([
    { id: 'download', ar: 'تنزيل', en: 'Download', action: () => api.download(report.id, report.filename) },
    { id: 'copy', ar: 'نسخ المرجع', en: 'Copy reference', action: () => copyText(referenceFor([report.filename, report.format, report.locale])) },
    ...(canWrite ? [{ id: 'delete', ar: 'حذف التقرير', en: 'Delete report', danger: true, action: () => api.deleteReport(report.id).then(load) }] : [])
  ])
  return (
    <Card {...target} data-row="report" className="lg:hidden">
      <div className="flex items-start gap-3">
        <FileTypeIcon name={report.filename} mime={report.format === 'xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : report.format === 'pdf' ? 'application/pdf' : report.format === 'json' ? 'application/json' : 'text/html'} />
        <div className="min-w-0">
          <p className="break-all text-[12px] font-semibold">{report.filename}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-muted">
            <Badge tone="violet">{report.format}</Badge>
            <span>{report.locale}</span>
            <span>{formatBytes(report.size_bytes, locale)}</span>
            {report.created_at ? <span>{formatDateTime(report.created_at, locale)}</span> : null}
          </div>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <Button size="sm" variant="outline" className="min-h-11 flex-1" onClick={() => api.download(report.id, report.filename)}>{t('common.download')}</Button>
        {canWrite ? <Button size="sm" variant="danger" className="min-h-11" onClick={() => api.deleteReport(report.id).then(load)}>{t('common.delete')}</Button> : null}
      </div>
    </Card>
  )
}
