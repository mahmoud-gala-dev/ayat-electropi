const TOKEN_KEY = 'ayat.token'
const API_KEY = 'ayat.apiBase'
const LOCALE_KEY = 'ayat.locale'
const THEME_KEY = 'ayat.theme'

declare global {
  interface Window {
    ayatElectron?: {
      platform: string
      apiBase: string
      minimize: () => void
      maximize: () => void
      close: () => void
      isElectron: boolean
    }
  }
}

// The last resort for a packaged or file:// window: the hosted API, not a machine-local server.
export const DEFAULT_API_BASE = 'https://ayat-electropi-production.up.railway.app'

export function apiBase(): string {
  // The desktop app is told where the API lives by its own shell (AYAT_API_BASE), so that setting
  // belongs there, not on the sign-in screen. A browser build talks to its own origin, which is why
  // the old "service URL" field is gone and a value it once stored is ignored.
  if (window.ayatElectron?.apiBase) return window.ayatElectron.apiBase.replace(/\/$/, '')
  const env = (import.meta as any).env?.VITE_API_BASE
  if (env) return env.replace(/\/$/, '')
  // Served from a real origin (web or Railway): the API lives on that same origin. Only the packaged
  // desktop app and a plain file:// open need the local default.
  if (typeof window !== 'undefined' && /^https?:$/.test(window.location.protocol)) {
    return window.location.origin
  }
  return DEFAULT_API_BASE
}

export function clearStoredApiBase(): void {
  // Earlier builds let a person type a server address on the sign-in screen. Clear it on boot so an
  // old value cannot point a browser build at the wrong server.
  try {
    localStorage.removeItem(API_KEY)
  } catch {
    // storage can be unavailable in a locked-down browser; nothing to do
  }
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

export function getLocale(): 'ar' | 'en' {
  return (localStorage.getItem(LOCALE_KEY) as 'ar' | 'en') || 'ar'
}

export function setLocale(locale: 'ar' | 'en'): void {
  localStorage.setItem(LOCALE_KEY, locale)
}

export function getTheme(): 'light' | 'dark' | 'system' {
  return (localStorage.getItem(THEME_KEY) as 'light' | 'dark' | 'system') || 'dark'
}

export function setTheme(theme: 'light' | 'dark' | 'system'): void {
  localStorage.setItem(THEME_KEY, theme)
}

export class ApiError extends Error {
  status: number
  constructor(status: number, detail: string) {
    super(detail)
    this.status = status
  }
}

type Options = { method?: string; body?: any; form?: FormData; signal?: AbortSignal }

async function request<T>(path: string, options: Options = {}): Promise<T> {
  const headers: Record<string, string> = {}
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  let body: BodyInit | undefined
  if (options.form) body = options.form
  else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(options.body)
  }
  const response = await fetch(`${apiBase()}${path}`, {
    method: options.method || (body ? 'POST' : 'GET'),
    headers,
    body,
    signal: options.signal
  })
  if (response.status === 401 && path !== '/api/auth/login') {
    setToken(null)
    window.dispatchEvent(new Event('ayat:unauthorized'))
  }
  if (!response.ok) {
    let detail = response.statusText
    try {
      const payload = await response.json()
      detail = payload.detail || payload.message || detail
    } catch {
      /* non JSON error body */
    }
    if (response.status === 401) {
      // A stale or revoked token is not a page error: end the session and send the person to sign in.
      // A visitor who never had a token is not "signed out", so no session notice for them.
      const hadToken = Boolean(localStorage.getItem(TOKEN_KEY))
      setToken(null)
      if (hadToken && !window.location.hash.startsWith('#/login')) {
        // The login screen mounts after this runs, so leave a flag it can read.
        window.sessionStorage.setItem('ayat.sessionEnded', '1')
        window.dispatchEvent(new CustomEvent('ayat:session-ended'))
        window.location.hash = '#/login'
      }
      throw new ApiError(401, 'session_ended')
    }
    if (response.status === 403) {
      // Reaching a page from the sidebar and being told "insufficient permissions" is a dead end.
      // Say what the account is and what to do about it.
      throw new ApiError(403, 'read_only')
    }
    throw new ApiError(response.status, String(detail))
  }
  if (response.status === 204) return undefined as T
  const raw = await response.text()
  try {
    return JSON.parse(raw) as T
  } catch {
    // Something answered with a page instead of JSON: the app is pointed at the wrong server, or the
    // server is still starting. Say that, rather than showing a JavaScript parse error to the reader.
    throw new ApiError(response.status, 'server_unreachable')
  }
}

async function download(reportId: string, filename: string): Promise<void> {
  const token = getToken()
  const response = await fetch(`${apiBase()}/api/reports/${reportId}/download`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  })
  if (!response.ok) throw new ApiError(response.status, 'Download failed')
  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

export const api = {
  login: (email: string, password: string) =>
    request<{ token: string; user: any }>('/api/auth/login', { body: { email, password } }),
  me: () => request<any>('/api/auth/me'),
  updateMe: (body: any) => request<any>('/api/auth/me', { method: 'PATCH', body }),
  changePassword: (body: any) => request<any>('/api/auth/change-password', { body }),
  demoCredentials: () => request<any>('/api/auth/demo'),
  provisionDemo: () => request<any>('/api/auth/demo-account', { method: 'POST' }),
  users: () => request<{ users: any[] }>('/api/auth/users'),
  createUser: (body: any) => request<any>('/api/auth/users', { body }),
  health: () => request<any>('/api/health'),
  meta: () => request<any>('/api/meta'),
  dashboard: (days = 30) => request<any>(`/api/dashboard?days=${days}`),
  createResearch: (body: { company_name: string; country: string; website: string; depth: string }) =>
    request<any>('/api/research', { body }),
  runs: (params: { q?: string; status?: string; limit?: number } = {}) => {
    const query = new URLSearchParams()
    if (params.q) query.set('q', params.q)
    if (params.status) query.set('status', params.status)
    query.set('limit', String(params.limit || 50))
    return request<{ runs: any[] }>(`/api/research/runs?${query.toString()}`)
  },
  run: (id: string) => request<any>(`/api/research/runs/${id}`),
  cancelRun: (id: string) => request<any>(`/api/research/runs/${id}/cancel`, { method: 'POST' }),
  retryRun: (id: string, stage?: string) => request<any>(`/api/research/runs/${id}/retry`, { body: { stage } }),
  claims: (id: string, category?: string) =>
    request<{ claims: any[] }>(`/api/research/runs/${id}/claims${category ? `?category=${category}` : ''}`),
  sources: (id: string) => request<{ sources: any[] }>(`/api/research/runs/${id}/sources`),
  matches: (runId: string) => request<{ matches: any[]; weights: Record<string, number> }>(`/api/runs/${runId}/matches`),
  rerunMatching: (runId: string) => request<any>(`/api/runs/${runId}/matching/rerun`, { method: 'POST' }),
  criteria: () => request<any>('/api/matching/criteria'),
  decisionMakers: (runId: string) => request<any>(`/api/runs/${runId}/decision-makers`),
  contacts: (runId: string) => request<{ contacts: any[] }>(`/api/runs/${runId}/contacts`),
  requestEnrichment: (runId: string, ids: string[] = []) =>
    request<any>(`/api/runs/${runId}/enrichment`, { body: { decision_maker_ids: ids } }),
  enrichments: (runId?: string) => request<{ requests: any[] }>(`/api/enrichment${runId ? `?run_id=${runId}` : ''}`),
  approveEnrichment: (id: string) => request<any>(`/api/enrichment/${id}/approve`, { method: 'POST' }),
  rejectEnrichment: (id: string) => request<any>(`/api/enrichment/${id}/reject`, { method: 'POST' }),
  deleteContact: (id: string) => request<any>(`/api/contacts/${id}`, { method: 'DELETE' }),
  optOutContact: (id: string) => request<any>(`/api/contacts/${id}/opt-out`, { method: 'POST' }),
  strategy: (runId: string) => request<{ strategy: any }>(`/api/runs/${runId}/strategy`),
  generateStrategy: (runId: string) => request<any>(`/api/runs/${runId}/strategy/generate`, { method: 'POST' }),
  approveDraft: (id: string) => request<any>(`/api/email-drafts/${id}/approve`, { method: 'POST' }),
  rejectDraft: (id: string) => request<any>(`/api/email-drafts/${id}/reject`, { method: 'POST' }),
  createExport: (runId: string, body: { format: string; locale: string; include_contacts: boolean }) =>
    request<any>(`/api/runs/${runId}/exports`, { body }),
  reports: (runId?: string) => request<{ reports: any[] }>(`/api/reports${runId ? `?run_id=${runId}` : ''}`),
  exportLanguages: (runId: string) => request<any>(`/api/runs/${runId}/export-languages`),
  backfillArabic: (runId: string) => request<any>(`/api/runs/${runId}/backfill-ar`, { method: 'POST' }),
  deleteReport: (id: string) => request<any>(`/api/reports/${id}`, { method: 'DELETE' }),
  download,
  companies: (params: { q?: string; industry?: string } = {}) => {
    const query = new URLSearchParams()
    if (params.q) query.set('q', params.q)
    if (params.industry) query.set('industry', params.industry)
    return request<{ companies: any[] }>(`/api/companies?${query.toString()}`)
  },
  company: (id: string) => request<any>(`/api/companies/${id}`),
  companyProfile: (id: string, runId?: string) =>
    request<any>(`/api/companies/${id}/profile${runId ? `?run_id=${runId}` : ''}`),
  deleteCompany: (id: string) => request<any>(`/api/companies/${id}`, { method: 'DELETE' }),
  compare: (ids: string[]) => request<any>('/api/companies/compare', { body: { company_ids: ids } }),
  kbDocuments: (params: { q?: string; category?: string } = {}) => {
    const query = new URLSearchParams()
    if (params.q) query.set('q', params.q)
    if (params.category) query.set('category', params.category)
    return request<{ documents: any[] }>(`/api/kb/documents?${query.toString()}`)
  },
  kbTaxonomy: () => request<any>('/api/kb/taxonomy'),
  kbCreate: (body: any) => request<any>('/api/kb/documents', { body }),
  kbUpload: (form: FormData) => request<any>('/api/kb/upload', { form }),
  kbUploadBatch: (form: FormData) => request<any>('/api/kb/upload-batch', { form }),
  kbUploadArchive: (form: FormData) => request<any>('/api/kb/upload-archive', { form }),
  kbImportUrl: (body: any) => request<any>('/api/kb/import-url', { body }),
  kbDocument: (id: string) => request<any>(`/api/kb/documents/${id}`),
  kbUpdate: (id: string, body: any) => request<any>(`/api/kb/documents/${id}`, { method: 'PATCH', body }),
  kbDelete: (id: string) => request<any>(`/api/kb/documents/${id}`, { method: 'DELETE' }),
  kbReindex: (id: string) => request<any>(`/api/kb/documents/${id}/reindex`, { method: 'POST' }),
  kbVersion: (id: string, form: FormData) => request<any>(`/api/kb/documents/${id}/versions`, { form }),
  kbChunks: (id: string) => request<{ chunks: any[] }>(`/api/kb/documents/${id}/chunks`),
  kbReindexStatus: () => request<any>('/api/kb/reindex-status'),
  kbDeleteAll: (word: string) => request<any>('/api/kb/delete-all',
    { method: 'POST', body: { confirm: word } }),
  kbSearch: (q: string, category?: string) =>
    request<{ results: any[] }>(`/api/kb/search?q=${encodeURIComponent(q)}${category ? `&category=${category}` : ''}`),
  settings: () => request<Record<string, any>>('/api/settings'),
  updateSettings: (values: Record<string, string>) => request<any>('/api/settings', { method: 'PUT', body: { values } }),
  setKey: (provider: string, apiKey: string) =>
    request<any>(`/api/settings/keys/${provider}`, { body: { api_key: apiKey } }),
  clearKey: (provider: string) => request<any>(`/api/settings/keys/${provider}`, { method: 'DELETE' }),
  integrationStatus: () => request<any>('/api/integrations/status'),
  geminiModels: () => request<any>('/api/integrations/gemini/models'),
  testIntegration: (provider: string) => request<any>(`/api/integrations/${provider}/test`, { method: 'POST' }),
  testSearchChain: () => request<any>('/api/integrations/search/test', { method: 'POST' }),
  credits: () => request<any>('/api/integrations/signalhire/credits'),
  usageSummary: (days = 30) => request<any>(`/api/usage/summary?days=${days}`),
  usageEvents: (limit = 100) => request<{ events: any[] }>(`/api/usage/events?limit=${limit}`),
  audit: (params: { action?: string; limit?: number } = {}) => {
    const query = new URLSearchParams()
    if (params.action) query.set('action', params.action)
    query.set('limit', String(params.limit || 100))
    return request<{ logs: any[] }>(`/api/audit?${query.toString()}`)
  }
}
