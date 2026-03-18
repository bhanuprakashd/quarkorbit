"""
OpenAlex search source.
Free REST API — no API key required.
Send User-Agent with mailto: for polite pool (100K req/day vs 10/sec throttle).
"""

import asyncio
import logging
import re
from datetime import date, timedelta
from typing import Optional

import httpx

logger = logging.getLogger(__name__)

OPENALEX_BASE = "https://api.openalex.org/works"

OPENALEX_HEADERS = {
    "User-Agent": "QuarkOrbit/1.0 (mailto:bhanu@quarkorbit.in)",
}

# Verified concept IDs — do not change without checking api.openalex.org/concepts
OPENALEX_CONCEPTS = {
    "quantum":        ["C62520636", "C119382340", "C154945302", "C119857082"],  # Quantum mechanics, Quantum computing, AI, ML
    "ai":             ["C154945302", "C119857082"],                              # AI, ML
    "ml":             ["C119857082", "C154945302"],                              # ML, AI
    "astronomy":      ["C1276947",   "C154945302", "C119857082"],               # Astronomy, AI, ML
    "cosmology":      ["C26405456",  "C154945302", "C119857082"],               # Cosmology, AI, ML
    "aerospace":      ["C146978453", "C154945302", "C119857082"],               # Aerospace engineering, AI, ML
    "communications": ["C76155785",  "C154945302", "C119857082"],               # Telecommunications, AI, ML
    "spacetech":      ["C104060986", "C154945302", "C119857082"],               # Space exploration, AI, ML
}

OPENALEX_SELECT = (
    "id,title,authorships,abstract_inverted_index,publication_date,"
    "cited_by_count,concepts,ids,open_access"
)

# Trending queries also need citation-by-year breakdown
OPENALEX_TRENDING_SELECT = OPENALEX_SELECT + ",counts_by_year"


def _reconstruct_abstract(inv: Optional[dict]) -> str:
    """Reconstruct plaintext abstract from OpenAlex inverted index format."""
    if not inv:
        return ""
    try:
        max_pos = max(max(positions) for positions in inv.values())
        slots: list = [""] * (max_pos + 1)
        for word, positions in inv.items():
            for pos in positions:
                if 0 <= pos <= max_pos:
                    slots[pos] = word
        return " ".join(slots)
    except (ValueError, TypeError):
        return ""


def parse_openalex_work(work: dict, domain: str) -> dict:
    """Parse a single OpenAlex work dict into our paper schema."""
    concepts = work.get("concepts") or []
    authorships = work.get("authorships") or []
    ids = work.get("ids") or {}
    oa = work.get("open_access") or {}

    arxiv_url = ids.get("arxiv") or ""
    arxiv_id = arxiv_url.split("/")[-1] if arxiv_url else None
    # Strip version suffix so Semantic Scholar enrichment can match
    if arxiv_id:
        arxiv_id = re.sub(r'v\d+$', '', arxiv_id.strip()) or None

    return {
        "id": work.get("id", ""),
        "title": (work.get("title") or "").strip(),
        "authors": [
            a["author"]["display_name"]
            for a in authorships[:20]
            if a.get("author") and a["author"].get("display_name")
        ],
        "summary": _reconstruct_abstract(work.get("abstract_inverted_index")),
        "published": work.get("publication_date") or "",
        "categories": [
            c["display_name"] for c in concepts[:5] if c.get("display_name")
        ],
        "pdf_url": oa.get("oa_url") or "",
        "arxiv_id": arxiv_id,
        "domain": domain,
        "citations": work.get("cited_by_count") or 0,
        "influential_citations": None,
        "source": "openalex",
        "doi": ids.get("doi"),
        "primary_category": concepts[0]["display_name"] if concepts else "",
        "openalex_id": work.get("id"),   # e.g. "https://openalex.org/W2741809807"
    }


async def search_openalex(
    query: str,
    domain: str,
    max_results: int = 20,
    year_from: Optional[int] = None,
    year_to: Optional[int] = None,
) -> list:
    """Search OpenAlex. Returns [] on any error (graceful degradation)."""
    concept_ids = OPENALEX_CONCEPTS.get(domain, [])

    filters = []
    if concept_ids:
        filters.append("concepts.id:" + "|".join(concept_ids))
    if year_from is not None:
        filters.append(f"from_publication_date:{year_from}-01-01")
    if year_to is not None:
        filters.append(f"to_publication_date:{year_to}-12-31")

    params: dict = {
        "search": query,
        "select": OPENALEX_SELECT,
        "per-page": min(max_results, 50),
        "page": 1,
    }
    if filters:
        params["filter"] = ",".join(filters)

    try:
        async with httpx.AsyncClient(
            timeout=10.0, headers=OPENALEX_HEADERS
        ) as client:
            response = await client.get(OPENALEX_BASE, params=params)
            response.raise_for_status()
            data = response.json()
    except Exception as exc:
        logger.warning("OpenAlex search failed: %s", exc)
        return []

    works = data.get("results") or []
    papers = []
    for work in works:
        try:
            p = parse_openalex_work(work, domain)
            if p["title"]:
                papers.append(p)
        except Exception:
            continue
    return papers
