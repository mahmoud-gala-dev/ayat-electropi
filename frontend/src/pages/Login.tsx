import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, apiBase, setApiBase, setToken } from '../api/client'
import { Button, Card, Input } from '../components/ui'
import { AnimatedMark } from '../components/Splash'
import { useI18n } from '../i18n'

// The demo deployment ships a seeded admin account so the app can be shown without typing anything.
const DEMO_EMAIL = 'admin@ayat.local'
const DEMO_PASSWORD = 'AyatAdmin!2026'

export default function Login() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [email, setEmail] = useState(DEMO_EMAIL)
  const [password, setPassword] = useState('')
  const [service, setService] = useState(apiBase())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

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
        <button
          type="button"
          onClick={() => signIn(DEMO_EMAIL, DEMO_PASSWORD)}
          disabled={busy}
          className="mb-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet to-cyan px-4 text-sm font-extrabold text-white shadow-glow disabled:opacity-60"
        >
          {t('login.demo')}
        </button>
        <p className="mb-4 text-center text-[10px] text-muted">{DEMO_EMAIL} · {t('login.demoHint')}</p>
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
