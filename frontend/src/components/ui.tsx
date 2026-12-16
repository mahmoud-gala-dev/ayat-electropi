import { clsx } from 'clsx'
import type { ReactNode } from 'react'

export function Card({ children, className, ...rest }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={clsx('glass min-w-0 rounded-2xl p-4 sm:p-5', className)} {...rest}>
      {children}
    </div>
  )
}

export function SectionTitle({ ar, en, action }: { ar: string; en: string; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="truncate text-[15px] font-bold leading-tight">{ar}</h2>
        <p className="truncate text-[10px] uppercase tracking-[0.1em] text-muted">{en}</p>
      </div>
      <div className="shrink-0">{action}</div>
    </div>
  )
}

export function PageHead({ ar, en, hint, action }: { ar: string; en: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="page-head rise flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="display-face truncate text-lg font-extrabold leading-tight sm:text-xl">{ar}</h1>
        <p className="truncate text-[10px] uppercase tracking-[0.16em] text-muted">{en}</p>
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
  const colors = { violet: 'text-violet', cyan: 'text-cyan', pink: 'text-pink', ok: 'text-ok' }
  return (
    <Card className="min-w-0">
      <p className="truncate text-xs font-semibold">{labelAr}</p>
      <p className="truncate text-[10px] uppercase tracking-[0.1em] text-muted">{labelEn}</p>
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

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="rounded-2xl border border-bad/40 bg-bad/10 p-4 text-sm text-bad">
      <p className="font-bold">تعذّر إكمال الطلب · Request failed</p>
      <p className="mt-1 text-xs text-ink/80">{message}</p>
      {onRetry ? <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>إعادة المحاولة · Retry</Button> : null}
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
