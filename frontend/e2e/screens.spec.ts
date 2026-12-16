import { test, expect, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const API = process.env.AYAT_API_URL || 'http://127.0.0.1:8000'
const OUT = '../docs/screenshots'
const ADMIN = { email: 'admin@ayat.local', password: 'AyatAdmin!2026' }

mkdirSync(OUT, { recursive: true })

async function login(page: Page) {
  await page.goto('/#/login')
  // Wait for React to mount before probing for the demo button, otherwise count() is 0 and the
  // fallback path hits an ambiguous locator.
  await page.waitForSelector('form', { timeout: 30_000 })
  // CI serves the front end and the API on different ports, so point the app at the API first; the
  // deployed app defaults to its own origin and needs no typing.
  const serviceField = page.getByLabel(/Service URL|عنوان الخدمة/)
  if (await serviceField.count()) await serviceField.fill(API)
  const demo = page.getByRole('button', { name: /Enter the demo|دخول العرض/ })
  if (await demo.count()) {
    await demo.click()
  } else {
    await page.getByLabel(/Service URL|عنوان الخدمة/).fill(API)
    await page.getByLabel(/Email|البريد/).fill(ADMIN.email)
    await page.getByLabel(/Password|كلمة المرور/).fill(ADMIN.password)
    await page.getByRole('button', { name: /Sign in|دخول/ }).click()
  }
  // The sidebar is off-canvas on phones, so the header is the element that is always there.
  await expect(page.locator('header')).toBeVisible({ timeout: 30_000 })
}

async function shot(page: Page, name: string) {
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${OUT}/${test.info().project.name}-${name}.png`, fullPage: true })
}

test('signs in, runs a research and captures every screen', async ({ page }) => {
  await login(page)

  // Start a real research run through the API so every screen, dashboard included, has data.
  const token = await page.evaluate(() => localStorage.getItem('ayat.token'))
  const created = await page.request.post(`${API}/api/research`, {
    headers: { Authorization: `Bearer ${token}` },
    data: { company_name: 'Lipton Tea Company', country: 'Egypt', website: 'https://www.lipton.com', depth: 'quick' }
  })
  expect(created.ok()).toBeTruthy()
  const run = (await created.json()).run

  for (let i = 0; i < 60; i += 1) {
    const detail = await page.request.get(`${API}/api/research/runs/${run.id}`, { headers: { Authorization: `Bearer ${token}` } })
    const status = (await detail.json()).status
    if (['completed', 'completed_with_warnings', 'failed', 'blocked', 'canceled'].includes(status)) break
    await page.waitForTimeout(1000)
  }

  // Dashboard is captured after the run so its cards show stored records, not zeros.
  await page.goto('/#/')
  await page.reload()
  await page.waitForLoadState('networkidle').catch(() => undefined)
  await shot(page, '01-dashboard')

  const routes: [string, string][] = [
    [`/#/research/${run.id}`, '02-research-progress'],
    [`/#/companies/${run.company_id}`, '03-company-profile'],
    ['/#/history', '04-research-history'],
    ['/#/compare', '05-company-comparison'],
    ['/#/kb', '06-knowledge-base'],
    [`/#/matching?run=${run.id}`, '07-ai-matching'],
    [`/#/contacts?run=${run.id}`, '08-decision-makers'],
    ['/#/opportunities', '09-sales-opportunities'],
    [`/#/strategist?run=${run.id}`, '10-sales-strategist'],
    [`/#/reports?run=${run.id}`, '11-export-center'],
    ['/#/settings', '12-settings'],
    ['/#/usage', '13-usage-cost'],
    ['/#/audit', '14-activity-audit']
  ]

  for (const [path, name] of routes) {
    await page.goto(path)
    await page.waitForLoadState('networkidle').catch(() => undefined)
    await shot(page, name)
  }

  // Light theme and Arabic toggle proof.
  await page.goto('/#/')
  await page.getByRole('button', { name: 'عربي' }).click()
  await shot(page, '15-dashboard-arabic')
})

test('context menu opens on a table row', async ({ page }) => {
  await login(page)
  await page.goto('/#/history')
  // Phones and tablets render cards, wide screens render a table; the marker exists in both.
  const row = page.locator('[data-row="run"]:visible').first()
  await expect(row).toHaveCount(1)
  if ((page.viewportSize()?.width ?? 1200) < 700) {
    // A touch viewport has no right click: the menu opens on a long press.
    await row.dispatchEvent('pointerdown', { pointerType: 'touch', isPrimary: true, clientX: 140, clientY: 260, bubbles: true })
    await page.waitForTimeout(900)
  } else {
    await row.click({ button: 'right' })
  }
  await expect(page.getByRole('menu')).toBeVisible()
  await shot(page, '16-context-menu')
})

test('responsive: sidebar collapses to a drawer on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await login(page)
  await expect(page.getByRole('button', { name: 'open menu' })).toBeVisible()
  await shot(page, '17-mobile-dashboard')
})
