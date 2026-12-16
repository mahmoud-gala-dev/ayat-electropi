"""Company identity disambiguation."""
from __future__ import annotations

from typing import Iterable, Optional

from .sources import domain_of, is_aggregator


def assess_identity(
    name: str,
    country: str,
    website: str,
    source_urls: Iterable[str],
    claimed_canonical: Optional[str] = None,
) -> dict:
    """Decide how confident we are that the researched entity is the requested company.

    Rules (deterministic and auditable):
    * ``confirmed``  - the supplied website domain appears among grounded sources.
    * ``probable``   - no website supplied, but two or more grounded sources share one
      non-aggregator domain that contains the company name token.
    * ``ambiguous``  - grounded sources point at several unrelated non-aggregator domains.
    * ``unresolved`` - no usable evidence.
    """
    urls = [u for u in source_urls if u]
    domains = [domain_of(u) for u in urls]
    company_domains = [d for d in domains if d and not is_aggregator("https://" + d)]
    unique_domains = sorted(set(company_domains))
    notes: list[str] = []
    status = "unresolved"
    confidence = 0.2

    token = (name or "").lower().split()[0] if (name or "").strip() else ""
    if website:
        site_domain = domain_of(website)
        if site_domain:
            if site_domain in unique_domains:
                status, confidence = "confirmed", 0.95
                notes.append(f"supplied website domain {site_domain} appears in grounded sources")
            else:
                notes.append(f"supplied website domain {site_domain} not found among grounded sources")
    if status == "unresolved" and unique_domains:
        token_matches = [d for d in unique_domains if token and token in d.replace("-", "")]
        counts: dict[str, int] = {}
        for d in company_domains:
            counts[d] = counts.get(d, 0) + 1
        top = max(counts.values()) if counts else 0
        if len(unique_domains) == 1 and top >= 2:
            status, confidence = "probable", 0.75
            notes.append(f"grounded sources concentrate on {unique_domains[0]}")
        elif token_matches and len(token_matches) <= 2:
            status, confidence = "probable", 0.7
            notes.append("grounded source domain matches the requested company name")
        elif len(unique_domains) > 3:
            status, confidence = "ambiguous", 0.35
            notes.append(f"{len(unique_domains)} unrelated domains cited; identity needs review")
    if country:
        notes.append(f"requested country: {country}")
    canonical = claimed_canonical or name
    return {
        "status": status,
        "confidence": confidence,
        "canonical_name": canonical,
        "notes": "; ".join(notes) if notes else "no grounded evidence to confirm identity",
    }
