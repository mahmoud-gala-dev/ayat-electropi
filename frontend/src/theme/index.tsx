import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { getTheme, setTheme as persistTheme } from '../api/client'

type Theme = 'light' | 'dark' | 'system'

interface ThemeValue {
  theme: Theme
  resolved: 'light' | 'dark'
  setTheme: (theme: Theme) => void
  toggle: () => void
}

const ThemeContext = createContext<ThemeValue>({
  theme: 'dark',
  resolved: 'dark',
  setTheme: () => undefined,
  toggle: () => undefined
})

function resolve(theme: Theme): 'light' | 'dark' {
  if (theme === 'system') {
    return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
  }
  return theme
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(getTheme())
  const [resolved, setResolved] = useState<'light' | 'dark'>(resolve(getTheme()))

  useEffect(() => {
    const next = resolve(theme)
    setResolved(next)
    document.documentElement.dataset.theme = next
    persistTheme(theme)
  }, [theme])

  useEffect(() => {
    if (theme !== 'system') return
    const media = window.matchMedia('(prefers-color-scheme: light)')
    const handler = () => setResolved(media.matches ? 'light' : 'dark')
    media.addEventListener('change', handler)
    return () => media.removeEventListener('change', handler)
  }, [theme])

  const setTheme = useCallback((next: Theme) => setThemeState(next), [])
  const toggle = useCallback(() => setThemeState((current) => (resolve(current) === 'dark' ? 'light' : 'dark')), [])

  const value = useMemo(() => ({ theme, resolved, setTheme, toggle }), [theme, resolved, setTheme, toggle])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeValue {
  return useContext(ThemeContext)
}
