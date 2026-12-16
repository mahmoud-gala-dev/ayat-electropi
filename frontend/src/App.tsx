import { useEffect, useState } from 'react'
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import AppShell from './components/AppShell'
import Splash, { type SplashStep } from './components/Splash'
import { ContextMenuProvider } from './components/ContextMenu'
import { api, getToken } from './api/client'
import { useI18n } from './i18n'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import NewResearch from './pages/NewResearch'
import ResearchProgress from './pages/ResearchProgress'

function useStartup() {
  const [steps, setSteps] = useState<SplashStep[]>([
    { key: 'connect', ar: 'الاتصال بالخدمة', en: 'Connecting to the service', done: false },
    { key: 'session', ar: 'التحقق من الجلسة', en: 'Checking your session', done: false },
    { key: 'catalogue', ar: 'تحميل قائمة القدرات', en: 'Loading capabilities', done: false }
  ])
  const [progress, setProgress] = useState(6)
  const [ready, setReady] = useState(false)
  const [skipped, setSkipped] = useState(false)

  useEffect(() => {
    let cancelled = false
    const mark = (key: string, value: number) => {
      if (cancelled) return
      setSteps((current) => current.map((step) => (step.key === key ? { ...step, done: true } : step)))
      setProgress(value)
    }
    ;(async () => {
      try {
        await api.health()
        mark('connect', 40)
      } catch {
        mark('connect', 40)
      }
      if (getToken()) {
        try {
          await api.me()
        } catch {
          /* handled by the router */
        }
      }
      mark('session', 70)
      try {
        await api.meta()
      } catch {
        /* meta is optional for startup */
      }
      mark('catalogue', 100)
      if (!cancelled) {
        setTimeout(() => setReady(true), 420)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  return { steps, progress, ready: ready || skipped, skip: () => setSkipped(true) }
}

function Protected({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate()
  const [checked, setChecked] = useState(false)
  useEffect(() => {
    if (!getToken()) navigate('/login', { replace: true })
    setChecked(true)
    const onUnauthorized = () => navigate('/login', { replace: true })
    window.addEventListener('ayat:unauthorized', onUnauthorized)
    return () => window.removeEventListener('ayat:unauthorized', onUnauthorized)
  }, [navigate])
  if (!checked && !getToken()) return null
  return <>{children}</>
}

export default function App() {
  const { locale } = useI18n()
  const { steps, progress, ready, skip } = useStartup()

  if (!ready) return <Splash steps={steps} progress={progress} onSkip={skip} />

  return (
    <ContextMenuProvider locale={locale}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          path="/*"
          element={
            <Protected>
              <AppShell>
                <Routes>
                  <Route path="/" element={<Dashboard />} />
                  <Route path="/research/new" element={<NewResearch />} />
                  <Route path="/research/:runId" element={<ResearchProgress />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </AppShell>
            </Protected>
          }
        />
      </Routes>
    </ContextMenuProvider>
  )
}
