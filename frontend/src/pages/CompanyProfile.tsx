import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { api } from '../api/client'
import { Badge, Card, ErrorState, SectionTitle, Skeleton, statusTone } from '../components/ui'
import { useI18n, label } from '../i18n'
import { useContextTarget } from '../components/ContextMenu'

export default function CompanyProfile() {
  const { companyId = '' } = useParams()
  const { t } = useI18n()
  const [payload, setPayload] = useState<any>(null)
  const [error, setError] = useState('')

  const load = () => {
    setError('')
    api.companyProfile(companyId).then(setPayload).catch((err) => setError(err.message))
  }
  useEffect(load, [companyId])

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!payload) return <div className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-64" /></div>

  const company = payload.company
  const run = payload.run

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold">{company.canonical_name || company.name}</h1>
            <p className="text-xs text-muted">{company.country} · {company.industry || '—'} · {company.website || '—'}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={company.identity_status === 'confirmed' ? 'ok' : company.identity_status === 'ambiguous' ? 'warn' : 'neutral'}>
              {t('profile.identity')}: {company.identity_status}
            </Badge>
            {run?.simulated ? <Badge tone="warn">SIMULATED</Badge> : null}
            {run ? <Badge tone={statusTone(run.status)}>{run.status}</Badge> : null}
          </div>
        </div>
        {run?.summary ? <p className="mt-3 text-xs text-muted">{run.summary}</p> : null}
        {company.identity_notes ? <p className="mt-2 text-[11px] text-muted">{company.identity_notes}</p> : null}
        <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
          <span className="rounded-lg border border-line px-2 py-1">{t('common.score')}: <b>{run?.score ?? '—'}</b></span>
          <span className="rounded-lg border border-line px-2 py-1">{payload.categories.reduce((sum: number, c: any) => sum + c.claims.length, 0)} claims</span>
          <span className="rounded-lg border border-line px-2 py-1">${(run?.cost_usd ?? 0).toFixed(4)}</span>
        </div>
      </Card>

      {payload.categories.filter((category: any) => category.claims.length).map((category: any) => (
        <Card key={category.category}>
          <SectionTitle ar={label(category.label, 'ar')} en={label(category.label, 'en')} />
          <ul className="space-y-2">
            {category.claims.map((claim: any) => <ClaimRow key={claim.id} claim={claim} />)}
          </ul>
        </Card>
      ))}
    </div>
  )
}

function ClaimRow({ claim }: { claim: any }) {
  const target = useContextTarget([
    { id: 'copy', ar: 'نسخ النص', en: 'Copy statement', action: () => navigator.clipboard?.writeText(claim.statement) },
    { id: 'source', ar: 'فتح المصدر', en: 'Open source', disabled: !claim.source_url, action: () => claim.source_url && window.open(claim.source_url, '_blank') }
  ])
  const tones: Record<string, 'ok' | 'warn' | 'violet' | 'bad'> = { verified: 'ok', estimate: 'warn', inference: 'violet', unavailable: 'bad' }
  return (
    <li {...target} className="rounded-xl border border-line px-3 py-2">
      <div className="flex items-start justify-between gap-2">
        <p className="bidi-text text-[11px] leading-5">{claim.statement}</p>
        <Badge tone={tones[claim.claim_type] || 'neutral'}>{claim.claim_type}</Badge>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-muted">
        <span>confidence {Math.round((claim.confidence || 0) * 100)}%</span>
        <span>· {claim.validation_status}</span>
        <span>· {claim.retrieved_at?.slice(0, 10)}</span>
        {claim.source_url ? <a href={claim.source_url} target="_blank" rel="noreferrer" className="truncate text-cyan hover:underline">{claim.source_url.slice(0, 70)}</a> : <span>· no source</span>}
      </div>
    </li>
  )
}
