/**
 * A document's real type, and a small icon that says it at a glance.
 *
 * The type comes from the MIME type the browser or the server reported first, and only falls back
 * to the extension when there is no MIME type. Anything unrecognised gets the neutral document
 * icon rather than a guess.
 */
import { clsx } from 'clsx'

export type FileKind =
  | 'pdf'
  | 'word'
  | 'excel'
  | 'powerpoint'
  | 'markdown'
  | 'text'
  | 'csv'
  | 'json'
  | 'html'
  | 'image'
  | 'archive'
  | 'unknown'

const MIME: Record<string, FileKind> = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'word',
  'application/msword': 'word',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'excel',
  'application/vnd.ms-excel': 'excel',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'powerpoint',
  'application/vnd.ms-powerpoint': 'powerpoint',
  'text/markdown': 'markdown',
  'text/x-markdown': 'markdown',
  'text/plain': 'text',
  'text/csv': 'csv',
  'application/csv': 'csv',
  'application/json': 'json',
  'text/html': 'html',
  'application/xhtml+xml': 'html',
  'application/zip': 'archive',
  'application/x-zip-compressed': 'archive',
  'image/png': 'image',
  'image/jpeg': 'image',
  'image/webp': 'image',
  'image/gif': 'image',
  'image/svg+xml': 'image',
}

const EXTENSION: Record<string, FileKind> = {
  pdf: 'pdf',
  doc: 'word',
  docx: 'word',
  xls: 'excel',
  xlsx: 'excel',
  ppt: 'powerpoint',
  pptx: 'powerpoint',
  md: 'markdown',
  markdown: 'markdown',
  txt: 'text',
  log: 'text',
  csv: 'csv',
  json: 'json',
  html: 'html',
  htm: 'html',
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  webp: 'image',
  gif: 'image',
  svg: 'image',
  zip: 'archive',
}

export function fileKind(name: string, mime?: string | null): FileKind {
  const clean = (mime || '').split(';')[0].trim().toLowerCase()
  if (clean && MIME[clean]) return MIME[clean]
  const extension = (name || '').includes('.') ? (name || '').split('.').pop()!.toLowerCase() : ''
  return EXTENSION[extension] || 'unknown'
}

const LABEL: Record<FileKind, { ar: string; en: string }> = {
  pdf: { ar: 'PDF', en: 'PDF' },
  word: { ar: 'Word', en: 'Word' },
  excel: { ar: 'Excel', en: 'Excel' },
  powerpoint: { ar: 'PowerPoint', en: 'PowerPoint' },
  markdown: { ar: 'Markdown', en: 'Markdown' },
  text: { ar: 'نص', en: 'Text' },
  csv: { ar: 'CSV', en: 'CSV' },
  json: { ar: 'JSON', en: 'JSON' },
  html: { ar: 'صفحة ويب', en: 'Web page' },
  image: { ar: 'صورة', en: 'Image' },
  archive: { ar: 'أرشيف', en: 'Archive' },
  unknown: { ar: 'ملف', en: 'File' },
}

/** Tinted chip colours per type. Each pair is readable in both themes. */
const TONE: Record<FileKind, string> = {
  pdf: 'bg-[#ef4444]/15 text-[#f87171] ring-[#ef4444]/30',
  word: 'bg-[#3b82f6]/15 text-[#60a5fa] ring-[#3b82f6]/30',
  excel: 'bg-[#22c55e]/15 text-[#4ade80] ring-[#22c55e]/30',
  powerpoint: 'bg-[#f97316]/15 text-[#fb923c] ring-[#f97316]/30',
  markdown: 'bg-violet/15 text-violet ring-violet/30',
  text: 'bg-white/10 text-ink/80 ring-white/15',
  csv: 'bg-[#14b8a6]/15 text-[#2dd4bf] ring-[#14b8a6]/30',
  json: 'bg-[#eab308]/15 text-[#facc15] ring-[#eab308]/30',
  html: 'bg-cyan/15 text-cyan ring-cyan/30',
  image: 'bg-[#ec4899]/15 text-[#f472b6] ring-[#ec4899]/30',
  archive: 'bg-[#a855f7]/15 text-[#c084fc] ring-[#a855f7]/30',
  unknown: 'bg-white/5 text-muted ring-white/10',
}

const GLYPH: Record<FileKind, string> = {
  pdf: 'M6 2h8l4 4v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm8 1.5V7h3.5M8 13h5M8 17h3',
  word: 'M6 2h8l4 4v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm8 1.5V7h3.5M8 12l1.4 6 1.6-4 1.6 4L14 12',
  excel: 'M6 2h8l4 4v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm8 1.5V7h3.5M8.5 12l4 6m0-6-4 6',
  powerpoint: 'M6 2h8l4 4v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm8 1.5V7h3.5M9 18v-6h2.2a2 2 0 0 1 0 4H9',
  markdown: 'M6 2h8l4 4v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm8 1.5V7h3.5M7.5 17v-5l1.8 2.4L11 12v5m3-5v5m0 0 1.6-1.8M14 17l1.6 1.8',
  text: 'M6 2h8l4 4v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm8 1.5V7h3.5M8 12h7M8 16h5',
  csv: 'M6 2h8l4 4v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm8 1.5V7h3.5M8 12h7M8 16h7M11 12v4',
  json: 'M6 2h8l4 4v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm8 1.5V7h3.5M9.5 11c-1 0-1 .6-1 1.5S8 14 7 14m7-3c1 0 1 .6 1 1.5S15 14 16 14',
  html: 'M4 4h16l-1.6 14.4L12 21l-6.4-2.6L4 4Zm4.2 4h7.6M8.6 11h6.4m-5.4 3.4 2.4.9 2.4-.9',
  image: 'M4 5h16v14H4V5Zm3 4a1.6 1.6 0 1 0 0-3.2A1.6 1.6 0 0 0 7 9Zm13 10-5.2-6-3 3.4-2-2.2L4 19',
  archive: 'M4 6h16v4H4V6Zm2 4h12v10H6V10Zm4 3h4',
  unknown: 'M6 2h8l4 4v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm8 1.5V7h3.5',
}

export function FileTypeIcon({
  name,
  mime,
  size = 'md',
  className,
}: {
  name: string
  mime?: string | null
  size?: 'sm' | 'md'
  className?: string
}) {
  const kind = fileKind(name, mime)
  const box = size === 'sm' ? 'h-6 w-6 rounded-md' : 'h-9 w-9 rounded-lg'
  const glyph = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4.5 w-4.5'
  return (
    <span
      className={clsx('flex shrink-0 items-center justify-center ring-1', box, TONE[kind], className)}
      title={LABEL[kind].en}
      aria-label={LABEL[kind].en}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={glyph}>
        <path d={GLYPH[kind]} />
      </svg>
    </span>
  )
}

export function fileTypeLabel(name: string, mime: string | null | undefined, locale: 'ar' | 'en'): string {
  return LABEL[fileKind(name, mime)][locale]
}
