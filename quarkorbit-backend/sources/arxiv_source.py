"""
arXiv search source using the `arxiv` pip library.
The arxiv library is synchronous — all calls are wrapped in run_in_executor
to avoid blocking the FastAPI event loop.
"""

import asyncio
import logging
from datetime import date
from typing import Optional
import arxiv

logger = logging.getLogger(__name__)


DOMAIN_CATEGORIES = {
    "aerospace":      ["cs.AI", "cs.LG", "physics.space-ph", "astro-ph.IM", "stat.ML"],
    "astronomy":      ["astro-ph.GA", "astro-ph.IM", "astro-ph.SR", "astro-ph.CO", "astro-ph.EP", "cs.AI", "cs.LG", "stat.ML"],
    "cosmology":      ["astro-ph.CO", "astro-ph.GA", "hep-th", "gr-qc", "cs.AI", "cs.LG", "stat.ML"],
    "quantum":        ["quant-ph", "cs.LG", "cs.AI", "cond-mat.supr-con", "stat.ML"],
    "communications": ["eess.SP", "eess.COM", "cs.IT", "math.IT", "cs.AI", "cs.LG", "stat.ML"],
    "spacetech":      ["physics.space-ph", "astro-ph.IM", "cs.AI", "cs.RO", "cs.LG", "stat.ML"],
    "ai":             ["cs.AI", "cs.LG", "stat.ML"],
    "ml":             ["cs.LG", "stat.ML", "cs.AI"],
}


_AI_CLAUSE = (
    '(all:"machine learning" OR all:"neural network" OR all:"deep learning" '
    'OR all:"artificial intelligence" OR all:transformer OR all:"reinforcement learning" '
    'OR all:"large language model" OR all:LLM OR all:"foundation model" '
    'OR all:"convolutional neural network")'
)


def _build_query(query: str, domain: str, year_from: Optional[int], year_to: Optional[int]) -> str:
    categories = DOMAIN_CATEGORIES.get(domain, DOMAIN_CATEGORIES["quantum"])
    cat_query = " OR ".join(f"cat:{c}" for c in categories)
    keywords = [k for k in query.split() if k.strip()]
    kw_query = " AND ".join(f"all:{k}" for k in keywords) if keywords else f"all:{domain}"
    q = f"({cat_query}) AND ({kw_query}) AND {_AI_CLAUSE}"
    if year_from or year_to:
        yf = f"{year_from}0101" if year_from else "19000101"
        yt = f"{year_to}1231" if year_to else date.today().strftime("%Y1231")
        q += f" AND submittedDate:[{yf} TO {yt}]"
    return q


def _fetch_sync(query: str, max_results: int) -> list:
    try:
        client = arxiv.Client(num_retries=3, delay_seconds=3.0)
        search = arxiv.Search(
            query=query,
            max_results=max_results,
            sort_by=arxiv.SortCriterion.Relevance,
        )
        papers = []
        for result in client.results(search):
            arxiv_id = result.entry_id.split("/")[-1]
            pdf_url = next(
                (str(l.href) for l in result.links if "pdf" in str(l.href)),
                ""
            )
            papers.append({
                "id": result.entry_id,
                "title": result.title.replace("\n", " ").strip(),
                "authors": [a.name for a in result.authors],
                "summary": result.summary.replace("\n", " ").strip(),
                "published": result.published.strftime("%Y-%m-%d") if result.published else "",
                "categories": result.categories,
                "pdf_url": pdf_url,
                "arxiv_id": arxiv_id,
                "domain": "",  # filled by caller
                "citations": 0,
                "influential_citations": None,
                "source": "arxiv",
                "doi": result.doi,
                "primary_category": result.primary_category,
                "openalex_id": None,
            })
        return papers
    except Exception as exc:
        logger.warning("arXiv fetch failed: %s", exc)
        return []


async def search_arxiv(
    query: str,
    domain: str,
    max_results: int = 20,
    year_from: Optional[int] = None,
    year_to: Optional[int] = None,
) -> list:
    """Search arXiv. Runs blocking library in thread executor."""
    q = _build_query(query, domain, year_from, year_to)
    loop = asyncio.get_running_loop()
    papers = await loop.run_in_executor(None, _fetch_sync, q, max_results)
    for p in papers:
        p["domain"] = domain
    return papers
