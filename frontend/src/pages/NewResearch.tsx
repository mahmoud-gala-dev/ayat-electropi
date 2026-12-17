import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Building2, Search } from 'lucide-react'
import { api } from '../api/client'
import { AgentCard, Button, Card, Chips, ErrorState, Input, PageHero, RightRail, SectionTitle, useNarrow } from '../components/ui'
import { useI18n } from '../i18n'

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

      {error ? <ErrorState message={error} /> : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          <SectionTitle ar={locale === 'ar' ? 'بيانات الشركة' : 'Company details'} en="Company details" />
          <form className="space-y-4" onSubmit={submit}>
            <label className="block text-xs font-semibold">
              {t('common.company')} · Company name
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
                {t('common.website')} (optional)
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
