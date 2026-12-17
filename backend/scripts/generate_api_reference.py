#!/usr/bin/env python3
"""Generate docs/API.md from the FastAPI OpenAPI schema.

The reference is generated, never hand-written, so it cannot drift from the code:

    python scripts/generate_api_reference.py            # write docs/API.md
    python scripts/generate_api_reference.py --check     # fail if docs/API.md is stale

By default the schema comes from the application object itself (`app.main:app`), which is what CI
uses. Pass --openapi <file-or-url> to generate from a deployed instance instead.
"""
from __future__ import annotations

import argparse
import json
import sys
import urllib.request
from pathlib import Path

METHOD_ORDER = ["get", "post", "put", "patch", "delete"]
HTTP_METHODS = set(METHOD_ORDER)
GROUP_TITLES = {
    "auth": "Authentication and users",
    "research": "Research runs",
    "companies": "Companies and profiles",
    "kb": "Knowledge base",
    "runs": "Matching, contacts and strategy (per run)",
    "matching": "Matching",
    "enrichment": "SignalHire enrichment",
    "contacts": "Contacts",
    "email-drafts": "Outbound drafts",
    "exports": "Exports",
    "reports": "Reports",
    "settings": "Settings and integrations",
    "dashboard": "Dashboard",
    "usage": "Usage and cost",
    "audit": "Activity and audit",
    "health": "Health",
    "meta": "Metadata",
    "root": "Root and health",
    "integrations": "Integrations and connection tests",
}


def load_schema(source: str | None) -> dict:
    if source:
        if source.startswith("http"):
            with urllib.request.urlopen(source, timeout=60) as response:
                return json.load(response)
        return json.loads(Path(source).read_text())
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from app.main import app  # noqa: WPS433 (import after path setup is intentional)

    return app.openapi()


def resolve(schema: dict, node: dict, seen: tuple[str, ...] = ()) -> dict:
    """Follow a local $ref, guarding against cycles."""
    if not isinstance(node, dict):
        return {}
    ref = node.get("$ref")
    if not ref:
        return node
    name = ref.rsplit("/", 1)[-1]
    if name in seen:
        return {"title": name, "description": "(recursive reference)"}
    target = schema.get("components", {}).get("schemas", {}).get(name, {})
    return resolve(schema, target, seen + (name,))


def type_of(schema: dict, node: dict) -> str:
    node = resolve(schema, node)
    if "anyOf" in node:
        return " | ".join(type_of(schema, part) for part in node["anyOf"])
    if "oneOf" in node:
        return " | ".join(type_of(schema, part) for part in node["oneOf"])
    kind = node.get("type")
    if kind == "array":
        return f"array<{type_of(schema, node.get('items', {}))}>"
    if kind == "object" and node.get("additionalProperties"):
        return f"object<string, {type_of(schema, node['additionalProperties'])}>"
    if not kind and node.get("properties"):
        return "object"
    if not kind and node.get("$ref"):
        return type_of(schema, node)
    return kind or "any"


def constraints(node: dict) -> str:
    node = resolve({}, node)
    bits = []
    for key, label in (
        ("enum", "one of"),
        ("minimum", "min"),
        ("maximum", "max"),
        ("minLength", "min length"),
        ("maxLength", "max length"),
        ("pattern", "pattern"),
        ("default", "default"),
        ("format", "format"),
    ):
        if key in node and node[key] not in (None, [], ""):
            bits.append(f"{label}: `{node[key]}`")
    return ", ".join(bits)


def field_rows(schema: dict, node: dict, prefix: str = "", depth: int = 0) -> list[str]:
    """Render an object's properties as markdown table rows, two levels deep."""
    node = resolve(schema, node)
    rows: list[str] = []
    required = set(node.get("required", []))
    for name, prop in (node.get("properties") or {}).items():
        resolved = resolve(schema, prop)
        label = f"{prefix}{name}"
        rows.append(
            "| `{name}` | {type} | {req} | {notes} |".format(
                name=label,
                type=type_of(schema, prop),
                req="yes" if name in required else "no",
                notes=constraints(resolved) or resolved.get("description", "") or "",
            )
        )
        if depth < 1 and resolved.get("properties"):
            rows.extend(field_rows(schema, resolved, prefix=f"{label}.", depth=depth + 1))
        items = resolve(schema, resolved.get("items", {})) if resolved.get("type") == "array" else {}
        if depth < 1 and items.get("properties"):
            rows.extend(field_rows(schema, items, prefix=f"{label}[].", depth=depth + 1))
    return rows


def auth_label(operation: dict, schema: dict) -> str:
    security = operation.get("security", schema.get("security"))
    if security == []:
        return "none (public)"
    schemes = schema.get("components", {}).get("securitySchemes", {})
    names = [name for entry in (security or []) for name in entry]
    if not names:
        return "none (public)"
    parts = []
    for name in names:
        scheme = schemes.get(name, {})
        parts.append(f"`Authorization: Bearer <jwt>` ({scheme.get('scheme', 'http')} {name})")
    return ", ".join(parts)


def body_section(schema: dict, operation: dict) -> list[str]:
    request_body = operation.get("requestBody")
    if not request_body:
        return []
    for content_type, media in request_body.get("content", {}).items():
        body = media.get("schema", {})
        lines = [f"**Request body** (`{content_type}`, {'required' if request_body.get('required') else 'optional'})", ""]
        if content_type.startswith("multipart/"):
            lines.append("`multipart/form-data` upload: send the file in the `file` field and the metadata as form fields.")
            lines.append("")
        rows = field_rows(schema, body)
        if rows:
            lines.append("| Field | Type | Required | Notes |")
            lines.append("| --- | --- | --- | --- |")
            lines.extend(rows)
        else:
            lines.append(f"Schema: `{type_of(schema, body)}`.")
        lines.append("")
        return lines
    return []


def params_section(operation: dict, schema: dict) -> list[str]:
    params = operation.get("parameters") or []
    if not params:
        return []
    lines = ["| Parameter | In | Type | Required | Notes |", "| --- | --- | --- | --- | --- |"]
    for param in params:
        resolved = resolve(schema, param)
        lines.append(
            "| `{name}` | {where} | {type} | {req} | {notes} |".format(
                name=resolved.get("name"),
                where=resolved.get("in"),
                type=type_of(schema, resolved.get("schema", {})),
                req="yes" if resolved.get("required") else "no",
                notes=constraints(resolved.get("schema", {})) or resolved.get("description", "") or "",
            )
        )
    lines.append("")
    return lines


def responses_section(schema: dict, operation: dict) -> list[str]:
    responses = operation.get("responses") or {}
    lines = ["| Status | Meaning | Body |", "| --- | --- | --- |"]
    for status in sorted(responses, key=lambda value: (value.isdigit() is False, value)):
        response = responses[status]
        body = "no body"
        for _content_type, media in (response.get("content") or {}).items():
            node = media.get("schema", {})
            rendered_type = type_of(schema, node)
            body = "untyped in the schema" if rendered_type in ("any", "object") and not node.get("properties") else f"`{rendered_type}`"
            break
        lines.append(f"| `{status}` | {response.get('description', '').strip() or '-'} | {body} |")
    lines.append("")
    return lines


WORKED_EXAMPLE = """
## Worked example: the research flow

A complete run against the deployed API. Set `API` to the instance you are calling.

```bash
API=https://ayat-electropi-production.up.railway.app

# 1. Sign in. The demo button on the login screen does the same thing.
TOKEN=$(curl -s -X POST "$API/api/auth/login" \\
  -H 'Content-Type: application/json' \\
  -d '{"email":"admin@ayat.local","password":"AyatAdmin!2026"}' | python3 -c 'import json,sys; print(json.load(sys.stdin)["token"])')

AUTH="Authorization: Bearer $TOKEN"

# 2. Start a research run. The response carries the run id and its initial stage.
RUN=$(curl -s -X POST "$API/api/research" -H "$AUTH" -H 'Content-Type: application/json' \\
  -d '{"company_name":"Vezeeta","country":"Egypt","website":"https://www.vezeeta.com","depth":"quick"}' \\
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
REPORT=$(curl -s -X POST "$API/api/runs/$RUN/exports" -H "$AUTH" -H 'Content-Type: application/json' \\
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
"""

ERROR_MODEL = """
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
"""


def anchor(title: str) -> str:
    slug = "".join(character.lower() if character.isalnum() else "-" for character in title)
    while "--" in slug:
        slug = slug.replace("--", "-")
    return slug.strip("-")


def render(schema: dict) -> str:
    info = schema.get("info", {})
    servers = schema.get("servers") or []
    groups: dict[str, list[tuple[str, str, dict]]] = {}
    for path in sorted(schema.get("paths", {})):
        for method, operation in schema["paths"][path].items():
            if method not in HTTP_METHODS:
                continue
            parts = [part for part in path.strip("/").split("/") if part]
            segment = parts[1] if parts and parts[0] == "api" and len(parts) > 1 else "root"
            groups.setdefault(segment, []).append((path, method, operation))

    lines = [
        f"# {info.get('title', 'API')} reference",
        "",
        f"Version {info.get('version', '-')}. This file is generated from the OpenAPI schema by",
        "`backend/scripts/generate_api_reference.py`; do not edit it by hand. Regenerate with",
        "`python scripts/generate_api_reference.py` from `backend/`, and `--check` to verify it is current.",
        "",
        f"- Interactive docs: `/docs` (Swagger UI) and `/openapi.json`",
        f"- Base URL: `{servers[0]['url'] if servers else 'https://ayat-electropi-production.up.railway.app'}`",
        "- Auth: `Authorization: Bearer <jwt>` from `POST /api/auth/login`",
        f"- Endpoints documented here: {sum(len(v) for v in groups.values())} across {len(schema.get('paths', {}))} paths",
        "",
        "## Contents",
        "",
    ]
    for segment in sorted(groups):
        title = GROUP_TITLES.get(segment, segment)
        lines.append(f"- [{title}](#{anchor(title)})")
    lines.append("")

    for segment in sorted(groups):
        title = GROUP_TITLES.get(segment, segment)
        lines += [f"## {title}", ""]
        for path, method, operation in sorted(groups[segment], key=lambda item: (item[0], METHOD_ORDER.index(item[1]))):
            lines += [f"### `{method.upper()} {path}`", ""]
            if operation.get("summary"):
                lines += [f"**{operation['summary']}**", ""]
            if operation.get("description"):
                lines += [operation["description"].strip(), ""]
            lines += [f"Auth: {auth_label(operation, schema)}", ""]
            lines += params_section(operation, schema)
            lines += body_section(schema, operation)
            lines += ["**Responses**", ""]
            lines += responses_section(schema, operation)
    lines += [ERROR_MODEL.strip(), "", WORKED_EXAMPLE.strip(), ""]
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--openapi", help="schema file or URL; defaults to the local app")
    parser.add_argument("--out", default=str(Path(__file__).resolve().parents[2] / "docs" / "API.md"))
    parser.add_argument("--check", action="store_true", help="exit 1 if the output file is out of date")
    args = parser.parse_args()

    rendered = render(load_schema(args.openapi))
    out = Path(args.out)
    if args.check:
        current = out.read_text() if out.exists() else ""
        if current.strip() != rendered.strip():
            print(f"{out} is out of date. Run: python scripts/generate_api_reference.py", file=sys.stderr)
            return 1
        print(f"{out} is current")
        return 0
    out.write_text(rendered)
    print(f"wrote {out} ({len(rendered.splitlines())} lines)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
