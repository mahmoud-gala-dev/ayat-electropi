import { useEffect, useState } from 'react'
import { api } from '../api/client'
import { Badge, Card, ErrorState, Input, Skeleton, PageHead } from '../components/ui'
import { useI18n, statusLabel } from '../i18n'
import { useContextTarget } from '../components/ContextMenu'
import { copyText, referenceFor } from '../components/clipboard'
import { formatDateTime } from '../components/format'

/** Audit actions are stored as machine keys; the screen names them in the reader's language. */
const AUDIT_ACTIONS: Record<string, { ar: string; en: string }> = {
  'research.created': { ar: 'تشغيل بحث جديد', en: 'Research created' },
  'research.completed': { ar: 'اكتمال بحث', en: 'Research completed' },
  'research.test_runs_cleared': { ar: 'حذف تشغيلات الاختبار', en: 'Test runs cleared' },
  'auth.login': { ar: 'تسجيل دخول', en: 'Signed in' },
  'auth.login_failed': { ar: 'محاولة دخول فاشلة', en: 'Sign-in failed' },
  'integrations.settings': { ar: 'تعديل الإعدادات', en: 'Settings changed' },
  'integrations.search_tested': { ar: 'اختبار سلسلة البحث', en: 'Search chain tested' },
  'integrations.grounding_experiment': { ar: 'تجربة البحث المُسنَد', en: 'Grounding experiment' },
  'report.exported': { ar: 'تصدير تقرير', en: 'Report exported' },
  'kb.imported': { ar: 'استيراد مصدر', en: 'Source imported' },
  'kb.deleted': { ar: 'حذف مصدر', en: 'Source deleted' },
  'kb.reindexed': { ar: 'إعادة فهرسة', en: 'Re-indexed' }
}

function auditLabel(action: string, locale: string): string {
  const entry = AUDIT_ACTIONS[action]
  if (entry) return locale === 'ar' ? entry.ar : entry.en
  if (locale !== 'ar') return action
  const [area, verb] = String(action || '').split('.')
  const areas: Record<string, string> = {
    research: 'البحث', auth: 'الدخول', integrations: 'التكاملات', kb: 'القاعدة المعرفية',
    report: 'التقارير', settings: 'الإعدادات', admin: 'الإدارة', contacts: 'جهات الاتصال',
    strategy: 'الاستراتيجية'
  }
  return `${areas[area] || area}${verb ? `: ${verb}` : ''}`
}

export default function Audit() {
  const { t, locale } = useI18n()
  const [logs, setLogs] = useState<any[] | null>(null)
  const [action, setAction] = useState('')
  const [error, setError] = useState('')

  const load = () => {
    setError('')
    api.audit({ action }).then((payload) => setLogs(payload.logs)).catch((err) => setError(err.message))
  }
  useEffect(load, [action])

  const shown = logs || []
  const failures = shown.filter((log) => (log.status || 'ok') !== 'ok').length
  const people = new Set(shown.map((log) => log.user_email).filter(Boolean)).size

  return (
    <div className="space-y-4">
      {/* The header carries the filter and the counts, so the page does not open with an empty band. */}
      <Card className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <PageHead ar={t('audit.title')} en="Activity and audit log" />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge tone="violet">{shown.length} {locale === 'ar' ? 'حدث' : 'events'}</Badge>
            <Badge tone={failures ? 'warn' : 'ok'}>{failures} {locale === 'ar' ? 'غير ناجح' : 'not ok'}</Badge>
            <Badge tone="cyan">{people} {locale === 'ar' ? 'مستخدم' : 'users'}</Badge>
          </div>
        </div>
        <label className="flex w-full max-w-xs flex-col gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
          {locale === 'ar' ? 'تصفية حسب الإجراء' : 'Filter by action'}
          <Input
            value={action}
            onChange={(event) => setAction(event.target.value)}
            placeholder={locale === 'ar' ? 'مثال: export أو kb.' : 'e.g. export or kb.'}
            aria-label={locale === 'ar' ? 'تصفية حسب الإجراء' : 'Filter by action'}
          />
        </label>
      </Card>

      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!logs ? <Skeleton className="h-40" /> : null}
      {logs?.length ? (
        <div className="grid gap-2 lg:hidden">
          {logs.map((log) => (
            <AuditCard key={log.id} log={log} />
          ))}
        </div>
      ) : null}

      {logs?.length ? (
        <Card className="hidden overflow-x-auto p-0 lg:block">
          <table className="w-full min-w-[640px] text-xs">
            <thead className="sticky top-0 z-10 bg-panelSolid text-[10px] uppercase tracking-wide text-muted">
              <tr><th className="p-3 text-start">{t('col.when')}</th><th className="p-3 text-start">{t('col.action')}</th><th className="p-3 text-start">{t('col.user')}</th><th className="p-3 text-start">{t('col.entity')}</th><th className="p-3 text-start">{t('col.status')}</th></tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <AuditRow key={log.id} log={log} />
              ))}
            </tbody>
          </table>
        </Card>
      ) : null}
    </div>
  )
}

/** One audit entry on a phone, with the same copy commands a right click gives on desktop. */
function AuditCard({ log }: { log: any }) {
  const { locale } = useI18n()
  const target = useContextTarget([
    { id: 'copy-row', ar: 'نسخ السطر', en: 'Copy row', action: () => copyText(referenceFor([log.ts, log.action, log.user_email, log.entity_type, log.entity_id])) },
    { id: 'copy-action', ar: 'نسخ الإجراء', en: 'Copy action', action: () => copyText(log.action) }
  ])
  return (
    <div {...target} data-row="audit" className="glass rounded-2xl p-3">
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 break-words text-[12px] font-semibold">{auditLabel(log.action, locale)}</p>
        <Badge tone={log.status === 'ok' ? 'ok' : 'warn'}>{statusLabel(log.status, locale)}</Badge>
      </div>
      <p className="mt-1 text-[10px] text-muted">{log.ts?.slice(0, 19).replace('T', ' ')} · {log.user_email || '—'}</p>
      <p className="mt-1 break-words text-[10px] text-muted">{log.entity_type} {log.entity_id?.slice(0, 8)}</p>
    </div>
  )
}

/** One audit entry in the desktop table: a formatted time, and the row menu on right click. */
function AuditRow({ log }: { log: any }) {
  const { locale } = useI18n()
  const target = useContextTarget([
    { id: 'copy-row', ar: 'نسخ السطر', en: 'Copy row', action: () => copyText(referenceFor([log.ts, log.action, log.user_email, log.entity_type, log.entity_id])) },
    { id: 'copy-action', ar: 'نسخ الإجراء', en: 'Copy action', action: () => copyText(log.action) }
  ])
  return (
    <tr {...target} data-row="audit" className="border-t border-line hover:bg-white/[0.03]">
      <td className="whitespace-nowrap p-3 text-muted tabular-nums">{formatDateTime(log.ts, locale)}</td>
      <td className="p-3 font-semibold">{auditLabel(log.action, locale)}</td>
      <td className="p-3 text-muted">{log.user_email || '—'}</td>
      <td className="p-3 text-muted">{log.entity_type} {log.entity_id?.slice(0, 8)}</td>
      <td className="p-3"><Badge tone={log.status === 'ok' ? 'ok' : 'warn'}>{statusLabel(log.status, locale)}</Badge></td>
    </tr>
  )
}
