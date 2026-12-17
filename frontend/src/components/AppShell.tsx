import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  Activity, BarChart3, Building2, FileText, History, LayoutDashboard, LogOut, Menu, Moon,
  Settings, Sparkles, Sun, Users, X, GitCompareArrows, Wallet, Target
} from 'lucide-react'
import { clsx } from 'clsx'
import { useI18n } from '../i18n'
import { useTheme } from '../theme'
import { api, setToken } from '../api/client'
import { useContextMenu, useContextTarget } from './ContextMenu'

const NAV = [
  { to: '/', key: 'nav.dashboard', icon: LayoutDashboard },
  { to: '/research/new', key: 'nav.research', icon: Building2 },
  { to: '/history', key: 'nav.history', icon: History },
  { to: '/kb', key: 'nav.knowledge', icon: FileText },
  { to: '/matching', key: 'nav.matching', icon: GitCompareArrows },
  { to: '/contacts', key: 'nav.contacts', icon: Users },
  { to: '/opportunities', key: 'nav.opportunities', icon: Target },
  { to: '/strategist', key: 'nav.strategist', icon: Sparkles },
  { to: '/reports', key: 'nav.reports', icon: BarChart3 },
  { to: '/usage', key: 'nav.usage', icon: Wallet },
  { to: '/audit', key: 'nav.audit', icon: Activity },
  { to: '/settings', key: 'nav.settings', icon: Settings }
]

/** The second line of every nav item is the same label in the other language. */
function otherLabel(key: string, locale: 'ar' | 'en'): string {
  const entry = LABELS[key]
  if (!entry) return ''
  return locale === 'ar' ? entry[1] : entry[0]
}

const LABELS: Record<string, [string, string]> = {
  'nav.dashboard': ['الرئيسية', 'Dashboard'],
  'nav.research': ['بحث عن شركة', 'Company Research'],
  'nav.history': ['سجل الأبحاث', 'Research History'],
  'nav.knowledge': ['القاعدة المعرفية', 'Knowledge Base'],
  'nav.matching': ['المقارنة والتحليل', 'AI Matching'],
  'nav.contacts': ['جهات الاتصال', 'Contacts'],
  'nav.opportunities': ['الفرص البيعية', 'Sales Opportunities'],
  'nav.strategist': ['الاستراتيجية البيعية', 'Sales Strategist'],
  'nav.reports': ['التقارير والتصدير', 'Reports & Export'],
  'nav.usage': ['الاستخدام والتكلفة', 'Usage & Cost'],
  'nav.audit': ['سجل النشاط', 'Activity & Audit'],
  'nav.settings': ['الإعدادات', 'Settings']
}

const BOTTOM_NAV = [
  { to: '/', ar: 'الرئيسية', en: 'Home', icon: LayoutDashboard },
  { to: '/research/new', ar: 'بحث', en: 'Research', icon: Building2 },
  { to: '/matching', ar: 'مطابقة', en: 'Matching', icon: GitCompareArrows },
  { to: '/contacts', ar: 'اتصال', en: 'Contacts', icon: Users }
]

export default function AppShell({ children }: { children: React.ReactNode }) {
  const { t, locale, setLocale } = useI18n()
  const { resolved, toggle } = useTheme()
  const navigate = useNavigate()
  const location = useLocation()
  const [drawer, setDrawer] = useState(false)
  const [user, setUser] = useState<any>(null)
  const { open } = useContextMenu()

  useEffect(() => {
    api.me().then(setUser).catch(() => setUser(null))
  }, [])

  useEffect(() => setDrawer(false), [location.pathname])

  const sidebarItems = [
    { id: 'refresh', ar: 'تحديث', en: 'Refresh', action: () => window.location.reload() },
    { id: 'new', ar: 'بحث جديد', en: 'New research', action: () => navigate('/research/new') },
    { id: 'settings', ar: 'الإعدادات', en: 'Settings', action: () => navigate('/settings') },
    {
      id: 'logout', ar: 'تسجيل الخروج', en: 'Sign out', danger: true,
      action: () => {
        setToken(null)
        navigate('/login')
      }
    }
  ]
  const sidebarTarget = useContextTarget(sidebarItems)

  const logout = () => {
    setToken(null)
    navigate('/login')
  }

  return (
    <div className="flex min-h-screen">
      <aside
        className={clsx(
          'fixed inset-y-0 z-40 w-[272px] shrink-0 border-e border-line bg-bg2/95 p-3 backdrop-blur transition-transform lg:static lg:translate-x-0',
          'start-0',
          drawer ? 'translate-x-0' : locale === 'ar' ? 'translate-x-full lg:translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
        {...sidebarTarget}
        aria-label={t('nav.dashboard')}
      >
        <div className="mb-4 flex items-center justify-between px-1">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-violet to-cyan text-lg font-black text-white shadow-glow">A</span>
            <span className="min-w-0">
              <span className="block text-[13px] font-extrabold leading-4 tracking-wide">AYAT</span>
              <span className="block text-[10px] tracking-[0.2em] text-muted">ELECTROPI</span>
              <span className="mt-1 inline-block rounded-full border border-line px-1.5 py-px text-[8px] font-bold text-muted">v1.0</span>
            </span>
          </Link>
          <button className="lg:hidden" onClick={() => setDrawer(false)} aria-label="close menu"><X size={18} /></button>
        </div>

        <nav className="scroll-thin max-h-[calc(100vh-190px)] space-y-1 overflow-y-auto">
          {NAV.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  clsx(
                    'flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold transition',
                    isActive ? 'btn-primary text-white shadow-glow' : 'text-muted hover:bg-white/5 hover:text-ink'
                  )
                }
              >
                <Icon size={16} />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate">{t(item.key)}</span>
                  <span className="truncate text-[9px] font-medium uppercase tracking-[0.1em] opacity-70">{otherLabel(item.key, locale)}</span>
                </span>
              </NavLink>
            )
          })}
        </nav>

        <div className="absolute bottom-3 start-3 end-3 rounded-xl border border-line bg-white/[0.03] p-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet to-cyan text-[11px] font-black text-white">
              {(user?.full_name || user?.email || 'A').slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-bold text-ink">{locale === 'ar' ? 'مسؤول تطوير الأعمال' : 'Business Development Lead'}</p>
              <p className="truncate text-[9px] uppercase tracking-[0.1em] text-muted">{locale === 'ar' ? 'مساحة عمل ذكاء المبيعات' : 'B2B Sales Intelligence Workspace'}</p>
            </div>
          </div>
          <p className="mt-2 truncate text-[10px] text-muted">{user?.email || '—'}</p>
          <div className="mt-1 flex items-center justify-between gap-2 text-[9px] text-muted/80">
            <span>build {typeof __BUILD_STAMP__ === 'string' ? __BUILD_STAMP__ : 'dev'} UTC</span>
            <button className="flex items-center gap-1 text-bad" onClick={logout}><LogOut size={11} /> {locale === 'ar' ? 'خروج' : 'Sign out'}</button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-bg/95 px-3 py-2.5 backdrop-blur sm:px-5">
          <button className="grid min-h-11 min-w-11 place-items-center rounded-lg lg:hidden" onClick={() => setDrawer(true)} aria-label="open menu"><Menu size={20} /></button>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="grid h-2 w-2 shrink-0 place-items-center rounded-full bg-ok shadow-[0_0_8px_rgba(34,197,94,0.8)]" aria-hidden />
            <p className="truncate text-[11px] font-semibold tracking-[0.06em] text-ink">
              {locale === 'ar' ? 'مساحة عمل ذكاء المبيعات' : 'B2B Sales Intelligence Workspace'}
            </p>
            <p className="hidden truncate text-[10px] uppercase tracking-[0.12em] text-muted xl:block">AI-Powered Company Intelligence &amp; Sales Opportunities</p>
          </div>
          <div className="flex items-center gap-1 rounded-xl border border-line p-0.5 text-[11px]">
            <button onClick={() => setLocale('en')} className={clsx('min-h-11 min-w-11 rounded-lg px-2', locale === 'en' ? 'btn-primary' : 'text-muted')}>EN</button>
            <button onClick={() => setLocale('ar')} className={clsx('min-h-11 min-w-11 rounded-lg px-2', locale === 'ar' ? 'btn-primary' : 'text-muted')}>عربي</button>
          </div>
          <button onClick={toggle} className="grid min-h-11 min-w-11 place-items-center rounded-xl border border-line p-1.5" aria-label="toggle theme">
            {resolved === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          {window.ayatElectron?.isElectron ? (
            <div className="hidden items-center gap-1 sm:flex">
              <button onClick={() => window.ayatElectron?.minimize()} className="rounded-lg px-2 py-1 text-muted hover:text-ink" aria-label="minimize">—</button>
              <button onClick={() => window.ayatElectron?.maximize()} className="rounded-lg px-2 py-1 text-muted hover:text-ink" aria-label="maximize">▢</button>
              <button onClick={() => window.ayatElectron?.close()} className="rounded-lg px-2 py-1 text-bad" aria-label="close">✕</button>
            </div>
          ) : null}
        </header>

        <main
          className="min-w-0 flex-1 px-3 py-4 pb-24 sm:px-5 sm:py-5 lg:pb-5"
          onContextMenu={(event) => open(event, [
            { id: 'top', ar: 'إلى الأعلى', en: 'Back to top', action: () => window.scrollTo({ top: 0, behavior: 'smooth' }) },
            ...sidebarItems
          ])}
        >
          {children}
        </main>
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg2 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(0,0,0,0.35)] lg:hidden"
        aria-label={locale === 'ar' ? 'التنقل السريع' : 'Primary navigation'}
      >
        <div className="grid grid-cols-5">
          {BOTTOM_NAV.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  clsx(
                    'flex min-h-14 flex-col items-center justify-center gap-1 px-1 text-[10px] font-semibold transition',
                    isActive ? 'text-cyan' : 'text-muted'
                  )
                }
              >
                <Icon size={20} />
                <span className="w-full truncate text-center text-[9px] leading-3">{locale === 'ar' ? item.ar : item.en}</span>
              </NavLink>
            )
          })}
          <button
            onClick={() => setDrawer(true)}
            className="flex min-h-14 flex-col items-center justify-center gap-1 px-1 text-[10px] font-semibold text-muted"
            aria-label={locale === 'ar' ? 'كل الشاشات' : 'All screens'}
          >
            <Menu size={20} />
            <span className="w-full truncate text-center text-[9px] leading-3">{locale === 'ar' ? 'المزيد' : 'More'}</span>
          </button>
        </div>
      </nav>

      {drawer ? <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={() => setDrawer(false)} /> : null}
    </div>
  )
}
