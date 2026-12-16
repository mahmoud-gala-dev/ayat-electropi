# User guide

## Signing in

Open the app (desktop build, or the hosted web app). Default accounts created on first start:

* `admin@ayat.local` / the `SEED_ADMIN_PASSWORD` you set (full access, settings, audit log)
* `analyst@ayat.local` / the `SEED_ANALYST_PASSWORD` (research, knowledge base, exports)
* a `viewer` account you create from Settings → users can read everything but cannot change anything

Change the seeded passwords immediately in a real deployment.

## First run: give the app its keys

1. Settings → **Gemini**: paste the API key, press **Test connection**. A green result lists the models
   the key can use. Set the model and leave grounding on.
2. Settings → **SignalHire**: paste the key, press **Test connection**. It reports the remaining credits.
3. Until a key is present the app still works, but every run is marked **SIMULATED** in the UI and the
   integration badges say **BLOCKED**. Simulated runs are useful for training and screenshots only; they
   are never presented as market intelligence.

## Researching a company

1. Dashboard → type the company name → **Start Research** (or Company Research in the sidebar).
2. Add the country and, when you know it, the website. The website is what makes identity confirmation
   reliable: the domain is checked against the sources the model actually retrieved.
3. Choose depth: Quick (one grounded pass), Deep (two), Advanced (three, adds documents, media, socials).
4. The progress screen shows the eleven stages with their real status. You can cancel, and retry from a
   failed stage without losing the stages that already succeeded.
5. When it finishes: score, claims, sources and cost are stored with the run.

## Reading the profile

Company Profile groups claims by category. Each claim shows its type (verified, estimate, inference,
unavailable), confidence, retrieval date and source link. Click the source to read the page the claim
came from. If a claim has no source it is labelled as an inference, never as a fact.

## Matching

AI Matching compares the researched company with the knowledge base. Each service gets a 0-100 score
built from six weighted components; open the card to see the exact breakdown, the external evidence
behind it and the internal document chunks it matched. The scoring criteria are printed at the bottom of
the same screen so anyone in the meeting can audit the number.

## Decision makers and contact details

Decision Makers lists the roles worth approaching, ranked by relevance. No contact details are collected
until you approve an enrichment request: the screen shows the estimated credits, you approve or reject,
and only then does the provider get called. Stored contacts carry a verification status and a retention
date, and each one can be opted out or deleted.

## Strategy and reports

Sales Strategist generates the executive overview, the opportunities, the target departments, the
conversation starters, the email drafts, the objections and the next actions. Email drafts start as
**drafts**: approving one records your approval in the audit log; the app never sends mail by itself.

Reports & Export produces four formats: interactive HTML (bilingual, sources included), PDF (Arabic or
English), a multi-sheet Excel workbook, and structured JSON. Contact details are only included when you
tick that box and your role allows it.

## Keeping an eye on cost

Usage & Cost shows tokens, credits and spend per day against the limits set in Settings. Activity & Audit
records every mutation with the user, the IP and the outcome.

## Keyboard and mouse

Right-click any table row, card, field or the sidebar for the app's own context menu (open, copy,
export, re-run, delete). The menu is keyboard navigable: arrow keys move, Escape closes. Arabic and
English switch from the header, and the theme follows the header toggle or the system setting.
