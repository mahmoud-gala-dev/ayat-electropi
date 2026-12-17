import { useEffect, useState } from 'react'
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import AppShell from './components/AppShell'
import Splash, { type SplashStep } from './components/Splash'
import { ContextMenuProvider } from './components/ContextMenu'
import { SelectionMenu } from './components/SelectionMenu'
import { api, getToken } from './api/client'
import { useI18n } from './i18n'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import NewResearch from './pages/NewResearch'
import ResearchProgress from './pages/ResearchProgress'
import CompanyProfile from './pages/CompanyProfile'
import History from './pages/History'
import Compare from './pages/Compare'
import KnowledgeBase from './pages/KnowledgeBase'
import Matching from './pages/Matching'
import Contacts from './pages/Contacts'
import Opportunities from './pages/Opportunities'
import Strategist from './pages/Strategist'
import Reports from './pages/Reports'
import Settings from './pages/Settings'
import Usage from './pages/Usage'
import Audit from './pages/Audit'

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
    const started = performance.now()
    const mark = (key: string, value: number) => {
      if (cancelled) return
      setSteps((current) => current.map((step) => (step.key === key ? { ...step, done: true } : step)))
      setProgress(value)
    }
    // The steps are real work; pacing only gives each one long enough on screen to be read.
    const pace = async (untilMs: number) => {
      const elapsed = performance.now() - started
      if (elapsed < untilMs) await new Promise((resolve) => setTimeout(resolve, untilMs - elapsed))
    }
    ;(async () => {
      try {
        await api.health()
      } catch {
        /* the login screen reports an unreachable service */
      }
      await pace(600)
      mark('connect', 40)
      if (getToken()) {
        try {
          await api.me()
        } catch {
          /* handled by the router */
        }
      }
      await pace(1150)
      mark('session', 70)
      try {
        await api.meta()
      } catch {
        /* meta is optional for startup */
      }
      await pace(1700)
      mark('catalogue', 100)
      // Hold the finished splash briefly so it is always seen, cold start or warm.
      await pace(2100)
      if (!cancelled) setReady(true)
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
      <SelectionMenu />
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
                  <Route path="/companies/:companyId" element={<CompanyProfile />} />
                  <Route path="/history" element={<History />} />
                  <Route path="/compare" element={<Compare />} />
                  <Route path="/kb" element={<KnowledgeBase />} />
                  <Route path="/matching" element={<Matching />} />
                  <Route path="/contacts" element={<Contacts />} />
                  <Route path="/opportunities" element={<Opportunities />} />
                  <Route path="/strategist" element={<Strategist />} />
                  <Route path="/reports" element={<Reports />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="/usage" element={<Usage />} />
                  <Route path="/audit" element={<Audit />} />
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
