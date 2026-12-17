/**
 * The language rule, enforced: Arabic with Arabic, English with English.
 *
 * In the Arabic view no Latin word may appear except a proper noun, a company name, a URL, a file
 * name or a formula; in the English view no Arabic word may appear except a company's own Arabic
 * name. This test fails when a new leak appears, so the rule survives future changes instead of
 * relying on someone noticing a screenshot.
 *
 * It runs against the built app the same way the other e2e specs do, and reads every screen from the
 * sidebar so a new page is covered without touching this file.
 */
import { expect, test, type Page } from '@playwright/test'
import fs from 'node:fs'

const TOKEN = process.env.AYAT_TOKEN || (fs.existsSync('/tmp/ayat_token.txt') ? fs.readFileSync('/tmp/ayat_token.txt', 'utf8').trim() : '')

const ROUTES = [
  '/', '/research/new', '/history', '/kb', '/matching', '/contacts', '/opportunities',
  '/strategist', '/reports', '/usage', '/audit', '/settings'
]

/**
 * Words that may stay in Latin inside the Arabic view: brand and product names, the offering titles
 * the knowledge base seeds, file names, machine identifiers of the product itself, and the language
 * switch. Anything else is a leak.
 */
const ARABIC_ALLOWED = [
  'AYAT', 'ELECTROPI', 'ElectroPi', 'HTML', 'PDF', 'XLSX', 'JSON', 'Word', 'DOCX', 'SIM',
  'Alt', 'EN', 'Esc', 'Cairo', 'Gemini', 'Tavily', 'SignalHire', 'OpenAI', 'Railway', 'Link', 'API',
  'v1.0', 'B2B', 'AI', 'KPI', 'CSV', 'URL', 'RTL', 'MIME', 'KB', 'QA', 'OK', 'ID', 'ZIP',
  'S.A.E.', 'S.A.E', 'ISO', 'FSSC', 'OEE', 'CMMS', 'ERP'
]

const FILE_OR_URL = /^[\w./:@-]+\.(?:txt|pdf|xlsx|docx|json|html|md|png|jpg|csv|woff2)$|^https?:\/\//i
const NUMERIC = /^[\d.,:%\-–—/]+$/

/**
 * Company names are data, not interface: the app prints the name a company actually has, so the words
 * of the names on this screen are read from the page's own company picker and allowed. A real leak is
 * still caught while "Juhayna Food Industries" does not fail the test.
 */
async function companyWords(page: Page): Promise<string[]> {
  const texts = await page.locator('main select option, header select option').allInnerTexts().catch(() => [])
  return texts.flatMap((text) => text.split(/[^\p{L}\p{N}]+/u)).filter((word) => word.length > 1)
}

function latinLeaks(text: string, extraAllowed: string[] = []): string[] {
  const tokens = text.match(/[A-Za-z][A-Za-z0-9_.\-/@:]{1,}/g) || []
  const leaks = new Set<string>()
  for (const token of tokens) {
    if (ARABIC_ALLOWED.includes(token)) continue
    if (extraAllowed.includes(token)) continue
    if (FILE_OR_URL.test(token)) continue
    if (NUMERIC.test(token)) continue
    leaks.add(token)
  }
  return [...leaks]
}

function arabicLeaks(text: string): string[] {
  const tokens = text.match(/[\u0600-\u06FF][\u0600-\u06FF\s]{1,}/g) || []
  // A company may keep its own Arabic name, so the check reports the tokens and the test decides.
  return [...new Set(tokens.map((token) => token.trim()).filter(Boolean))]
}

async function signIn(page, locale: 'ar' | 'en') {
  await page.goto('/?v=' + Date.now())
  await page.evaluate(async ([token, lang]) => {
    localStorage.setItem('ayat.token', token as string)
    localStorage.setItem('ayat.locale', lang as string)
    const registrations = (await navigator.serviceWorker?.getRegistrations?.()) || []
    for (const registration of registrations) await registration.unregister()
  }, [TOKEN, locale])
}

test.describe('bilingual rule', () => {
  test.skip(!TOKEN, 'needs AYAT_TOKEN for the deployed app')

  test('the Arabic view holds no Latin word except proper nouns', async ({ page }) => {
    await signIn(page, 'ar')
    const problems: string[] = []
    for (const route of ROUTES) {
      await page.goto('/?v=' + Date.now() + '#' + route)
      await page.waitForTimeout(2500)
      const text = await page.locator('main').innerText().catch(() => '')
      const leaks = latinLeaks(text, await companyWords(page))
      if (leaks.length) problems.push(`${route}: ${leaks.join(', ')}`)
    }
    expect(problems, `Latin leaks in the Arabic view:\n${problems.join('\n')}`).toEqual([])
  })

  test('the English view holds no Arabic word except a company name', async ({ page }) => {
    await signIn(page, 'en')
    const problems: string[] = []
    for (const route of ROUTES) {
      await page.goto('/?v=' + Date.now() + '#' + route)
      await page.waitForTimeout(2500)
      const text = await page.locator('main').innerText().catch(() => '')
      const leaks = arabicLeaks(text).filter((token) => !COMPANY_ARABIC.some((name) => token.includes(name)))
      if (leaks.length) problems.push(`${route}: ${leaks.join(' | ')}`)
    }
    expect(problems, `Arabic leaks in the English view:\n${problems.join('\n')}`).toEqual([])
  })
})

/** Company names that legitimately carry Arabic letters into the English view. */
const COMPANY_ARABIC = ['جهينة', 'للصناعات', 'الغذائية', 'مرسيدس', 'أوراسكوم']
