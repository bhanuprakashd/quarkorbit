"""
INSPIRE-HEP search source.
Free REST API — no API key required.
Only queried for physics/astronomy-relevant domains.
"""

import httpx
from typing import Optional

INSPIRE_BASE = "https://inspirehep.net/api/literature"

INSPIRE_DOMAINS = {"astronomy", "cosmology", "quantum", "aerospace", "spacetech"}

INSPIRE_FIELDS = (
    "titles,authors,abstracts,arxiv_eprints,dois,citation_count,"
    "earliest_date,inspire_categories,control_number"
)


def _parse_paper(hit: dict, domain: str) -> dict:
    meta = hit.get("metadata", {})

    title = ""
    titles = meta.get("titles", [])
    if titles:
        title = titles[0].get("title", "").strip()

    authors = []
    for a in meta.get("authors", [])[:20]:
        full = a.get("full_name", "")
        if full:
            authors.append(full)

    summary = ""
    for ab in meta.get("abstracts", []):
        summary = ab.get("value", "").replace("\n", " ").strip()
        if summary:
            break

    arxiv_id = ""
    for eprint in meta.get("arxiv_eprints", []):
        arxiv_id = eprint.get("value", "")
        if arxiv_id:
            break

    doi = ""
    for d in meta.get("dois", []):
        doi = d.get("value", "")
        if doi:
            break

    published = meta.get("earliest_date", "")[:10]  # YYYY-MM-DD
    citations = meta.get("citation_count", 0) or 0
    record_id = str(hit.get("id", ""))

    pdf_url = f"https://arxiv.org/pdf/{arxiv_id}" if arxiv_id else ""
    categories = [
        c.get("term", "") for c in meta.get("inspire_categories", []) if c.get("term")
    ]

    return {
        "id": f"inspirehep:{record_id}",
        "title": title,
        "authors": authors,
        "summary": summary,
        "published": published,
        "categories": categories,
        "pdf_url": pdf_url,
        "arxiv_id": arxiv_id or None,
        "domain": domain,
        "citations": citations,
        "influential_citations": None,
        "source": "inspirehep",
        "doi": doi or None,
        "primary_category": categories[0] if categories else "",
        "openalex_id": None,
    }


async def search_inspirehep(
    query: str,
    domain: str,
    max_results: int = 20,
    year_from: Optional[int] = None,
    year_to: Optional[int] = None,
) -> list:
    """Search INSPIRE-HEP. Returns [] for non-physics domains."""
    if domain not in INSPIRE_DOMAINS:
        return []

    params = {
        "q": query,
        "fields": INSPIRE_FIELDS,
        "sort": "mostcited",
        "size": min(max_results, 25),
        "page": 1,
    }
    if year_from is not None:
        params["q"] += f" AND date>={year_from}"
    if year_to is not None:
        params["q"] += f" AND date<={year_to}"

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(INSPIRE_BASE, params=params)
            response.raise_for_status()
            data = response.json()
    except Exception:
        return []  # graceful degradation

    hits = data.get("hits", {}).get("hits", [])
    papers = []
    for hit in hits:
        try:
            p = _parse_paper(hit, domain)
            if p["title"]:  # skip malformed entries
                papers.append(p)
        except Exception:
            continue
    return papers
