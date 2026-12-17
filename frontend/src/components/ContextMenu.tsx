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

const ContextMenuContext = createContext<ContextMenuValue>({ open: () => undefined, close: () => undefined })

export function ContextMenuProvider({ children, locale }: { children: React.ReactNode; locale: 'ar' | 'en' }) {
  const [state, setState] = useState<MenuState | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)

  const close = useCallback(() => setState(null), [])

  const open = useCallback((event: MenuTrigger, items: MenuItem[]) => {
    if (!items.length) return
    event.preventDefault?.()
    event.stopPropagation?.()
    setState({ x: event.clientX, y: event.clientY, items })
  }, [])

  useEffect(() => {
    if (!state) return
    const onPointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) close()
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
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
  }, [state, close])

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
      {state ? (
        <div
          ref={menuRef}
          role="menu"
          aria-label={locale === 'ar' ? 'قائمة السياق' : 'Context menu'}
          className="fixed z-[120] w-[240px] max-w-[calc(100vw-16px)] overflow-y-auto overscroll-contain rounded-xl border border-line bg-panelSolid p-1 shadow-glow"
          style={{
            top: Math.max(8, Math.min(state.y, window.innerHeight - Math.min(320, window.innerHeight - 16))),
            left: Math.max(8, Math.min(state.x, window.innerWidth - 248)),
            maxHeight: Math.min(420, window.innerHeight - 16)
          }}
        >
          {state.items.map((item, index) => (
            <div key={item.id}>
              {(item.danger && index > 0 && !state.items[index - 1].danger)
                || (index > 0 && item.section !== state.items[index - 1].section)
                ? <div className="my-1 h-px bg-line" /> : null}
              <button
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  close()
                  item.action()
                }}
                className={clsx(
                  'flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-start text-xs font-semibold transition',
                  item.danger ? 'text-bad hover:bg-bad/15' : 'text-ink hover:bg-white/10',
                  item.disabled && 'cursor-not-allowed opacity-40'
                )}
              >
                <span>{locale === 'ar' ? item.ar : item.en}</span>
                {item.hint ? <span className="text-[9px] font-semibold uppercase tracking-wide text-muted">{item.hint}</span> : null}
              </button>
            </div>
          ))}
        </div>
      ) : null}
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
