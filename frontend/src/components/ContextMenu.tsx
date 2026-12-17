import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { clsx } from 'clsx'

export interface MenuItem {
  id: string
  ar: string
  en: string
  danger?: boolean
  disabled?: boolean
  /** Only for a shortcut that is really bound; nothing is bound today, so nothing shows. */
  hint?: string
  /** Items sharing a section sit together; a divider appears where the section changes. */
  section?: string
  action: () => void
}

interface MenuState {
  x: number
  y: number
  items: MenuItem[]
}

type MenuTrigger = { clientX: number; clientY: number; preventDefault?: () => void; stopPropagation?: () => void }

interface ContextMenuValue {
  open: (event: MenuTrigger, items: MenuItem[]) => void
  close: () => void
}

// The global menu is short on purpose: three groups, each opening its own submenu, instead of one
// long column that has to scroll.
const GROUPS: { key: string; ar: string; en: string }[] = [
  { key: 'nav', ar: 'التنقل', en: 'Navigation' },
  { key: 'page', ar: 'الصفحة', en: 'Page' },
  { key: 'app', ar: 'التطبيق', en: 'App' }
]
const GROUP_KEYS = new Set(GROUPS.map((group) => group.key))

const ContextMenuContext = createContext<ContextMenuValue>({ open: () => undefined, close: () => undefined })

export function ContextMenuProvider({ children, locale }: { children: React.ReactNode; locale: 'ar' | 'en' }) {
  const [state, setState] = useState<MenuState | null>(null)
  const [openGroup, setOpenGroup] = useState<string | null>(null)
  const [subPos, setSubPos] = useState<{ top: number; left: number } | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const subRef = useRef<HTMLDivElement | null>(null)

  const close = useCallback(() => {
    setState(null)
    setOpenGroup(null)
    setSubPos(null)
  }, [])

  const open = useCallback((event: MenuTrigger, items: MenuItem[]) => {
    if (!items.length) return
    event.preventDefault?.()
    event.stopPropagation?.()
    setState({ x: event.clientX, y: event.clientY, items })
  }, [])

  useEffect(() => {
    if (!state) return
    const onPointerDown = (event: MouseEvent) => {
      const node = event.target as Node
      const inside = (menuRef.current && menuRef.current.contains(node))
        || (subRef.current && subRef.current.contains(node))
      if (!inside) close()
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (openGroup) { setOpenGroup(null); setSubPos(null); return }
        close()
        return
      }
      if (!menuRef.current) return
      const buttons = Array.from(menuRef.current.querySelectorAll<HTMLButtonElement>('button:not([disabled])'))
      const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        buttons[(index + 1) % buttons.length]?.focus()
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault()
        buttons[(index - 1 + buttons.length) % buttons.length]?.focus()
      }
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [state, openGroup, close])

  useEffect(() => {
    const block = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null
      if (target?.closest('[data-native-menu="true"]')) return
      if (target?.closest('input, textarea, [contenteditable="true"]')) return
      if (target?.closest('[data-ctx]')) return
      event.preventDefault()
    }
    document.addEventListener('contextmenu', block)
    return () => document.removeEventListener('contextmenu', block)
  }, [])

  useEffect(() => {
    if (!state) return
    const first = menuRef.current?.querySelector<HTMLButtonElement>('button:not([disabled])')
    first?.focus()
  }, [state])

  const value = useMemo<ContextMenuValue>(() => ({ open, close }), [open, close])

  return (
    <ContextMenuContext.Provider value={value}>
      {children}
      {state ? (() => {
        const grouped = state.items.some((item) => item.section && GROUP_KEYS.has(item.section))
        const row = (item: MenuItem) => (
          <button
            key={item.id}
            role="menuitem"
            disabled={item.disabled}
            onClick={() => { close(); item.action() }}
            className={clsx(
              'flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-start text-xs font-semibold transition',
              item.danger ? 'text-bad hover:bg-bad/15' : 'text-ink hover:bg-white/10',
              item.disabled && 'cursor-not-allowed opacity-40'
            )}
          >
            <span>{locale === 'ar' ? item.ar : item.en}</span>
            {item.hint ? <span className="text-[9px] font-semibold uppercase tracking-wide text-muted">{item.hint}</span> : null}
          </button>
        )
        const openSub = (key: string, element: HTMLElement) => {
          const rect = element.getBoundingClientRect()
          const width = 232
          const flip = window.innerWidth - rect.right < width + 12
          const left = flip ? Math.max(8, rect.left - width - 6) : rect.right + 6
          const count = state.items.filter((item) => item.section === key).length
          const height = Math.min(count * 38 + 16, window.innerHeight - 16)
          const top = Math.max(8, Math.min(rect.top - 6, window.innerHeight - height - 8))
          setOpenGroup(key)
          setSubPos({ top, left })
        }
        return (
          <>
            <div
              ref={menuRef}
              role="menu"
              aria-label={locale === 'ar' ? 'قائمة السياق' : 'Context menu'}
              className="fixed z-[120] w-[210px] max-w-[calc(100vw-16px)] rounded-xl border border-line bg-panelSolid p-1 shadow-none"
              style={{
                top: Math.max(8, Math.min(state.y, window.innerHeight - (grouped ? 170 : 320))),
                left: Math.max(8, Math.min(state.x, window.innerWidth - 218))
              }}
            >
              {grouped ? GROUPS.filter((group) => state.items.some((item) => item.section === group.key)).map((group) => (
                <button
                  key={group.key}
                  role="menuitem"
                  aria-haspopup="menu"
                  aria-expanded={openGroup === group.key}
                  onMouseEnter={(event) => openSub(group.key, event.currentTarget)}
                  onFocus={(event) => openSub(group.key, event.currentTarget)}
                  onClick={(event) => openSub(group.key, event.currentTarget)}
                  onKeyDown={(event) => {
                    if (event.key === 'ArrowRight' || event.key === 'Enter') {
                      event.preventDefault()
                      openSub(group.key, event.currentTarget)
                      window.setTimeout(() => {
                        subRef.current?.querySelector<HTMLButtonElement>('button:not([disabled])')?.focus()
                      }, 0)
                    }
                  }}
                  className={clsx(
                    'flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-start text-xs font-semibold transition',
                    openGroup === group.key ? 'bg-white/10 text-ink' : 'text-ink hover:bg-white/10'
                  )}
                >
                  <span>{locale === 'ar' ? group.ar : group.en}</span>
                  <span className="text-muted" aria-hidden>{locale === 'ar' ? '‹' : '›'}</span>
                </button>
              )) : state.items.map((item, index) => (
                <div key={item.id}>
                  {(item.danger && index > 0 && !state.items[index - 1].danger)
                    || (index > 0 && item.section !== state.items[index - 1].section)
                    ? <div className="my-1 h-px bg-line" /> : null}
                  {row(item)}
                </div>
              ))}
            </div>
            {grouped && openGroup && subPos ? (
              <div
                ref={subRef}
                role="menu"
                aria-label={locale === 'ar' ? 'قائمة فرعية' : 'Submenu'}
                className="menu-scroll fixed z-[121] w-[232px] max-w-[calc(100vw-16px)] overflow-y-auto overscroll-contain rounded-xl border border-line bg-panelSolid p-1 shadow-none"
                style={{ top: subPos.top, left: subPos.left, maxHeight: window.innerHeight - 16 }}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowLeft') {
                    event.preventDefault()
                    setOpenGroup(null)
                    setSubPos(null)
                  }
                }}
              >
                {state.items.filter((item) => item.section === openGroup).map((item) => row(item))}
              </div>
            ) : null}
          </>
        )
      })() : null}
    </ContextMenuContext.Provider>
  )
}

export function useContextMenu(): ContextMenuValue {
  return useContext(ContextMenuContext)
}

/** Props helper: attach a context menu to any row/card/field, by right click or by long press on touch. */
export function useContextTarget(items: MenuItem[]) {
  const { open } = useContextMenu()
  const timer = useRef<number | null>(null)
  const origin = useRef<{ x: number; y: number } | null>(null)

  const cancel = useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current)
      timer.current = null
    }
    origin.current = null
  }, [])

  useEffect(() => cancel, [cancel])

  const onPointerDown = (event: React.PointerEvent) => {
    if (event.pointerType === 'mouse') return
    cancel()
    origin.current = { x: event.clientX, y: event.clientY }
    timer.current = window.setTimeout(() => {
      const point = origin.current
      timer.current = null
      if (!point) return
      open({ clientX: point.x, clientY: point.y }, items)
    }, 550)
  }

  const onPointerMove = (event: React.PointerEvent) => {
    const point = origin.current
    if (!point) return
    if (Math.abs(event.clientX - point.x) > 12 || Math.abs(event.clientY - point.y) > 12) cancel()
  }

  return {
    'data-ctx': 'true',
    onContextMenu: (event: React.MouseEvent) => open(event, items),
    onPointerDown,
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerMove,
    onPointerLeave: cancel
  }
}
