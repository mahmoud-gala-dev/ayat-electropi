# Ayat ElectroPi API reference

Version 1.0.0. This file is generated from the OpenAPI schema by
`backend/scripts/generate_api_reference.py`; do not edit it by hand. Regenerate with
`python scripts/generate_api_reference.py` from `backend/`, and `--check` to verify it is current.

- Interactive docs: `/docs` (Swagger UI) and `/openapi.json`
- Base URL: `https://ayat-electropi-production.up.railway.app`
- Auth: `Authorization: Bearer <jwt>` from `POST /api/auth/login`
- Endpoints documented here: 82 across 74 paths

## Contents

- [Activity and audit](#activity-and-audit)
- [Authentication and users](#authentication-and-users)
- [backfill-ar](#backfill-ar)
- [cleanup](#cleanup)
- [Companies and profiles](#companies-and-profiles)
- [Contacts](#contacts)
- [Dashboard](#dashboard)
- [db](#db)
- [Outbound drafts](#outbound-drafts)
- [SignalHire enrichment](#signalhire-enrichment)
- [grounding-experiment](#grounding-experiment)
- [Health](#health)
- [Integrations and connection tests](#integrations-and-connection-tests)
- [Knowledge base](#knowledge-base)
- [Matching](#matching)
- [Metadata](#metadata)
- [Reports](#reports)
- [Research runs](#research-runs)
- [Root and health](#root-and-health)
- [Matching, contacts and strategy (per run)](#matching-contacts-and-strategy-per-run)
- [Settings and integrations](#settings-and-integrations)
- [Usage and cost](#usage-and-cost)

## Activity and audit

### `GET /api/audit`

**Audit Log**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `action` | query | string | no | max length: `80` |
| `limit` | query | integer | no | min: `1`, max: `500`, default: `100` |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

## Authentication and users

### `POST /api/auth/change-password`

**Change Password**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `current_password` | string | yes |  |
| `new_password` | string | yes | min length: `10`, max length: `200` |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `GET /api/auth/demo`

**Demo Credentials**

The public demo login. It is meant to be readable: the login screen pre-fills it, and the
account is read-only. Returns enabled=false when no demo account has been provisioned.

Auth: none (public)

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |

### `POST /api/auth/demo-account`

**Provision Demo Account**

Create or rotate the read-only demo account. The password is generated here and stored
encrypted; the public endpoint above is the only place it is handed out.

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |

### `POST /api/auth/login`

**Login**

Auth: none (public)

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `email` | string | yes | min length: `3`, max length: `255` |
| `password` | string | yes | min length: `1`, max length: `200` |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `GET /api/auth/me`

**Me**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |

### `PATCH /api/auth/me`

**Update Me**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `full_name` | string | null | no |  |
| `locale` | string | null | no |  |
| `theme` | string | null | no |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `GET /api/auth/users`

**List Users**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |

### `POST /api/auth/users`

**Create User**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `email` | string | yes | min length: `5`, max length: `255` |
| `password` | string | yes | min length: `10`, max length: `200` |
| `full_name` | string | no |  |
| `role` | string | no | one of: `['admin', 'analyst', 'viewer']`, default: `analyst` |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `201` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `PATCH /api/auth/users/{user_id}`

**Update User**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `user_id` | path | string | yes |  |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `role` | string | null | no |  |
| `is_active` | boolean | null | no |  |
| `full_name` | string | null | no |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

## backfill-ar

### `POST /api/backfill-ar/all`

**Backfill All**

Backfill every completed run that has no Arabic report yet.

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |

## cleanup

### `GET /api/cleanup/simulation-residue`

**Simulation Residue**

Proof for the owner that no simulated provenance is left in stored data.

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |

### `POST /api/cleanup/test-runs`

**Cleanup Test Runs**

Remove runs that never represented real work, so the history shows only real research.

A run counts as test debris when it is simulated, or when it never got past a provider refusal
(blocked / failed). Nothing that completed is touched. Pass {"confirm": false} for a dry run: the
response lists exactly what would go and nothing is deleted.

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Request body** (`application/json`, optional)

Schema: `object | null`.

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

## Companies and profiles

### `GET /api/companies`

**List Companies**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `q` | query | string | no | max length: `200` |
| `industry` | query | string | no | max length: `200` |
| `limit` | query | integer | no | min: `1`, max: `200`, default: `50` |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `POST /api/companies/compare`

**Compare**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Request body** (`application/json`, required)

Schema: `object`.

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `GET /api/companies/{company_id}`

**Get Company**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `company_id` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `DELETE /api/companies/{company_id}`

**Delete Company**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `company_id` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `GET /api/companies/{company_id}/profile`

**Get Profile**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `company_id` | path | string | yes |  |
| `run_id` | query | string | no |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

## Contacts

### `DELETE /api/contacts/{contact_id}`

**Delete Contact**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `contact_id` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `POST /api/contacts/{contact_id}/opt-out`

**Opt Out Contact**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `contact_id` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

## Dashboard

### `GET /api/dashboard`

**Dashboard**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `days` | query | integer | no | min: `1`, max: `365`, default: `30` |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

## db

### `GET /api/db/vector-plan`

**Vector Plan**

The real query plan for a knowledge-base similarity search, on this database.

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |

## Outbound drafts

### `POST /api/email-drafts/{draft_id}/approve`

**Approve Email Draft**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `draft_id` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `POST /api/email-drafts/{draft_id}/reject`

**Reject Email Draft**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `draft_id` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

## SignalHire enrichment

### `GET /api/enrichment`

**List Enrichment**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `run_id` | query | string | no |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `POST /api/enrichment/{enrichment_id}/approve`

**Approve Enrichment**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `enrichment_id` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `POST /api/enrichment/{enrichment_id}/reject`

**Reject Enrichment**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `enrichment_id` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

## grounding-experiment

### `POST /api/grounding-experiment`

**Grounding Experiment**

Ask every model this key offers one question that needs a live search, and record what came back.

The only honest answer to "can this project ground a claim with a URL" is the API's own reply per
model: whether it answered, whether grounding metadata came with it, and how many pages it cited.

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |

## Health

### `GET /api/health`

**Health**

Auth: none (public)

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |

## Integrations and connection tests

### `GET /api/integrations/gemini/models`

**Gemini Models**

The models this key's own account offers, so the picker never shows a retired name.

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |

### `POST /api/integrations/search/test`

**Test Search Chain**

Try Google Search grounding for real, then say what the fallback would do.

One tiny grounded call answers the only question this screen raises: does my Google project allow
grounding, and if not, will Tavily carry the run.

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |

### `GET /api/integrations/signalhire/credits`

**Signalhire Credits**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |

### `GET /api/integrations/status`

**Integrations Status**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |

### `POST /api/integrations/{provider}/test`

**Test Integration**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `provider` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

## Knowledge base

### `POST /api/kb/delete-all`

**Delete All Documents**

Remove every knowledge base document, its stored text and its vectors.

Destructive on purpose and guarded twice: admin only, and the caller must send the word DELETE.
A call without it reports what would go and changes nothing. Research runs, companies, reports,
contacts, strategies and settings are not touched.

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Request body** (`application/json`, optional)

Schema: `object | null`.

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `GET /api/kb/documents`

**List Documents**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `q` | query | string | no | max length: `200` |
| `category` | query | string | no | max length: `60` |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `POST /api/kb/documents`

**Create Document**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `title` | string | yes | min length: `2`, max length: `300` |
| `category` | string | no | default: `company_profile` |
| `description` | string | no |  |
| `tags` | array<string> | no |  |
| `language` | string | no | one of: `['ar', 'en']`, default: `en` |
| `text` | string | yes | min length: `20` |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `201` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `GET /api/kb/documents/{document_id}`

**Get Document**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `document_id` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `PATCH /api/kb/documents/{document_id}`

**Update Document**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `document_id` | path | string | yes |  |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `title` | string | null | no |  |
| `category` | string | null | no |  |
| `description` | string | null | no |  |
| `tags` | array<string> | null | no |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `DELETE /api/kb/documents/{document_id}`

**Delete Document**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `document_id` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `GET /api/kb/documents/{document_id}/chunks`

**Document Chunks**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `document_id` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `POST /api/kb/documents/{document_id}/reindex`

**Reindex Document**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `document_id` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `POST /api/kb/documents/{document_id}/versions`

**Upload Version**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `document_id` | path | string | yes |  |

**Request body** (`multipart/form-data`, required)

`multipart/form-data` upload: send the file in the `file` field and the metadata as form fields.

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `file` | string | yes | format: `binary` |
| `change_note` | string | no |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `201` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `POST /api/kb/embedding-probe`

**Embedding Probe**

One short embedding call against the configured model, so a retired model shows up as an error
instead of a silent fallback to the local hasher.

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |

### `POST /api/kb/import-url`

**Import Url**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `url` | string | yes | min length: `8`, max length: `1000` |
| `title` | string | no |  |
| `category` | string | no | default: `company_profile` |
| `description` | string | no |  |
| `tags` | array<string> | no |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `201` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `POST /api/kb/reindex-all`

**Reindex All**

Re-embed every document with the configured embedder, and report what came back.

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `limit` | query | integer | no | default: `1000` |
| `skip` | query | integer | no | default: `0` |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `GET /api/kb/reindex-status`

**Reindex Status**

Whether the stored chunk vectors match the embedder the app is configured to use now.

Adding an embedding key changes the vector size, and stale vectors would keep answering searches
with the old model's geometry, so the app says so instead of searching quietly.

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |

### `GET /api/kb/search`

**Search**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `q` | query | string | yes | min length: `2` |
| `category` | query | string | no |  |
| `top_k` | query | integer | no | min: `1`, max: `30`, default: `8` |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `GET /api/kb/taxonomy`

**Taxonomy**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |

### `POST /api/kb/upload`

**Upload Document**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Request body** (`multipart/form-data`, required)

`multipart/form-data` upload: send the file in the `file` field and the metadata as form fields.

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `file` | string | yes | format: `binary` |
| `title` | string | no |  |
| `category` | string | no | default: `company_profile` |
| `description` | string | no |  |
| `tags` | string | no |  |
| `language` | string | no | default: `en` |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `201` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `POST /api/kb/upload-archive`

**Upload Archive**

A zip archive: extracted on the server inside hard limits, imported with its folder tree.

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Request body** (`multipart/form-data`, required)

`multipart/form-data` upload: send the file in the `file` field and the metadata as form fields.

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `file` | string | yes | format: `binary` |
| `category` | string | no | default: `company_profile` |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `201` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `POST /api/kb/upload-batch`

**Upload Batch**

Many files in one request, each reported separately so one bad file never sinks the batch.

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Request body** (`multipart/form-data`, required)

`multipart/form-data` upload: send the file in the `file` field and the metadata as form fields.

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `files` | array<string> | yes |  |
| `category` | string | no | default: `company_profile` |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `201` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

## Matching

### `GET /api/matching/criteria`

**Criteria**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |

## Metadata

### `GET /api/meta`

**Meta**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |

## Reports

### `GET /api/reports`

**List Reports**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `run_id` | query | string | no |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `DELETE /api/reports/{report_id}`

**Delete Report**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `report_id` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `GET /api/reports/{report_id}/download`

**Download Report**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `report_id` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

## Research runs

### `POST /api/research`

**Create Research**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `company_name` | string | yes | min length: `2`, max length: `300` |
| `country` | string | no | max length: `120` |
| `website` | string | no | max length: `500` |
| `depth` | string | no | one of: `['quick', 'deep', 'advanced']`, default: `quick` |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `201` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `GET /api/research/runs`

**List Runs**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `q` | query | string | no | max length: `200` |
| `status` | query | string | no |  |
| `limit` | query | integer | no | min: `1`, max: `200`, default: `50` |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `GET /api/research/runs/{run_id}`

**Get Run**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `run_id` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `POST /api/research/runs/{run_id}/cancel`

**Cancel Run**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `run_id` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `GET /api/research/runs/{run_id}/claims`

**List Claims**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `run_id` | path | string | yes |  |
| `category` | query | string | no |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `GET /api/research/runs/{run_id}/events`

**Stream Events**

Server-sent progress stream for the research progress screen.

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `run_id` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `POST /api/research/runs/{run_id}/retry`

**Retry Run**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `run_id` | path | string | yes |  |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `stage` | string | null | no |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `GET /api/research/runs/{run_id}/sources`

**List Sources**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `run_id` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

## Root and health

### `GET /`

**Root**

Auth: none (public)

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |

## Matching, contacts and strategy (per run)

### `POST /api/runs/{run_id}/backfill-ar`

**Backfill Arabic**

Write this run's Arabic content from its stored English, then render the Arabic report.

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `run_id` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `GET /api/runs/{run_id}/contacts`

**List Contacts**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `run_id` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `GET /api/runs/{run_id}/decision-makers`

**List Decision Makers**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `run_id` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `POST /api/runs/{run_id}/enrichment`

**Request Enrichment**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `run_id` | path | string | yes |  |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `decision_maker_ids` | array<string> | no |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `201` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `GET /api/runs/{run_id}/export-languages`

**Export Languages**

Which languages this run actually has a report in, so a single-language file is never a surprise.

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `run_id` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `POST /api/runs/{run_id}/exports`

**Create Export**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `run_id` | path | string | yes |  |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `format` | string | no | one of: `['html', 'pdf', 'xlsx', 'docx', 'json']`, default: `html` |
| `locale` | string | no | one of: `['ar', 'en']`, default: `en` |
| `include_contacts` | boolean | no | default: `False` |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `201` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `GET /api/runs/{run_id}/matches`

**List Matches**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `run_id` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `POST /api/runs/{run_id}/matching/rerun`

**Rerun Matching**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `run_id` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `GET /api/runs/{run_id}/strategy`

**Get Strategy**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `run_id` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `POST /api/runs/{run_id}/strategy/generate`

**Generate Strategy**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `run_id` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

## Settings and integrations

### `GET /api/settings`

**Get Settings**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |

### `PUT /api/settings`

**Update Settings**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `values` | object<string, string> | no | default: `{}` |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `POST /api/settings/keys/{provider}`

**Set Provider Key**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `provider` | path | string | yes |  |

**Request body** (`application/json`, required)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `api_key` | string | yes | min length: `8`, max length: `400` |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `DELETE /api/settings/keys/{provider}`

**Delete Provider Key**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `provider` | path | string | yes |  |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

## Usage and cost

### `GET /api/usage/events`

**Usage Events**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `limit` | query | integer | no | min: `1`, max: `500`, default: `100` |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

### `GET /api/usage/summary`

**Usage Summary**

Auth: `Authorization: Bearer <jwt>` (bearer HTTPBearer)

| Parameter | In | Type | Required | Notes |
| --- | --- | --- | --- | --- |
| `days` | query | integer | no | min: `1`, max: `365`, default: `30` |

**Responses**

| Status | Meaning | Body |
| --- | --- | --- |
| `200` | Successful Response | untyped in the schema |
| `422` | Validation Error | untyped in the schema |

## Errors

Application errors use the FastAPI envelope, with a human-readable `detail`:

```json
{ "detail": "Company not found" }
```

Validation failures return `422` with the field list instead:

```json
{ "detail": [ { "loc": ["body", "company_name"], "msg": "field required", "type": "value_error.missing" } ] }
```

| Status | When it happens |
| --- | --- |
| `400` | A request that is well formed but not allowed, for example an unsupported export format. |
| `401` | Missing, expired or malformed bearer token. |
| `403` | Authenticated but not allowed: admin-only endpoints, or reading another user's record. |
| `404` | The run, company, document, report or contact does not exist or is not yours. |
| `409` | The record is in a state that forbids the action, for example approving an enrichment that is not pending. |
| `422` | Validation failure, with the field list above. |
| `429` | Rate limit hit. The limit is per token and per minute. |
| `502` | Either the platform edge could not reach the app (a cold start on the free tier, retry once), or the upstream provider (Gemini or SignalHire) failed; the run or request records why. |

## Worked example: the research flow

A complete run against the deployed API. Set `API` to the instance you are calling.

```bash
API=https://ayat-electropi-production.up.railway.app

# 1. Sign in. The demo button on the login screen does the same thing.
TOKEN=$(curl -s -X POST "$API/api/auth/login" \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@ayat.local","password":"AyatAdmin!2026"}' | python3 -c 'import json,sys; print(json.load(sys.stdin)["token"])')

AUTH="Authorization: Bearer $TOKEN"

# 2. Start a research run. The response carries the run id and its initial stage.
RUN=$(curl -s -X POST "$API/api/research" -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"company_name":"Vezeeta","country":"Egypt","website":"https://www.vezeeta.com","depth":"quick"}' \
  | python3 -c 'import json,sys; print(json.load(sys.stdin)["run"]["id"])')

# 3. Poll until the run leaves the running state. Every stage reports progress.
curl -s "$API/api/research/runs/$RUN" -H "$AUTH" | python3 -c 'import json,sys; d=json.load(sys.stdin)["run"]; print(d["status"], d.get("stage"), d.get("score"))'

# 4. Read the profile: claims per category, each with source URL, retrieval date and type.
curl -s "$API/api/companies/$(curl -s "$API/api/research/runs/$RUN" -H "$AUTH" | python3 -c 'import json,sys; print(json.load(sys.stdin)["run"]["company_id"])')/profile?run_id=$RUN" -H "$AUTH" > profile.json

# 5. Matching, decision makers and the strategy are all read per run.
curl -s "$API/api/runs/$RUN/matches" -H "$AUTH" > matches.json
curl -s "$API/api/runs/$RUN/decision-makers" -H "$AUTH" > contacts.json
curl -s "$API/api/runs/$RUN/strategy" -H "$AUTH" > strategy.json

# 6. Export. Formats: html, pdf, xlsx, json. Locales: ar, en.
REPORT=$(curl -s -X POST "$API/api/runs/$RUN/exports" -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"format":"pdf","locale":"ar","include_contacts":false}' | python3 -c 'import json,sys; print(json.load(sys.stdin)["report"]["id"])')

curl -s -L "$API/api/reports/$REPORT/download" -H "$AUTH" -o report.pdf
```

Notes that matter when you build against this:

- `POST /api/auth/login` returns `{"token": "...", "user": {...}}`. Send that token as the bearer.
- A freshly woken free-tier instance can answer `502` from the platform edge for a few seconds while
  the container starts. Retry once; `/api/health` returning `200` means the app is up.

- A run that cannot reach the research provider finishes as `blocked` with the reason in `error`; it does not fail silently.
- Paid enrichment never spends on its own. `POST /api/runs/{id}/enrichment` creates a request in
  `pending_approval`; nothing is sent to SignalHire until `POST /api/enrichment/{id}/approve`.
- Outbound email drafts start as `draft` and only leave after `POST /api/email-drafts/{id}/approve`.
- Claim types are `verified`, `estimate`, `inference` and `unavailable`. Treat anything other than
  `verified` as a lead, not a fact.
