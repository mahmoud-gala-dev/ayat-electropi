import { useEffect, useState } from 'react'
import { api } from '../api/client'
import { Badge, Card, ErrorState, Input, Skeleton, PageHead } from '../components/ui'
import { useI18n, statusLabel } from '../i18n'
import { useContextTarget } from '../components/ContextMenu'
import { copyText, referenceFor } from '../components/clipboard'
import { formatDateTime } from '../components/format'

/**
 * Audit actions are stored as machine keys. Every key the app writes gets its own Arabic name here,
 * and anything new is composed from the words rather than printed in snake_case.
 */
const AUDIT_ACTIONS: Record<string, { ar: string; en: string }> = {
  'auth.login': { ar: 'تسجيل دخول', en: 'Signed in' },
  'auth.login_failed': { ar: 'محاولة دخول فاشلة', en: 'Sign-in failed' },
  'kb.document_uploaded': { ar: 'رفع مستند للقاعدة المعرفية', en: 'Document uploaded' },
  'kb.version_added': { ar: 'إضافة نسخة جديدة لمستند', en: 'Document version added' },
  'kb.reindexed_all': { ar: 'إعادة فهرسة كل المستندات', en: 'All documents re-indexed' },
  'kb.deleted_all': { ar: 'حذف كل مستندات القاعدة', en: 'All documents deleted' },
  'kb.document_deleted': { ar: 'حذف مستند', en: 'Document deleted' },
  'kb.import_unreadable': { ar: 'استيراد ملف بلا نص مقروء', en: 'Unreadable file imported' },
  'research.created': { ar: 'تشغيل بحث جديد', en: 'Research created' },
  'research.test_runs_cleared': { ar: 'حذف تشغيلات الاختبار', en: 'Test runs cleared' },
  'export.created': { ar: 'تصدير تقرير', en: 'Report exported' },
  'email_draft.approved': { ar: 'اعتماد مسودة بريد', en: 'Email draft approved' },
  'integration.tested': { ar: 'اختبار تكامل', en: 'Integration tested' },
  'integrations.search_tested': { ar: 'اختبار سلسلة البحث', en: 'Search chain tested' },
  'integrations.grounding_experiment': { ar: 'تجربة البحث المُسنَد على الموديلات', en: 'Grounding experiment' },
  'settings.updated': { ar: 'تعديل الإعدادات', en: 'Settings changed' },
  'settings.key_set': { ar: 'حفظ مفتاح واجهة', en: 'API key saved' }
}

const AUDIT_WORDS_AR: Record<string, string> = {
  kb: 'القاعدة المعرفية', research: 'البحث', auth: 'الدخول', export: 'التصدير', settings: 'الإعدادات',
  integration: 'التكامل', integrations: 'التكاملات', email_draft: 'مسودة البريد', admin: 'الإدارة',
  contacts: 'جهات الاتصال', strategy: 'الاستراتيجية', report: 'التقارير', document: 'مستند',
  document_uploaded: 'رفع مستند', version_added: 'إضافة نسخة', reindexed: 'إعادة فهرسة',
  reindexed_all: 'إعادة فهرسة الكل', deleted: 'حذف', deleted_all: 'حذف الكل', created: 'إنشاء',
  updated: 'تعديل', key_set: 'حفظ مفتاح', tested: 'اختبار', login: 'تسجيل دخول',
  login_failed: 'دخول فاشل', approved: 'اعتماد', rejected: 'رفض', cleared: 'تنظيف',
  import_unreadable: 'استيراد بلا نص', search_tested: 'اختبار البحث'
}

const ENTITY_NAMES: Record<string, { ar: string; en: string }> = {
  research_run: { ar: 'بحث شركة', en: 'research run' },
  kb_document: { ar: 'مستند معرفي', en: 'knowledge document' },
  email_draft: { ar: 'مسودة بريد', en: 'email draft' },
  settings: { ar: 'إعدادات', en: 'settings' },
  integration: { ar: 'تكامل', en: 'integration' },
  report: { ar: 'تقرير', en: 'report' },
  user: { ar: 'مستخدم', en: 'user' },
  company: { ar: 'شركة', en: 'company' },
  contact: { ar: 'جهة اتصال', en: 'contact' },
  match: { ar: 'مطابقة', en: 'match' },
  strategy: { ar: 'استراتيجية', en: 'strategy' },
  decision_maker: { ar: 'صاحب قرار', en: 'decision maker' }
}

/** The record a log line belongs to, named in the reader's language instead of its database key. */
function entityLabel(value: string | null | undefined, locale: string): string {
  const key = String(value || '').trim()
  if (!key) return ''
  const entry = ENTITY_NAMES[key]
  if (entry) return locale === 'ar' ? entry.ar : entry.en
  return locale === 'ar' ? 'سجل' : key.replace(/_/g, ' ')
}

/** Never print a snake_case key to an Arabic reader: compose a name from the words instead. */
function auditLabel(action: string, locale: string): string {
  const key = String(action || '')
  const entry = AUDIT_ACTIONS[key] || AUDIT_ACTIONS[key.replace(/_/g, '.')]
  if (entry) return locale === 'ar' ? entry.ar : entry.en
  if (locale !== 'ar') return key.replace(/[._]/g, ' ')
  const parts = key.split(/[.]/).flatMap((part) => part.split('_').length > 2 ? [part] : part.split('_'))
  const words = parts.map((part) => AUDIT_WORDS_AR[part] || AUDIT_WORDS_AR[key.split('.').pop() || ''] || '').filter(Boolean)
  return words.length ? words.join(' · ') : 'إجراء مسجَّل'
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
            {error ? null : <Badge tone="violet">{shown.length} {locale === 'ar' ? 'حدث' : 'events'}</Badge>}
            {error ? null : <Badge tone={failures ? 'warn' : 'ok'}>{failures} {locale === 'ar' ? 'غير ناجح' : 'not ok'}</Badge>}
            {error ? null : <Badge tone="cyan">{people} {locale === 'ar' ? 'مستخدم' : 'users'}</Badge>}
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
      <p className="mt-1 break-words text-[10px] text-muted">{entityLabel(log.entity_type, locale)} {log.entity_id?.slice(0, 8)}</p>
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
      <td className="p-3 text-muted">{entityLabel(log.entity_type, locale)} {log.entity_id?.slice(0, 8)}</td>
      <td className="p-3"><Badge tone={log.status === 'ok' ? 'ok' : 'warn'}>{statusLabel(log.status, locale)}</Badge></td>
    </tr>
  )
}
