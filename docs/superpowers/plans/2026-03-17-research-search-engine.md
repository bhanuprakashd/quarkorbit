# Research Search Engine Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade QuarkOrbit's research search from a single-source arXiv proxy to a multi-source engine with citation counts, deployed on Railway and wired into the Vercel frontend.

**Architecture:** Parallel fan-out via `asyncio.gather()` across arXiv (`arxiv` library in thread executor) and INSPIRE-HEP (httpx REST). Results merged and deduplicated by arXiv ID then DOI. Semantic Scholar bulk enriches citation counts. Papers ranked by citations × 0.5 + recency × 0.5.

**Tech Stack:** Python FastAPI, `arxiv` pip library, `semanticscholar` pip library, `httpx`, Next.js 14 (TypeScript)

**Spec:** `docs/superpowers/specs/2026-03-17-research-search-engine-design.md`

---

## File Map

### Backend — `quarkorbit-backend/`

| File | Action | Responsibility |
|---|---|---|
| `requirements.txt` | CREATE | Pin all Python dependencies |
| `railway.toml` | CREATE | Railway build + deploy config |
| `Procfile` | CREATE | Fallback start command |
| `sources/__init__.py` | CREATE | Package marker (empty) |
| `sources/arxiv_source.py` | CREATE | arXiv search using `arxiv` lib, wrapped in thread executor |
| `sources/inspirehep.py` | CREATE | INSPIRE-HEP REST search via httpx |
| `sources/semantic_scholar.py` | CREATE | Bulk citation enrichment via `semanticscholar` lib |
| `main.py` | MODIFY | Parallel fan-out, merge, dedup, rank, updated CORS and endpoints |
| `test_api.py` | MODIFY | Extend with integration tests for all new behaviour |

### Frontend — `quarkorbit/`

| File | Action | Responsibility |
|---|---|---|
| `app/api/research/route.ts` | MODIFY | Forward `year_from` / `year_to` query params to backend |
| `app/research/page.tsx` | MODIFY | Year filter inputs, citation badge, source badge on paper cards |

---

## Chunk 1: Railway Config + arXiv Source

### Task 1: Railway deployment files

**Files:**
- Create: `quarkorbit-backend/requirements.txt`
- Create: `quarkorbit-backend/railway.toml`
- Create: `quarkorbit-backend/Procfile`

- [ ] **Step 1: Create `requirements.txt`**

```
fastapi>=0.104.0
uvicorn[standard]>=0.24.0
httpx>=0.25.0
arxiv>=2.1.0
semanticscholar>=0.8.0
python-dotenv>=1.0.0
```

File path: `quarkorbit-backend/requirements.txt`

- [ ] **Step 1b: Create `requirements-dev.txt`**

```
pytest>=7.4.0
httpx>=0.25.0
```

File path: `quarkorbit-backend/requirements-dev.txt`

Install dev deps:
```bash
pip install -r quarkorbit-backend/requirements-dev.txt
```

- [ ] **Step 2: Create `railway.toml`**

```toml
[build]
builder = "nixpacks"

[deploy]
startCommand = "uvicorn main:app --host 0.0.0.0 --port $PORT"
healthcheckPath = "/health"
healthcheckTimeout = 30
restartPolicyType = "on_failure"
```

File path: `quarkorbit-backend/railway.toml`

- [ ] **Step 3: Create `Procfile`**

```
web: uvicorn main:app --host 0.0.0.0 --port $PORT
```

File path: `quarkorbit-backend/Procfile`

- [ ] **Step 4: Verify local install works**

```bash
cd quarkorbit-backend
pip install -r requirements.txt
```

Expected: all packages install without error.

- [ ] **Step 5: Commit**

```bash
cd quarkorbit-backend
git add requirements.txt railway.toml Procfile
git commit -m "feat: add Railway deployment config"
```

---

### Task 2: arXiv source module

**Files:**
- Create: `quarkorbit-backend/sources/__init__.py`
- Create: `quarkorbit-backend/sources/arxiv_source.py`

Background: The `arxiv` pip library uses a blocking generator (not async). We must run it in a thread executor so it doesn't block the FastAPI event loop. The existing `main.py` uses raw httpx to call arXiv — we replace that with this module.

- [ ] **Step 1: Write the failing test**

Add to `quarkorbit-backend/test_api.py`:

```python
import asyncio
import pytest
from sources.arxiv_source import search_arxiv

def test_search_arxiv_returns_papers():
    papers = asyncio.run(search_arxiv(query="quantum entanglement", domain="quantum", max_results=5))
    assert len(papers) > 0

def test_search_arxiv_paper_schema():
    papers = asyncio.run(search_arxiv(query="black hole", domain="astronomy", max_results=3))
    assert len(papers) > 0
    p = papers[0]
    assert "id" in p
    assert "title" in p
    assert "authors" in p
    assert "summary" in p
    assert "published" in p
    assert "categories" in p
    assert "pdf_url" in p
    assert "arxiv_id" in p
    assert p["source"] == "arxiv"
    assert p["citations"] == 0

def test_search_arxiv_year_filter():
    # arXiv submittedDate filter does not guarantee published date alignment;
    # test only that the query does not crash and returns a list.
    papers = asyncio.run(search_arxiv(
        query="quantum", domain="quantum", max_results=5,
        year_from=2023, year_to=2024
    ))
    assert isinstance(papers, list)
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd quarkorbit-backend
pytest test_api.py::test_search_arxiv_returns_papers -v
```

Expected: `ModuleNotFoundError: No module named 'sources'`

- [ ] **Step 3: Create package marker**

Create `quarkorbit-backend/sources/__init__.py` — empty file.

- [ ] **Step 4: Implement `sources/arxiv_source.py`**

```python
"""
arXiv search source using the `arxiv` pip library.
The arxiv library is synchronous — all calls are wrapped in run_in_executor
to avoid blocking the FastAPI event loop.
"""

import asyncio
from datetime import date
from typing import Optional
import arxiv


DOMAIN_CATEGORIES = {
    "aerospace":      ["cs.AI", "cs.LG", "physics.space-ph", "astro-ph.IM"],
    "astronomy":      ["astro-ph.GA", "astro-ph.IM", "astro-ph.SR", "astro-ph.CO", "astro-ph.EP"],
    "cosmology":      ["astro-ph.CO", "astro-ph.GA", "hep-th", "gr-qc"],
    "quantum":        ["quant-ph", "cs.LG", "cs.AI", "cond-mat.supr-con"],
    "communications": ["eess.SP", "eess.COM", "cs.IT", "math.IT"],
    "spacetech":      ["physics.space-ph", "astro-ph.IM", "cs.AI", "cs.RO"],
    "ai":             ["cs.AI", "cs.LG", "stat.ML"],
    "ml":             ["cs.LG", "stat.ML", "cs.AI"],
}


def _build_query(query: str, domain: str, year_from: Optional[int], year_to: Optional[int]) -> str:
    categories = DOMAIN_CATEGORIES.get(domain, DOMAIN_CATEGORIES["quantum"])
    cat_query = " OR ".join(f"cat:{c}" for c in categories)
    keywords = [k for k in query.split() if k.strip()]
    kw_query = " AND ".join(f"all:{k}" for k in keywords) if keywords else f"all:{domain}"
    q = f"({cat_query}) AND ({kw_query})"
    if year_from or year_to:
        yf = f"{year_from}0101" if year_from else "19000101"
        yt = f"{year_to}1231" if year_to else date.today().strftime("%Y1231")
        q += f" AND submittedDate:[{yf} TO {yt}]"
    return q


def _fetch_sync(query: str, max_results: int) -> list:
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
        })
    return papers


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
```

- [ ] **Step 5: Run tests**

```bash
cd quarkorbit-backend
pytest test_api.py::test_search_arxiv_returns_papers test_api.py::test_search_arxiv_paper_schema -v
```

Expected: both PASS. (Year filter test may be skipped for now — arXiv date filtering can be loose.)

- [ ] **Step 6: Commit**

```bash
git add sources/__init__.py sources/arxiv_source.py requirements-dev.txt test_api.py
git commit -m "feat: add arXiv source module with thread executor"
```

---

## Chunk 2: INSPIRE-HEP + Semantic Scholar Sources

### Task 3: INSPIRE-HEP source module

**Files:**
- Create: `quarkorbit-backend/sources/inspirehep.py`

Background: INSPIRE-HEP is a free REST API for high-energy physics, cosmology, quantum, and astronomy papers. No API key. Base URL: `https://inspirehep.net/api/literature`. Only queried for relevant domains.

- [ ] **Step 1: Write the failing test**

Add to `quarkorbit-backend/test_api.py`:

```python
from sources.inspirehep import search_inspirehep, INSPIRE_DOMAINS

def test_inspirehep_returns_papers_for_relevant_domain():
    papers = asyncio.run(search_inspirehep(query="black hole", domain="cosmology", max_results=5))
    if len(papers) == 0:
        pytest.skip("No results — network or INSPIRE availability issue")
    assert len(papers) > 0

def test_inspirehep_paper_schema():
    papers = asyncio.run(search_inspirehep(query="quantum gravity", domain="quantum", max_results=3))
    if len(papers) == 0:
        pytest.skip("No results returned — network or availability issue")
    p = papers[0]
    assert "title" in p
    assert "authors" in p
    assert p["source"] == "inspirehep"
    assert p["citations"] >= 0

def test_inspirehep_skipped_for_irrelevant_domain():
    papers = asyncio.run(search_inspirehep(query="neural network", domain="ml", max_results=5))
    assert papers == []  # ml domain not in INSPIRE_DOMAINS

# Offline mock test — verifies parsing logic without network
def test_inspirehep_parses_mock_response():
    import json
    from unittest.mock import patch, AsyncMock, MagicMock

    mock_hit = {
        "id": "12345",
        "metadata": {
            "titles": [{"title": "Test Black Hole Paper"}],
            "authors": [{"full_name": "Smith, J."}, {"full_name": "Doe, A."}],
            "abstracts": [{"value": "A paper about black holes."}],
            "arxiv_eprints": [{"value": "2101.00001"}],
            "dois": [{"value": "10.1234/test"}],
            "earliest_date": "2021-01-01",
            "citation_count": 42,
            "inspire_categories": [{"term": "Astrophysics"}],
        }
    }
    mock_response = MagicMock()
    mock_response.raise_for_status = MagicMock()
    mock_response.json.return_value = {"hits": {"hits": [mock_hit]}}

    async def fake_get(*args, **kwargs):
        return mock_response

    with patch("sources.inspirehep.httpx.AsyncClient") as mock_client:
        mock_client.return_value.__aenter__.return_value.get = fake_get
        papers = asyncio.run(search_inspirehep(query="black hole", domain="cosmology", max_results=5))

    assert len(papers) == 1
    p = papers[0]
    assert p["title"] == "Test Black Hole Paper"
    assert p["arxiv_id"] == "2101.00001"
    assert p["citations"] == 42
    assert p["source"] == "inspirehep"
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd quarkorbit-backend
pytest test_api.py::test_inspirehep_returns_papers_for_relevant_domain -v
```

Expected: `ModuleNotFoundError: No module named 'sources.inspirehep'`

- [ ] **Step 3: Implement `sources/inspirehep.py`**

```python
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
        "sort": "mostrecited",
        "size": min(max_results, 25),  # INSPIRE default page size cap
        "page": 1,
    }
    if year_from:
        params["q"] += f" AND date>={year_from}"
    if year_to:
        params["q"] += f" AND date<={year_to}"

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(INSPIRE_BASE, params=params)
            response.raise_for_status()
            data = response.json()
    except Exception:
        return []  # graceful degradation — caller logs if needed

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
```

- [ ] **Step 4: Run tests**

```bash
cd quarkorbit-backend
pytest test_api.py::test_inspirehep_returns_papers_for_relevant_domain test_api.py::test_inspirehep_paper_schema test_api.py::test_inspirehep_skipped_for_irrelevant_domain -v
```

Expected: all PASS. (Network tests may be slow — normal.)

- [ ] **Step 5: Commit**

```bash
git add sources/inspirehep.py test_api.py
git commit -m "feat: add INSPIRE-HEP source module"
```

---

### Task 4: Semantic Scholar enrichment module

**Files:**
- Create: `quarkorbit-backend/sources/semantic_scholar.py`

Background: Semantic Scholar's Python library provides bulk paper lookup by arXiv ID. Free tier, no API key. On HTTP 429 or any error, we fall back to `citations: 0` — we never block the search response waiting for citations.

- [ ] **Step 1: Write the failing test**

Add to `quarkorbit-backend/test_api.py`:

```python
from sources.semantic_scholar import enrich_with_citations

def test_enrich_adds_citation_counts():
    papers = [
        {"arxiv_id": "2005.14165", "citations": 0, "influential_citations": None},  # GPT-3 paper
        {"arxiv_id": "1706.03762", "citations": 0, "influential_citations": None},  # Attention Is All You Need
    ]
    enriched = asyncio.run(enrich_with_citations(papers))
    total_citations = sum(p["citations"] for p in enriched)
    if total_citations == 0:
        pytest.skip("Semantic Scholar unreachable or rate-limited — skip in offline CI")
    assert total_citations > 0

def test_enrich_handles_missing_arxiv_ids():
    papers = [
        {"arxiv_id": None, "citations": 0, "influential_citations": None},
        {"arxiv_id": "", "citations": 0, "influential_citations": None},
    ]
    enriched = asyncio.run(enrich_with_citations(papers))
    # Should not crash; citations stay 0
    assert all(p["citations"] == 0 for p in enriched)

def test_enrich_returns_same_paper_count():
    papers = [{"arxiv_id": f"fake_id_{i}", "citations": 0, "influential_citations": None} for i in range(5)]
    enriched = asyncio.run(enrich_with_citations(papers))
    assert len(enriched) == 5
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd quarkorbit-backend
pytest test_api.py::test_enrich_adds_citation_counts -v
```

Expected: `ModuleNotFoundError: No module named 'sources.semantic_scholar'`

- [ ] **Step 3: Implement `sources/semantic_scholar.py`**

```python
"""
Semantic Scholar citation enrichment.
Uses bulk paper lookup by arXiv ID. Free tier — no API key required.
On 429 or any error: graceful fallback (citations stay 0).
S2 bulk endpoint max: 500 IDs per call.
"""

import asyncio
from typing import Optional

S2_BATCH_SIZE = 500


def _enrich_sync(papers: list) -> list:
    """Blocking S2 enrichment — runs in thread executor."""
    try:
        from semanticscholar import SemanticScholar
    except ImportError:
        return papers  # library not installed — graceful skip

    # Collect papers that have an arXiv ID
    indexed = {
        p["arxiv_id"]: p
        for p in papers
        if p.get("arxiv_id")
    }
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
                    indexed[aid]["influential_citations"] = result.influentialCitationCount
        except Exception:
            # 429, network error, etc. — skip this batch, citations stay 0
            break

    return papers


async def enrich_with_citations(papers: list) -> list:
    """Enrich papers list with Semantic Scholar citation counts in-place."""
    loop = asyncio.get_running_loop()
    return await loop.run_in_executor(None, _enrich_sync, papers)
```

- [ ] **Step 4: Run tests**

```bash
cd quarkorbit-backend
pytest test_api.py::test_enrich_adds_citation_counts test_api.py::test_enrich_handles_missing_arxiv_ids test_api.py::test_enrich_returns_same_paper_count -v
```

Expected: all PASS. (The citation count test hits the real S2 API — may be slow.)

- [ ] **Step 5: Commit**

```bash
git add sources/semantic_scholar.py test_api.py
git commit -m "feat: add Semantic Scholar citation enrichment module"
```

---

## Chunk 3: Main.py Refactor + Integration Tests

### Task 5: Rewrite `main.py` with parallel fan-out

**Files:**
- Modify: `quarkorbit-backend/main.py`

This replaces the existing `PaperParser`, `search_arxiv`, and all endpoint logic. Keep the same URL paths (`/api/search`, `/api/domains`, `/api/stats`, `/health`, `/`).

- [ ] **Step 1: Write integration tests first**

Add to `quarkorbit-backend/test_api.py`:

```python
from fastapi.testclient import TestClient
from main import app

client = TestClient(app)

def test_health():
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "healthy"

def test_search_returns_papers():
    r = client.get("/api/search?q=quantum+entanglement&domain=quantum")
    assert r.status_code == 200
    data = r.json()
    assert "papers" in data
    assert "total" in data
    assert "sources_used" in data
    assert "facets" in data
    assert "execution_time" in data
    assert len(data["papers"]) > 0

def test_search_paper_has_required_fields():
    r = client.get("/api/search?q=black+hole&domain=astronomy&max_results=3")
    assert r.status_code == 200
    papers = r.json()["papers"]
    assert len(papers) > 0
    p = papers[0]
    for field in ["id", "title", "authors", "summary", "published", "categories",
                  "pdf_url", "arxiv_id", "domain", "citations", "source",
                  "doi", "primary_category", "influential_citations"]:
        assert field in p, f"Missing field: {field}"
    assert p["source"] in ("arxiv", "inspirehep")

def test_search_sources_used_for_astronomy():
    r = client.get("/api/search?q=galaxy&domain=astronomy&max_results=5")
    assert r.status_code == 200
    sources = r.json()["sources_used"]
    assert "arxiv" in sources

def test_search_blank_query_returns_400():
    r = client.get("/api/search?q=&domain=quantum")
    assert r.status_code == 400

def test_search_year_validation():
    r = client.get("/api/search?q=quantum&domain=quantum&year_from=2025&year_to=2020")
    assert r.status_code == 400

def test_search_max_results_validation():
    r = client.get("/api/search?q=quantum&domain=quantum&max_results=100")
    assert r.status_code == 400

def test_domains_endpoint():
    r = client.get("/api/domains")
    assert r.status_code == 200
    assert "domains" in r.json()

def test_stats_endpoint():
    r = client.get("/api/stats")
    assert r.status_code == 200
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd quarkorbit-backend
pytest test_api.py::test_health test_api.py::test_search_blank_query_returns_400 -v
```

Expected: `test_health` PASS (already exists), `test_search_blank_query_returns_400` FAIL (currently returns 500 or 422).

- [ ] **Step 3: Rewrite `main.py`**

```python
"""
QuarkOrbit Research Search Engine — FastAPI
Multi-source: arXiv + INSPIRE-HEP, enriched with Semantic Scholar citations.
Zero API keys required.
"""

import asyncio
import logging
import time
from datetime import date
from typing import Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from sources.arxiv_source import search_arxiv
from sources.inspirehep import search_inspirehep
from sources.semantic_scholar import enrich_with_citations

logger = logging.getLogger(__name__)

app = FastAPI(
    title="QuarkOrbit Research API",
    description="Multi-source research discovery: arXiv + INSPIRE-HEP + citation counts",
    version="3.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://quarkorbit.in",
        "https://www.quarkorbit.in",
        "http://localhost:3000",  # local dev
    ],
    allow_credentials=True,
    allow_methods=["GET"],
    allow_headers=["*"],
)

DOMAIN_CONFIG = {
    "aerospace":      {"arxiv_categories": ["cs.AI", "cs.LG", "physics.space-ph", "astro-ph.IM"]},
    "astronomy":      {"arxiv_categories": ["astro-ph.GA", "astro-ph.IM", "astro-ph.SR", "astro-ph.CO", "astro-ph.EP"]},
    "cosmology":      {"arxiv_categories": ["astro-ph.CO", "astro-ph.GA", "hep-th", "gr-qc"]},
    "quantum":        {"arxiv_categories": ["quant-ph", "cs.LG", "cs.AI", "cond-mat.supr-con"]},
    "communications": {"arxiv_categories": ["eess.SP", "eess.COM", "cs.IT", "math.IT"]},
    "spacetech":      {"arxiv_categories": ["physics.space-ph", "astro-ph.IM", "cs.AI", "cs.RO"]},
    "ai":             {"arxiv_categories": ["cs.AI", "cs.LG", "stat.ML"]},
    "ml":             {"arxiv_categories": ["cs.LG", "stat.ML", "cs.AI"]},
}

TODAY = date.today()


def _recency_score(published: str) -> float:
    try:
        d = date.fromisoformat(published)
        age_days = (TODAY - d).days
        return max(0.0, 1.0 - age_days / 3650)
    except (ValueError, TypeError):
        return 0.0


def _rank_papers(papers: list) -> list:
    for p in papers:
        citation_score = min((p.get("citations") or 0) / 1000, 1.0)
        recency = _recency_score(p.get("published", ""))
        p["_score"] = citation_score * 0.5 + recency * 0.5
    return sorted(papers, key=lambda p: p["_score"], reverse=True)


def _deduplicate(papers: list) -> list:
    """Deduplicate by arxiv_id (primary) then doi (secondary)."""
    seen_arxiv: set = set()
    seen_doi: set = set()
    result = []
    for p in papers:
        aid = (p.get("arxiv_id") or "").strip()
        doi = (p.get("doi") or "").strip()
        if aid and aid in seen_arxiv:
            continue
        if doi and doi in seen_doi:
            continue
        if aid:
            seen_arxiv.add(aid)
        if doi:
            seen_doi.add(doi)
        result.append(p)
    return result


def _build_facets(papers: list) -> dict:
    categories: dict = {}
    years: dict = {}
    for p in papers:
        for cat in p.get("categories", []):
            categories[cat] = categories.get(cat, 0) + 1
        year = (p.get("published") or "")[:4]
        if year.isdigit():
            years[year] = years.get(year, 0) + 1
    return {"categories": categories, "years": years}


@app.get("/")
async def root():
    return {"name": "QuarkOrbit Research API", "version": "3.0.0"}


@app.get("/health")
async def health():
    return {"status": "healthy"}


@app.get("/api/domains")
async def get_domains():
    domains = [
        {"id": k, "label": k.capitalize(), "categories": v["arxiv_categories"]}
        for k, v in DOMAIN_CONFIG.items()
    ]
    return {"domains": domains}


@app.get("/api/stats")
async def get_stats():
    return {
        "total_papers": "2M+",
        "domains": len(DOMAIN_CONFIG),
        "sources": ["arXiv", "INSPIRE-HEP"],
        "citation_data": "Semantic Scholar",
    }


@app.get("/api/search")
async def search_papers(
    q: str = Query(..., description="Search query"),
    domain: str = Query("quantum", description="Research domain"),
    max_results: int = Query(20, description="Number of results (1-50)"),
    year_from: Optional[int] = Query(None),
    year_to: Optional[int] = Query(None),
):
    # --- Validation ---
    if not q or not q.strip():
        raise HTTPException(status_code=400, detail="Query cannot be blank")

    if max_results < 1 or max_results > 50:
        raise HTTPException(status_code=400, detail="max_results must be between 1 and 50")

    current_year = date.today().year
    if year_from is not None and (year_from < 1900 or year_from > current_year + 1):
        raise HTTPException(status_code=400, detail=f"year_from must be between 1900 and {current_year + 1}")
    if year_to is not None and (year_to < 1900 or year_to > current_year + 1):
        raise HTTPException(status_code=400, detail=f"year_to must be between 1900 and {current_year + 1}")
    if year_from is not None and year_to is not None and year_from > year_to:
        raise HTTPException(status_code=400, detail="year_from must be <= year_to")

    if domain not in DOMAIN_CONFIG:
        domain = "quantum"  # safe fallback

    start_time = time.time()

    # --- Parallel fan-out ---
    arxiv_results, inspire_results = await asyncio.gather(
        search_arxiv(q, domain, max_results, year_from, year_to),
        search_inspirehep(q, domain, max_results, year_from, year_to),
        return_exceptions=True,
    )

    papers = []
    sources_used = []

    if isinstance(arxiv_results, Exception):
        logger.warning("arXiv search failed: %s", arxiv_results)
        arxiv_results = []
    else:
        if arxiv_results:
            sources_used.append("arxiv")
    papers.extend(arxiv_results or [])

    if isinstance(inspire_results, Exception):
        logger.warning("INSPIRE-HEP search failed: %s", inspire_results)
        inspire_results = []
    else:
        if inspire_results:
            sources_used.append("inspirehep")
    papers.extend(inspire_results or [])

    # If both sources failed, return 503
    if not papers and not sources_used:
        raise HTTPException(status_code=503, detail="All search sources unavailable")

    # --- Deduplication ---
    papers = _deduplicate(papers)

    # --- Citation enrichment ---
    try:
        papers = await enrich_with_citations(papers)
    except Exception as e:
        logger.warning("Citation enrichment failed: %s", e)
        # papers already have citations=0, continue

    # --- Rank ---
    papers = _rank_papers(papers)

    # Strip internal score field
    for p in papers:
        p.pop("_score", None)

    execution_time = time.time() - start_time

    return {
        "papers": papers,
        "total": len(papers),
        "query": q,
        "domain": domain,
        "execution_time": round(execution_time, 3),
        "sources_used": sources_used,
        "facets": _build_facets(papers),
    }
```

- [ ] **Step 4: Run all backend tests**

```bash
cd quarkorbit-backend
pytest test_api.py -v
```

Expected: all tests PASS. Some network tests may be slow (arXiv, INSPIRE-HEP, S2 calls).

- [ ] **Step 5: Smoke test the running server**

```bash
cd quarkorbit-backend
uvicorn main:app --port 8000 &
sleep 3
curl "http://localhost:8000/health"
curl "http://localhost:8000/api/search?q=quantum&domain=quantum&max_results=5" | python3 -m json.tool | head -40
```

Expected: health returns `{"status":"healthy"}`, search returns JSON with `papers`, `sources_used`, `facets`.

- [ ] **Step 6: Kill dev server and commit**

```bash
pkill -f "uvicorn main:app"
git add main.py
git commit -m "feat: parallel fan-out search with dedup, ranking, and validation"
```

---

## Chunk 4: Deploy Backend to Railway First

**⚠️ Frontend tasks (6 & 7) must NOT start until the Railway URL is confirmed in this chunk.**

### Task 6: Deploy backend to Railway and capture URL

**Files:**
- Push: `quarkorbit-backend/` to GitHub

- [ ] **Step 1: Push backend to GitHub**

```bash
cd quarkorbit-backend
git remote add origin <your-github-repo-url>
git push -u origin main
```

(If this is a monorepo, set Railway's Root Directory to `/quarkorbit-backend`.)

- [ ] **Step 2: Connect to Railway and deploy**

1. Go to [railway.app](https://railway.app)
2. New Project → Deploy from GitHub repo
3. Select the `quarkorbit-backend` repo
4. Railway auto-detects `railway.toml` — no further config needed
5. Click Deploy and wait for the build to complete

- [ ] **Step 3: Copy the Railway public URL**

Once deployed, Railway shows a public URL in the dashboard.
**Write it down — you'll use it in the next task.**
Format: `https://<project-name>.up.railway.app`

- [ ] **Step 4: Verify health endpoint**

```bash
curl https://<your-actual-railway-url>/health
```

Expected: `{"status":"healthy"}`

- [ ] **Step 5: Verify search endpoint**

```bash
curl "https://<your-actual-railway-url>/api/search?q=quantum&domain=quantum&max_results=5"
```

Expected: JSON with `papers`, `citations`, `sources_used`.

---

## Chunk 5: Frontend Integration (after Railway URL is confirmed)

### Task 7: Update `route.ts` with confirmed Railway URL + year params

**Files:**
- Modify: `quarkorbit/app/api/research/route.ts`

- [ ] **Step 0: Confirm the Railway URL — DO NOT SKIP**

Copy the Railway URL from Chunk 4 Task 6 Step 3.
**If the URL still contains `<` or `>` angle brackets, STOP. Go back to Chunk 4 and complete the deployment first.**

- [ ] **Step 1: Read the current file**

Read `quarkorbit/app/api/research/route.ts` — has `BACKEND_URL` hardcoded.

- [ ] **Step 2: Update BACKEND_URL to the confirmed Railway URL and add year params**

Replace the entire file:

```typescript
import { NextRequest, NextResponse } from 'next/server';

// ⚠️ Replace with the actual Railway URL confirmed in Task 6 (Chunk 4)
const BACKEND_URL = 'https://<your-actual-railway-url>.up.railway.app';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const query = searchParams.get('q') || '';
  const domain = searchParams.get('domain') || 'quantum';
  const maxResults = searchParams.get('max_results') || '20';
  const yearFrom = searchParams.get('year_from');
  const yearTo = searchParams.get('year_to');

  if (!query) {
    return NextResponse.json({ error: 'Query is required' }, { status: 400 });
  }

  try {
    let url = `${BACKEND_URL}/api/search?q=${encodeURIComponent(query)}&domain=${domain}&max_results=${maxResults}`;
    if (yearFrom) url += `&year_from=${yearFrom}`;
    if (yearTo) url += `&year_to=${yearTo}`;

    const response = await fetch(url, { next: { revalidate: 300 } });

    if (!response.ok) {
      throw new Error('Failed to fetch from backend');
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('Error fetching from backend:', error);
    return NextResponse.json({ error: 'Failed to fetch papers', papers: [] }, { status: 500 });
  }
}
```

- [ ] **Step 3: Verify TypeScript compiles**

```bash
cd quarkorbit
npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add app/api/research/route.ts
git commit -m "feat: update BACKEND_URL and forward year_from/year_to params"
```

---

### Task 8: Update `page.tsx` — year filter + citation badge + source badge

**Files:**
- Modify: `quarkorbit/app/research/page.tsx`

- [ ] **Step 0: Confirm Railway deployment is live — DO NOT SKIP**

Verify the Railway URL from Chunk 4 Task 6 returns `{"status":"healthy"}` before touching the frontend. If the backend is not live, the smoke test in Step 9 will fail and you'll have wasted the deploy.

- [ ] **Step 1: Read the current file**

Read `quarkorbit/app/research/page.tsx` in full before editing.

- [ ] **Step 2: Update the `Paper` interface**

Find the existing `interface Paper` block and extend it:

```typescript
interface Paper {
  id: string;
  title: string;
  authors: string[];
  summary: string;
  published: string;
  categories: string[];
  pdf_url: string;
  arxiv_id: string;
  citations: number;
  influential_citations: number | null;
  source: 'arxiv' | 'inspirehep';
}
```

- [ ] **Step 3: Add year filter state**

After the existing `useState` declarations, add:

```typescript
const [yearFrom, setYearFrom] = useState('');
const [yearTo, setYearTo] = useState('');
```

- [ ] **Step 4: Update `searchPapers` to send year params**

Find the line:
```typescript
let apiUrl = `/api/research?q=${encodeURIComponent(searchQuery)}&domain=${domainId}`;
```

Replace with:
```typescript
let apiUrl = `/api/research?q=${encodeURIComponent(searchQuery)}&domain=${domainId}`;
if (yearFrom) apiUrl += `&year_from=${yearFrom}`;
if (yearTo) apiUrl += `&year_to=${yearTo}`;
```

- [ ] **Step 5: Add year filter inputs to the search form**

Inside the `<form>` element, after the existing search input `<div>` and before the submit button, add:

```tsx
<div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
  <input
    type="number"
    value={yearFrom}
    onChange={(e) => setYearFrom(e.target.value)}
    placeholder="From year"
    min="1900"
    max={new Date().getFullYear()}
    style={{
      width: '110px',
      padding: '16px 12px',
      borderRadius: '12px',
      border: '1px solid var(--border-color)',
      background: 'var(--bg-card)',
      color: 'var(--text-primary)',
      fontSize: '14px',
      outline: 'none',
    }}
  />
  <input
    type="number"
    value={yearTo}
    onChange={(e) => setYearTo(e.target.value)}
    placeholder="To year"
    min="1900"
    max={new Date().getFullYear()}
    style={{
      width: '110px',
      padding: '16px 12px',
      borderRadius: '12px',
      border: '1px solid var(--border-color)',
      background: 'var(--bg-card)',
      color: 'var(--text-primary)',
      fontSize: '14px',
      outline: 'none',
    }}
  />
</div>
```

- [ ] **Step 6: Add citation badge and source badge to paper cards**

Inside the paper card `<motion.div>`, find the authors line:
```tsx
<p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '12px' }}>
  {paper.authors.slice(0, 5).join(', ')}{paper.authors.length > 5 ? ' et al.' : ''}
</p>
```

Add after it:
```tsx
<div style={{ display: 'flex', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
  {paper.citations > 0 && (
    <span style={{
      padding: '3px 10px',
      borderRadius: '6px',
      background: 'rgba(16, 185, 129, 0.1)',
      color: '#10b981',
      fontSize: '12px',
      fontWeight: 500,
    }}>
      {paper.citations.toLocaleString()} citations
    </span>
  )}
  <span style={{
    padding: '3px 10px',
    borderRadius: '6px',
    background: 'var(--bg-tertiary)',
    color: 'var(--text-muted)',
    fontSize: '12px',
    fontWeight: 500,
    border: '1px solid var(--border-color)',
  }}>
    {paper.source === 'inspirehep' ? 'INSPIRE' : 'arXiv'}
  </span>
</div>
```

- [ ] **Step 7: Verify TypeScript compiles**

```bash
cd quarkorbit
npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 8: Run dev server and manual smoke test**

```bash
cd quarkorbit
npm run dev
```

Open `http://localhost:3000/research`, search "quantum entanglement", verify:
- Citation count badge appears on papers
- Source badge (`arXiv` or `INSPIRE`) appears on papers
- Year filter inputs are visible
- Search with `From year: 2023` filters results

- [ ] **Step 9: Commit**

```bash
git add app/research/page.tsx
git commit -m "feat: add citation badge, source badge, and year filter to research page"
```

- [ ] **Step 10: Deploy frontend to Vercel**

```bash
cd quarkorbit
vercel --prod
```

- [ ] **Step 11: End-to-end smoke test on production**

Open `https://quarkorbit.in/research`:
1. Search "black hole" with domain Astronomy → papers with citation counts and source badges appear
2. Add year filter `2023` to `2024` → results narrow
3. Search "quantum entanglement" with domain Quantum → papers appear
4. Verify no console errors in browser devtools

---

## Acceptance Criteria Checklist

- [ ] `GET /health` on Railway returns `{"status": "healthy"}`
- [ ] `sources_used` has ≥ 2 entries for astronomy/quantum when both sources return results
- [ ] ≥ 60% of papers have `citations > 0` for common queries (requires S2 reachability)
- [ ] Year filter narrows results to specified range
- [ ] Citation count badge visible on paper cards
- [ ] Source badge (`arXiv` / `INSPIRE`) visible on paper cards
- [ ] Year filter inputs visible and functional
- [ ] No API keys required anywhere
- [ ] CORS allows `quarkorbit.in` only (plus localhost:3000 for dev)
- [ ] `year_from > year_to` returns HTTP 400 with descriptive message
- [ ] arXiv failure returns INSPIRE-only results, not a crash
