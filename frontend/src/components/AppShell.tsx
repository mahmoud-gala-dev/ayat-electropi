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
  { to: '/reports', key: 'nav.reports', icon: BarChart3 }
]

/**
 * The three utility destinations live in the top toolbar, not the sidebar: they are app housekeeping
 * rather than a section of the product. Same page, same actions, one click from every screen.
 */
const TOOLBAR_NAV = [
  { to: '/audit', key: 'nav.audit', icon: Activity },
  { to: '/usage', key: 'nav.usage', icon: Wallet },
  { to: '/settings', key: 'nav.settings', icon: Settings }
]

/**
 * The second line of a nav item repeats the label in the other language. An Arabic screen keeps it
 * Arabic, so the second line only appears for an English reader.
 */
function otherLabel(key: string, locale: 'ar' | 'en'): string {
  if (locale === 'ar') return ''
  const entry = LABELS[key]
  return entry ? entry[0] : ''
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
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [user, setUser] = useState<any>(null)
  const { open } = useContextMenu()

  useEffect(() => {
    api.me().then(setUser).catch(() => setUser(null))
  }, [])

  useEffect(() => setDrawer(false), [location.pathname])

  // Alt+1..9 and Alt+0 jump to the main areas. The menu only prints a shortcut that is bound here.
  const shortcuts: { keys: string; to: string }[] = [
    { keys: 'Alt+1', to: '/' },
    { keys: 'Alt+2', to: '/research/new' },
    { keys: 'Alt+3', to: '/history' },
    { keys: 'Alt+4', to: '/kb' },
    { keys: 'Alt+5', to: '/matching' },
    { keys: 'Alt+6', to: '/contacts' },
    { keys: 'Alt+7', to: '/opportunities' },
    { keys: 'Alt+8', to: '/strategist' },
    { keys: 'Alt+9', to: '/reports' },
    { keys: 'Alt+0', to: '/settings' }
  ]

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey) return
      const target = event.target as HTMLElement | null
      if (target?.closest('input, textarea, [contenteditable="true"]')) return
      const match = shortcuts.find((entry) => entry.keys === `Alt+${event.key}`)
      if (!match) return
      event.preventDefault()
      navigate(match.to)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate])

  const globalMenu = (event: React.MouseEvent) => {
    const underCursor = (event.target as HTMLElement | null)?.closest('[data-row]') as HTMLElement | null
    const reference = underCursor?.innerText?.trim().split('\n').slice(0, 2).join(' · ').slice(0, 120) || ''
    open(event, [
      ...NAV.filter((item) => item.to !== '/settings').map((item, index) => ({
        id: `go-${item.to}`,
        ar: LABELS[item.key]?.[0] || item.to,
        en: LABELS[item.key]?.[1] || item.to,
        section: 'nav',
        hint: shortcuts[index]?.keys,
        action: () => navigate(item.to)
      })),
      {
        id: 'copy-link', ar: 'نسخ رابط الصفحة', en: 'Copy page link', section: 'page',
        action: () => { void navigator.clipboard?.writeText(window.location.href) }
      },
      ...(reference ? [{
        id: 'copy-ref', ar: 'نسخ مرجع العنصر', en: 'Copy this item reference', section: 'page',
        action: () => { void navigator.clipboard?.writeText(`${reference} — ${window.location.href}`) }
      }] : []),
      { id: 'reload', ar: 'تحديث هذه الصفحة', en: 'Refresh this view', section: 'page',
        action: () => window.location.reload() },
      { id: 'print', ar: 'طباعة الصفحة', en: 'Print this page', section: 'page',
        action: () => window.print() },
      { id: 'top', ar: 'إلى الأعلى', en: 'Back to top', section: 'page',
        action: () => window.scrollTo({ top: 0, behavior: 'smooth' }) },
      { id: 'lang', ar: locale === 'ar' ? 'التبديل إلى الإنجليزية' : 'التبديل إلى العربية',
        en: locale === 'ar' ? 'Switch to Arabic' : 'Switch to English', section: 'app',
        action: () => setLocale(locale === 'ar' ? 'en' : 'ar') },
      { id: 'theme', ar: resolved === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن',
        en: resolved === 'dark' ? 'Light mode' : 'Dark mode', section: 'app',
        action: toggle },
      { id: 'shortcuts', ar: 'اختصارات لوحة المفاتيح', en: 'Keyboard shortcuts', section: 'app',
        action: () => setShortcutsOpen(true) },
      { id: 'settings', ar: 'الإعدادات', en: 'Settings', section: 'app', hint: 'Alt+0',
        action: () => navigate('/settings') },
      {
        id: 'logout', ar: 'تسجيل الخروج', en: 'Sign out', danger: true,
        action: () => {
          setToken(null)
          navigate('/login')
        }
      }
    ])
  }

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
          'fixed inset-y-0 z-40 w-[304px] shrink-0 border-e border-line bg-bg2/95 p-3.5 backdrop-blur transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 xl:w-[332px] xl:p-4',
          'start-0',
          drawer ? 'translate-x-0' : locale === 'ar' ? 'translate-x-full lg:translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
        {...sidebarTarget}
        aria-label={t('nav.dashboard')}
      >
        <div className="mb-4 flex items-center justify-between px-1.5">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-violet to-cyan text-xl font-black text-white shadow-glow">A</span>
            <span className="min-w-0">
              <span className="block text-sm font-extrabold leading-4 tracking-wide">AYAT</span>
              <span className="block text-[11px] tracking-[0.2em] text-muted">ELECTROPI</span>
              <span className="mt-1 inline-block rounded-full border border-line px-1.5 py-px text-[8px] font-bold text-muted">v1.0</span>
            </span>
          </Link>
          <button className="lg:hidden" onClick={() => setDrawer(false)} aria-label="close menu"><X size={18} /></button>
        </div>

        <nav className="scroll-thin max-h-[calc(100vh-232px)] space-y-1.5 overflow-y-auto pe-1">
          {NAV.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  clsx(
                    'flex items-center gap-3.5 rounded-2xl px-3.5 py-2.5 text-[13px] font-semibold transition xl:px-4 xl:py-3 xl:text-sm',
                    isActive ? 'btn-primary text-white shadow-glow' : 'text-muted hover:bg-white/5 hover:text-ink'
                  )
                }
              >
                <Icon size={19} className="shrink-0" />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate">{t(item.key)}</span>
                  <span className="truncate text-[10px] font-medium uppercase tracking-[0.1em] opacity-70">{otherLabel(item.key, locale)}</span>
                </span>
              </NavLink>
            )
          })}
        </nav>

        <div className="absolute bottom-3 start-3.5 end-3.5 rounded-2xl border border-line bg-white/[0.03] p-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet to-cyan text-[12px] font-black text-white">
              {(user?.full_name || user?.email || 'A').slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[12px] font-bold text-ink">{locale === 'ar' ? 'مسؤول تطوير الأعمال' : 'Business Development Lead'}</p>
              <p className="truncate text-[9px] uppercase tracking-[0.1em] text-muted">{locale === 'ar' ? 'مساحة عمل ذكاء المبيعات' : 'B2B Sales Intelligence Workspace'}</p>
            </div>
          </div>
          <p className="mt-2 truncate text-[10px] text-muted">{user?.email || '—'}</p>
          <div className="mt-1 flex items-center justify-between gap-2 text-[9px] text-muted/80">
            <span>{locale === 'ar' ? 'إصدار' : 'build'} {typeof __BUILD_STAMP__ === 'string' ? __BUILD_STAMP__ : 'dev'}</span>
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
            <p className="hidden truncate text-[10px] uppercase tracking-[0.12em] text-muted xl:block">{locale === 'ar' ? 'ذكاء الشركات وفرص البيع' : 'AI-Powered Company Intelligence & Sales Opportunities'}</p>
          </div>
          <div className="flex items-center gap-1 rounded-xl border border-line p-0.5 text-[11px]">
            <button onClick={() => setLocale('en')} className={clsx('min-h-11 min-w-11 rounded-lg px-2', locale === 'en' ? 'btn-primary' : 'text-muted')}>EN</button>
            <button onClick={() => setLocale('ar')} className={clsx('min-h-11 min-w-11 rounded-lg px-2', locale === 'ar' ? 'btn-primary' : 'text-muted')}>عربي</button>
          </div>
          <button onClick={toggle} className="grid min-h-11 min-w-11 place-items-center rounded-xl border border-line p-1.5" aria-label={locale === 'ar' ? 'تبديل الوضع' : 'Toggle theme'} title={locale === 'ar' ? 'الوضع الفاتح أو الداكن' : 'Light or dark mode'}>
            {resolved === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <div className="flex items-center gap-1">
            {TOOLBAR_NAV.map((item) => {
              const Icon = item.icon
              const label = LABELS[item.key]?.[locale === 'ar' ? 0 : 1] || item.to
              const active = location.pathname === item.to
              return (
                <button
                  key={item.to}
                  type="button"
                  onClick={() => navigate(item.to)}
                  title={label}
                  aria-label={label}
                  aria-current={active ? 'page' : undefined}
                  className={clsx(
                    'flex min-h-11 items-center gap-1.5 rounded-xl border border-line px-2 text-[11px] font-semibold transition',
                    active ? 'btn-primary text-white' : 'text-muted hover:text-ink'
                  )}
                >
                  <Icon size={16} className="shrink-0" />
                  <span className="hidden xl:inline">{label}</span>
                </button>
              )
            })}
          </div>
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
          onContextMenu={globalMenu}
        >
          {children}
        </main>
      </div>

      {shortcutsOpen ? (
        <div className="fixed inset-0 z-[130] grid place-items-center bg-black/60 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-2xl border border-line bg-panelSolid p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold">
                {locale === 'ar' ? 'اختصارات لوحة المفاتيح' : 'Keyboard shortcuts'}
              </h2>
              <button onClick={() => setShortcutsOpen(false)} className="rounded-lg px-2 py-1 text-xs text-muted hover:text-ink" aria-label="close">✕</button>
            </div>
            <ul className="mt-3 space-y-1 text-[11px]">
              {shortcuts.map((entry) => (
                <li key={entry.keys} className="flex items-center justify-between gap-3 rounded-lg bg-white/[0.03] px-2 py-1">
                  <span>{LABELS[[...NAV, ...TOOLBAR_NAV].find((nav) => nav.to === entry.to)?.key || '']?.[locale === 'ar' ? 0 : 1] || entry.to}</span>
                  <kbd className="rounded border border-line px-1.5 py-0.5 text-[10px] font-bold text-muted" dir="ltr">{entry.keys}</kbd>
                </li>
              ))}
              <li className="flex items-center justify-between gap-3 rounded-lg bg-white/[0.03] px-2 py-1">
                <span>{locale === 'ar' ? 'إغلاق القائمة' : 'Close a menu'}</span>
                <kbd className="rounded border border-line px-1.5 py-0.5 text-[10px] font-bold text-muted" dir="ltr">Esc</kbd>
              </li>
            </ul>
          </div>
        </div>
      ) : null}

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
