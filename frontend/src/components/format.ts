/** Number, date and score formatting shared by every list, so the same value reads the same way. */

const LOCALE: Record<'ar' | 'en', string> = { ar: 'ar-EG', en: 'en-GB' }

export function formatNumber(value: number | null | undefined, locale: 'ar' | 'en', digits = 0): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—'
  return new Intl.NumberFormat(LOCALE[locale], { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(Number(value))
}

export function formatDate(value: string | null | undefined, locale: 'ar' | 'en'): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(LOCALE[locale], { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
}

export function formatDateTime(value: string | null | undefined, locale: 'ar' | 'en'): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(LOCALE[locale], {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

/** "3 minutes ago" style, used where recency matters more than the clock time. */
export function formatRelative(value: string | null | undefined, locale: 'ar' | 'en'): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const seconds = Math.round((date.getTime() - Date.now()) / 1000)
  const formatter = new Intl.RelativeTimeFormat(LOCALE[locale], { numeric: 'auto' })
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [
    ['second', 60],
    ['minute', 60],
    ['hour', 24],
    ['day', 30],
    ['month', 12],
    ['year', Number.POSITIVE_INFINITY],
  ]
  let value2 = seconds
  for (const [unit, size] of steps) {
    if (Math.abs(value2) < size) return formatter.format(Math.round(value2), unit)
    value2 = value2 / size
  }
  return formatter.format(Math.round(value2), 'year')
}

/** A 0-100 score, always an integer so a column of scores lines up. */
export function formatScore(value: number | null | undefined, locale: 'ar' | 'en'): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—'
  return formatNumber(Math.round(Number(value)), locale)
}

export function formatBytes(value: number | null | undefined, locale: 'ar' | 'en'): string {
  if (!value) return '—'
  const units = ['B', 'KB', 'MB', 'GB']
  let size = Number(value)
  let unit = 0
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024
    unit += 1
  }
  return `${formatNumber(size, locale, unit === 0 ? 0 : 1)} ${units[unit]}`
}


/** The numeric day the date fields and their filter chips both print, so the two can never differ. */
export function shortDate(value: string | null | undefined, locale: 'ar' | 'en'): string {
  if (!value) return ''
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`)
  if (Number.isNaN(date.getTime())) return String(value)
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date)
}
