# QuarkOrbit Research Search Engine — Design Spec
**Date:** 2026-03-17
**Status:** Approved

---

## Overview

Upgrade the QuarkOrbit research search engine from a single-source arXiv proxy to a multi-source, citation-enriched, production-deployed system. The backend deploys to Railway; the frontend (Vercel) wires in the new data fields with minimal UI changes.

**Constraints:** Zero API keys. All sources are freely accessible without registration.

---

## Architecture

```
Frontend (Vercel)
  quarkorbit/app/research/page.tsx         ← adds citation count, year filter, source badge
  quarkorbit/app/api/research/route.ts     ← passes year_from/year_to params (BACKEND_URL already set)

Backend (Railway)
  quarkorbit-backend/
    main.py                  ← parallel fan-out, merge, rank, respond
    sources/
      arxiv_source.py        ← uses `arxiv` library wrapped in thread executor
      semantic_scholar.py    ← bulk citation enrichment via `semanticscholar` library
      inspirehep.py          ← INSPIRE-HEP REST search via httpx (no key)
    requirements.txt
    railway.toml
    Procfile
```

---

## Data Sources

| Source | Library/Method | API Key | Coverage |
|---|---|---|---|
| arXiv | `arxiv` pip library (thread executor) | None | 2M+ preprints: physics, CS, math, astro |
| Semantic Scholar | `semanticscholar` pip library | None (free tier) | Citation enrichment only — not a primary search source |
| INSPIRE-HEP | `httpx` direct REST | None | Physics, cosmology, quantum, HEP |

**INSPIRE-HEP** is only queried for relevant domains: `astronomy`, `cosmology`, `quantum`, `aerospace`, `spacetech`.

**Semantic Scholar** is used only for bulk citation enrichment — it is never a primary search source. The `source` field on papers will only ever be `"arxiv"` or `"inspirehep"`.

---

## Backend Design

### Search Flow

1. Request arrives at `GET /api/search?q=...&domain=...&max_results=20&year_from=...&year_to=...`
2. `asyncio.gather()` fires arXiv search + INSPIRE-HEP search in parallel
   - arXiv call is wrapped in `asyncio.get_event_loop().run_in_executor()` because the `arxiv` library is synchronous/blocking
3. Results are merged and deduplicated (see Deduplication below)
4. Semantic Scholar bulk lookup enriches all papers with real citation counts (see Enrichment below)
5. Papers ranked by composite score (see Ranking below)
6. Response returned with `sources_used`, `facets`, `execution_time`, `total`, `query`, `domain`

### Failure Modes

| Failure | Behaviour |
|---|---|
| arXiv fails | Return INSPIRE-HEP results only; if INSPIRE also unavailable, return HTTP 503 |
| INSPIRE-HEP fails | Return arXiv results only; log warning; `sources_used` omits `"inspirehep"` |
| Semantic Scholar 429 or error | Return papers with `citations: 0`; log warning; do not retry in same request |
| Any source timeout (10s) | Treat as failure per above rules |

### Deduplication

Primary key: `arxiv_id` — papers with matching arXiv IDs are merged (arXiv record preferred, INSPIRE data fills missing fields).

Secondary key (fallback when `arxiv_id` is absent): normalized `doi`. If DOI also absent, no deduplication is attempted — duplicates may appear.

### Citation Enrichment (Semantic Scholar)

- Extract all `arxiv_id` values from merged paper list
- Split into batches of **500 max** (S2 bulk endpoint limit)
- Call `semanticscholar` bulk paper lookup per batch
- On HTTP 429: immediately fall back to `citations: 0` for all papers — do not retry
- On success: update each paper's `citations` field in-place
- `influential_citations` field optionally populated if returned

### Ranking Algorithm

```python
from datetime import date

def score(paper, today=date.today()):
    citation_score = min(paper["citations"] / 1000, 1.0)          # normalize, cap at 1.0
    age_days = (today - date.fromisoformat(paper["published"])).days
    recency_score = max(0.0, 1.0 - age_days / 3650)               # linear decay over 10 years
    # relevance_score intentionally omitted — all returned papers are category-filtered
    return citation_score * 0.5 + recency_score * 0.5
```

`relevance_score` is removed from the formula. Without a meaningful signal (e.g., query-term density), it would add a fixed constant to every paper's score. Weights revised to `0.5 / 0.5` (citations vs. recency).

---

## API Contract

### Request

```
GET /api/search
  q           string   required   Search query (min 1 char after strip)
  domain      string   optional   Default: "quantum". Must be a known domain key.
  max_results integer  optional   Default: 20. Min: 1. Max: 50.
  year_from   integer  optional   4-digit year. Must be ≤ year_to if both provided.
  year_to     integer  optional   4-digit year. Must be ≥ year_from if both provided.
```

**Validation errors return HTTP 400** with `{"detail": "<message>"}`.
- `q` is blank or whitespace-only → 400
- `year_from > year_to` → 400
- `year_from` or `year_to` out of range (< 1900 or > current year + 1) → 400
- `max_results` out of range (< 1 or > 50) → 400 (use FastAPI custom validator, not default 422, to stay consistent)

### Response Envelope

```json
{
  "papers": [ /* array of Paper objects */ ],
  "total": 18,
  "query": "quantum entanglement",
  "domain": "quantum",
  "execution_time": 1.243,
  "sources_used": ["arxiv", "inspirehep"],
  "facets": {
    "categories": { "quant-ph": 12, "cs.AI": 6 },
    "years": { "2024": 10, "2023": 8 }
  }
}
```

### Unified Paper Schema

```json
{
  "id": "string",
  "title": "string",
  "authors": ["string"],
  "summary": "string",
  "published": "YYYY-MM-DD",
  "categories": ["string"],
  "pdf_url": "string",
  "arxiv_id": "string | null",
  "domain": "string",
  "citations": 0,
  "source": "arxiv | inspirehep",
  "doi": "string | null",
  "primary_category": "string",
  "influential_citations": "integer | null"
}
```

---

## Railway Deployment Config

### `requirements.txt`
```
fastapi>=0.104.0
uvicorn[standard]>=0.24.0
httpx>=0.25.0
arxiv>=2.1.0
semanticscholar>=0.8.0
python-dotenv>=1.0.0
```

### `railway.toml`
```toml
[build]
builder = "nixpacks"

[deploy]
startCommand = "uvicorn main:app --host 0.0.0.0 --port $PORT"
healthcheckPath = "/health"
healthcheckTimeout = 30
restartPolicyType = "on_failure"
```

### `Procfile` (fallback if railway.toml startCommand is ignored)
```
web: uvicorn main:app --host 0.0.0.0 --port $PORT
```

### Environment Variables
- `PORT` — set automatically by Railway
- No other env vars required

### CORS
Update `allow_origins` from `["*"]` to `["https://quarkorbit.in", "https://www.quarkorbit.in"]`.

---

## Frontend Changes (Minimal)

**`quarkorbit/app/api/research/route.ts`**
- Forward `year_from` and `year_to` query params to backend if present

**`quarkorbit/app/research/page.tsx`**
- Add year filter input fields (from/to year, both optional)
- Show citation count badge on paper cards (e.g. `42 citations`)
- Show source badge (`arXiv` or `INSPIRE`) on each paper card

No layout changes. No new components. No page restructuring.

---

## Testing

Extend `quarkorbit-backend/test_api.py`:

1. `/health` returns `{"status": "healthy"}`
2. `/api/search?q=quantum&domain=quantum` returns ≥ 1 paper with `citations` field present
3. At least 60% of returned papers have `citations > 0` (Semantic Scholar enrichment working)
4. `sources_used` contains `"arxiv"` for any domain
5. `sources_used` contains `"inspirehep"` for `domain=astronomy`
6. `year_from=2023&year_to=2024` narrows results to that range
7. `year_from=2025&year_to=2020` returns HTTP 400
8. Each paper has `source` value of either `"arxiv"` or `"inspirehep"` (never `"semantic_scholar"`)

---

## Acceptance Criteria

1. `GET /health` returns `{"status": "healthy"}` on Railway
2. `sources_used` contains at least 2 entries when domain is `astronomy` or `quantum` and both sources return results
3. At least 60% of returned papers have `citations > 0` for common queries (requires Semantic Scholar to be reachable; skip in offline/mocked CI)
4. Year filter params reduce results to within the specified range
5. Frontend displays citation count and source badge on each paper card
6. Frontend year filter fields present and pass `year_from`/`year_to` to backend
7. No API keys required anywhere in the system
8. CORS restricted to `quarkorbit.in` and `www.quarkorbit.in`
9. `year_from > year_to` returns HTTP 400 with a descriptive error message
10. arXiv failure results in INSPIRE-only response (not 500 crash)
