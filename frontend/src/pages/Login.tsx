import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Sparkles } from 'lucide-react'
import { api, apiBase, setApiBase, setToken } from '../api/client'
import { useI18n } from '../i18n'
import { AnimatedMark } from '../components/Splash'

/**
 * Sign-in screen, rebuilt from the approved design: the artwork on one side and a panel on the
 * other, mirrored for Arabic, with the artwork becoming a top band and the panel a bottom sheet on
 * a phone. The demo account is the primary action; manual sign-in sits under it.
 */
export default function Login() {
  const { t, locale, setLocale } = useI18n()
  const navigate = useNavigate()
  const [demo, setDemo] = useState<{ enabled: boolean; email?: string; password?: string } | null>(null)
  const [sessionEnded, setSessionEnded] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [service, setService] = useState(apiBase())
  const [showPassword, setShowPassword] = useState(false)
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
      setError(err?.message || (locale === 'ar' ? 'تعذّر تسجيل الدخول' : 'Sign-in failed'))
    } finally {
      setBusy(false)
    }
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    signIn(email, password)
  }

  const ar = locale === 'ar'

  return (
    <div className="login-shell relative min-h-screen w-full overflow-hidden lg:flex">
      {/* Artwork: a band on a phone, a full-height panel from lg up. Arabic mirrors it to the left. */}
      <div className="relative h-[38vh] min-h-[220px] w-full overflow-hidden lg:order-1 lg:h-screen lg:min-h-0 lg:w-[52%]">
        <img
          src="./scene/splash-scene.jpg"
          alt=""
          className="absolute inset-0 h-full w-full object-cover object-[50%_18%] lg:object-center"
          draggable={false}
        />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(80%_120%_at_50%_0%,rgba(6,14,32,0.55)_0%,rgba(6,14,32,0.15)_55%,rgba(6,14,32,0.85)_100%)] lg:bg-[linear-gradient(90deg,rgba(6,14,32,0.15)_0%,rgba(6,14,32,0.55)_70%,rgba(6,14,32,0.95)_100%)]" />
        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-4 sm:p-6">
          <div className="flex items-center gap-2 rounded-2xl bg-[#0b1030]/55 px-3 py-2 backdrop-blur">
            <AnimatedMark size={26} />
            <span className="text-[11px] font-extrabold tracking-[0.14em]">AYAT</span>
            <span className="text-[10px] tracking-[0.22em] text-white/60">ELECTROPI</span>
            <span className="rounded-full border border-white/25 px-1.5 py-px text-[8px] font-bold text-white/70">V1.0</span>
          </div>
          <div className="flex items-center gap-1 rounded-xl border border-white/15 bg-[#0b1030]/55 p-0.5 text-[11px] backdrop-blur">
            <button onClick={() => setLocale('en')} className={`min-h-9 rounded-lg px-2.5 font-semibold ${locale === 'en' ? 'bg-gradient-to-r from-violet to-cyan text-white' : 'text-white/70'}`}>EN</button>
            <button onClick={() => setLocale('ar')} className={`min-h-9 rounded-lg px-2.5 font-semibold ${locale === 'ar' ? 'bg-gradient-to-r from-violet to-cyan text-white' : 'text-white/70'}`}>عربي</button>
          </div>
        </div>
        <div className="absolute inset-x-0 bottom-0 hidden p-8 lg:block">
          <p className="text-sm font-bold text-white/90" dir="auto">{ar ? 'آيات إلكتروني' : 'Ayat ElectroPi'}</p>
          <p className="mt-1 max-w-sm text-[11px] leading-relaxed text-white/70" dir="auto">
            {ar ? 'من ذكاء الشركات إلى الفرص البيعية' : 'From Company Intelligence to Sales Opportunities'}
          </p>
        </div>
      </div>

      {/* Panel: bottom sheet on a phone, right column on desktop (left in Arabic). */}
      <div className="login-panel relative -mt-6 flex-1 rounded-t-[28px] px-5 pb-8 pt-6 shadow-[0_-20px_60px_rgba(0,0,0,0.45)] lg:order-2 lg:mt-0 lg:flex lg:w-[48%] lg:flex-col lg:justify-center lg:rounded-none lg:shadow-none lg:px-12 xl:px-16">
        <div className="mx-auto w-full max-w-md">
          <h1 className="text-2xl font-extrabold leading-tight" dir="auto">
            {ar ? 'أهلاً بعودتك' : 'Welcome back'}
          </h1>
          <p className="mt-1 text-[11px] text-white/55" dir="auto">
            {ar ? 'سجّل الدخول لمتابعة العمل على الشركات والفرص' : 'Sign in to continue working on companies and opportunities'}
          </p>

          {sessionEnded ? (
            <p className="mt-3 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-[11px] text-amber-300" dir="auto">
              {ar ? 'انتهت الجلسة. سجّل الدخول من جديد بحساب المدير.' : 'Your session ended. Sign in again with your admin account.'}
            </p>
          ) : null}

          <button
            type="button"
            onClick={() => demo?.enabled && demo.email && demo.password && signIn(demo.email, demo.password)}
            disabled={busy || !demo?.enabled}
            className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet to-cyan px-4 text-sm font-extrabold text-white shadow-[0_16px_40px_-18px_rgba(124,92,255,0.9)] disabled:opacity-60"
          >
            <Sparkles size={16} />
            {ar ? 'دخول العرض بضغطة واحدة' : 'Enter the demo in one click'}
          </button>
          <p className="mt-2 text-center text-[10px] text-white/45" dir="auto">
            {demo?.enabled
              ? `${demo.email} · ${ar ? 'حساب العرض جاهز، لا حاجة لكتابة أي شيء' : 'Demo account ready, nothing to type'}`
              : (ar ? 'حساب العرض غير متاح الآن' : 'The demo account is not available right now')}
          </p>

          <div className="my-5 flex items-center gap-3 text-[10px] uppercase tracking-[0.16em] text-white/35">
            <span className="h-px flex-1 bg-white/10" />
            <span dir="auto">{ar ? 'أو الدخول يدويًا' : 'or sign in manually'}</span>
            <span className="h-px flex-1 bg-white/10" />
          </div>

          <form className="space-y-3" onSubmit={submit}>
            <label className="block text-[11px] font-semibold text-white/70">
              <span dir="auto">{ar ? 'البريد الإلكتروني' : 'Email'}</span>
              <input
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="mt-1 min-h-12 w-full rounded-xl border border-white/12 bg-white/[0.04] px-3 text-sm text-white placeholder:text-white/30 focus:border-violet/60 focus:outline-none"
                placeholder="you@company.com"
                dir="ltr"
              />
            </label>
            <label className="block text-[11px] font-semibold text-white/70">
              <span dir="auto">{ar ? 'كلمة المرور' : 'Password'}</span>
              <span className="relative mt-1 block">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="min-h-12 w-full rounded-xl border border-white/12 bg-white/[0.04] px-3 pe-11 text-sm text-white placeholder:text-white/30 focus:border-violet/60 focus:outline-none"
                  dir="ltr"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="absolute inset-y-0 end-0 grid w-11 place-items-center text-white/50 hover:text-white"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </span>
            </label>
            <label className="block text-[11px] font-semibold text-white/70">
              <span dir="auto">{ar ? 'عنوان الخدمة' : 'Service URL'}</span>
              <input
                value={service}
                onChange={(event) => setService(event.target.value)}
                className="mt-1 min-h-12 w-full rounded-xl border border-white/12 bg-white/[0.04] px-3 text-[11px] text-white/80 focus:border-violet/60 focus:outline-none"
                dir="ltr"
              />
            </label>
            {error ? (
              <p className="rounded-xl border border-red-400/40 bg-red-400/10 px-3 py-2 text-[11px] text-red-300" dir="auto">{error}</p>
            ) : null}
            <button
              type="submit"
              disabled={busy || !email || !password}
              className="min-h-12 w-full rounded-xl border border-white/15 bg-white/[0.06] text-sm font-bold text-white transition hover:bg-white/[0.1] disabled:opacity-50"
            >
              {busy ? t('common.loading') : (ar ? 'دخول' : 'Sign in')}
            </button>
          </form>

          <p className="mt-4 text-center text-[10px] text-white/35" dir="auto">
            {ar ? 'الدخول العام مخصص لحساب العرض للقراءة فقط' : 'Public access is the read-only demo account'}
          </p>
        </div>
      </div>
    </div>
  )
}
