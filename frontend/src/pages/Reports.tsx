import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import { Badge, Button, Card, EmptyState, ErrorState, SectionTitle, Select, Skeleton } from '../components/ui'
import { useI18n } from '../i18n'

const FORMATS = ['html', 'pdf', 'xlsx', 'json']

export default function Reports() {
  const { t, locale } = useI18n()
  const [params] = useSearchParams()
  const [runId, setRunId] = useState(params.get('run') || '')
  const [runs, setRuns] = useState<any[]>([])
  const [reports, setReports] = useState<any[] | null>(null)
  const [format, setFormat] = useState('html')
  const [reportLocale, setReportLocale] = useState<'ar' | 'en'>(locale)
  const [includeContacts, setIncludeContacts] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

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

  const create = async () => {
    setBusy(true)
    setError('')
    try {
      await api.createExport(runId, { format, locale: reportLocale, include_contacts: includeContacts })
      load()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-extrabold">{t('reports.title')}</h1>
        <p className="text-xs text-muted">Interactive HTML, PDF, multi-sheet Excel and JSON · تصدير كامل</p>
      </div>

      {error ? <ErrorState message={error} /> : null}

      <Card>
        <SectionTitle ar="تصدير جديد" en="New export" />
        <div className="grid gap-2 sm:grid-cols-4">
          <select value={runId} onChange={(event) => setRunId(event.target.value)} className="rounded-xl border border-line bg-panelSolid px-3 py-2 text-xs">
            {runs.map((run) => <option key={run.id} value={run.id}>{run.company?.canonical_name || run.company?.name}</option>)}
          </select>
          <Select value={format} onChange={(event) => setFormat(event.target.value)}>
            {FORMATS.map((item) => <option key={item} value={item}>{item.toUpperCase()}</option>)}
          </Select>
          <Select value={reportLocale} onChange={(event) => setReportLocale(event.target.value as 'ar' | 'en')}>
            <option value="en">English</option>
            <option value="ar">العربية</option>
          </Select>
          <Button onClick={create} disabled={busy || !runId}>{busy ? t('common.loading') : t('reports.generate')}</Button>
        </div>
        <label className="mt-2 flex items-center gap-2 text-[11px] text-muted">
          <input type="checkbox" checked={includeContacts} onChange={(event) => setIncludeContacts(event.target.checked)} />
          {t('common.includeContacts')}
        </label>
      </Card>

      {!reports ? <Skeleton className="h-40" /> : null}
      {reports && reports.length === 0 ? <EmptyState title={t('common.empty')} body="Exports you generate appear here with a download link." /> : null}
      {reports?.length ? (
        <div className="grid gap-2 lg:hidden">
          {reports.map((report) => (
            <div key={report.id} className="glass rounded-2xl p-3">
              <p className="break-all text-[12px] font-semibold">{report.filename}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-muted">
                <Badge tone="violet">{report.format}</Badge>
                <span>{report.locale}</span>
                <span>{Math.round(report.size_bytes / 1024)} KB</span>
              </div>
              <div className="mt-3 flex gap-2">
                <Button size="sm" variant="outline" className="min-h-11 flex-1" onClick={() => api.download(report.id, report.filename)}>{t('common.download')}</Button>
                <Button size="sm" variant="danger" className="min-h-11" onClick={() => api.deleteReport(report.id).then(load)}>{t('common.delete')}</Button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {reports?.length ? (
        <Card className="hidden overflow-x-auto p-0 lg:block">
          <table className="w-full min-w-[560px] text-xs">
            <thead className="text-[10px] uppercase tracking-wide text-muted">
              <tr><th className="p-3 text-start">{t('col.file')}</th><th className="p-3 text-start">{t('col.format')}</th><th className="p-3 text-start">{t('col.locale')}</th><th className="p-3 text-start">{t('col.size')}</th><th className="p-3" /></tr>
            </thead>
            <tbody>
              {reports.map((report) => (
                <tr key={report.id} className="border-t border-line">
                  <td className="p-3 font-semibold">{report.filename}</td>
                  <td className="p-3"><Badge tone="violet">{report.format}</Badge></td>
                  <td className="p-3">{report.locale}</td>
                  <td className="p-3 text-muted">{Math.round(report.size_bytes / 1024)} KB</td>
                  <td className="p-3 text-end">
                    <Button size="sm" variant="outline" onClick={() => api.download(report.id, report.filename)}>{t('common.download')}</Button>
                    <Button size="sm" variant="danger" className="ms-2" onClick={() => api.deleteReport(report.id).then(load)}>{t('common.delete')}</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : null}
    </div>
  )
}
