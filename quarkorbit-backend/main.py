"""
QuarkOrbit Research Search Engine - FastAPI
State-of-the-art research discovery platform
"""

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from typing import Optional
import httpx
import xml.etree.ElementTree as ET
import asyncio
import os
import time

app = FastAPI(
    title="QuarkOrbit Research API",
    description="State-of-the-art research discovery engine for space, AI, and quantum domains",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DOMAIN_CONFIG = {
    "aerospace": {
        "arxiv_categories": ["cs.AI", "cs.LG", "physics.space-ph", "astro-ph.IM"]
    },
    "astronomy": {
        "arxiv_categories": [
            "astro-ph.GA",
            "astro-ph.IM",
            "astro-ph.SR",
            "astro-ph.CO",
            "astro-ph.EP",
        ]
    },
    "cosmology": {
        "arxiv_categories": ["astro-ph.CO", "astro-ph.GA", "hep-th", "gr-qc"]
    },
    "quantum": {
        "arxiv_categories": ["quant-ph", "cs.LG", "cs.AI", "cond-mat.supr-con"]
    },
    "communications": {"arxiv_categories": ["eess.SP", "eess.COM", "cs.IT", "math.IT"]},
    "spacetech": {
        "arxiv_categories": ["physics.space-ph", "astro-ph.IM", "cs.AI", "cs.RO"]
    },
    "ai": {"arxiv_categories": ["cs.AI", "cs.LG", "stat.ML"]},
    "ml": {"arxiv_categories": ["cs.LG", "stat.ML", "cs.AI"]},
}


class PaperParser:
    @staticmethod
    def get_text(element, tag: str) -> str:
        found = element.find(f"{{http://www.w3.org/2005/Atom}}{tag}")
        return (found.text or "").replace("\n", " ").strip()

    @staticmethod
    def get_attr(element, tag: str, attr: str) -> str:
        found = element.find(f'{{http://www.w3.org/2005/Atom}}link[@title="{tag}"]')
        return found.get(attr) or "" if found else ""

    @staticmethod
    def parse(entry, domain: str) -> dict:
        title = PaperParser.get_text(entry, "title")
        summary = PaperParser.get_text(entry, "summary")
        published = PaperParser.get_text(entry, "published")
        entry_id = PaperParser.get_text(entry, "id")

        authors = []
        for author in entry.findall("{http://www.w3.org/2005/Atom}author"):
            name = author.find("{http://www.w3.org/2005/Atom}name")
            if name is not None and name.text:
                authors.append(name.text)

        categories = []
        for cat in entry.findall("{http://www.w3.org/2005/Atom}category"):
            term = cat.get("term")
            if term:
                categories.append(term)

        primary_cat = entry.find("{http://arxiv.org/schemas/atom}primary_category")
        primary_category = (
            primary_cat.get("term")
            if primary_cat is not None
            else (categories[0] if categories else "")
        )

        pdf_url = PaperParser.get_attr(entry, "pdf", "href")
        arxiv_id = entry_id.split("/")[-1] if entry_id else ""

        return {
            "id": entry_id,
            "title": title,
            "authors": authors,
            "summary": summary,
            "published": published.split("T")[0] if published else "",
            "categories": categories,
            "pdf_url": pdf_url,
            "arxiv_id": arxiv_id,
            "domain": domain,
            "citations": 0,
            "source": "arxiv",
            "doi": None,
            "primary_category": primary_category,
        }


async def search_arxiv(
    query: str,
    domain: str,
    max_results: int = 20,
    year_from: Optional[int] = None,
    year_to: Optional[int] = None,
    retries: int = 3,
) -> list:
    """Search arXiv for papers"""
    config = DOMAIN_CONFIG.get(domain, DOMAIN_CONFIG["quantum"])
    categories = config["arxiv_categories"]
    category_query = " OR ".join([f"cat:{cat}" for cat in categories])

    keywords = [k for k in query.split() if k.strip()]
    if keywords:
        keyword_query = " AND ".join([f"all:{k}" for k in keywords])
    else:
        keyword_query = f"all:{domain}"

    search_query = f"({category_query}) AND ({keyword_query})"
    url = f"https://export.arxiv.org/api/query?search_query={search_query}&start=0&max_results={max_results}&sortBy=relevance&sortOrder=descending"

    response = None
    async with httpx.AsyncClient(timeout=30.0) as client:
        for attempt in range(retries):
            try:
                response = await client.get(url)
                if response.status_code == 429:
                    wait_time = 2**attempt
                    await asyncio.sleep(wait_time)
                    continue
                response.raise_for_status()
                break
            except httpx.HTTPStatusError as e:
                if attempt == retries - 1:
                    raise e
                await asyncio.sleep(2**attempt)

    root = ET.fromstring(response.text)
    entries = root.findall(".//{http://www.w3.org/2005/Atom}entry")

    papers = [PaperParser.parse(entry, domain) for entry in entries]
    return papers


@app.get("/")
async def root():
    return {
        "name": "QuarkOrbit Research API",
        "version": "2.0.0",
        "description": "State-of-the-art research discovery engine",
    }


@app.get("/health")
async def health():
    return {"status": "healthy"}


@app.get("/api/domains")
async def get_domains():
    """Get all available research domains"""
    domains = []
    for key, config in DOMAIN_CONFIG.items():
        domains.append(
            {
                "id": key,
                "label": key.capitalize(),
                "categories": config["arxiv_categories"],
            }
        )
    return {"domains": domains}


@app.get("/api/search")
async def search_papers(
    q: str = Query(..., description="Search query"),
    domain: str = Query("quantum", description="Research domain"),
    max_results: int = Query(20, ge=1, le=100),
    year_from: Optional[int] = Query(None),
    year_to: Optional[int] = Query(None),
):
    """Search for research papers"""
    start_time = time.time()

    if not q or not q.strip():
        raise HTTPException(status_code=400, detail="Query is required")

    papers = await search_arxiv(q, domain, max_results, year_from, year_to)

    # Build facets
    facets = {"categories": {}, "years": {}}
    for paper in papers:
        for cat in paper.get("categories", []):
            facets["categories"][cat] = facets["categories"].get(cat, 0) + 1
        year = paper.get("published", "")[:4]
        if year.isdigit():
            facets["years"][year] = facets["years"].get(year, 0) + 1

    execution_time = time.time() - start_time

    return {
        "papers": papers,
        "total": len(papers),
        "query": q,
        "domain": domain,
        "execution_time": round(execution_time, 3),
        "sources_used": ["arxiv"],
        "facets": facets,
    }


@app.get("/api/stats")
async def get_stats():
    """Get API statistics"""
    return {
        "total_papers": "2M+",
        "domains": len(DOMAIN_CONFIG),
        "sources": ["arXiv"],
        "categories": len(
            set(
                cat
                for config in DOMAIN_CONFIG.values()
                for cat in config["arxiv_categories"]
            )
        ),
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000)
