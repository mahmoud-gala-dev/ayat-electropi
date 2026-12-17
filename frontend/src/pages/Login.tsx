import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, apiBase, setApiBase, setToken } from '../api/client'
import { Button, Card, Input } from '../components/ui'
import { AnimatedMark } from '../components/Splash'
import { useI18n } from '../i18n'

export default function Login() {
  const { t, locale } = useI18n()
  const navigate = useNavigate()
  // The demo login is a read-only account. The server hands its credentials to this screen so the
  // public source never carries a password, and the admin account is never pre-filled.
  const [demo, setDemo] = useState<{ enabled: boolean; email?: string; password?: string } | null>(null)
  const [sessionEnded, setSessionEnded] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [service, setService] = useState(apiBase())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const onEnded = () => setSessionEnded(true)
    window.addEventListener('ayat:session-ended', onEnded)
    if (window.location.hash.includes('session-ended')) setSessionEnded(true)
    if (window.sessionStorage.getItem('ayat.sessionEnded')) {
      window.sessionStorage.removeItem('ayat.sessionEnded')
      setSessionEnded(true)
    }
    return () => window.removeEventListener('ayat:session-ended', onEnded)
  }, [])

  useEffect(() => {
    let alive = true
    api.demoCredentials()
      .then((payload) => {
        if (!alive || !payload?.enabled) return
        setDemo(payload)
        setEmail(payload.email)
        setPassword(payload.password)
      })
      .catch(() => undefined)
    return () => { alive = false }
  }, [])

  const signIn = async (emailValue: string, passwordValue: string) => {
    setBusy(true)
    setError('')
    setApiBase(service)
    try {
      const result = await api.login(emailValue.trim(), passwordValue)
      setToken(result.token)
      navigate('/', { replace: true })
    } catch (err: any) {
      setError(err?.message || 'Login failed')
    } finally {
      setBusy(false)
    }
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    setApiBase(service)
    try {
      const result = await api.login(email.trim(), password)
      setToken(result.token)
      navigate('/', { replace: true })
    } catch (err: any) {
      setError(err?.message || 'Login failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <Card className="w-full max-w-md">
        <div className="mb-5 flex flex-col items-center gap-2 text-center">
          <AnimatedMark size={56} />
          <h1 className="text-xl font-extrabold gradient-text">Ayat ElectroPi</h1>
          <p className="text-xs text-muted">{t('app.tagline')}</p>
        </div>
        {sessionEnded ? (
          <p className="mb-3 rounded-xl border border-warn/40 bg-warn/10 px-3 py-2 text-[11px] text-warn" dir="auto">
            {locale === 'ar' ? 'انتهت الجلسة. سجّل الدخول من جديد بحساب المدير.' : 'Your session ended. Sign in again with your admin account.'}
          </p>
        ) : null}
        <button
          type="button"
          onClick={() => demo?.enabled && demo.email && demo.password && signIn(demo.email, demo.password)}
          disabled={busy}
          className="mb-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet to-cyan px-4 text-sm font-extrabold text-white shadow-glow disabled:opacity-60"
        >
          {t('login.demo')}
        </button>
        <p className="mb-4 text-center text-[10px] text-muted">
          {demo?.enabled ? `${demo.email} · ${t('login.demoHint')}` : t('login.demoHint')}
        </p>
        <form className="space-y-3" onSubmit={submit}>
          <label className="block text-xs font-semibold">
            {t('login.email')}
            <Input className="mt-1" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" />
          </label>
          <label className="block text-xs font-semibold">
            {t('login.password')}
            <Input className="mt-1" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" />
          </label>
          <label className="block text-xs font-semibold">
            {t('login.api')}
            <Input className="mt-1" value={service} onChange={(event) => setService(event.target.value)} />
          </label>
          {error ? <p className="rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 text-xs text-bad">{error}</p> : null}
          <Button type="submit" className="w-full" disabled={busy}>{busy ? t('common.loading') : t('login.submit')}</Button>
          <p className="text-center text-[10px] text-muted">{t('login.hint')}</p>
        </form>
      </Card>
    </div>
  )
}
