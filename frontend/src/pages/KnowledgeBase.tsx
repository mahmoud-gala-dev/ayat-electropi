import { useEffect, useState } from 'react'
import { api } from '../api/client'
import { AgentCard, Badge, Button, Card, Chips, EmptyState, ErrorState, Input, PageHero, RightRail, SectionTitle, Select, Skeleton, Textarea, Toast } from '../components/ui'
import { useI18n, providerLabel, statusLabel, documentLabel } from '../i18n'
import { formatNumber } from '../components/format'

/** Category keys the importer writes, in the reader's language, for the row line. */
const CATEGORY_LABEL: Record<string, { ar: string; en: string }> = {
  company_profile: { ar: 'ملف تعريفي للشركة', en: 'Company profile' },
  products_services: { ar: 'المنتجات والخدمات', en: 'Products & services' },
  technical_capabilities: { ar: 'القدرات التقنية', en: 'Technical capabilities' },
  case_studies: { ar: 'حالات دراسية', en: 'Case studies' },
  previous_projects: { ar: 'مشاريع سابقة', en: 'Previous projects' },
  target_industries: { ar: 'القطاعات المستهدفة', en: 'Target industries' },
  competitive_advantages: { ar: 'الميزة التنافسية', en: 'Competitive advantages' },
  marketing_materials: { ar: 'مواد تسويقية', en: 'Marketing materials' },
  technical_documentation: { ar: 'توثيق تقني', en: 'Technical documentation' },
  service_offering: { ar: 'عرض خدمة', en: 'Service offering' },
  case_study: { ar: 'دراسة حالة', en: 'Case study' },
  pricing: { ar: 'التسعير', en: 'Pricing' },
  other: { ar: 'أخرى', en: 'Other' }
}

function categoryLabel(key: string, locale: 'ar' | 'en'): string {
  const entry = CATEGORY_LABEL[String(key || '').toLowerCase()]
  if (entry) return locale === 'ar' ? entry.ar : entry.en
  return String(key || '').replace(/_/g, ' ')
}

import { useContextTarget } from '../components/ContextMenu'
import { FileTypeIcon } from '../components/fileType'
import { copyText, referenceFor } from '../components/clipboard'
import { useIsAdmin } from '../components/useViewer'

type QueueRow = {
  id: string
  name: string
  size: number
  state: 'queued' | 'uploading' | 'extracting' | 'done' | 'skipped' | 'failed'
  reason?: string
}

export default function KnowledgeBase() {
  const { t, locale } = useI18n()
  const [documents, setDocuments] = useState<any[] | null>(null)
  const [categories, setCategories] = useState<any[]>([])
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<any[]>([])
  const [form, setForm] = useState({ title: '', category: 'company_profile', description: '', text: '' })
  const [busy, setBusy] = useState(false)
  const [url, setUrl] = useState('')
  const [filter, setFilter] = useState('all')
  const [queue, setQueue] = useState<QueueRow[]>([])
  const [dragging, setDragging] = useState(false)
  const [readOnly, setReadOnly] = useState(false)
  const [shown, setShown] = useState(24)
  const [reindex, setReindex] = useState<any>(null)
  const [reindexing, setReindexing] = useState(false)
  const [wipeOpen, setWipeOpen] = useState(false)
  const [wipeWord, setWipeWord] = useState('')
  const [wiping, setWiping] = useState(false)
  const isAdmin = useIsAdmin()

  const load = () => {
    setError('')
    api.kbDocuments().then((payload) => setDocuments(payload.documents)).catch((err) => setError(err.message))
  }

  useEffect(() => {
    load()
    // Arriving from "search the knowledge base" on a selection: run that search straight away.
    const seeded = new URLSearchParams(window.location.hash.split('?')[1] || '').get('q')
    if (seeded) {
      setQuery(seeded)
      api.kbSearch(seeded).then((payload) => setResults(payload.results)).catch(() => undefined)
    }
    api.kbTaxonomy().then((payload) => setCategories(payload.categories)).catch(() => undefined)
    // A viewer (the public demo login) reads the base but cannot add to it, so say so instead of
    // offering controls the server will refuse.
    api.me().then((me) => setReadOnly(me?.role === 'viewer')).catch(() => undefined)
    api.kbReindexStatus().then(setReindex).catch(() => undefined)
  }, [])

  /** Re-embed every document, one at a time, so search stops using stale vectors. */
  const reindexAll = async () => {
    setReindexing(true)
    try {
      for (const document of documents || []) {
        await api.kbReindex(document.id).catch(() => undefined)
      }
      setReindex(await api.kbReindexStatus())
      load()
    } finally {
      setReindexing(false)
    }
  }

  const addText = async () => {
    setBusy(true)
    try {
      await api.kbCreate(form)
      setForm({ title: '', category: form.category, description: '', text: '' })
      setToast('Document added and indexed')
      load()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const upload = async (file: File | null) => {
    if (!file) return
    const data = new FormData()
    data.append('file', file)
    data.append('title', file.name)
    data.append('category', form.category)
    setBusy(true)
    try {
      await api.kbUpload(data)
      setToast('File uploaded, parsed and indexed')
      load()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const importUrl = async () => {
    if (!url.trim()) return
    setBusy(true)
    try {
      await api.kbImportUrl({ url: url.trim(), category: form.category })
      setUrl('')
      setToast('Page imported')
      load()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  /** One row per file the person handed us, with the state that file is actually in. */
  const updateRow = (id: string, patch: Partial<QueueRow>) =>
    setQueue((rows) => rows.map((row) => (row.id === id ? { ...row, ...patch } : row)))

  const ingest = async (files: File[]) => {
    if (!files.length) return
    const rows: QueueRow[] = files.map((file) => ({
      id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 8)}`,
      name: file.name,
      size: file.size,
      state: 'queued'
    }))
    setQueue((current) => [...rows, ...current])
    setBusy(true)
    try {
      const archives = rows.filter((row) => row.name.toLowerCase().endsWith('.zip'))
      const documents = rows.filter((row) => !row.name.toLowerCase().endsWith('.zip'))

      if (documents.length) {
        documents.forEach((row) => updateRow(row.id, { state: 'uploading' }))
        const body = new FormData()
        documents.forEach((row, index) => {
          const file = files.find((candidate) => candidate.name === row.name && candidate.size === row.size)
          if (file) body.append('files', file, file.name)
          void index
        })
        body.append('category', form.category)
        try {
          const payload = await api.kbUploadBatch(body)
          const byName = new Map<string, any>((payload.results || []).map((result: any) => [result.filename, result]))
          documents.forEach((row) => {
            const result = byName.get(row.name)
            if (!result) return updateRow(row.id, { state: 'failed', reason: 'no answer for this file' })
            updateRow(row.id, result.status === 'imported'
              ? { state: 'done', reason: locale === 'ar' ? `${formatNumber(result.chunks ?? 0, locale)} مقطع` : `${result.chunks ?? 0} chunks · ${result.category ?? ''}` }
              : result.status === 'skipped'
                ? { state: 'skipped', reason: result.reason || 'skipped' }
                : { state: 'failed', reason: result.reason || 'could not be imported' })
          })
        } catch (err: any) {
          documents.forEach((row) => updateRow(row.id, { state: 'failed', reason: err?.message || 'upload failed' }))
        }
      }

      for (const row of archives) {
        const file = files.find((candidate) => candidate.name === row.name && candidate.size === row.size)
        if (!file) {
          updateRow(row.id, { state: 'failed', reason: 'file was not readable' })
          continue
        }
        updateRow(row.id, { state: 'extracting' })
        const body = new FormData()
        body.append('file', file, file.name)
        body.append('category', form.category)
        try {
          const payload = await api.kbUploadArchive(body)
          const summary = payload.summary || {}
          updateRow(row.id, {
            state: summary.imported
              ? 'done'
              : (summary.failed ?? 0) > 0 ? 'failed' : (summary.skipped ?? 0) > 0 ? 'skipped' : 'done',
            reason: locale === 'ar'
              ? `تم استيراد ${formatNumber(summary.imported ?? 0, locale)} · تم تخطي ${formatNumber(summary.skipped ?? 0, locale)} · فشل ${formatNumber(summary.failed ?? 0, locale)} · ${formatNumber(summary.chunks ?? 0, locale)} مقطع`
              : `${summary.imported ?? 0} imported · ${summary.skipped ?? 0} skipped · ${summary.failed ?? 0} failed · ${summary.chunks ?? 0} chunks`
          })
          setQueue((current) => [
            ...(payload.results || [])
              .filter((result: any) => result.status !== 'imported')
              .map((result: any, index: number) => ({
                id: `${row.id}-${index}`,
                name: result.path || result.filename,
                size: 0,
                state: (result.status === 'skipped' ? 'skipped' : 'failed') as QueueRow['state'],
                reason: result.reason || (result.status === 'skipped' ? 'skipped' : 'could not be imported')
              })),
            ...current
          ])
        } catch (err: any) {
          updateRow(row.id, { state: 'failed', reason: err?.message || 'the archive was refused' })
        }
      }
      load()
    } finally {
      setBusy(false)
    }
  }

  const onDrop = (event: React.DragEvent<HTMLLabelElement>) => {
    event.preventDefault()
    setDragging(false)
    ingest(Array.from(event.dataTransfer.files || []))
  }

  const search = async () => {
    if (!query.trim()) return
    try {
      const payload = await api.kbSearch(query.trim())
      setResults(payload.results)
    } catch (err: any) {
      setError(err.message)
    }
  }

  const visible = (documents || []).filter((document) => filter === 'all' || document.category === filter)

  const totalChunks = (documents || []).reduce((sum, document) => sum + (Number(document.chunk_count) || 0), 0)
  const readyCount = (documents || []).filter((document) => document.status === 'ready').length

  return (
    <div className="space-y-4">
      <PageHero
        ar={t('kb.title')}
        en="Knowledge base"
        hint={locale === 'ar'
          ? 'المصادر المعتمدة التي يستند إليها البحث والمطابقة، وكل إجابة تُقتبس منها مع مرجعها.'
          : 'Approved sources behind research and matching. Every answer cites these documents with its reference.'}
      >
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            className="flex-1"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && search()}
            placeholder={locale === 'ar' ? 'ابحث في القاعدة المعرفية…' : 'Search the knowledge base…'}
          />
          <Button onClick={search}>{t('common.search')}</Button>
          {isAdmin && (documents?.length ?? 0) > 0 ? (
            <Button variant="outline" onClick={() => { setWipeWord(''); setWipeOpen(true) }}>
              {locale === 'ar' ? 'حذف الكل' : 'Delete all'}
            </Button>
          ) : null}
        </div>
        <Chips
          value={filter}
          onChange={setFilter}
          items={[{ id: 'all', ar: 'كل المصادر', en: 'All sources' }, ...categories.map((category) => ({ id: category.key, ar: category.label.ar, en: category.label.en }))]}
        />
      </PageHero>

      {error ? <ErrorState message={error} onRetry={load} /> : null}

      {reindex?.needs_reindex ? (
        <Card className="border-warn/40 bg-warn/10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-warn">
                {locale === 'ar' ? 'المتجهات المخزنة أقدم من الموديل الحالي' : 'The stored vectors are older than the current model'}
              </p>
              <p className="mt-1 text-[11px] text-muted" dir="auto">
                {locale === 'ar'
                  ? `المخزَّن ${reindex.stored_dimension} بُعداً والموديل الحالي ينتج ${reindex.target_dimension}. أعد الفهرسة حتى يستخدم البحث والمطابقة الموديل الجديد.`
                  : `Stored at ${reindex.stored_dimension} dimensions, the current embedder produces ${reindex.target_dimension}. Re-index so search and matching use the new model.`}
              </p>
            </div>
            {readOnly ? null : (
              <Button onClick={reindexAll} disabled={reindexing}>
                {reindexing
                  ? (locale === 'ar' ? 'جارٍ إعادة الفهرسة…' : 'Re-indexing…')
                  : (locale === 'ar' ? 'إعادة فهرسة كل المصادر' : 'Re-index every source')}
              </Button>
            )}
          </div>
        </Card>
      ) : null}

      {results.length ? (
        <Card>
          <SectionTitle ar="نتائج البحث الدلالي" en="Semantic results" action={<Badge tone="cyan">{results.length}</Badge>} />
          <ul className="space-y-2 text-[11px]">
            {results.map((result) => (
              <li key={result.chunk_id} className="rounded-xl border border-line px-3 py-2">
                <p className="font-bold">{documentLabel(result.document_title, locale)} <span className="text-muted">· {result.score}</span></p>
                <p className="text-muted">{result.text.slice(0, 220)}…</p>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          {readOnly ? (
            <Card>
              <SectionTitle ar="رفع مصدر جديد" en="Upload a source" />
              <p className="text-[11px] text-muted" dir="auto">
                {locale === 'ar'
                  ? 'هذا حساب عرض للقراءة فقط. يمكنك البحث في القاعدة المعرفية وقراءة المصادر، ولا يمكن الإضافة أو التعديل أو الحذف.'
                  : 'This is the read-only demo account. You can search and read every source here, but adding, editing and deleting are turned off.'}
              </p>
            </Card>
          ) : (
          <Card>
            <SectionTitle ar="رفع مصدر جديد" en="Upload a source" />
            <div className="grid gap-2 sm:grid-cols-2">
              <Input placeholder={locale === 'ar' ? 'العنوان' : 'Title'} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
              <Select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
                {categories.map((category) => <option key={category.key} value={category.key}>{locale === 'ar' ? category.label.ar : category.label.en}</option>)}
              </Select>
            </div>
            <Textarea className="mt-2" rows={4} placeholder={locale === 'ar' ? 'الصق المحتوى المعتمد هنا…' : 'Paste approved content here…'} value={form.text} onChange={(event) => setForm({ ...form, text: event.target.value })} />
            <label
              onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={`mt-3 flex cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed px-4 py-6 text-center transition ${
                dragging ? 'border-violet bg-violet/10' : 'border-line bg-white/[0.02]'
              }`}
            >
              <span className="text-xs font-bold">{locale === 'ar' ? 'اسحب ملفات أو مجلداً مضغوطاً هنا، أو اختر ملفات' : 'Drop files or a zip archive here, or choose files'}</span>
              <span className="text-[10px] text-muted">
                {locale === 'ar'
                  ? 'عدة ملفات في وقت واحد · ZIP يُفك على الخادم مع مجلداته'
                  : 'Several files at once · a ZIP is extracted on the server with its folders'}
              </span>
              <input
                type="file"
                multiple
                className="hidden"
                accept=".pdf,.docx,.xlsx,.pptx,.txt,.md,.csv,.json,.html,.htm,.zip"
                onChange={(event) => ingest(Array.from(event.target.files || []))}
              />
            </label>
            {queue.length ? (
              <div className="mt-3 space-y-1">
                {queue.map((row) => (
                  <div key={row.id} className="flex items-center justify-between gap-2 rounded-lg border border-line px-2 py-1 text-[11px]">
                    <FileTypeIcon name={row.name} mime={(row as any).mime} size="sm" />
                    <span className="min-w-0 flex-1 truncate" dir="auto">{row.name}</span>
                    <span className={row.state === 'done' ? 'text-ok' : row.state === 'failed' ? 'text-bad' : row.state === 'skipped' ? 'text-warn' : 'text-muted'}>
                      {row.state === 'queued' ? (locale === 'ar' ? 'في الانتظار' : 'queued')
                        : row.state === 'uploading' ? (locale === 'ar' ? 'جارٍ الرفع' : 'uploading')
                        : row.state === 'extracting' ? (locale === 'ar' ? 'جارٍ فك الضغط' : 'extracting')
                        : row.state === 'done' ? (locale === 'ar' ? 'تم' : 'done')
                        : row.state === 'skipped' ? (locale === 'ar' ? 'تم التخطي' : 'skipped')
                        : (locale === 'ar' ? 'فشل' : 'failed')}
                    </span>
                    {row.reason ? <span className="max-w-[45%] truncate text-muted" dir="auto">{row.reason}</span> : null}
                  </div>
                ))}
              </div>
            ) : null}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Button onClick={addText} disabled={busy || form.title.length < 2 || form.text.length < 20}>{t('kb.addText')}</Button>
              <Input className="w-56" placeholder="https://…" value={url} onChange={(event) => setUrl(event.target.value)} />
              <Button variant="outline" onClick={importUrl} disabled={busy || !url}>{t('kb.importUrl')}</Button>
            </div>
          </Card>
          )}

          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold">{locale === 'ar' ? 'المصادر المحفوظة' : 'Saved sources'}</h2>
                <p className="text-[10px] uppercase tracking-[0.12em] text-muted">{locale === 'ar' ? 'المصادر المحفوظة' : 'Saved sources'}</p>
              </div>
              <Badge tone="cyan">{visible.length}</Badge>
            </div>
            {!documents ? <Skeleton className="h-40" /> : null}
            {documents && documents.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line px-4 py-10 text-center text-[11px] text-muted">
                {locale === 'ar' ? 'لا توجد مصادر بعد — ارفع ملفاً أو الصق نصاً لبناء القاعدة المعرفية.' : 'No sources yet — upload a file or paste text to build the knowledge base.'}
              </div>
            ) : null}
            {documents && documents.length > 0 && visible.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line px-4 py-10 text-center text-[11px] text-muted">
                {locale === 'ar' ? 'لا يوجد مصدر في هذا التصنيف.' : 'No source in this category.'}
              </div>
            ) : null}
            <div className="grid gap-3 xl:grid-cols-2">
              {visible.slice(0, shown).map((document) => <DocumentRow key={document.id} document={document} onChange={load} readOnly={readOnly} />)}
            </div>
            {visible.length > shown ? (
              <div className="mt-3 flex items-center justify-center gap-3">
                <span className="text-[10px] text-muted">
                  {locale === 'ar'
                    ? `${shown} من ${visible.length} مصدر`
                    : `${shown} of ${visible.length} sources`}
                </span>
                <Button size="sm" variant="outline" onClick={() => setShown((count) => count + 24)}>
                  {locale === 'ar' ? 'إظهار المزيد' : 'Show more'}
                </Button>
              </div>
            ) : null}
          </div>
        </div>

        <RightRail ar="حالة القاعدة" en="Base status">
          <Card>
            <SectionTitle ar="حالة القاعدة" en="Base status" />
            <dl className="space-y-2 text-[11px]">
              <div className="flex items-center justify-between"><dt className="text-muted">{locale === 'ar' ? 'المصادر' : 'Sources'}</dt><dd className="font-bold">{documents ? documents.length : '—'}</dd></div>
              <div className="flex items-center justify-between"><dt className="text-muted">{locale === 'ar' ? 'مفهرسة وجاهزة' : 'Ready'}</dt><dd className="font-bold">{documents ? readyCount : '—'}</dd></div>
              <div className="flex items-center justify-between"><dt className="text-muted">{locale === 'ar' ? 'إجمالي المقاطع' : 'Chunks'}</dt><dd className="font-bold">{documents ? totalChunks : '—'}</dd></div>
              <div className="flex items-center justify-between"><dt className="text-muted">{locale === 'ar' ? 'التصنيفات' : 'Categories'}</dt><dd className="font-bold">{categories.length || '—'}</dd></div>
            </dl>
          </Card>
          <AgentCard
            ar="آية · قاعدة المعرفة"
            en="Aya · Knowledge"
            statusAr={documents ? `${documents.length} مصدر جاهز للاقتباس` : 'جارٍ التحميل'}
            statusEn={documents ? `${documents.length} sources ready to cite` : 'Loading'}
          />
        </RightRail>
      </div>

      {wipeOpen ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl border border-line bg-panel p-4">
            <h2 className="text-sm font-bold text-ink">
              {locale === 'ar' ? 'حذف كل مستندات القاعدة المعرفية' : 'Delete every knowledge base document'}
            </h2>
            <p className="mt-2 text-[11px] text-muted">
              {locale === 'ar'
                ? `سيُحذف ${documents?.length ?? 0} مستندًا مع نصّها المحفوظ ومتجهاتها ومقاطعها. لن يعود شيء منها، وستحتاج إلى رفعها من جديد.`
                : `${documents?.length ?? 0} documents will go, with their stored text, vectors and chunks. Nothing comes back, and you will upload them again.`}
            </p>
            <p className="mt-2 text-[11px] text-muted">
              {locale === 'ar'
                ? 'لا يمس هذا سجل الأبحاث ولا الشركات ولا التقارير ولا جهات الاتصال ولا الإعدادات.'
                : 'Research runs, companies, reports, contacts and settings are not touched.'}
            </p>
            <label className="mt-3 block text-[11px] font-semibold">
              {locale === 'ar' ? 'اكتب DELETE للتأكيد' : 'Type DELETE to confirm'}
              <input
                value={wipeWord}
                onChange={(event) => setWipeWord(event.target.value)}
                className="mt-1 min-h-11 w-full rounded-xl border border-line bg-white/[0.03] px-3 text-sm text-ink"
                dir="ltr"
                autoFocus
              />
            </label>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => setWipeOpen(false)} disabled={wiping}>
                {locale === 'ar' ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button
                disabled={wiping || wipeWord.trim().toUpperCase() !== 'DELETE'}
                onClick={async () => {
                  setWiping(true)
                  try {
                    const result = await api.kbDeleteAll('DELETE')
                    setWipeOpen(false)
                    setToast(locale === 'ar'
                      ? `حُذف ${result.removed?.documents ?? 0} مستندًا. القاعدة فارغة الآن.`
                      : `Deleted ${result.removed?.documents ?? 0} documents. The base is empty now.`)
                    load()
                  } catch (err: any) {
                    setToast(err.message)
                  } finally {
                    setWiping(false)
                  }
                }}
              >
                {wiping ? (locale === 'ar' ? 'جارٍ الحذف…' : 'Deleting…') : (locale === 'ar' ? 'حذف نهائي' : 'Delete for good')}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
      {toast ? <Toast message={toast} onClose={() => setToast('')} /> : null}
    </div>
  )
}

function DocumentRow({ document, onChange, readOnly }: { document: any; onChange: () => void; readOnly?: boolean }) {
  const { t, locale } = useI18n()
  const [open, setOpen] = useState(false)
  const [chunks, setChunks] = useState<any[]>([])
  const target = useContextTarget([
    { id: 'open', ar: 'عرض المقاطع', en: 'View chunks', action: () => { setOpen(true); api.kbChunks(document.id).then((payload) => setChunks(payload.chunks)) } },
    { id: 'copy', ar: 'نسخ المرجع', en: 'Copy reference', action: () => copyText(referenceFor([documentLabel(document.title, locale), document.category, `v${document.current_version}`, `${document.chunk_count} chunks`, document.id])) },
    // A read-only visitor sees only what it can actually do.
    ...(readOnly ? [] : [
      { id: 'reindex', ar: 'إعادة الفهرسة', en: 'Re-index', action: () => api.kbReindex(document.id).then(onChange) },
      { id: 'delete', ar: 'حذف', en: 'Delete', danger: true, action: () => api.kbDelete(document.id).then(onChange) }
    ])
  ])
  return (
    <Card {...target} data-row="document">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-3">
          <FileTypeIcon name={document.filename || document.title} mime={document.mime_type} />
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold" title={documentLabel(document.title, locale)}>{documentLabel(document.title, locale)}</h2>
            <p className="text-[11px] text-muted">
              {[
                categoryLabel(document.category, locale),
                locale === 'ar' ? `إصدار ${formatNumber(document.current_version, locale)}` : `v${document.current_version}` ,
                locale === 'ar' ? `${formatNumber(document.chunk_count, locale)} مقطع` : `${document.chunk_count} chunks`,
                locale === 'ar' ? providerLabel(String(document.embedding_model || '').split(':')[0], locale) : document.embedding_model
              ]
                .filter((part) => Boolean(part))
                .join(' · ')}
            </p>
            {document.text_state === 'missing_text' ? (
              <p className="mt-1 text-[11px] font-bold text-bad">
                {locale === 'ar'
                  ? 'نص هذا المستند غير محفوظ — أعد رفع الملف نفسه ليُفهرس من جديد'
                  : 'This document has no stored text - upload the same file again to index it'}
              </p>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={document.text_state === 'missing_text' ? 'bad' : document.status === 'ready' ? 'ok' : 'warn'}>
            {document.text_state === 'missing_text' ? (locale === 'ar' ? 'بدون نص' : 'no text') : statusLabel(document.status, locale)}
          </Badge>
          <Button size="sm" variant="outline" onClick={() => { setOpen(!open); if (!open) api.kbChunks(document.id).then((payload) => setChunks(payload.chunks)) }}>{t('kb.chunks')}</Button>
          {readOnly ? null : (
            <>
              <Button size="sm" variant="outline" onClick={() => api.kbReindex(document.id).then(onChange)}>{t('kb.reindex')}</Button>
              <Button size="sm" variant="danger" onClick={() => api.kbDelete(document.id).then(onChange)}>{t('common.delete')}</Button>
            </>
          )}
        </div>
      </div>
      {open ? (
        <ul className="mt-2 space-y-1 text-[11px] text-muted">
          {chunks.map((chunk) => <li key={chunk.id} className="rounded-lg border border-line px-2 py-1">#{chunk.ordinal} · {chunk.text.slice(0, 180)}…</li>)}
        </ul>
      ) : null}
    </Card>
  )
}
