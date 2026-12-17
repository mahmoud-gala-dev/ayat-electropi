/**
 * The right-click menu for selected text: copy it, or take it straight to the knowledge base.
 *
 * It only offers itself when there is a real selection outside an editable field and outside an
 * element that already has its own menu, so it never fights the row menus or the browser's own menu
 * inside inputs.
 */
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useContextMenu } from './ContextMenu'
import { copyText } from './clipboard'
import { useI18n } from '../i18n'

export function SelectionMenu() {
  const { open } = useContextMenu()
  const navigate = useNavigate()
  const { locale } = useI18n()

  useEffect(() => {
    const onContextMenu = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null
      if (target?.closest('input, textarea, [contenteditable="true"]')) return
      const text = (window.getSelection()?.toString() || '').trim()
      if (text.length < 2) return
      // A real selection wins over whatever row menu sits under it: take the event in the capture
      // phase and stop it before the row or page menu opens its own.
      event.stopPropagation()
      event.preventDefault()
      open({ clientX: event.clientX, clientY: event.clientY, preventDefault: () => event.preventDefault() }, [
        { id: 'copy', ar: 'نسخ المحدد', en: 'Copy selection', action: () => copyText(text) },
        {
          id: 'search',
          ar: 'ابحث في القاعدة المعرفية',
          en: 'Search the knowledge base',
          action: () => navigate(`/kb?q=${encodeURIComponent(text.slice(0, 160))}`),
        },
      ])
    }
    document.addEventListener('contextmenu', onContextMenu, true)
    return () => document.removeEventListener('contextmenu', onContextMenu, true)
  }, [open, navigate, locale])

  return null
}
