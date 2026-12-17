/** Copy text to the clipboard, with a fallback for browsers that refuse the async API. */
export async function copyText(value: string): Promise<boolean> {
  const text = String(value ?? '')
  if (!text) return false
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const area = document.createElement('textarea')
      area.value = text
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      const ok = document.execCommand('copy')
      area.remove()
      return ok
    } catch {
      return false
    }
  }
}

/** A short reference for a document or record, used by "copy reference". */
export function referenceFor(parts: (string | number | null | undefined)[]): string {
  return parts.filter((part) => part !== null && part !== undefined && String(part).trim() !== '').join(' · ')
}
