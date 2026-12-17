import { useEffect, useState } from 'react'
import { api } from '../api/client'
import { Badge, Button, Card, ErrorState, Input, PageHero, SectionTitle, Select, Skeleton, Textarea, Toast } from '../components/ui'
import { useI18n } from '../i18n'
import { useTheme } from '../theme'

type TestResult = { ok?: boolean; message?: string; status?: string; models?: string[]; credits?: number; simulated?: boolean } | null

/** Why an integration is not usable, in the reader's language, keeping the key name it waits on. */
function blockedReason(reason: string, locale: string): string {
  if (locale !== 'ar') return reason
  const text = String(reason || '')
  const explicit = text.match(/[A-Z][A-Z0-9_]{3,}/)
  if (explicit) return `يحتاج مفتاحاً: ${explicit[0]}`
  if (/gemini/i.test(text)) return 'يحتاج مفتاحاً: GEMINI_API_KEY'
  if (/signalhire/i.test(text)) return 'يحتاج مفتاحاً: SIGNALHIRE_API_KEY'
  if (/tavily/i.test(text)) return 'يحتاج مفتاحاً: TAVILY_API_KEY'
  if (/credit|billing|quota|exhaust/i.test(text)) return 'المفتاح موجود لكن الحصة أو الرصيد لا يسمح بالتشغيل'
  if (!text) return 'غير مُهيّأ بعد'
  return 'غير مُهيّأ بعد — أضف المفتاح من الحقل أعلاه'
}

function ProviderPanel({ provider, title, subtitle, status, onChanged }: { provider: 'gemini' | 'signalhire' | 'tavily'; title: string; subtitle: string; status: any; onChanged: () => void }) {
  const { t, locale } = useI18n()
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<TestResult>(null)
  const [error, setError] = useState('')

  const save = async () => {
    setBusy(true)
    setError('')
    try {
      await api.setKey(provider, key.trim())
      setKey('')
      onChanged()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const test = async () => {
    setBusy(true)
    setError('')
    setResult(null)
    try {
      setResult(await api.testIntegration(provider))
      onChanged()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const clear = async () => {
    setBusy(true)
    try {
      await api.clearKey(provider)
      setResult(null)
      onChanged()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <SectionTitle ar={title} en={subtitle} action={<Badge tone={status?.configured ? 'ok' : 'bad'}>
          {status?.configured ? (locale === 'ar' ? 'مُهيّأ' : 'configured') : (locale === 'ar' ? 'غير مُهيّأ' : 'BLOCKED')}
        </Badge>} />
      <p className="mb-2 text-[11px] text-muted">
        {status?.configured
          ? (provider === 'tavily'
            ? (locale === 'ar' ? 'تافلي جاهز للاستخدام' : (status.message || 'Tavily is ready'))
            : provider === 'gemini'
              ? (locale === 'ar'
                  ? `الموديل: ${status.model || status.provider} · البحث المُسنَد: ${(status.grounding ?? true) ? 'مُفعّل' : 'غير مُفعّل'}`
                  : `Model: ${status.model || status.provider} · grounding: ${String(status.grounding ?? true)}`)
              : (locale === 'ar' ? `المزوّد: ${status.provider || provider}` : `Provider: ${status.provider || provider}`))
          : blockedReason(status?.blocked_reason || status?.message || '', locale)}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input type="password" value={key} onChange={(event) => setKey(event.target.value)} placeholder={status?.configured ? (locale === 'ar' ? '•••••••• (محفوظ ومشفّر)' : '•••••••• (saved, encrypted)') : (locale === 'ar' ? 'مفتاح الواجهة' : 'API key')} aria-label={`${title} API key`} />
        <Button className="whitespace-nowrap" onClick={save} disabled={busy || key.trim().length < 8}>{t('settings.saveKey')}</Button>
        <Button variant="outline" className="whitespace-nowrap" onClick={test} disabled={busy}>{t('settings.test')}</Button>
        {status?.configured ? <Button variant="danger" className="whitespace-nowrap" onClick={clear} disabled={busy}>{t('settings.clearKey')}</Button> : null}
      </div>
      {error ? <p className="mt-2 text-[11px] text-bad">{error}</p> : null}
      {result ? (
        <div className={`mt-3 rounded-xl border px-3 py-2 text-[11px] ${result.ok ? 'border-ok/40 bg-ok/10 text-ok' : 'border-warn/40 bg-warn/10 text-warn'}`}>
          <p className="font-bold">{result.ok
            ? (locale === 'ar' ? 'تم الاتصال' : 'Connected')
            : (locale === 'ar' ? 'لم يتم التحقق' : 'Not verified')}</p>
          <p>{result.message}</p>
          {result.models?.length ? <p className="mt-1 text-muted">{result.models.slice(0, 8).join(', ')}</p> : null}
          {typeof result.credits === 'number' ? <p className="mt-1">Credits: {result.credits}</p> : null}
          {result.simulated ? <p className="mt-1">{locale === 'ar' ? 'المزوّد المحاكي مُفعّل (لا يوجد مفتاح).' : 'Simulated provider active (no key configured).'}</p> : null}
        </div>
      ) : null}
    </Card>
  )
}

export default function Settings() {
  const { t, locale, setLocale } = useI18n()
  const { theme, setTheme } = useTheme()
  const [settings, setSettings] = useState<Record<string, any> | null>(null)
  // The research instructions are edited as a draft so a half-typed sentence never drives a run.
  const [promptDraft, setPromptDraft] = useState('')
  const [integrations, setIntegrations] = useState<any>(null)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [saving, setSaving] = useState(false)
  const [geminiModels, setGeminiModels] = useState<{ name: string; display_name?: string }[]>([])
  const [geminiDefault, setGeminiDefault] = useState('')
  const [geminiNote, setGeminiNote] = useState('')
  const [searchBusy, setSearchBusy] = useState(false)
  const [searchResult, setSearchResult] = useState<any>(null)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordNote, setPasswordNote] = useState('')
  const [demoEmail, setDemoEmail] = useState('')

  const load = () => {
    setError('')
    Promise.all([api.settings(), api.integrationStatus()])
      .then(([settingsPayload, statusPayload]) => {
        setSettings(settingsPayload)
        setIntegrations(statusPayload)
      })
      .catch((err) => setError(err.message))
    api.geminiModels()
      .then((payload) => {
        setGeminiModels(payload.models || [])
        setGeminiDefault(payload.default || '')
        setGeminiNote(payload.message && !payload.ok ? payload.message : payload.model_note || '')
      })
      .catch(() => undefined)
  }

  useEffect(load, [])

  const testSearch = async () => {
    setSearchBusy(true)
    try {
      setSearchResult(await api.testSearchChain())
    } catch (err: any) {
      setSearchResult({ google: { ok: false, code: 'request_failed', message: err.message } })
    } finally {
      setSearchBusy(false)
    }
  }

  const changePassword = async () => {
    setPasswordNote('')
    if (newPassword.length < 10) {
      setPasswordNote(locale === 'ar' ? 'كلمة المرور الجديدة قصيرة جدًا' : 'The new password is too short')
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordNote(locale === 'ar' ? 'التأكيد لا يطابق كلمة المرور' : 'The confirmation does not match')
      return
    }
    try {
      await api.changePassword({ current_password: currentPassword, new_password: newPassword })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setPasswordNote(locale === 'ar' ? 'تم تغيير كلمة المرور' : 'Password changed')
    } catch (err: any) {
      setPasswordNote(err?.message || 'Failed')
    }
  }

  const provisionDemo = async () => {
    try {
      const result = await api.provisionDemo()
      setDemoEmail(result.email)
      setToast(locale === 'ar' ? 'تم تحديث حساب العرض' : 'Demo account rotated')
    } catch (err: any) {
      setError(err.message)
    }
  }

  useEffect(() => {
    if (settings && typeof settings.research_prompt === 'string') setPromptDraft(settings.research_prompt)
  }, [settings?.research_prompt])

  const saveGeneral = async (values: Record<string, string>) => {
    setSaving(true)
    try {
      const next = await api.updateSettings(values)
      setSettings(next)
      setToast(locale === 'ar' ? 'تم حفظ الإعدادات' : 'Settings saved')
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!settings) return <div className="space-y-3"><Skeleton className="h-40" /><Skeleton className="h-40" /></div>

  return (
    <div className="space-y-4">
      <PageHero
        ar={t('settings.title')}
        en="Settings and connections"
        hint={locale === 'ar'
          ? 'مفاتيح Gemini و SignalHire مع اختبار اتصال حقيقي، وسلوك البحث والاحتفاظ بالبيانات.'
          : 'Gemini and SignalHire keys with real connection tests, plus research behaviour and data retention.'}
      />

      <div className="grid gap-3 lg:grid-cols-2">
        <ProviderPanel provider="tavily" title="Tavily" subtitle="Web search that supplies the sources for every research run" status={integrations?.tavily} onChanged={load} />
        <ProviderPanel provider="gemini" title="Gemini" subtitle="Writes the claims from the sources it is given" status={integrations?.gemini} onChanged={load} />
        <ProviderPanel provider="signalhire" title="SignalHire" subtitle="Contact enrichment (requires approval per run)" status={integrations?.signalhire} onChanged={load} />
      </div>

      <Card>
        <SectionTitle ar="مصدر البحث" en="Search provider" />
        <p className="mb-2 text-[11px] text-muted">
          {locale === 'ar'
            ? 'البحث يبدأ بـ Google Search grounding. إن لم يكن مُفعّلًا على مشروع Google (بدون فوترة أو حصة مرفوضة أو خطأ مفتاح أو منطقة) يكمل البحث نفسه عبر Tavily تلقائيًا دون أن يتوقف.'
            : 'A run starts on Google Search grounding. If the Google project refuses it (no billing, a refused quota, a key or region error) the same run continues on Tavily automatically instead of stopping.'}
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {[
            { id: 'google', en: 'Google Search grounding', ar: 'Google Search grounding', noteEn: 'First choice: live Google results with grounding metadata', noteAr: 'الخيار الأول: نتائج Google الحقيقية مع بيانات المصادر' },
            { id: 'tavily', en: 'Tavily search', ar: 'بحث Tavily', noteEn: 'Automatic fallback when Google grounding is not enabled', noteAr: 'بديل تلقائي عند تعذّر Google grounding' },
          ].map((option) => {
            const active = (settings.research_search_provider || 'google') === option.id
            return (
              <button
                key={option.id}
                onClick={() => saveGeneral({ research_search_provider: option.id })}
                aria-pressed={active}
                className={active
                  ? 'rounded-xl border border-violet/60 bg-violet/15 px-3 py-3 text-start'
                  : 'rounded-xl border border-line bg-white/[0.02] px-3 py-3 text-start'}
              >
                <span className="block text-xs font-bold">{locale === 'ar' ? option.ar : option.en}</span>
                <span className="mt-0.5 block text-[10px] text-muted">{locale === 'ar' ? option.noteAr : option.noteEn}</span>
                {active ? <span className="mt-1 block text-[10px] font-bold text-violet">{locale === 'ar' ? 'مُفعّل الآن' : 'Active now'}</span> : null}
              </button>
            )
          })}
        </div>
        <div className="mt-3 rounded-xl border border-line bg-white/[0.02] p-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={testSearch} disabled={searchBusy}>
              {searchBusy
                ? (locale === 'ar' ? 'جارٍ الاختبار…' : 'Testing…')
                : (locale === 'ar' ? 'اختبار سلسلة البحث' : 'Test the search chain')}
            </Button>
            {searchResult ? (
              <Badge tone={searchResult.google?.ok && !searchResult.google?.ungrounded ? 'ok' : searchResult.google?.fallback_worthy ? 'warn' : 'bad'}>
                {searchResult.google?.ok && !searchResult.google?.ungrounded
                  ? (locale === 'ar' ? 'Google grounding يعمل' : 'Google grounding works')
                  : searchResult.google?.ok
                    ? (locale === 'ar' ? 'Google ردّ بدون مصادر' : 'Google answered without sources')
                    : (locale === 'ar' ? 'Google grounding غير متاح' : 'Google grounding unavailable')}
              </Badge>
            ) : null}
          </div>
          {searchResult ? (
            <div className="mt-2 space-y-1 text-[11px] text-muted">
              <p>
                Google:{' '}
                {searchResult.google?.ok
                  ? (locale === 'ar' ? 'نجح، عدد المصادر ' : 'answered, sources ') + String(searchResult.google?.chunks ?? 0)
                  : `${searchResult.google?.code || 'refused'} — ${searchResult.google?.message || ''}`}
                {searchResult.google?.ungrounded
                  ? (locale === 'ar'
                      ? ' — لا يمكن نسبة أي معلومة إلى صفحة، فالتشغيل يكمل عبر Tavily تلقائيًا'
                      : ' — no claim can be traced to a page, so the run continues on Tavily automatically')
                  : ''}
              </p>
              <p>
                {locale === 'ar' ? 'Tavily (البديل): ' : 'Tavily (fallback): '}
                {searchResult.tavily?.configured
                  ? (locale === 'ar' ? 'المفتاح موجود، البديل جاهز' : 'key stored, fallback ready')
                  : (locale === 'ar' ? 'لا يوجد مفتاح بعد، فالبديل لا يعمل' : 'no key yet, so the fallback cannot run')}
              </p>
            </div>
          ) : null}
        </div>
      </Card>

      <Card>
        <SectionTitle ar="تعليمات البحث" en="Research instructions" />
        <p className="mb-2 text-[11px] leading-6 text-muted">
          {locale === 'ar'
            ? 'هذه التعليمات تُرسل مع كل بحث جديد وتوجه ما يبحث عنه النموذج وكيف يصنّف ما يجده. مخطط الإخراج يظل ثابتاً حتى يبقى التقرير قابلاً للقراءة.'
            : 'These instructions travel with every new research run and steer what the model looks for and how it labels what it finds. The output contract stays fixed so the report is still readable.'}
        </p>
        <Textarea
          className="min-h-[120px] text-[12px] leading-7"
          value={promptDraft}
          onChange={(event) => setPromptDraft(event.target.value)}
          dir="auto"
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button onClick={() => saveGeneral({ research_prompt: promptDraft })} disabled={saving || promptDraft === settings.research_prompt}>
            {locale === 'ar' ? 'حفظ التعليمات' : 'Save instructions'}
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              const fallback = settings.research_prompt_default || ''
              setPromptDraft(fallback)
              saveGeneral({ research_prompt: fallback })
            }}
            disabled={saving || promptDraft === (settings.research_prompt_default || '')}
          >
            {locale === 'ar' ? 'استعادة الافتراضي' : 'Restore default'}
          </Button>
          <span className="text-[10px] text-muted">
            {locale === 'ar'
              ? 'التعليمات الافتراضية مكتوبة بالعربية والإنجليزية معاً وتُستخدم كما هي.'
              : 'The default instructions are written in both Arabic and English and used as they are.'}
          </span>
        </div>
      </Card>

      <Card>
        <SectionTitle ar={t('settings.general')} en="General settings" />
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold">
            {locale === 'ar' ? 'موديل Gemini' : 'Gemini model'}
            <Select
              className="mt-1"
              value={settings.gemini_model || geminiDefault}
              onChange={(event) => saveGeneral({ gemini_model: event.target.value })}
            >
              {(() => {
                const stored = settings.gemini_model || geminiDefault
                const names = geminiModels.map((model) => model.name)
                // A stored model the key no longer lists must still be visible, otherwise the control
                // shows a different model than the app is actually configured to use.
                return (stored && !names.includes(stored) ? [stored, ...names] : names.length ? names : [stored]).filter(Boolean)
              })().map((name) => (
                  <option key={name} value={name}>
                    {name}{name === geminiDefault ? (locale === 'ar' ? ' · الافتراضي' : ' · default') : ''}
                    {!geminiModels.some((model) => model.name === name) ? (locale === 'ar' ? ' · غير متاح لهذا المفتاح' : ' · not offered by this key') : ''}
                  </option>
                ))}
            </Select>
            <span className="mt-1 block text-[10px] font-normal text-muted">
              {geminiModels.length
                ? (locale === 'ar'
                  ? `${geminiModels.length} موديل متاح لمفتاحك`
                  : `${geminiModels.length} models available to your key`)
                : (locale === 'ar' ? 'أضف مفتاح Gemini لعرض الموديلات المتاحة' : 'Add a Gemini key to list the models your key offers')}
            </span>
            {geminiNote ? <span className="mt-1 block text-[10px] font-normal text-warn">{geminiNote}</span> : null}
          </label>
          <label className="text-xs font-semibold">
            {locale === 'ar' ? 'عمق البحث الافتراضي' : 'Default depth'}
            <Select className="mt-1" defaultValue={settings.default_depth} onChange={(event) => saveGeneral({ default_depth: event.target.value })}>
              {['quick', 'deep', 'advanced'].map((depth) => <option key={depth} value={depth}>{locale === 'ar' ? ({ quick: 'سريع', deep: 'عميق', advanced: 'متقدم' } as Record<string, string>)[depth] : depth}</option>)}
            </Select>
          </label>
          <label className="text-xs font-semibold">
            {locale === 'ar' ? 'حد التكلفة للتشغيل (دولار)' : 'Cost limit per run (USD)'}
            <Input className="mt-1" defaultValue={settings.cost_limit_usd_per_run} onBlur={(event) => saveGeneral({ cost_limit_usd_per_run: event.target.value })} />
          </label>
          <label className="text-xs font-semibold">
            {locale === 'ar' ? 'الاحتفاظ بجهات الاتصال (أيام)' : 'Contact retention (days)'}
            <Input className="mt-1" defaultValue={settings.contact_retention_days} onBlur={(event) => saveGeneral({ contact_retention_days: event.target.value })} />
          </label>
          <label className="text-xs font-semibold">
            {locale === 'ar' ? 'هوية الشركة' : 'Company branding'}
            <Input className="mt-1" defaultValue={settings.company_brand_name} onBlur={(event) => saveGeneral({ company_brand_name: event.target.value })} />
          </label>
          <label className="text-xs font-semibold">
            {locale === 'ar' ? 'اللغة' : 'Language'}
            <Select className="mt-1" value={locale} onChange={(event) => setLocale(event.target.value as 'ar' | 'en')}>
              <option value="ar">{locale === 'ar' ? 'العربية' : 'Arabic'}</option>
              <option value="en">{locale === 'ar' ? 'الإنجليزية' : 'English'}</option>
            </Select>
          </label>
          <label className="text-xs font-semibold">
            {locale === 'ar' ? 'المظهر' : 'Theme'}
            <Select className="mt-1" value={theme} onChange={(event) => setTheme(event.target.value as any)}>
              <option value="dark">{locale === 'ar' ? 'داكن' : 'Dark'}</option>
              <option value="light">{locale === 'ar' ? 'فاتح' : 'Light'}</option>
              <option value="system">{locale === 'ar' ? 'النظام' : 'System'}</option>
            </Select>
          </label>
          <label className="text-xs font-semibold">
            Enrichment approval
            <Select className="mt-1" defaultValue={settings.signalhire_enrichment_requires_approval} onChange={(event) => saveGeneral({ signalhire_enrichment_requires_approval: event.target.value })}>
              <option value="true">{t('settings.approvalAlways')}</option>
              <option value="false">{t('settings.approvalAllow')}</option>
            </Select>
          </label>
        </div>
        {saving ? <p className="mt-2 text-[11px] text-muted">{t('common.loading')}</p> : null}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <SectionTitle ar="الأمان" en="Security" />
          <div className="space-y-2">
            <Input type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} placeholder={locale === 'ar' ? 'كلمة المرور الحالية' : 'Current password'} />
            <Input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder={locale === 'ar' ? 'كلمة المرور الجديدة' : 'New password'} />
            <Input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder={locale === 'ar' ? 'تأكيد كلمة المرور' : 'Confirm new password'} />
            <Button onClick={changePassword} disabled={!currentPassword || !newPassword}>{locale === 'ar' ? 'تغيير كلمة المرور' : 'Change password'}</Button>
            {passwordNote ? <p className="text-[11px] text-muted">{passwordNote}</p> : null}
          </div>
        </Card>
        <Card>
          <SectionTitle ar="حساب العرض" en="Demo access" />
          <p className="text-[11px] leading-relaxed text-muted">
            {locale === 'ar'
              ? 'حساب قراءة فقط على دور المشاهد: يقرأ كل شيء ولا يكتب شيئاً. تظهر بياناته معبأة على شاشة الدخول، ولا يصل إلى الإعدادات أو المفاتيح.'
              : 'A read-only account on the viewer role: it reads everything and writes nothing. The login screen pre-fills it, and it cannot reach settings, keys or any write.'}
          </p>
          <p className="mt-2 text-[11px] font-semibold">{demoEmail || (locale === 'ar' ? 'لم يتم إنشاؤه بعد' : 'Not provisioned yet')}</p>
          <Button className="mt-3" variant="outline" onClick={provisionDemo}>{locale === 'ar' ? 'إنشاء أو تجديد حساب العرض' : 'Create or rotate the demo account'}</Button>
        </Card>
      </div>

      {toast ? <Toast message={toast} onClose={() => setToast('')} /> : null}
    </div>
  )
}
