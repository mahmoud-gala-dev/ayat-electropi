import { Link } from 'react-router-dom'
import { clsx } from 'clsx'
import { useI18n } from '../i18n'
import { formatDate, formatNumber } from './format'

/**
 * One context strip for a company and its run, so every page says whose numbers these are and lets
 * the reader move to the other views of the same company without going back to a list.
 */
export default function CompanyContext({
  company,
  runId,
  score,
  runDate,
  current
}: {
  company: string
  runId: string
  score?: number | null
  runDate?: string | null
  current: 'matching' | 'contacts' | 'strategist' | 'report'
}) {
  const { locale } = useI18n()
  const jumps: { key: typeof current; to: string; ar: string; en: string }[] = [
    { key: 'matching', to: `/matching?run=${runId}`, ar: 'المطابقة', en: 'Matching' },
    { key: 'contacts', to: `/contacts?run=${runId}`, ar: 'جهات الاتصال', en: 'Contacts' },
    { key: 'strategist', to: `/strategist?run=${runId}`, ar: 'الاستراتيجية', en: 'Strategy' },
    { key: 'report', to: `/reports?run=${runId}`, ar: 'التقرير', en: 'Report' }
  ]
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white/[0.03] px-3.5 py-2.5">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-violet to-cyan text-[15px] font-black text-white">
          {company.slice(0, 1)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[15px] font-extrabold leading-tight text-ink">{company}</p>
          <p className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
            {runDate ? <span>{formatDate(runDate, locale)}</span> : null}
            {score !== null && score !== undefined ? (
              <span className="rounded-full border border-line px-1.5 py-0.5 font-semibold text-violet">
                {locale === 'ar' ? 'الدرجة' : 'score'} {formatNumber(score, locale, 1)}
              </span>
            ) : null}
            <span className="tabular-nums text-[10px] text-muted/70" dir="ltr">{runId.slice(0, 8)}</span>
          </p>
        </div>
      </div>
      <nav className="flex flex-wrap items-center gap-1.5" aria-label={locale === 'ar' ? 'روابط الشركة' : 'Company links'}>
        {jumps.map((jump) => (
          <Link
            key={jump.key}
            to={jump.to}
            aria-current={jump.key === current ? 'page' : undefined}
            className={clsx(
              'flex min-h-9 items-center rounded-lg border px-2.5 text-[11px] font-semibold transition',
              jump.key === current ? 'border-violet/60 bg-violet/15 text-ink' : 'border-line text-muted hover:text-ink'
            )}
          >
            {locale === 'ar' ? jump.ar : jump.en}
          </Link>
        ))}
      </nav>
    </div>
  )
}
