import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { ArrowRight, Building2, Search, Sparkles } from 'lucide-react'
import { api } from '../api/client'
import { Badge, Button, Card, EmptyState, ErrorState, Input, ProgressBar, SectionTitle, Skeleton, Stat, statusTone } from '../components/ui'
import { useI18n } from '../i18n'
import { useContextMenu, useContextTarget } from '../components/ContextMenu'

const WORKFLOW = [
  { ar: 'البحث وجمع المعلومات', en: 'Research & Data Collection' },
  { ar: 'القاعدة المعرفية', en: 'Knowledge Base' },
  { ar: 'المقارنة والتحليل', en: 'AI Matching' },
  { ar: 'جهات الاتصال', en: 'Contacts' },
  { ar: 'التقرير والتصدير', en: 'Report & Export' }
]
const COLORS = ['#7c5cff', '#22d3ee', '#f472b6', '#34d399', '#fbbf24', '#818cf8', '#fb7185', '#38bdf8']

function RecentRow({ row, navigate }: { row: any; navigate: (path: string) => void }) {
  const target = useContextTarget([
    { id: 'open', ar: 'فتح البحث', en: 'Open research', action: () => navigate(`/research/${row.run_id}`) },
    { id: 'company', ar: 'ملف الشركة', en: 'Company profile', action: () => navigate(`/companies/${row.company_id}`) },
    { id: 'copy', ar: 'نسخ الاسم', en: 'Copy name', action: () => navigator.clipboard?.writeText(row.company) }
  ])
  return (
    <li {...target} className="flex items-center justify-between gap-2 rounded-xl border border-line px-2 py-2">
      <div className="min-w-0">
        <p className="truncate text-[11px] font-bold">{row.company}</p>
        <p className="text-[9px] text-muted">{row.created_at?.slice(0, 10)} · {row.depth}</p>
      </div>
      <div className="flex items-center gap-1">
        {row.simulated ? <Badge tone="warn">SIM</Badge> : null}
        <Badge tone={statusTone(row.status)}>{row.score ?? 0}%</Badge>
      </div>
    </li>
  )
}

export default function Dashboard() {
  const { t, locale } = useI18n()
  const navigate = useNavigate()
  const { open } = useContextMenu()
  const [data, setData] = useState<any>(null)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const rowTarget = useContextTarget([
    { id: 'new', ar: 'بحث جديد', en: 'New research', action: () => navigate('/research/new') },
    { id: 'history', ar: 'سجل الأبحاث', en: 'Research history', action: () => navigate('/history') },
    { id: 'reload', ar: 'تحديث', en: 'Refresh', action: () => load() }
  ])

  const load = () => {
    setError('')
    api.dashboard().then(setData).catch((err) => setError(err.message))
  }
  useEffect(load, [])

  const start = () => navigate(query.trim().length >= 2 ? `/research/new?company=${encodeURIComponent(query.trim())}` : '/research/new')
  const totals = data?.totals || {}
  const donut = (data?.opportunities_by_industry || []).map((row: any, index: number) => ({
    name: row.industry || (locale === 'ar' ? 'غير مصنف' : 'Unclassified'),
    value: row.count,
    fill: COLORS[index % COLORS.length]
  }))

  return (
    <div className="space-y-4">
      <section className="hero-band rise rounded-3xl p-5 sm:p-7">
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center">
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-extrabold sm:text-2xl"><span className="gradient-text">آيات إلكتروبي</span> · Ayat ElectroPi</h1>
            <p className="mt-1 text-xs text-muted">من ذكاء الشركات إلى الفرص البيعية · From Company Intelligence to Sales Opportunities</p>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <div className="flex flex-1 items-center gap-2 rounded-xl border border-line bg-white/[0.05] px-3 py-2">
                <Building2 size={16} className="text-muted" />
                <Input value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && start()}
                  placeholder={t('dash.placeholder')} className="border-0 bg-transparent px-0 py-1" aria-label={t('dash.researchCta')} />
              </div>
              <Button onClick={start}><Search size={16} /> {t('dash.start')}</Button>
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-center gap-3 lg:ps-6">
            <div className="flex items-end justify-center gap-1">
              {[
                { img: './characters/aya-marketing.webp', ar: 'آيه تسويق', en: 'Aya Marketing' },
                { img: './characters/aya-content.webp', ar: 'آيه محتوى', en: 'Aya Content' },
                { img: './characters/aya-business.webp', ar: 'آيه بيزنس', en: 'Aya Business' }
              ].map((character) => (
                <img
                  key={character.en}
                  src={character.img}
                  alt={locale === 'ar' ? character.ar : character.en}
                  className="h-20 w-auto select-none object-contain drop-shadow-[0_16px_26px_rgba(11,16,48,0.45)] sm:h-28"
                  draggable={false}
                />
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {[{ ar: 'آيه تسويق', en: 'Aya Marketing', tone: 'pill-marketing' },
                { ar: 'آيه محتوى', en: 'Aya Content', tone: 'pill-content' },
                { ar: 'آيه بيزنس', en: 'Aya Business', tone: 'pill-business' }].map((pill) => (
                <div key={pill.en} className={`${pill.tone} rounded-xl px-3 py-2 text-[10px] font-bold text-white shadow-glow`}>
                  {locale === 'ar' ? pill.ar : pill.en}
                  <span className="block text-[9px] font-medium opacity-80">{locale === 'ar' ? pill.en : pill.ar}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <Card {...rowTarget} className="lift">
        <SectionTitle ar={t('dash.workflow')} en="Research Workflow" />
        <ol className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
          {WORKFLOW.map((step, index) => (
            <li key={step.en} className="flex flex-1 items-center gap-2">
              <div className="chain-step flex-1">
                <span className="me-1 font-black text-violet">{index + 1}</span>
                <span className="text-[11px] font-semibold">{locale === 'ar' ? step.ar : step.en}</span>
                <span className="block text-[9px] text-muted">{locale === 'ar' ? step.en : step.ar}</span>
              </div>
              {index < WORKFLOW.length - 1 ? <ArrowRight size={14} className="chain-arrow hidden sm:block" /> : null}
            </li>
          ))}
        </ol>
      </Card>

      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!data && !error ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div> : null}

      {data ? (
        <>
          <Card className="lift">
            <SectionTitle ar={t('dash.overview')} en="Overview" />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat labelAr={t('dash.companies')} labelEn="Researched Companies" value={totals.companies_researched ?? 0} tone="violet" />
              <Stat labelAr={t('dash.contacts')} labelEn="Discovered Contacts" value={totals.contacts_discovered ?? 0} tone="cyan" />
              <Stat labelAr={t('dash.opportunities')} labelEn="Sales Opportunities" value={totals.qualified_opportunities ?? 0} tone="pink" />
              <Stat labelAr={t('dash.avgScore')} labelEn="Avg Match Score" value={`${Math.round(totals.avg_match_score ?? 0)}%`} tone="ok" />
            </div>
          </Card>

          {!data.has_data ? (
            <EmptyState title={t('dash.emptyTitle')} body={t('dash.emptyBody')}
              action={<Button onClick={() => navigate('/research/new')}>{t('dash.start')}</Button>}
              art={<Sparkles className="text-violet" size={28} />} />
          ) : null}

          <div className="grid gap-3 lg:grid-cols-3">
            <Card className="lift">
              <SectionTitle ar={t('dash.bySector')} en="Opportunities by Sector" />
              {donut.length ? (
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={donut} dataKey="value" nameKey="name" innerRadius="42%" outerRadius="68%" paddingAngle={3} stroke="none">
                        {donut.map((entry: any) => <Cell key={entry.name} fill={entry.fill} />)}
                      </Pie>
                      <Tooltip contentStyle={{ background: '#101736', border: '1px solid rgba(255,255,255,.12)', borderRadius: 12, fontSize: 12 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              ) : <p className="py-8 text-center text-xs text-muted">{t('common.empty')}</p>}
              <ul className="mt-2 space-y-1 text-[11px]">
                {donut.slice(0, 5).map((row: any) => (
                  <li key={row.name} className="flex items-center justify-between">
                    <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: row.fill }} />{row.name}</span>
                    <span className="font-bold">{row.value}</span>
                  </li>
                ))}
              </ul>
            </Card>

            <Card className="lift">
              <SectionTitle ar={t('dash.byService')} en="Opportunities by Service" />
              {(data.opportunities_by_service || []).length ? (
                <ul className="space-y-2">
                  {data.opportunities_by_service.slice(0, 6).map((row: any) => (
                    <li key={row.service} className="text-[11px]">
                      <div className="flex items-center justify-between gap-2"><span className="truncate font-semibold">{row.service}</span><span className="text-muted">{row.count}</span></div>
                      <ProgressBar value={Math.min(100, row.count * 20)} />
                    </li>
                  ))}
                </ul>
              ) : <p className="py-8 text-center text-xs text-muted">{t('common.empty')}</p>}
              <div className="mt-4 grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-lg border border-line p-2"><p className="text-muted">{t('dash.costs')}</p><p className="font-bold">${(data.costs?.total_usd ?? 0).toFixed(4)}</p></div>
                <div className="rounded-lg border border-line p-2"><p className="text-muted">{t('common.completion')}</p><p className="font-bold">{data.completion_rate}%</p></div>
              </div>
            </Card>

            <Card className="lift">
              <SectionTitle ar={t('dash.recent')} en="Recent Reports"
                action={<Link to="/history" className="flex items-center gap-1 text-[11px] text-muted hover:text-ink">{t('common.all')} <ArrowRight size={12} /></Link>} />
              {(data.recent_activity || []).length ? (
                <ul className="space-y-2">
                  {data.recent_activity.slice(0, 6).map((row: any) => <RecentRow key={row.run_id} row={row} navigate={navigate} />)}
                </ul>
              ) : <p className="py-8 text-center text-xs text-muted">{t('common.empty')}</p>}
            </Card>
          </div>

          {data.integrations ? (
            <Card onContextMenu={(event) => open(event, [
              { id: 'settings', ar: 'فتح الإعدادات', en: 'Open settings', action: () => navigate('/settings') },
              { id: 'reload', ar: 'تحديث', en: 'Refresh', action: load }
            ])}>
              <SectionTitle ar="حالة التكاملات" en="Integration status" />
              <div className="grid gap-2 sm:grid-cols-2">
                {Object.entries(data.integrations).map(([key, value]: [string, any]) => (
                  <div key={key} className="flex items-center justify-between rounded-xl border border-line px-3 py-2 text-[11px]">
                    <div>
                      <p className="font-bold capitalize">{key}</p>
                      <p className="text-muted">{value.configured ? (value.model || 'configured') : value.blocked_reason}</p>
                    </div>
                    <Badge tone={value.configured ? 'ok' : 'bad'}>{value.configured ? 'configured' : 'BLOCKED'}</Badge>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
