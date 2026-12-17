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
  'S.A.E.', 'S.A.E', 'ISO', 'FSSC', 'OEE', 'CMMS', 'ERP',
  // File extensions named on their own in the upload hint.
  'html', 'pdf', 'docx', 'xlsx', 'txt', 'md', 'csv', 'json', 'zip'
]

/**
 * English interface words that must still fail even when they arrive capitalised. A proper noun is
 * allowed by its shape, so the words this app itself uses in English are named here to keep the
 * check honest.
 */
const ENGLISH_UI_WORDS = new Set([
  'Connected', 'Configured', 'Blocked', 'Save', 'Cancel', 'Delete', 'Search', 'Settings', 'Company',
  'Companies', 'Reports', 'Report', 'Export', 'Loading', 'Error', 'Required', 'Name', 'Email',
  'Active', 'Ready', 'Pending', 'Failed', 'Success', 'Unknown', 'Configure', 'Verify', 'Test',
  'Copy', 'Close', 'Open', 'Add', 'Remove', 'Edit', 'Next', 'Previous', 'Submit', 'Send', 'Draft'
])

/** Machine identifiers: a model name the app talks to is data, not an English word. */
const MACHINE_ID = /^(?:gemini|gpt|text-embedding|claude|o[1-9])[\w.\-]*$/i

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

/**
 * A document the user uploaded keeps the name he gave the file, and the rule allows file names. Such
 * a title mixes Arabic and Latin in one string ("ElectroPi-مسودة-المبادرة.html"), so its words are
 * read from the knowledge-base rows and allowed on both sides instead of being reported as leaks.
 */
async function fileNameWords(page: Page): Promise<string[]> {
  const titles = await page.locator('[data-row="document"] h2').allInnerTexts().catch(() => [])
  const attributes = await page.locator('main [title]').evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute('title') || '')).catch(() => [])
  const words: string[] = []
  for (const title of [...titles, ...attributes]) {
    if (!/\.(?:txt|pdf|xlsx|docx|json|html?|md|png|jpe?g|csv|zip)\s*$/i.test(title.trim())) continue
    words.push(...title.split(/[^\p{L}\p{N}_.\-]+/u).filter((word) => word.length > 1))
  }
  return words
}

/** The labels the app itself puts on elements, such as a document's own file name. */
async function titledText(page: Page): Promise<string> {
  return page.locator('main [title]').evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute('title') || '').join(' \n ')).catch(() => '')
}

/** Real company names from the app's own records, so data is never reported as an interface leak. */
async function companyRecords(page: Page): Promise<string[]> {
  const base = process.env.VITE_API_BASE || ''
  const names = await page.evaluate(async (apiBase) => {
    const token = localStorage.getItem('ayat.token') || ''
    try {
      const response = await fetch(apiBase + '/api/companies', { headers: { Authorization: 'Bearer ' + token } })
      const body = await response.json()
      const rows = body.companies || body.items || []
      return rows.flatMap((row: any) => [row.name, row.canonical_name]).filter(Boolean) as string[]
    } catch {
      return []
    }
  }, base).catch(() => [])
  return names.flatMap((name) => name.split(/[^\p{L}\p{N}]+/u)).filter((word) => word.length > 1)
}

function latinLeaks(text: string, extraAllowed: string[] = [], fileWords: string[] = []): string[] {
  // A Latin name inside brackets is how an Arabic sentence carries a product or brand it must not
  // translate ("Vezeeta for Doctors"), so the bracketed group is not an interface leak.
  const prose = text.replace(/\([^)]*[A-Za-z][^)]*\)/g, ' ')
  const tokens = prose.match(/[A-Za-z][A-Za-z0-9_.\-/@:]{1,}/g) || []
  const leaks = new Set<string>()
  for (const token of tokens) {
    if (ARABIC_ALLOWED.includes(token)) continue
    if (extraAllowed.includes(token)) continue
    if (FILE_OR_URL.test(token)) continue
    if (MACHINE_ID.test(token)) continue
    if (NUMERIC.test(token)) continue
    // A capitalised word is a name (Gulf Capital, IFC, STV) unless it is one of the interface words
    // this app prints; a lowercase one is the English word someone forgot to translate.
    if (/^[A-Z]/.test(token) && !ENGLISH_UI_WORDS.has(token)) continue
    // A piece of a file name the user gave a document, such as "ElectroPi-" in "ElectroPi-مسودة.html".
    if (token.length > 1 && fileWords.some((word) => word.includes(token))) continue
    leaks.add(token)
  }
  return [...leaks]
}

function arabicLeaks(text: string): string[] {
  const tokens = text.match(/[\u0600-\u06FF][\u0600-\u06FF\s]{1,}/g) || []
  // A company may keep its own Arabic name, so the check reports the tokens and the test decides.
  return [...new Set(tokens.map((token) => token.trim()).filter(Boolean))]
}

/** Navigate, tolerating the app's own redirect that can interrupt the first load of a route. */
async function openRoute(page: Page, route: string) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await page.goto('/?v=' + Date.now() + '#' + route, { waitUntil: 'domcontentloaded' })
      return
    } catch (error) {
      if (attempt === 2) throw error
      await page.waitForTimeout(600)
    }
  }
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
      await openRoute(page, route)
      await page.waitForTimeout(2500)
      const text = await page.locator('main').innerText().catch(() => '')
      const leaks = latinLeaks(
        text,
        [...(await companyWords(page)), ...(await companyRecords(page))],
        await fileNameWords(page)
      )
      if (leaks.length) problems.push(`${route}: ${leaks.join(', ')}`)
    }
    expect(problems, `Latin leaks in the Arabic view:\n${problems.join('\n')}`).toEqual([])
  })

  test('the English view holds no Arabic word except a company name', async ({ page }) => {
    await signIn(page, 'en')
    const problems: string[] = []
    for (const route of ROUTES) {
      await openRoute(page, route)
      await page.waitForTimeout(2500)
      const text = await page.locator('main').innerText().catch(() => '')
      const fileWords = await fileNameWords(page)
      const labelled = await titledText(page)
      const leaks = arabicLeaks(text)
        .filter((token) => !COMPANY_ARABIC.some((name) => token.includes(name)))
        .filter((token) => !fileWords.some((word) => word.includes(token) || token.includes(word)))
        .filter((token) => !labelled.includes(token))
      if (leaks.length) problems.push(`${route}: ${leaks.join(' | ')}`)
    }
    expect(problems, `Arabic leaks in the English view:\n${problems.join('\n')}`).toEqual([])
  })
})

/** Company names that legitimately carry Arabic letters into the English view. */
const COMPANY_ARABIC = ['جهينة', 'للصناعات', 'الغذائية', 'مرسيدس', 'أوراسكوم']
