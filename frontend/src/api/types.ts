export interface User {
  id: string
  email: string
  full_name: string
  role: 'admin' | 'analyst' | 'viewer'
  locale: 'ar' | 'en'
  theme: 'light' | 'dark' | 'system'
  is_active: boolean
  last_login_at?: string | null
}

export interface Company {
  id: string
  name: string
  canonical_name: string
  country: string
  website: string
  domain: string
  industry: string
  identity_status: string
  identity_notes: string
  created_at?: string
  latest_run?: Run | null
  run_count?: number
  runs?: Run[]
  match_count?: number
  contact_count?: number
}

export interface Stage {
  id?: string
  name: string
  position?: number
  status: string
  detail: string
  attempts?: number
  items?: number
  started_at?: string | null
  finished_at?: string | null
}

export interface Run {
  id: string
  company_id: string
  depth: 'quick' | 'deep' | 'advanced'
  status: string
  progress: number
  current_stage: string
  simulated: boolean
  search_provider?: string
  search_fallback?: string
  grounding_used: boolean
  model: string
  summary: string
  score: number | null
  tokens_in: number
  tokens_out: number
  cost_usd: number
  error: string
  started_at?: string | null
  finished_at?: string | null
  created_at?: string
  company?: Company
  stages?: Stage[]
  profile?: Record<string, any>
  counts?: { claims: number; sources: number }
}

export interface Claim {
  id: string
  category: string
  statement: string
  claim_type: 'verified' | 'estimate' | 'inference' | 'unavailable'
  confidence: number
  source_url: string
  retrieved_at: string
  validation_status: string
}

export interface Source {
  id: string
  url: string
  title: string
  domain: string
  validation_status: string
  grounded: boolean
  retrieved_at: string
}

export interface Match {
  id: string
  service: string
  document_id: string
  score: number
  breakdown: Record<string, number>
  evidence: { claim_id: string; statement: string; source_url: string; confidence: number; type: string; validation_status: string; category: string }[]
  kb_refs: { document_id: string; document_title: string; chunk_id: string; ordinal: number; score: number; excerpt: string }[]
  department: string
  priority: 'high' | 'medium' | 'low'
  rationale: string
  risks: string[]
  missing_info: string[]
}

export interface DecisionMaker {
  id: string
  full_name: string
  role_title: string
  department: string
  seniority: string
  company_page_url: string
  profile_url: string
  source: string
  verification_status: string
  relevance_score: number
  relevance_notes: string
  contacts?: Contact[]
}

export interface Contact {
  id: string
  kind: 'email' | 'phone'
  value: string
  provider: string
  verification_status: string
  source_url: string
  retention_until: string | null
  opted_out: boolean
  created_at: string
}

export interface Enrichment {
  id: string
  run_id: string
  status: string
  estimated_credits: number
  credits_spent: number
  error: string
  created_at: string
  response_meta: Record<string, any>
}

export interface EmailDraft {
  id: string
  to_role: string
  subject: string
  body: string
  language: string
  status: string
  approved_at?: string | null
}

export interface Strategy {
  id: string
  run_id: string
  generated_by: string
  model: string
  created_at: string
  content: Record<string, any>
  email_drafts: EmailDraft[]
}

export interface Report {
  id: string
  run_id: string
  company_id: string
  format: string
  locale: string
  filename: string
  size_bytes: number
  created_at: string
  download_url: string
}

export interface KbDocument {
  id: string
  title: string
  category: string
  description: string
  tags: string[]
  language: string
  source_type: string
  source_ref: string
  current_version: number
  status: string
  chunk_count: number
  embedding_model: string
  has_text?: boolean
  text_state?: 'indexed' | 'needs_index' | 'missing_text' 
  created_at: string
  updated_at: string
  versions?: { version: number; filename: string; change_note: string; created_at: string }[]
}

export interface IntegrationStatus {
  provider: string
  configured: boolean
  model?: string
  grounding?: boolean
  embedding_model?: string
  requires_approval?: boolean
  live_verification: string
  blocked_reason: string
  simulated_fallback?: boolean
  coverage_note?: string
}
