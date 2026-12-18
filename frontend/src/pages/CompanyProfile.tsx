import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { api } from '../api/client'
import { AgentCard, Badge, Card, ErrorState, PageHero, RightRail, SectionTitle, Skeleton, statusTone } from '../components/ui'
import { useI18n, label, pickText, statusLabel, depthLabel, industryLabel, fitText, formatDay } from '../i18n'
import { formatNumber } from '../components/format'
import { useContextTarget } from '../components/ContextMenu'

/** A count with the Arabic word that agrees with it, and Arabic-Indic digits like the rest of the app. */
function counted(n: number, locale: string, forms: { en: string; one: string; two: string; few: string; many: string }): string {
  if (locale !== 'ar') return `${n} ${forms.en}`
  const digits = formatNumber(n, locale)
  if (n === 1) return forms.one
  if (n === 2) return forms.two
  if (n >= 3 && n <= 10) return `${digits} ${forms.few}`
  return `${digits} ${forms.many}`
}

/** What kind of statement this is, and how far it has been checked, in the reader's language. */
const CLAIM_TYPE_LABELS: Record<string, { ar: string; en: string }> = {
  verified: { ar: 'مؤكد', en: 'verified' },
  estimate: { ar: 'تقدير', en: 'estimate' },
  inference: { ar: 'استنتاج', en: 'inference' },
  unavailable: { ar: 'غير متاح', en: 'unavailable' }
}

const VALIDATION_LABELS: Record<string, { ar: string; en: string }> = {
  validated: { ar: 'موثّق', en: 'validated' },
  confirmed: { ar: 'مؤكد', en: 'confirmed' },
  unverified: { ar: 'غير مؤكد', en: 'unverified' },
  rejected: { ar: 'مرفوض', en: 'rejected' },
  pending: { ar: 'قيد التحقق', en: 'pending' },
  partially_validated: { ar: 'موثّق جزئياً', en: 'partially validated' },
  simulated: { ar: 'محاكاة', en: 'simulated' }
}

function claimTypeLabel(value: string | null | undefined, locale: string): string {
  const entry = CLAIM_TYPE_LABELS[String(value || '').toLowerCase()]
  if (entry) return locale === 'ar' ? entry.ar : entry.en
  return locale === 'ar' ? 'غير محدد' : String(value || '').replace(/_/g, ' ')
}

function validationLabel(value: string | null | undefined, locale: string): string {
  const entry = VALIDATION_LABELS[String(value || '').toLowerCase()]
  if (entry) return locale === 'ar' ? entry.ar : entry.en
  return locale === 'ar' ? 'غير محدد' : String(value || '').replace(/_/g, ' ')
}

/** How sure the app is that this is the right company, in the reader's language. */
const IDENTITY_LABELS: Record<string, { ar: string; en: string }> = {
  confirmed: { ar: 'هوية مؤكدة', en: 'confirmed' },
  resolved: { ar: 'هوية مؤكدة', en: 'confirmed' },
  probable: { ar: 'هوية مرجّحة', en: 'probable' },
  ambiguous: { ar: 'هوية غامضة', en: 'ambiguous' },
  unresolved: { ar: 'هوية غير محددة', en: 'unresolved' },
  unconfirmed: { ar: 'هوية غير مؤكدة', en: 'unconfirmed' },
  not_found: { ar: 'هوية غير موجودة', en: 'not found' }
}

function identityLabel(value: string | null | undefined, locale: string): string {
  const entry = IDENTITY_LABELS[String(value || '').toLowerCase()]
  if (entry) return locale === 'ar' ? entry.ar : entry.en
  return locale === 'ar' ? 'هوية غير محددة' : String(value || '').replace(/_/g, ' ')
}

export default function CompanyProfile() {
  const { companyId = '' } = useParams()
  const { t, locale } = useI18n()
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
  const claimCount = payload.categories.reduce((sum: number, category: any) => sum + category.claims.length, 0)

  return (
    <div className="space-y-4">
      <PageHero
        ar={company.canonical_name || company.name}
        en="Company research"
        hint={`${company.country || '—'} · ${industryLabel(company.industry, locale) || '—'} · ${company.website || '—'}`}
        action={
          <>
            <Badge tone={company.identity_status === 'confirmed' ? 'ok' : company.identity_status === 'ambiguous' ? 'warn' : 'neutral'}>
              {t('profile.identity')}: {identityLabel(company.identity_status, locale)}
            </Badge>
            {run?.simulated ? <Badge tone="warn">{locale === 'ar' ? 'محاكاة' : 'SIMULATED'}</Badge> : null}
            {run ? <Badge tone={statusTone(run.status)}>{statusLabel(run.status, locale)}</Badge> : null}
          </>
        }
      >
        {fitText(run?.summary, locale) ? <p className="max-w-3xl text-[11px] leading-relaxed text-muted">{fitText(run?.summary, locale)}</p> : null}
        {company.identity_notes
          ? <p className="text-[11px] text-muted">{locale === 'ar'
              ? 'تحتاج هوية الشركة إلى مراجعة — التفصيل في التقرير'
              : company.identity_notes}</p>
          : null}
        <div className="flex flex-wrap gap-2 text-[11px]">
          <span className="rounded-lg border border-line px-2 py-1">{t('common.score')}: <b>{run?.score ?? '—'}</b></span>
          <span className="rounded-lg border border-line px-2 py-1">{counted(claimCount, locale, { en: 'claims', one: 'معلومة واحدة', two: 'معلومتان', few: 'معلومات', many: 'معلومة' })}</span>
          <span className="rounded-lg border border-line px-2 py-1">${(run?.cost_usd ?? 0).toFixed(4)}</span>
          <span className="rounded-lg border border-line px-2 py-1">{counted(payload.categories.filter((category: any) => category.claims.length).length, locale, { en: 'categories', one: 'تصنيف واحد', two: 'تصنيفان', few: 'تصنيفات', many: 'تصنيفاً' })}</span>
        </div>
      </PageHero>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-3">
      {payload.categories.filter((category: any) => category.claims.length).map((category: any) => (
        <Card key={category.category}>
          <SectionTitle ar={label(category.label, 'ar')} en={label(category.label, 'en')} />
          <ul className="space-y-2">
            {category.claims.map((claim: any) => <ClaimRow key={claim.id} claim={claim} />)}
          </ul>
        </Card>
      ))}
      </div>

      <RightRail ar="درجة الملاءمة" en="AI fit score">
        <Card>
          <SectionTitle ar="درجة الملاءمة" en="AI fit score" />
          <p className="text-4xl font-extrabold text-violet">{run?.score ?? '—'}</p>
          <p className="mt-1 text-[10px] uppercase tracking-[0.12em] text-muted">{locale === 'ar' ? 'من 100 · قابل للتفسير' : 'out of 100 · explainable'}</p>
          <dl className="mt-3 space-y-2 text-[11px]">
            <div className="flex items-center justify-between"><dt className="text-muted">{locale === 'ar' ? 'الادعاءات الموثقة' : 'Claims'}</dt><dd className="font-bold">{claimCount}</dd></div>
            <div className="flex items-center justify-between"><dt className="text-muted">{locale === 'ar' ? 'التكلفة' : 'Cost'}</dt><dd className="font-bold">${(run?.cost_usd ?? 0).toFixed(4)}</dd></div>
            <div className="flex items-center justify-between"><dt className="text-muted">{locale === 'ar' ? 'العمق' : 'Depth'}</dt><dd className="font-bold">{run ? depthLabel(run.depth, locale) : '—'}</dd></div>
          </dl>
        </Card>
        <AgentCard
          ar="آية · البحث"
          en="Aya · Research"
          statusAr={run ? `البحث: ${statusLabel(run.status, 'ar')}` : 'لا يوجد بحث'}
          statusEn={run ? `Research: ${statusLabel(run.status, 'en')}` : 'No research yet'}
        />
      </RightRail>
      </div>
    </div>
  )
}

function ClaimRow({ claim }: { claim: any }) {
  const { locale } = useI18n()
  const target = useContextTarget([
    { id: 'copy', ar: 'نسخ النص', en: 'Copy statement', action: () => navigator.clipboard?.writeText(pickText(claim.statement, claim.statement_ar, locale)) },
    { id: 'source', ar: 'فتح المصدر', en: 'Open source', disabled: !claim.source_url, action: () => claim.source_url && window.open(claim.source_url, '_blank') }
  ])
  const tones: Record<string, 'ok' | 'warn' | 'violet' | 'bad'> = { verified: 'ok', estimate: 'warn', inference: 'violet', unavailable: 'bad' }
  // Only what the record actually holds, joined once: no empty segment and no "undefined" on screen.
  const metaParts = [
    `${locale === 'ar' ? 'الثقة' : 'confidence'} ${formatNumber(Math.round((claim.confidence || 0) * 100), locale)}٪`,
    validationLabel(claim.validation_status, locale),
    claim.retrieved_at ? formatDay(claim.retrieved_at, locale) : ''
  ].filter((part) => Boolean(part && String(part).trim()))
  return (
    <li {...target} className="rounded-xl border border-line px-3 py-2">
      <div className="flex items-start justify-between gap-2">
        <p className="bidi-text text-[11px] leading-5">{pickText(claim.statement, claim.statement_ar, locale)}</p>
        <Badge tone={tones[claim.claim_type] || 'neutral'}>{claimTypeLabel(claim.claim_type, locale)}</Badge>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-muted">
        {metaParts.map((part) => <span key={part}>{part}</span>)}
        {claim.source_url
          ? <a href={claim.source_url} target="_blank" rel="noreferrer" className="truncate text-cyan hover:underline">{claim.source_url.slice(0, 70)}</a>
          : <span>{locale === 'ar' ? 'بلا مصدر' : 'no source'}</span>}
      </div>
    </li>
  )
}
