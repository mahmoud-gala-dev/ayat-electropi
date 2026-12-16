import { useEffect, useState } from 'react'
import { api } from '../api/client'
import { Badge, Button, Card, EmptyState, ErrorState, Skeleton } from '../components/ui'
import { useI18n } from '../i18n'

export default function Compare() {
  const { t } = useI18n()
  const [companies, setCompanies] = useState<any[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [rows, setRows] = useState<any[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api.companies().then((payload) => setCompanies(payload.companies)).catch((err) => setError(err.message))
  }, [])

  const toggle = (id: string) => {
    setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : current.length >= 5 ? current : [...current, id])
  }

  const run = async () => {
    try {
      const payload = await api.compare(selected)
      setRows(payload.comparison)
    } catch (err: any) {
      setError(err.message)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-extrabold">{t('nav.compare')}</h1>
        <p className="text-xs text-muted">Compare up to five companies side by side · مقارنة الشركات</p>
      </div>
      {error ? <ErrorState message={error} /> : null}

      <Card>
        <div className="flex flex-wrap gap-2">
          {companies.map((company) => (
            <button key={company.id} onClick={() => toggle(company.id)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${selected.includes(company.id) ? 'border-violet bg-violet/20' : 'border-line'}`}>
              {company.canonical_name || company.name}
            </button>
          ))}
        </div>
        <Button className="mt-3" onClick={run} disabled={selected.length < 2}>{t('nav.compare')}</Button>
      </Card>

      {!rows ? <Skeleton className="h-40" /> : null}
      {rows && rows.length === 0 ? <EmptyState title={t('common.empty')} body="Select at least two researched companies." /> : null}
      {rows?.length ? (
        <div className="grid gap-3 lg:grid-cols-3">
          {rows.map((row) => (
            <Card key={row.company.id} className={row.is_best ? 'ring-1 ring-ok/50' : ''}>
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">{row.company.canonical_name || row.company.name}</h2>
                {row.is_best ? <Badge tone="ok">best</Badge> : null}
              </div>
              <p className="text-[11px] text-muted">{row.company.country} · {row.company.industry || '—'}</p>
              <ul className="mt-2 space-y-1 text-[11px]">
                <li>{t('common.score')}: <b>{row.score ?? '—'}</b></li>
                <li>Claims: {row.claims}</li>
                <li>Decision makers: {row.decision_makers}</li>
                <li>Contacts: {row.contacts}</li>
                <li>Top service: {row.top_service || '—'}</li>
              </ul>
            </Card>
          ))}
        </div>
      ) : null}
    </div>
  )
}
