import { useEffect, useState } from 'react'
import { clsx } from 'clsx'
import { formatNumber } from './format'
import type { ReactNode } from 'react'
import { useI18n } from '../i18n'

export function Card({ children, className, ...rest }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={clsx('glass min-w-0 rounded-2xl p-4 sm:p-5', className)} {...rest}>
      {children}
    </div>
  )
}

export function SectionTitle({ ar, en, action }: { ar: string; en: string; action?: ReactNode }) {
  const { locale } = useI18n()
  return (
    <div className="mb-3 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="truncate text-[15px] font-bold leading-tight">{ar}</h2>
        {/* The English eyebrow is a second line only for English readers: an Arabic screen stays Arabic. */}
        {locale === 'en' ? <p className="truncate text-[10px] uppercase tracking-[0.1em] text-muted">{en}</p> : null}
      </div>
      <div className="shrink-0">{action}</div>
    </div>
  )
}

export function PageHead({ ar, en, hint, action }: { ar: string; en: string; hint?: string; action?: ReactNode }) {
  const { locale } = useI18n()
  return (
    <div className="page-head rise flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="display-face truncate text-lg font-extrabold leading-tight sm:text-xl">{ar}</h1>
        {locale === 'en' ? <p className="truncate text-[10px] uppercase tracking-[0.16em] text-muted">{en}</p> : null}
        {hint ? <p className="mt-1 text-[11px] text-muted">{hint}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className,
  ...rest
}: {
  children: ReactNode
  variant?: 'primary' | 'ghost' | 'outline' | 'danger'
  size?: 'sm' | 'md'
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const base = 'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition disabled:cursor-not-allowed disabled:opacity-50'
  const sizes = size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-sm'
  const variants = {
    primary: 'btn-primary',
    ghost: 'text-ink hover:bg-white/5',
    outline: 'border border-line bg-white/[0.03] hover:bg-white/[0.07]',
    danger: 'border border-bad/40 bg-bad/10 text-bad hover:bg-bad/20'
  }
  return (
    <button className={clsx(base, sizes, variants[variant], className)} {...rest}>
      {children}
    </button>
  )
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={clsx(
        'w-full rounded-xl border border-line bg-white/[0.04] px-3 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-cyan/60 focus:outline-none',
        props.className
      )}
    />
  )
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={clsx(
        'w-full rounded-xl border border-line bg-panelSolid px-3 py-2.5 text-sm text-ink focus:border-cyan/60 focus:outline-none',
        props.className
      )}
    />
  )
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={clsx(
        'w-full rounded-xl border border-line bg-white/[0.04] px-3 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-cyan/60 focus:outline-none',
        props.className
      )}
    />
  )
}

export function Badge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'ok' | 'warn' | 'bad' | 'violet' | 'cyan'; className?: string }) {
  const tones = {
    neutral: 'border-line text-muted',
    ok: 'border-ok/40 bg-ok/10 text-ok',
    warn: 'border-warn/40 bg-warn/10 text-warn',
    bad: 'border-bad/40 bg-bad/10 text-bad',
    violet: 'border-violet/45 bg-violet/15 text-ink',
    cyan: 'border-cyan/40 bg-cyan/10 text-cyan'
  }
  return <span className={clsx('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold', tones[tone], className)}>{children}</span>
}

export function Stat({ labelAr, labelEn, value, suffix, tone = 'violet' }: { labelAr: string; labelEn: string; value: ReactNode; suffix?: string; tone?: 'violet' | 'cyan' | 'pink' | 'ok' }) {
  const { locale } = useI18n()
  const colors = { violet: 'text-violet', cyan: 'text-cyan', pink: 'text-pink', ok: 'text-ok' }
  return (
    <Card className="min-w-0">
      <p className="truncate text-xs font-semibold">{labelAr}</p>
      {locale === 'en' ? <p className="truncate text-[10px] uppercase tracking-[0.1em] text-muted">{labelEn}</p> : null}
      <p className={clsx('mt-2 text-2xl font-extrabold sm:text-3xl', colors[tone])}>
        {value}
        {suffix ? <span className="ms-1 text-xs font-medium text-muted">{suffix}</span> : null}
      </p>
    </Card>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx('skeleton h-4 w-full', className)} />
}

export function EmptyState({ title, body, action, art }: { title: string; body: string; action?: ReactNode; art?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-line px-6 py-10 text-center">
      {art}
      <p className="text-sm font-bold">{title}</p>
      <p className="max-w-md text-xs text-muted">{body}</p>
      {action}
    </div>
  )
}

const ERROR_TEXT: Record<string, { ar: string; en: string }> = {
  read_only: {
    ar: 'هذا الحساب للقراءة فقط. سجّل الدخول بحساب المدير لتغيير الإعدادات أو المفاتيح أو الصلاحيات.',
    en: 'This account is read-only. Sign in with the admin account to change settings, keys or access.'
  },
  session_ended: {
    ar: 'انتهت الجلسة. سجّل الدخول من جديد للمتابعة.',
    en: 'Your session ended. Sign in again to continue.'
  }
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { locale } = useI18n()
  const known = ERROR_TEXT[message]
  const body = known ? (locale === 'ar' ? known.ar : known.en) : message
  return (
    <div className="rounded-2xl border border-bad/40 bg-bad/10 p-4 text-sm text-bad">
      <p className="font-bold" dir="auto">{locale === 'ar' ? 'تعذّر إكمال الطلب' : 'Request failed'}</p>
      {/* dir=auto keeps a sentence in its own direction inside a page laid out the other way. */}
      <p className="mt-1 text-start text-xs text-ink/80" dir="auto">{body}</p>
      {onRetry ? <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>{locale === 'ar' ? 'إعادة المحاولة' : 'Retry'}</Button> : null}
    </div>
  )
}

export function ProgressBar({ value, tone = 'violet' }: { value: number; tone?: 'violet' | 'ok' | 'warn' }) {
  const colors = { violet: 'from-violet to-cyan', ok: 'from-ok to-cyan', warn: 'from-warn to-pink' }
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
      <div className={clsx('h-full rounded-full bg-gradient-to-r transition-all duration-500', colors[tone])} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  )
}

export function Toast({ message, tone = 'ok', onClose }: { message: string; tone?: 'ok' | 'bad' | 'warn'; onClose: () => void }) {
  const tones = { ok: 'border-ok/50 bg-ok/10 text-ok', bad: 'border-bad/50 bg-bad/10 text-bad', warn: 'border-warn/50 bg-warn/10 text-warn' }
  return (
    <div className={clsx('fixed bottom-4 start-4 z-[80] flex max-w-sm items-start gap-3 rounded-xl border px-4 py-3 text-xs shadow-glow', tones[tone])} role="status">
      <span className="flex-1">{message}</span>
      <button onClick={onClose} className="opacity-70 hover:opacity-100" aria-label="close">×</button>
    </div>
  )
}

export function statusTone(status: string): 'ok' | 'warn' | 'bad' | 'neutral' | 'violet' {
  if (['completed', 'done', 'ready', 'approved', 'validated', 'ok'].includes(status)) return 'ok'
  if (['completed_with_warnings', 'warning', 'pending_approval', 'skipped', 'draft', 'unverified'].includes(status)) return 'warn'
  if (['failed', 'blocked', 'canceled', 'rejected', 'error'].includes(status)) return 'bad'
  if (['running', 'queued'].includes(status)) return 'violet'
  return 'neutral'
}

/**
 * One search-and-filter toolbar, shared by every list screen so two pages never invent two layouts.
 * The search field comes first and keeps a sensible width; the filters sit beside it at the same
 * control height, and the screen's primary action is pushed to the far end.
 */
export function Toolbar({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-white/[0.02] p-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {children}
        {actions ? <div className="ms-auto flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  )
}

/** A filter control that sits on the toolbar's baseline: same height, same radius, same type. */
export function ToolbarField({ children }: { children: ReactNode }) {
  return <div className="min-h-11 min-w-0">{children}</div>
}

/**
 * Paging for a list: the range being shown, the page size, numbered pages and previous/next.
 * Arabic reads right to left, so the previous control sits on the right and the numbers run right
 * to left with it.
 */
export function Pager({
  page, pageSize, total, onPage, onPageSize, pageSizes = [10, 25, 50]
}: {
  page: number
  pageSize: number
  total: number
  onPage: (page: number) => void
  onPageSize: (size: number) => void
  pageSizes?: number[]
}) {
  const { locale } = useI18n()
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const current = Math.min(Math.max(1, page), pages)
  const from = total === 0 ? 0 : (current - 1) * pageSize + 1
  const to = Math.min(total, current * pageSize)
  const numbers: (number | 'gap')[] = []
  for (let index = 1; index <= pages; index += 1) {
    if (index === 1 || index === pages || Math.abs(index - current) <= 1) numbers.push(index)
    else if (numbers[numbers.length - 1] !== 'gap') numbers.push('gap')
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white/[0.02] px-3 py-2 text-[11px]">
      <p className="text-muted">
        {locale === 'ar'
          ? `عرض ${formatNumber(from, locale)}–${formatNumber(to, locale)} من ${formatNumber(total, locale)}`
          : `Showing ${from}–${to} of ${total}`}
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        <label className="flex items-center gap-1.5 text-muted">
          <span>{locale === 'ar' ? 'لكل صفحة' : 'Per page'}</span>
          <select
            value={pageSize}
            onChange={(event) => onPageSize(Number(event.target.value))}
            className="min-h-9 rounded-lg border border-line bg-panelSolid px-2 text-[11px] font-semibold text-ink"
            aria-label={locale === 'ar' ? 'عدد العناصر في الصفحة' : 'Items per page'}
          >
            {pageSizes.map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
        <button
          type="button"
          onClick={() => onPage(current - 1)}
          disabled={current <= 1}
          className="min-h-9 rounded-lg border border-line px-2.5 font-semibold text-ink disabled:opacity-40"
        >
          {locale === 'ar' ? 'السابق' : 'Previous'}
        </button>
        {numbers.map((entry, index) => entry === 'gap'
          ? <span key={`gap-${index}`} className="px-1 text-muted">…</span>
          : (
            <button
              key={entry}
              type="button"
              onClick={() => onPage(entry)}
              aria-current={entry === current ? 'page' : undefined}
              className={entry === current
                ? 'min-h-9 min-w-9 rounded-lg border border-violet/60 bg-violet/20 px-2 font-bold text-ink'
                : 'min-h-9 min-w-9 rounded-lg border border-line px-2 font-semibold text-muted hover:text-ink'}
            >
              {formatNumber(entry, locale)}
            </button>
          ))}
        <button
          type="button"
          onClick={() => onPage(current + 1)}
          disabled={current >= pages}
          className="min-h-9 rounded-lg border border-line px-2.5 font-semibold text-ink disabled:opacity-40"
        >
          {locale === 'ar' ? 'التالي' : 'Next'}
        </button>
      </div>
    </div>
  )
}

/**
 * The page hero every workspace screen opens with: one panel holding the screen title, its English
 * subtitle, any actions, and the search / filter controls that belong to that screen.
 */
export function PageHero({
  ar, en, hint, action, children
}: { ar: string; en: string; hint?: string; action?: ReactNode; children?: ReactNode }) {
  const { locale } = useI18n()
  return (
    <section className="glass rise rounded-2xl p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="display-face text-xl font-extrabold leading-tight sm:text-2xl">{ar}</h1>
          {locale === 'en' ? <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{en}</p> : null}
          {hint ? <p className="mt-1.5 max-w-2xl text-[11px] leading-relaxed text-muted">{hint}</p> : null}
        </div>
        {action ? <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div> : null}
      </div>
      {children ? <div className="mt-4 space-y-3">{children}</div> : null}
    </section>
  )
}

/** Single-select filter pills, the row the workspace screens use under their search field. */
export function Chips({
  items, value, onChange
}: { items: { id: string; ar: string; en: string }[]; value: string; onChange: (id: string) => void }) {
  const { locale } = useI18n()
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {items.map((item) => {
        const active = item.id === value
        return (
          <button
            key={item.id}
            onClick={() => onChange(item.id)}
            className={clsx(
              'rounded-full border px-3 py-1 text-[11px] font-semibold transition',
              active ? 'border-violet/60 bg-violet/15 text-ink' : 'border-line bg-white/[0.02] text-muted hover:text-ink'
            )}
            aria-pressed={active}
          >
            {locale === 'ar' ? item.ar : item.en}
          </button>
        )
      })}
    </div>
  )
}

/** The Aya agent card that sits in the right rail of the research, knowledge and matching screens. */
export function AgentCard({ ar, en, statusAr, statusEn }: { ar: string; en: string; statusAr: string; statusEn: string }) {
  const { locale } = useI18n()
  return (
    <div className="glass rounded-2xl p-4">
      <div className="flex items-center gap-3">
        <img src="./characters/aya-content.webp" alt="" className="h-12 w-12 rounded-xl object-cover object-top" draggable={false} />
        <div className="min-w-0">
          <p className="truncate text-[13px] font-extrabold">{ar}</p>
          {locale === 'en' ? <p className="truncate text-[10px] uppercase tracking-[0.12em] text-muted">{en}</p> : null}
        </div>
      </div>
      <div className="mt-3 rounded-xl border border-line bg-white/[0.02] px-3 py-2">
        <p className="text-[11px] font-semibold">{statusAr}</p>
        {locale === 'en' ? <p className="text-[10px] text-muted">{statusEn}</p> : null}
      </div>
    </div>
  )
}

/**
 * The right-hand rail of a workspace screen. On wide screens it is a column beside the main
 * content; on phones it collapses behind a full-width toggle so the main content is not buried
 * under summary cards. One render, two presentations.
 */
export function RightRail({ children, ar = 'التفاصيل', en = 'Details' }: { children: ReactNode; ar?: string; en?: string }) {
  const { locale } = useI18n()
  const [open, setOpen] = useState(false)
  return (
    <div className="min-w-0">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="glass mb-3 flex min-h-12 w-full items-center justify-between gap-2 rounded-2xl px-4 py-3 text-xs font-bold xl:hidden"
      >
        <span className="text-start">
          {ar}
          {locale === 'en' ? <span className="ms-2 text-[10px] font-medium uppercase tracking-[0.12em] text-muted">{en}</span> : null}
        </span>
        <span aria-hidden className="text-base leading-none">{open ? '\u2212' : '+'}</span>
      </button>
      <div className={clsx('space-y-4', open ? 'block' : 'hidden xl:block')}>{children}</div>
    </div>
  )
}

/** True below the given width. Used where a placeholder or label has to shorten on phones. */
export function useNarrow(maxWidth = 480) {
  const query = `(max-width: ${maxWidth}px)`
  const [narrow, setNarrow] = useState(() => (typeof window === 'undefined' ? false : window.matchMedia(query).matches))
  useEffect(() => {
    const media = window.matchMedia(query)
    const update = () => setNarrow(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [query])
  return narrow
}
