import { useEffect, useState } from 'react'
import { api } from '../api/client'
import { Badge, Button, Card, EmptyState, ErrorState, Input, SectionTitle, Select, Skeleton, Textarea, Toast } from '../components/ui'
import { useI18n } from '../i18n'
import { useContextTarget } from '../components/ContextMenu'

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

  const load = () => {
    setError('')
    api.kbDocuments().then((payload) => setDocuments(payload.documents)).catch((err) => setError(err.message))
  }

  useEffect(() => {
    load()
    api.kbTaxonomy().then((payload) => setCategories(payload.categories)).catch(() => undefined)
  }, [])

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

  const search = async () => {
    if (!query.trim()) return
    try {
      const payload = await api.kbSearch(query.trim())
      setResults(payload.results)
    } catch (err: any) {
      setError(err.message)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-extrabold">{t('kb.title')}</h1>
        <p className="text-xs text-muted">ElectroPi knowledge used by the matching engine · القاعدة المعرفية</p>
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : null}

      <Card>
        <SectionTitle ar="إضافة محتوى" en="Add knowledge" />
        <div className="grid gap-2 sm:grid-cols-2">
          <Input placeholder="Title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
          <Select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
            {categories.map((category) => <option key={category.key} value={category.key}>{locale === 'ar' ? category.label.ar : category.label.en}</option>)}
          </Select>
        </div>
        <Textarea className="mt-2" rows={4} placeholder="Paste approved content here…" value={form.text} onChange={(event) => setForm({ ...form, text: event.target.value })} />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button onClick={addText} disabled={busy || form.title.length < 2 || form.text.length < 20}>{t('kb.addText')}</Button>
          <label className="cursor-pointer rounded-xl border border-line px-3 py-2 text-xs font-semibold">
            {t('kb.upload')}
            <input type="file" className="hidden" accept=".pdf,.docx,.xlsx,.pptx,.txt,.md,.csv,.html" onChange={(event) => upload(event.target.files?.[0] || null)} />
          </label>
          <Input className="w-56" placeholder="https://…" value={url} onChange={(event) => setUrl(event.target.value)} />
          <Button variant="outline" onClick={importUrl} disabled={busy || !url}>{t('kb.importUrl')}</Button>
        </div>
      </Card>

      <Card>
        <SectionTitle ar="بحث دلالي" en="Semantic search" />
        <div className="flex gap-2">
          <Input value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && search()} placeholder="maintenance planning CMMS…" />
          <Button variant="outline" onClick={search}>{t('common.search')}</Button>
        </div>
        {results.length ? (
          <ul className="mt-2 space-y-2 text-[11px]">
            {results.map((result) => (
              <li key={result.chunk_id} className="rounded-xl border border-line px-3 py-2">
                <p className="font-bold">{result.document_title} <span className="text-muted">· {result.score}</span></p>
                <p className="text-muted">{result.text.slice(0, 220)}…</p>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>

      {!documents ? <Skeleton className="h-40" /> : null}
      {documents && documents.length === 0 ? <EmptyState title={t('common.empty')} body="Upload a PDF, DOCX, XLSX or PPTX, or paste text to build the knowledge base." /> : null}

      {documents?.map((document) => <DocumentRow key={document.id} document={document} onChange={load} />)}
      {toast ? <Toast message={toast} onClose={() => setToast('')} /> : null}
    </div>
  )
}

function DocumentRow({ document, onChange }: { document: any; onChange: () => void }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [chunks, setChunks] = useState<any[]>([])
  const target = useContextTarget([
    { id: 'open', ar: 'عرض المقاطع', en: 'View chunks', action: () => { setOpen(true); api.kbChunks(document.id).then((payload) => setChunks(payload.chunks)) } },
    { id: 'reindex', ar: 'إعادة الفهرسة', en: 'Re-index', action: () => api.kbReindex(document.id).then(onChange) },
    { id: 'delete', ar: 'حذف', en: 'Delete', danger: true, action: () => api.kbDelete(document.id).then(onChange) }
  ])
  return (
    <Card {...target}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold">{document.title}</h2>
          <p className="text-[11px] text-muted">{document.category} · v{document.current_version} · {document.chunk_count} chunks · {document.embedding_model}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={document.status === 'ready' ? 'ok' : 'warn'}>{document.status}</Badge>
          <Button size="sm" variant="outline" onClick={() => { setOpen(!open); if (!open) api.kbChunks(document.id).then((payload) => setChunks(payload.chunks)) }}>{t('kb.chunks')}</Button>
          <Button size="sm" variant="outline" onClick={() => api.kbReindex(document.id).then(onChange)}>{t('kb.reindex')}</Button>
          <Button size="sm" variant="danger" onClick={() => api.kbDelete(document.id).then(onChange)}>{t('common.delete')}</Button>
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
