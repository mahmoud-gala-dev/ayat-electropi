import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Building2, Search } from 'lucide-react'
import { api } from '../api/client'
import { Button, Card, ErrorState, Input, Select } from '../components/ui'
import { useI18n } from '../i18n'

export default function NewResearch() {
  const { t, locale } = useI18n()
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
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="text-xl font-extrabold">{t('new.title')}</h1>
        <p className="text-xs text-muted">New company research · بحث جديد</p>
      </div>
      {error ? <ErrorState message={error} /> : null}
      <Card>
        <form className="space-y-4" onSubmit={submit}>
          <label className="block text-xs font-semibold">
            {t('common.company')} · Company name
            <div className="mt-1 flex items-center gap-2">
              <Building2 size={16} className="text-muted" />
              <Input required minLength={2} value={name} onChange={(event) => setName(event.target.value)} placeholder={t('dash.placeholder')} />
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
          <label className="block text-xs font-semibold">
            {t('new.depth')}
            <Select className="mt-1" value={depth} onChange={(event) => setDepth(event.target.value as any)}>
              <option value="quick">{locale === 'ar' ? 'سريع' : 'Quick'}</option>
              <option value="deep">{locale === 'ar' ? 'عميق' : 'Deep'}</option>
              <option value="advanced">{locale === 'ar' ? 'متقدم' : 'Advanced'}</option>
            </Select>
          </label>
          <Button type="submit" disabled={busy || name.trim().length < 2} className="sticky bottom-20 z-20 w-full shadow-glow lg:static lg:bottom-auto lg:shadow-none">
            <Search size={16} /> {busy ? t('common.loading') : t('new.submit')}
          </Button>
        </form>
      </Card>
    </div>
  )
}
