import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Building2, Search } from 'lucide-react'
import { api } from '../api/client'
import { AgentCard, Button, Card, Chips, ErrorState, Input, PageHero, RightRail, SectionTitle, useNarrow } from '../components/ui'
import { ExampleCompanies } from './Dashboard'
import { useI18n } from '../i18n'

const TOUR_KEY = 'ayat.tour.research.v1'

/** Four short lines explaining what each kind of search gives him. Shown once, reopenable any time. */
function ResearchTour() {
  const { locale } = useI18n()
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(TOUR_KEY) !== 'done'
    } catch {
      return true
    }
  })
  const ar = locale === 'ar'
  const steps = [
    {
      ar: 'بحث الشركة يذهب إلى الويب ويأتي بمصادر لها روابط، وكل عبارة في التقرير تُقتبس من مصدر منها.',
      en: 'Company research goes to the web and comes back with sources that have links. Every statement in the report cites one of them.'
    },
    {
      ar: 'المطابقة تقارن الشركة بما في قاعدة معرفتك: خدماتك، أسعارك، وحالاتك الدراسية، وتشرح سبب كل درجة.',
      en: 'Matching compares the company with what is in your knowledge base: your services, prices and case studies, and explains every score.'
    },
    {
      ar: 'الاستراتيجية البيعية تبني على الاثنين: عرض تنفيذي، فرص، رسائل بريد، وأسئلة متوقعة.',
      en: 'The sales strategist builds on both: an executive view, opportunities, email drafts and likely objections.'
    }
  ]
  const finish = () => {
    try {
      localStorage.setItem(TOUR_KEY, 'done')
    } catch {
      /* storage may be unavailable; the tour simply shows again next time */
    }
    setOpen(false)
  }
  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="rounded-full border border-line px-3 py-1 text-[11px] font-semibold text-muted hover:text-ink"
      >
        {ar ? 'ما الفرق بين الأنواع؟' : 'What is the difference?'}
      </button>
    )
  }
  return (
    <Card className="border-violet/40 bg-violet/[0.06]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="text-sm font-bold text-ink">
          {ar ? 'ثلاث خطوات، وكل واحدة تعطيك شيئًا مختلفًا' : 'Three steps, each one gives you something different'}
        </h2>
        <Button size="sm" variant="outline" onClick={finish}>{ar ? 'تم' : 'Got it'}</Button>
      </div>
      <ol className="mt-2 grid gap-2 sm:grid-cols-3">
        {steps.map((step, index) => (
          <li key={index} className="rounded-xl border border-line bg-white/[0.03] p-2 text-[11px] text-muted">
            <span className="mb-1 block text-xs font-bold text-ink">{index + 1}</span>
            {ar ? step.ar : step.en}
          </li>
        ))}
      </ol>
    </Card>
  )
}

export default function NewResearch() {
  const { t, locale } = useI18n()
  const narrow = useNarrow()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [country, setCountry] = useState('Egypt')
  const [website, setWebsite] = useState('')
  const [depth, setDepth] = useState<'quick' | 'deep' | 'advanced'>('quick')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const result = await api.createResearch({ company_name: name.trim(), country, website: website.trim(), depth })
      navigate(`/research/${result.run.id}`)
    } catch (err: any) {
      setError(err?.message || 'Failed to start research')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <PageHero
        ar={t('new.title')}
        en="New company research"
        hint={t('new.hint')}
      >
        <Chips
          value={depth}
          onChange={(id) => setDepth(id as 'quick' | 'deep' | 'advanced')}
          items={[
            { id: 'quick', ar: 'بحث سريع', en: 'Quick' },
            { id: 'deep', ar: 'بحث عميق', en: 'Deep' },
            { id: 'advanced', ar: 'بحث متقدم', en: 'Advanced' }
          ]}
        />
      </PageHero>

      <ResearchTour />

      <ExampleCompanies />

      {error ? <ErrorState message={error} /> : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          <SectionTitle ar={locale === 'ar' ? 'بيانات الشركة' : 'Company details'} en="Company details" />
          <form className="space-y-4" onSubmit={submit}>
            <label className="block text-xs font-semibold">
              {locale === 'ar' ? 'اسم الشركة' : 'Company name'}
              <div className="mt-1 flex items-center gap-2">
                <Building2 size={16} className="text-muted" />
                <Input required minLength={2} value={name} onChange={(event) => setName(event.target.value)} placeholder={narrow ? (locale === 'ar' ? 'اسم الشركة' : 'Company name') : t('dash.placeholder')} />
              </div>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold">
                {t('common.country')}
                <Input className="mt-1" value={country} onChange={(event) => setCountry(event.target.value)} />
              </label>
              <label className="block text-xs font-semibold">
                {t('common.website')} {locale === 'ar' ? '(اختياري)' : '(optional)'}
                <Input className="mt-1" value={website} onChange={(event) => setWebsite(event.target.value)} placeholder="https://" />
              </label>
            </div>
            <Button type="submit" disabled={busy || name.trim().length < 2} className="sticky bottom-20 z-20 w-full shadow-glow lg:static lg:bottom-auto lg:shadow-none">
              <Search size={16} /> {busy ? t('common.loading') : t('new.submit')}
            </Button>
          </form>
        </Card>

        <RightRail ar="ما الذي يحدث بعد ذلك" en="What happens next">
          <Card>
            <SectionTitle ar="ما الذي يحدث بعد ذلك" en="What happens next" />
            <ol className="space-y-2 text-[11px]">
              {(locale === 'ar'
                ? ['تحديد هوية الشركة وتأكيدها', 'بحث موسّع بمصادر وروابط وتواريخ استرجاع', 'تصنيف كل ادعاء: موثق أو تقدير أو استنتاج', 'درجة ملاءمة من 100 مع تفسير كل عامل', 'تقرير جاهز للتصدير']
                : ['Identify and confirm the company identity', 'Grounded research with source URLs and retrieval dates', 'Every claim typed verified, estimate, inference or unavailable', 'A 0-100 fit score with each factor explained', 'A report ready to export']
              ).map((step, index) => (
                <li key={step} className="flex items-start gap-2 rounded-xl border border-line px-3 py-2">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-violet/20 text-[10px] font-bold text-violet">{index + 1}</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </Card>
          <AgentCard
            ar="آية · البحث"
            en="Aya · Research"
            statusAr="جاهزة لبدء بحث جديد"
            statusEn="Ready for a new research run"
          />
        </RightRail>
      </div>
    </div>
  )
}
