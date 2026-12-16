# API overview

Interactive OpenAPI documentation is served by the app at `/docs` (Swagger UI) and `/openapi.json`.
All endpoints are under `/api` and require `Authorization: Bearer <jwt>` except `/api/auth/login`,
`/api/health` and `/`.

## Auth
`POST /api/auth/login` · `GET /api/auth/me` · `PATCH /api/auth/me` · `POST /api/auth/change-password`
`GET|POST /api/auth/users` (admin) · `PATCH /api/auth/users/{id}` (admin)

## Research
`POST /api/research` `{company_name, country, website, depth}` → run + queue mode
`GET /api/research/runs?q&status&limit` · `GET /api/research/runs/{id}`
`POST /api/research/runs/{id}/cancel` · `POST /api/research/runs/{id}/retry` `{stage?}`
`GET /api/research/runs/{id}/claims?category` · `GET /api/research/runs/{id}/sources`
`GET /api/research/runs/{id}/events` (server-sent progress stream)

## Companies
`GET /api/companies?q&industry` · `GET /api/companies/{id}` · `GET /api/companies/{id}/profile?run_id`
`DELETE /api/companies/{id}` (admin) · `POST /api/companies/compare` `{company_ids:[2..5]}`

## Knowledge base
`GET /api/kb/taxonomy` · `GET|POST /api/kb/documents` · `POST /api/kb/upload` (multipart)
`POST /api/kb/import-url` · `GET|PATCH|DELETE /api/kb/documents/{id}` · `POST /api/kb/documents/{id}/versions`
`POST /api/kb/documents/{id}/reindex` · `GET /api/kb/documents/{id}/chunks` · `GET /api/kb/search?q`

## Matching, contacts, strategy
`GET /api/matching/criteria` · `GET /api/runs/{id}/matches` · `POST /api/runs/{id}/matching/rerun`
`GET /api/runs/{id}/decision-makers` · `GET /api/runs/{id}/contacts`
`POST /api/runs/{id}/enrichment` · `GET /api/enrichment` · `POST /api/enrichment/{id}/approve|reject`
`DELETE /api/contacts/{id}` · `POST /api/contacts/{id}/opt-out`
`GET /api/runs/{id}/strategy` · `POST /api/runs/{id}/strategy/generate`
`POST /api/email-drafts/{id}/approve|reject`

## Exports
`POST /api/runs/{id}/exports` `{format: html|pdf|xlsx|json, locale: ar|en, include_contacts}`
`GET /api/reports?run_id` · `GET /api/reports/{id}/download` · `DELETE /api/reports/{id}`

## Operations
`GET /api/dashboard?days` · `GET|PUT /api/settings` · `POST|DELETE /api/settings/keys/{provider}`
`GET /api/integrations/status` · `POST /api/integrations/{provider}/test`
`GET /api/integrations/signalhire/credits` · `GET /api/usage/summary` · `GET /api/usage/events`
`GET /api/audit?action&limit` (admin) · `GET /api/meta` · `GET /api/health`
