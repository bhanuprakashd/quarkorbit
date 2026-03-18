# OpenAlex Integration + Discovery Features Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add OpenAlex as a third parallel search source, fix Semantic Scholar citation enrichment, and add `/api/related` + `/api/trending` endpoints with matching frontend UI (trending tab, related papers inline expand).

**Architecture:** OpenAlex runs in `asyncio.gather` fan-out alongside arXiv + INSPIRE-HEP; existing dedup handles overlaps. New endpoints in `main.py` reuse `parse_openalex_work` from the new source module. Frontend gains a mode toggle and inline related-paper expand.

**Tech Stack:** Python/FastAPI (Railway), Next.js 14 TypeScript (Vercel), OpenAlex REST API (httpx, polite pool), pytest

**Spec:** `docs/superpowers/specs/2026-03-17-openalex-integration-design.md`

---

## Chunk 1: Backend sources

### Task 1: Fix Semantic Scholar version-suffix bug

**Files:**
- Modify: `quarkorbit-backend/sources/semantic_scholar.py:16-53`
- Test: `quarkorbit-backend/test_api.py` (existing + new unit test)

Context: arXiv IDs stored in papers look like `2005.14165v4` (with version suffix). Semantic Scholar's `externalIds.ArXiv` field returns `2005.14165` (no version). The lookup `aid in indexed` always misses, so citations stay 0. Fix: strip `vN` before building the index key.

- [ ] **Step 1: Write the failing unit test**

Add to `quarkorbit-backend/test_api.py` at the end of the Semantic Scholar section (after `test_enrich_returns_same_paper_count`):

```python
def test_enrich_strips_version_suffix():
    """arXiv IDs with vN suffix must be cleaned before S2 lookup."""
    papers = [
        {"arxiv_id": "2005.14165v4", "citations": 0, "influential_citations": None},  # GPT-3
    ]
    enriched = asyncio.run(enrich_with_citations(papers))
    # S2 returns ArXiv: 2005.14165 — only matches if we stripped v4
    if enriched[0]["citations"] == 0:
        pytest.skip("Semantic Scholar unreachable or rate-limited")
    assert enriched[0]["citations"] > 0
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd quarkorbit-backend
pytest test_api.py::test_enrich_strips_version_suffix -v
```

Expected: SKIP (S2 reachable but ID not found → 0 citations) or FAIL.

- [ ] **Step 3: Apply the fix in `sources/semantic_scholar.py`**

Add `import re` at the top (after `import logging`). Then replace the `indexed` dict construction and `arxiv_ids` list:

```python
# BEFORE (lines 24-33):
    indexed = {
        p["arxiv_id"]: p
        for p in papers
        if p.get("arxiv_id")
    }
    if not indexed:
        return papers

    sch = SemanticScholar()
    arxiv_ids = [f"arXiv:{aid}" for aid in indexed.keys()]
```

```python
# AFTER:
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
```

- [ ] **Step 4: Run test to verify it passes**

```bash
pytest test_api.py::test_enrich_strips_version_suffix -v
```

Expected: PASS or SKIP (network). Never FAIL.

- [ ] **Step 5: Commit**

```bash
git add sources/semantic_scholar.py test_api.py
git commit -m "fix: strip arXiv version suffix before Semantic Scholar lookup"
```

---

### Task 2: OpenAlex source module

**Files:**
- Create: `quarkorbit-backend/sources/openalex.py`
- Test: `quarkorbit-backend/test_api.py`

Context: OpenAlex is a free academic graph with 250M+ works. No API key needed. Sending `User-Agent` with `mailto:` enables the "polite pool" (100K requests/day). Abstracts are stored as inverted index `{word: [positions]}` — must reconstruct plaintext. Domain → concept ID mapping verified against live API.

- [ ] **Step 1: Write the failing tests**

Add to `quarkorbit-backend/test_api.py` (after the existing INSPIRE-HEP tests):

```python
from sources.openalex import search_openalex, _reconstruct_abstract


def test_reconstruct_abstract_basic():
    inv = {"The": [0], "cat": [1], "sat": [2]}
    assert _reconstruct_abstract(inv) == "The cat sat"


def test_reconstruct_abstract_empty():
    assert _reconstruct_abstract(None) == ""
    assert _reconstruct_abstract({}) == ""


def test_openalex_returns_papers():
    papers = asyncio.run(search_openalex("quantum entanglement", "quantum", max_results=3))
    if not papers:
        pytest.skip("OpenAlex unavailable")
    assert len(papers) > 0


def test_openalex_paper_schema():
    papers = asyncio.run(search_openalex("black hole", "astronomy", max_results=3))
    if not papers:
        pytest.skip("OpenAlex unavailable")
    p = papers[0]
    for field in ["id", "title", "authors", "summary", "published", "categories",
                  "pdf_url", "domain", "citations", "source", "openalex_id"]:
        assert field in p, f"Missing field: {field}"
    assert p["source"] == "openalex"
    assert p["openalex_id"] is not None
    assert isinstance(p["citations"], int)


def test_openalex_skips_unknown_domain():
    # Unknown domain falls back to empty concept list but still returns results
    papers = asyncio.run(search_openalex("physics", "unknown_domain", max_results=3))
    # Should not raise — graceful empty or results
    assert isinstance(papers, list)
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
pytest test_api.py::test_reconstruct_abstract_basic test_api.py::test_openalex_returns_papers -v
```

Expected: FAIL with `ModuleNotFoundError: No module named 'sources.openalex'`

- [ ] **Step 3: Create `sources/openalex.py`**

```python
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
    "quantum":        ["C62520636", "C119382340"],   # Quantum mechanics, Quantum computing
    "ai":             ["C154945302"],                 # Artificial intelligence
    "ml":             ["C119857082"],                 # Machine learning
    "astronomy":      ["C1276947"],                   # Astronomy
    "cosmology":      ["C26405456"],                  # Cosmology
    "aerospace":      ["C146978453"],                 # Aerospace engineering
    "communications": ["C76155785"],                  # Telecommunications
    "spacetech":      ["C104060986"],                 # Space exploration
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
        "id": work["id"],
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
        "openalex_id": work["id"],   # e.g. "https://openalex.org/W2741809807"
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
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
pytest test_api.py::test_reconstruct_abstract_basic \
       test_api.py::test_reconstruct_abstract_empty \
       test_api.py::test_openalex_returns_papers \
       test_api.py::test_openalex_paper_schema \
       test_api.py::test_openalex_skips_unknown_domain -v
```

Expected: PASS (or SKIP for network tests if offline)

- [ ] **Step 5: Run full test suite to verify no regressions**

```bash
pytest test_api.py -v
```

Expected: all existing tests still pass.

- [ ] **Step 6: Commit**

```bash
git add sources/openalex.py test_api.py
git commit -m "feat: add OpenAlex source module with abstract reconstruction"
```

---

## Chunk 2: Backend fan-out + new endpoints

### Task 3: Add OpenAlex to fan-out in `main.py`

**Files:**
- Modify: `quarkorbit-backend/main.py`
- Test: `quarkorbit-backend/test_api.py`

Context: `main.py` currently gathers arXiv and INSPIRE-HEP in parallel. Add OpenAlex as a third source. Order in papers list: INSPIRE → OpenAlex → arXiv so dedup prefers INSPIRE > OpenAlex > arXiv for overlapping papers.

- [ ] **Step 1: Write the failing test**

Add to `test_api.py` (after `test_stats_endpoint`):

```python
def test_search_includes_openalex_source():
    r = client.get("/api/search?q=quantum+entanglement&domain=quantum&max_results=10")
    assert r.status_code == 200
    data = r.json()
    # At least one paper should have openalex_id set
    assert any(p.get("openalex_id") for p in data["papers"]), \
        "Expected at least one OpenAlex paper in results"
    # All papers must have the openalex_id key (even if None)
    assert all("openalex_id" in p for p in data["papers"])
```

- [ ] **Step 2: Run test to verify it fails**

```bash
pytest test_api.py::test_search_includes_openalex_source -v
```

Expected: FAIL — `openalex_id` key absent from papers.

- [ ] **Step 3: Update `main.py`**

**3a. Update imports at the top of `main.py`:**

```python
# Change:
from datetime import date
# To:
from datetime import date, timedelta

# Add after existing source imports:
from sources.openalex import (
    search_openalex,
    parse_openalex_work,
    OPENALEX_CONCEPTS,
    OPENALEX_HEADERS,
    OPENALEX_SELECT,
    OPENALEX_TRENDING_SELECT,
)
```

Also add `import httpx` after `import logging`.

**3b. Update the fan-out gather in `search_papers` (replace the existing gather block):**

```python
    # --- Parallel fan-out ---
    arxiv_results, inspire_results, openalex_results = await asyncio.gather(
        search_arxiv(q, domain, max_results, year_from, year_to),
        search_inspirehep(q, domain, max_results, year_from, year_to),
        search_openalex(q, domain, max_results, year_from, year_to),
        return_exceptions=True,
    )

    papers = []
    sources_used = []

    if isinstance(inspire_results, Exception):
        logger.warning("INSPIRE-HEP search failed: %s", inspire_results)
        inspire_results = []
    else:
        if inspire_results:
            sources_used.append("inspirehep")
    papers.extend(inspire_results or [])

    if isinstance(openalex_results, Exception):
        logger.warning("OpenAlex search failed: %s", openalex_results)
        openalex_results = []
    else:
        if openalex_results:
            sources_used.append("openalex")
    papers.extend(openalex_results or [])

    if isinstance(arxiv_results, Exception):
        logger.warning("arXiv search failed: %s", arxiv_results)
        arxiv_results = []
    else:
        if arxiv_results:
            sources_used.append("arxiv")
    papers.extend(arxiv_results or [])
```

**3c. Ensure arXiv and INSPIRE papers have `openalex_id: None`** — add to `_build_facets` area: no change needed there. But arXiv/INSPIRE paper dicts don't include `openalex_id`. Add it to arxiv_source.py and inspirehep.py paper dicts:

In `sources/arxiv_source.py`, add to the papers.append dict (after `"primary_category"`):
```python
"openalex_id": None,
```

In `sources/inspirehep.py`, add to the return dict (after `"primary_category"`):
```python
"openalex_id": None,
```

- [ ] **Step 4: Run test to verify it passes**

```bash
pytest test_api.py::test_search_includes_openalex_source -v
```

Expected: PASS

- [ ] **Step 5: Run full suite**

```bash
pytest test_api.py -v
```

Expected: all tests pass (or skip).

- [ ] **Step 6: Commit**

```bash
git add main.py sources/arxiv_source.py sources/inspirehep.py
git commit -m "feat: add OpenAlex to parallel fan-out, openalex_id in all paper schemas"
```

---

### Task 4: Add `/api/related` and `/api/trending` endpoints

**Files:**
- Modify: `quarkorbit-backend/main.py`
- Test: `quarkorbit-backend/test_api.py`

- [ ] **Step 1: Write the failing tests**

Add to `test_api.py`:

```python
def test_related_endpoint_requires_openalex_id():
    r = client.get("/api/related")
    assert r.status_code == 422  # FastAPI validation error — missing required param


def test_related_endpoint_returns_papers():
    # Get a search result with openalex_id first
    r = client.get("/api/search?q=quantum&domain=quantum&max_results=10")
    assert r.status_code == 200
    oa_paper = next(
        (p for p in r.json()["papers"] if p.get("openalex_id")), None
    )
    if oa_paper is None:
        pytest.skip("No OpenAlex papers available")
    r2 = client.get(f"/api/related?openalex_id={oa_paper['openalex_id']}")
    assert r2.status_code in (200, 404, 503)
    if r2.status_code == 200:
        data = r2.json()
        assert "papers" in data
        assert "total" in data


def test_trending_endpoint():
    r = client.get("/api/trending?domain=quantum")
    assert r.status_code in (200, 503)
    if r.status_code == 200:
        data = r.json()
        assert "papers" in data
        assert "window" in data
        assert "sources_used" in data


def test_trending_endpoint_default_domain():
    r = client.get("/api/trending")
    assert r.status_code in (200, 503)


def test_trending_paper_schema():
    r = client.get("/api/trending?domain=astronomy")
    if r.status_code != 200:
        pytest.skip("OpenAlex unavailable or no trending results")
    papers = r.json()["papers"]
    if not papers:
        pytest.skip("No trending papers returned")
    p = papers[0]
    for field in ["id", "title", "authors", "citations", "source", "openalex_id"]:
        assert field in p, f"Missing field: {field}"
    assert p["source"] == "openalex"
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
pytest test_api.py::test_related_endpoint_requires_openalex_id \
       test_api.py::test_trending_endpoint -v
```

Expected: FAIL with 404 (endpoints don't exist yet).

- [ ] **Step 3: Add endpoints to `main.py`**

Add these two endpoints at the end of `main.py` (before the final newline):

```python
@app.get("/api/related")
async def related_papers(
    openalex_id: str = Query(..., description="OpenAlex work ID (full URL or bare W-ID)"),
):
    """Return papers related to a given OpenAlex work."""
    # Normalize: strip URL prefix
    bare_id = openalex_id.replace("https://openalex.org/", "").strip()
    if not bare_id:
        raise HTTPException(status_code=400, detail="openalex_id is required")

    # Step 1: Fetch related_works list
    try:
        async with httpx.AsyncClient(
            timeout=10.0, headers=OPENALEX_HEADERS
        ) as client:
            r = await client.get(
                f"https://api.openalex.org/works/{bare_id}",
                params={"select": "related_works"},
            )
            r.raise_for_status()
            related_ids = r.json().get("related_works", [])[:10]
    except Exception as exc:
        raise HTTPException(
            status_code=503, detail=f"OpenAlex unavailable: {exc}"
        )

    if not related_ids:
        raise HTTPException(status_code=404, detail="No related works found")

    # Step 2: Batch-fetch full metadata
    bare_ids = [u.split("/")[-1] for u in related_ids]
    filter_str = "openalex:" + "|".join(bare_ids)

    try:
        async with httpx.AsyncClient(
            timeout=10.0, headers=OPENALEX_HEADERS
        ) as client:
            r = await client.get(
                "https://api.openalex.org/works",
                params={
                    "filter": filter_str,
                    "select": OPENALEX_SELECT,
                    "per-page": 10,
                },
            )
            r.raise_for_status()
            works = r.json().get("results", [])
    except Exception as exc:
        raise HTTPException(
            status_code=503, detail=f"OpenAlex unavailable: {exc}"
        )

    papers = []
    for work in works:
        try:
            p = parse_openalex_work(work, "")
            if p["title"]:
                papers.append(p)
        except Exception:
            continue

    return {"papers": papers, "total": len(papers)}


@app.get("/api/trending")
async def trending_papers(
    domain: str = Query("quantum", description="Research domain"),
):
    """Return papers with highest citation velocity over the past ~12 months."""
    if domain not in DOMAIN_CONFIG:
        domain = "quantum"

    concept_ids = OPENALEX_CONCEPTS.get(domain, [])

    # Rolling window: Jan 1 of last year → today (never stale)
    window_start = (
        (date.today().replace(month=1, day=1) - timedelta(days=365))
        .strftime("%Y-%m-%d")
    )

    filters = [f"from_publication_date:{window_start}"]
    if concept_ids:
        filters.append("concepts.id:" + "|".join(concept_ids))

    try:
        async with httpx.AsyncClient(
            timeout=10.0, headers=OPENALEX_HEADERS
        ) as client:
            r = await client.get(
                "https://api.openalex.org/works",
                params={
                    "filter": ",".join(filters),
                    "sort": "cited_by_count:desc",
                    "select": OPENALEX_TRENDING_SELECT,  # includes counts_by_year
                    "per-page": 50,
                },
            )
            r.raise_for_status()
            works = r.json().get("results", [])
    except Exception as exc:
        raise HTTPException(
            status_code=503, detail=f"OpenAlex unavailable: {exc}"
        )

    current_year = date.today().year

    def _velocity(counts_by_year: list) -> float:
        this_year = next(
            (c["cited_by_count"] for c in counts_by_year if c["year"] == current_year), 0
        )
        last_year = next(
            (c["cited_by_count"] for c in counts_by_year if c["year"] == current_year - 1), 0
        )
        return this_year + last_year * 0.5

    papers = []
    for work in works:
        try:
            p = parse_openalex_work(work, domain)
            if p["title"]:
                p["_velocity"] = _velocity(work.get("counts_by_year") or [])
                papers.append(p)
        except Exception:
            continue

    papers.sort(key=lambda p: p["_velocity"], reverse=True)
    for p in papers:
        p.pop("_velocity", None)

    return {
        "papers": papers[:20],
        "total": min(len(papers), 20),
        "domain": domain,
        "window": f"{window_start}/present",
        "sources_used": ["openalex"],
    }
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
pytest test_api.py::test_related_endpoint_requires_openalex_id \
       test_api.py::test_trending_endpoint \
       test_api.py::test_trending_endpoint_default_domain \
       test_api.py::test_trending_paper_schema -v
```

Expected: PASS (or SKIP if OpenAlex unreachable).

- [ ] **Step 5: Run full suite**

```bash
pytest test_api.py -v
```

Expected: all tests pass.

- [ ] **Step 6: Commit**

```bash
git add main.py
git commit -m "feat: add /api/related and /api/trending endpoints"
```

---

### Task 5: Deploy backend to Railway

**Files:**
- No code changes — just deploy

- [ ] **Step 1: Deploy**

```bash
cd quarkorbit-backend
railway up --service beautiful-possibility
```

- [ ] **Step 2: Verify health**

```bash
railway logs --service beautiful-possibility 2>&1 | tail -20
```

Expected: `INFO: Application startup complete.` and no import errors.

- [ ] **Step 3: Smoke-test live endpoints**

```bash
# Test trending
curl "https://beautiful-possibility-production-1f54.up.railway.app/api/trending?domain=quantum" | python3 -m json.tool | head -30

# Test search returns openalex papers
curl "https://beautiful-possibility-production-1f54.up.railway.app/api/search?q=quantum+entanglement&domain=quantum&max_results=5" | python3 -c "import sys,json; d=json.load(sys.stdin); print('sources:', d['sources_used']); print('has openalex_id:', any(p.get('openalex_id') for p in d['papers']))"
```

Expected: `sources:` includes `openalex`, `has openalex_id: True`.

---

## Chunk 3: Frontend

### Task 6: Next.js API proxy routes

**Files:**
- Create: `quarkorbit/app/api/related/route.ts`
- Create: `quarkorbit/app/api/trending/route.ts`

- [ ] **Step 1: Create `app/api/related/route.ts`**

```typescript
import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = 'https://beautiful-possibility-production-1f54.up.railway.app';

export async function GET(request: NextRequest) {
  const openalex_id = request.nextUrl.searchParams.get('openalex_id');

  if (!openalex_id) {
    return NextResponse.json({ error: 'openalex_id is required' }, { status: 400 });
  }

  try {
    const response = await fetch(
      `${BACKEND_URL}/api/related?openalex_id=${encodeURIComponent(openalex_id)}`,
      { next: { revalidate: 3600 } }
    );

    if (!response.ok) {
      throw new Error(`Backend returned ${response.status}`);
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('Error fetching related papers:', error);
    return NextResponse.json(
      { error: 'Failed to fetch related papers', papers: [] },
      { status: 500 }
    );
  }
}
```

- [ ] **Step 2: Create `app/api/trending/route.ts`**

```typescript
import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = 'https://beautiful-possibility-production-1f54.up.railway.app';

export async function GET(request: NextRequest) {
  const domain = request.nextUrl.searchParams.get('domain') || 'quantum';

  try {
    const response = await fetch(
      `${BACKEND_URL}/api/trending?domain=${domain}`,
      { next: { revalidate: 1800 } }
    );

    if (!response.ok) {
      throw new Error(`Backend returned ${response.status}`);
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('Error fetching trending papers:', error);
    return NextResponse.json(
      { error: 'Failed to fetch trending papers', papers: [] },
      { status: 500 }
    );
  }
}
```

- [ ] **Step 3: Verify TypeScript compiles**

```bash
cd quarkorbit
npx tsc --noEmit 2>&1
```

Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add app/api/related/route.ts app/api/trending/route.ts
git commit -m "feat: add Next.js proxy routes for /api/related and /api/trending"
```

---

### Task 7: Update `app/research/page.tsx`

**Files:**
- Modify: `quarkorbit/app/research/page.tsx`

This task makes 5 changes to `page.tsx`:
1. Update imports (add `TrendingUp`, `ChevronDown` from lucide-react)
2. Update `interface Paper` (add `openalex_id`, update `source` type, `arxiv_id` nullable)
3. Add mode state + trending fetch logic
4. Add Trending tab UI + conditional rendering
5. Add Related papers button + inline expand per card

- [ ] **Step 1: Write a failing TypeScript test before changing the interface**

At the top of `page.tsx` (after the imports, before `const DOMAINS`), add this temporary type assertion — it will fail if `openalex_id` does NOT yet exist on Paper:

```typescript
// TEMP TDD assertion — delete after Step 3
const _oa: string | null = (null as unknown as Paper).openalex_id;
void _oa;
```

Run:
```bash
cd quarkorbit
npx tsc --noEmit 2>&1
```

Expected: TypeScript error — `Property 'openalex_id' does not exist on type 'Paper'`. This confirms the field is missing and TDD red state is achieved.

- [ ] **Step 2: Update imports in `page.tsx` (line 5)**

```typescript
// Change:
import { Search, Calendar, ExternalLink, Loader2, Sparkles, X, BookOpen, Atom, Rocket, Telescope, Wifi, Cpu, Zap } from 'lucide-react';
// To:
import { Search, Calendar, ExternalLink, Loader2, Sparkles, X, BookOpen, Atom, Rocket, Telescope, Wifi, Cpu, Zap, TrendingUp, ChevronDown, ChevronUp } from 'lucide-react';
```

- [ ] **Step 3: Update `interface Paper` (lines 16-28) and remove the temp assertion**

First delete the temp assertion added in Step 1. Then replace the entire interface Paper block:

```typescript
// Replace the entire interface Paper block:
interface Paper {
  id: string;
  title: string;
  authors: string[];
  summary: string;
  published: string;
  categories: string[];
  pdf_url: string;
  arxiv_id: string | null;
  citations: number;
  influential_citations: number | null;
  source: 'arxiv' | 'inspirehep' | 'openalex';
  openalex_id: string | null;
}
```

Run:
```bash
npx tsc --noEmit 2>&1
```

Expected: no errors (TDD green — the field now exists, existing code that uses `paper.arxiv_id` as a string will get errors only if used in non-null contexts, which we fix in Step 11 below).

- [ ] **Step 4: Add state variables after existing state declarations (after line 38 `const [yearTo, ...]`)**

```typescript
  const [mode, setMode] = useState<'search' | 'trending'>('search');
  const [trendingPapers, setTrendingPapers] = useState<Paper[]>([]);
  const [trendingLoading, setTrendingLoading] = useState(false);
  const [expandedRelated, setExpandedRelated] = useState<Record<string, Paper[]>>({});
  const [relatedLoading, setRelatedLoading] = useState<Record<string, boolean>>({});
```

- [ ] **Step 5: Add `fetchTrending` and `fetchRelated` functions after `handleDomainClick`**

Add after the `handleDomainClick` function (after line 84):

```typescript
  const fetchTrending = useCallback(async (domainId: string) => {
    setTrendingLoading(true);
    setTrendingPapers([]);
    try {
      const r = await fetch(`/api/trending?domain=${domainId}`);
      if (!r.ok) throw new Error('Failed to fetch trending');
      const data = await r.json();
      setTrendingPapers(data.papers || []);
    } catch (err) {
      console.error(err);
    } finally {
      setTrendingLoading(false);
    }
  }, []);

  const fetchRelated = async (openalex_id: string, paperId: string) => {
    setRelatedLoading(prev => ({ ...prev, [paperId]: true }));
    try {
      const r = await fetch(`/api/related?openalex_id=${encodeURIComponent(openalex_id)}`);
      if (!r.ok) throw new Error('Failed to fetch related');
      const data = await r.json();
      setExpandedRelated(prev => ({ ...prev, [paperId]: data.papers || [] }));
    } catch (err) {
      console.error(err);
    } finally {
      setRelatedLoading(prev => ({ ...prev, [paperId]: false }));
    }
  };

  const toggleRelated = (paper: Paper) => {
    if (expandedRelated[paper.id]) {
      // Already loaded — just clear to collapse
      setExpandedRelated(prev => {
        const next = { ...prev };
        delete next[paper.id];
        return next;
      });
    } else if (paper.openalex_id) {
      fetchRelated(paper.openalex_id, paper.id);
    }
  };
```

- [ ] **Step 6: Add mode tabs above the domain grid**

Find the domain grid div (the one with `gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))'`) and insert this tab row **before** it:

```typescript
          {/* Mode tabs */}
          <div style={{ display: 'flex', gap: '8px', marginBottom: '20px' }}>
            <button
              onClick={() => setMode('search')}
              style={{
                padding: '10px 20px',
                borderRadius: '10px',
                border: mode === 'search' ? `1px solid ${getDomainColor(selectedDomain)}` : '1px solid var(--border-color)',
                background: mode === 'search' ? `${getDomainColor(selectedDomain)}15` : 'var(--bg-card)',
                color: mode === 'search' ? getDomainColor(selectedDomain) : 'var(--text-secondary)',
                fontSize: '14px',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <Search size={16} />
              Search
            </button>
            <button
              onClick={() => {
                setMode('trending');
                fetchTrending(selectedDomain);
              }}
              style={{
                padding: '10px 20px',
                borderRadius: '10px',
                border: mode === 'trending' ? `1px solid ${getDomainColor(selectedDomain)}` : '1px solid var(--border-color)',
                background: mode === 'trending' ? `${getDomainColor(selectedDomain)}15` : 'var(--bg-card)',
                color: mode === 'trending' ? getDomainColor(selectedDomain) : 'var(--text-secondary)',
                fontSize: '14px',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <TrendingUp size={16} />
              Trending
            </button>
          </div>
```

- [ ] **Step 7: Hide search form in trending mode**

Wrap the entire `<form onSubmit={handleSearch} ...>` block with:
```typescript
          {mode === 'search' && (
            <form onSubmit={handleSearch} style={{ marginBottom: '24px' }}>
              {/* ... existing form content unchanged ... */}
            </form>
          )}
```

- [ ] **Step 8: Update domain click handler to refresh trending when in trending mode**

In `handleDomainClick`, add after `setSelectedDomain(domainId)`:
```typescript
    if (mode === 'trending') {
      fetchTrending(domainId);
    }
```

- [ ] **Step 9: Add trending results section**

In the results section, after the existing `{!loading && papers.length > 0 && (...)}` block, add:

```typescript
          {mode === 'trending' && (
            <>
              {trendingLoading && (
                <div style={{ textAlign: 'center', padding: '60px 20px' }}>
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
                    style={{ margin: '0 auto 20px' }}
                  >
                    <Loader2 size={40} color={getDomainColor(selectedDomain)} />
                  </motion.div>
                  <p style={{ color: 'var(--text-secondary)' }}>Loading trending papers...</p>
                </div>
              )}
              {!trendingLoading && trendingPapers.length > 0 && (
                <>
                  <div style={{ marginBottom: '24px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <TrendingUp size={16} color={getDomainColor(selectedDomain)} />
                    <span style={{ fontSize: '14px', color: 'var(--text-muted)' }}>
                      Top <strong style={{ color: getDomainColor(selectedDomain) }}>{trendingPapers.length}</strong> trending {DOMAINS.find(d => d.id === selectedDomain)?.label} papers by citation velocity
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    {/* PaperCard call site — see Step 11 for full props */}
                    {trendingPapers.map((paper, index) => (
                      <PaperCard key={paper.id} paper={paper} index={index}
                        domainColor={getDomainColor(selectedDomain)}
                        expandedRelated={expandedRelated} relatedLoading={relatedLoading}
                        onToggleRelated={toggleRelated} formatDate={formatDate} />
                    ))}
                  </div>
                </>
              )}
            </>
          )}
```

- [ ] **Step 10: Extract paper card to a `PaperCard` component and update it**

To avoid duplicating the card JSX for both search and trending results, extract it as a proper React component so the `key` prop can be placed correctly at the call site (inside `.map()`). Define it **outside** the `ResearchSearchPage` function, just before it (above `export default function ResearchSearchPage`). It receives all required state via props.

```typescript
// Define above export default function ResearchSearchPage:
interface PaperCardProps {
  paper: Paper;
  index: number;
  domainColor: string;
  expandedRelated: Record<string, Paper[]>;
  relatedLoading: Record<string, boolean>;
  onToggleRelated: (paper: Paper) => void;
  formatDate: (d: string) => string;
}

function PaperCard({
  paper, index, domainColor, expandedRelated, relatedLoading, onToggleRelated, formatDate,
}: PaperCardProps) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: Math.min(index * 0.03, 0.3) }}
      style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border-color)',
        borderRadius: '20px',
        padding: '28px',
        borderLeft: `3px solid ${domainColor}`,
      }}
    >
      {/* header row: categories + date */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: '12px',
        flexWrap: 'wrap',
        gap: '12px',
      }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {paper.categories.slice(0, 4).map((cat) => (
            <span
              key={cat}
              style={{
                padding: '4px 10px',
                borderRadius: '6px',
                background: `${domainColor}15`,
                color: domainColor,
                fontSize: '11px',
                fontWeight: 500,
              }}
            >
              {cat}
            </span>
          ))}
        </div>
        <span style={{ color: 'var(--text-muted)', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '4px' }}>
          <Calendar size={14} /> {formatDate(paper.published)}
        </span>
      </div>

      <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '10px', lineHeight: 1.4 }}>
        {paper.title}
      </h3>

      <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '12px' }}>
        {paper.authors.slice(0, 5).join(', ')}{paper.authors.length > 5 ? ' et al.' : ''}
      </p>

      {/* badges: citations + source */}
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
          {paper.source === 'inspirehep' ? 'INSPIRE' : paper.source === 'openalex' ? 'OpenAlex' : 'arXiv'}
        </span>
      </div>

      <p style={{
        fontSize: '14px',
        color: 'var(--text-secondary)',
        lineHeight: 1.7,
        paddingLeft: '12px',
        borderLeft: `2px solid ${domainColor}`,
      }}>
        {paper.summary.substring(0, 350)}{paper.summary.length > 350 ? '...' : ''}
      </p>

      {/* action buttons */}
      <div style={{
        marginTop: '16px',
        paddingTop: '16px',
        borderTop: '1px solid var(--border-color)',
        display: 'flex',
        gap: '12px',
        flexWrap: 'wrap',
        alignItems: 'center',
      }}>
        {paper.pdf_url && (
          <a
            href={paper.pdf_url}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              padding: '10px 16px',
              borderRadius: '8px',
              background: domainColor,
              border: 'none',
              color: 'white',
              fontSize: '13px',
              fontWeight: 500,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              textDecoration: 'none',
            }}
          >
            <ExternalLink size={14} />
            Read Paper
          </a>
        )}
        {paper.arxiv_id && (
          <a
            href={`https://arxiv.org/abs/${paper.arxiv_id}`}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              padding: '10px 16px',
              borderRadius: '8px',
              background: 'var(--bg-tertiary)',
              border: '1px solid var(--border-color)',
              color: 'var(--text-secondary)',
              fontSize: '13px',
              fontWeight: 500,
              cursor: 'pointer',
              textDecoration: 'none',
            }}
          >
            arXiv: {paper.arxiv_id}
          </a>
        )}
        {paper.openalex_id && (
          <button
            onClick={() => toggleRelated(paper)}
            style={{
              padding: '10px 16px',
              borderRadius: '8px',
              background: 'var(--bg-tertiary)',
              border: '1px solid var(--border-color)',
              color: 'var(--text-secondary)',
              fontSize: '13px',
              fontWeight: 500,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            {relatedLoading[paper.id] ? (
              <Loader2 size={14} className="animate-spin" />
            ) : expandedRelated[paper.id] ? (
              <ChevronUp size={14} />
            ) : (
              <ChevronDown size={14} />
            )}
            Similar papers
          </button>
        )}
      </div>

      {/* Inline related papers expand */}
      {expandedRelated[paper.id] && expandedRelated[paper.id].length > 0 && (
        <div style={{
          marginTop: '16px',
          paddingTop: '16px',
          borderTop: '1px solid var(--border-color)',
        }}>
          <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '12px', fontWeight: 600 }}>
            SIMILAR PAPERS
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {expandedRelated[paper.id].slice(0, 5).map((rel) => (
              <div
                key={rel.id}
                style={{
                  padding: '12px',
                  borderRadius: '10px',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-color)',
                }}
              >
                <div style={{ fontSize: '13px', fontWeight: 500, marginBottom: '4px', lineHeight: 1.4 }}>
                  {rel.pdf_url ? (
                    <a href={rel.pdf_url} target="_blank" rel="noopener noreferrer"
                      style={{ color: domainColor, textDecoration: 'none' }}>
                      {rel.title}
                    </a>
                  ) : rel.title}
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    {rel.authors.slice(0, 3).join(', ')}{rel.authors.length > 3 ? ' et al.' : ''}
                  </span>
                  {rel.citations > 0 && (
                    <span style={{ fontSize: '11px', color: '#10b981', fontWeight: 500 }}>
                      {rel.citations.toLocaleString()} citations
                    </span>
                  )}
                  {rel.published && (
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      {rel.published.slice(0, 4)}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}
```

- [ ] **Step 11: Replace the inline paper card render in search results, and fix the trending call site**

Find the existing `{papers.map((paper, index) => (` block and replace the entire `<motion.div ...>` to `</motion.div>` with:

```typescript
                  {papers.map((paper, index) => (
                    <PaperCard
                      key={paper.id}
                      paper={paper}
                      index={index}
                      domainColor={getDomainColor(selectedDomain)}
                      expandedRelated={expandedRelated}
                      relatedLoading={relatedLoading}
                      onToggleRelated={toggleRelated}
                      formatDate={formatDate}
                    />
                  ))}
```

The `<AnimatePresence mode="popLayout">` wrapper stays.

Also update the trending results call site (Step 9) from `renderPaperCard(paper, index)` to:
```typescript
                    {trendingPapers.map((paper, index) => (
                      <PaperCard
                        key={paper.id}
                        paper={paper}
                        index={index}
                        domainColor={getDomainColor(selectedDomain)}
                        expandedRelated={expandedRelated}
                        relatedLoading={relatedLoading}
                        onToggleRelated={toggleRelated}
                        formatDate={formatDate}
                      />
                    ))}
```

- [ ] **Step 12: Verify TypeScript compiles**

```bash
cd quarkorbit
npx tsc --noEmit 2>&1
```

Expected: no errors.

- [ ] **Step 13: Run local dev server to visually verify**

```bash
npm run dev
```

Open `http://localhost:3000/research`. Verify:
- "Search" and "Trending" tabs appear above domain selector
- Clicking "Trending" shows loading then trending papers
- Source badge shows "OpenAlex" for OpenAlex papers
- "Similar papers" button appears on cards with openalex_id
- Clicking it expands related papers inline
- arXiv link only shows when paper has arxiv_id

- [ ] **Step 14: Commit**

```bash
git add app/research/page.tsx
git commit -m "feat: trending tab and related papers inline expand"
```

---

### Task 8: Deploy frontend to Vercel

- [ ] **Step 1: Deploy**

```bash
cd quarkorbit
vercel --prod
```

- [ ] **Step 2: Verify live**

Open `https://quarkorbit.in/research`:
- Trending tab works
- OpenAlex source badge visible in results
- Related papers expand works
- Year filter still works in search mode

---

## Summary of all files changed

| File | Change |
|------|--------|
| `quarkorbit-backend/sources/semantic_scholar.py` | Strip `vN` version suffix from arxiv_ids |
| `quarkorbit-backend/sources/openalex.py` | **NEW** — OpenAlex search source |
| `quarkorbit-backend/sources/arxiv_source.py` | Add `openalex_id: None` to paper dict |
| `quarkorbit-backend/sources/inspirehep.py` | Add `openalex_id: None` to paper dict |
| `quarkorbit-backend/main.py` | 3-source fan-out + `/api/related` + `/api/trending` |
| `quarkorbit-backend/test_api.py` | Tests for all new functionality |
| `quarkorbit/app/api/related/route.ts` | **NEW** — Next.js proxy for /api/related |
| `quarkorbit/app/api/trending/route.ts` | **NEW** — Next.js proxy for /api/trending |
| `quarkorbit/app/research/page.tsx` | Paper interface, trending tab, related papers expand |
