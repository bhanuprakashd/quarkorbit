"""
Semantic Scholar citation enrichment.
Uses bulk paper lookup by arXiv ID. Free tier — no API key required.
On 429 or any error: graceful fallback (citations stay 0).
S2 bulk endpoint max: 500 IDs per call.
"""

import asyncio
import logging
import re

logger = logging.getLogger(__name__)

S2_BATCH_SIZE = 500


def _enrich_sync(papers: list) -> list:
    """Blocking S2 enrichment — runs in thread executor."""
    try:
        from semanticscholar import SemanticScholar
    except ImportError:
        return papers  # library not installed — graceful skip

    # Collect papers that have an arXiv ID
    def _clean(aid: str) -> str:
        return re.sub(r'v\d+$', '', aid.strip()) if aid else ""

    indexed = {}
    for p in papers:
        if p.get("arxiv_id"):
            clean = _clean(p["arxiv_id"])
            if clean:
                indexed[clean] = p
    if not indexed:
        return papers

    sch = SemanticScholar()
    arxiv_ids = [f"arXiv:{aid}" for aid in indexed.keys()]

    # Process in batches of S2_BATCH_SIZE
    for i in range(0, len(arxiv_ids), S2_BATCH_SIZE):
        batch = arxiv_ids[i : i + S2_BATCH_SIZE]
        try:
            results = sch.get_papers(batch, fields=["citationCount", "influentialCitationCount"])
            for result in results:
                if result is None:
                    continue
                # S2 returns arXiv ID in externalIds
                ext = getattr(result, "externalIds", {}) or {}
                aid = (ext.get("ArXiv") or "").strip()
                if aid and aid in indexed:
                    indexed[aid]["citations"] = result.citationCount or 0
                    indexed[aid]["influential_citations"] = result.influentialCitationCount or 0
        except Exception as exc:
            # 429, network error, etc. — skip this batch, citations stay 0
            logger.warning("Semantic Scholar enrichment failed: %s", exc)
            break

    return papers


async def enrich_with_citations(papers: list) -> list:
    """Enrich papers list with Semantic Scholar citation counts in-place."""
    loop = asyncio.get_running_loop()
    return await loop.run_in_executor(None, _enrich_sync, papers)
