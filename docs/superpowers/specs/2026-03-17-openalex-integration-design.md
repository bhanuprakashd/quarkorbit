# OpenAlex Integration + Discovery Features Design

> **Status**: Approved for implementation

**Goal:** Add OpenAlex as a third parallel search source, fix Semantic Scholar citation enrichment, and add two discovery endpoints (related papers, trending papers) with matching frontend UI.

**Architecture:** Three new backend modules/endpoints + two frontend features, all zero API keys. OpenAlex runs in parallel with arXiv + INSPIRE-HEP via existing asyncio.gather fan-out. Existing dedup logic handles overlapping papers automatically.

**Tech Stack:** Python/FastAPI backend (Railway), Next.js 14 frontend (Vercel), OpenAlex REST API (httpx, polite pool via User-Agent header)

---

## 1. OpenAlex Source Module (`sources/openalex.py`)

### API
- Base URL: `https://api.openalex.org/works`
- No API key required
- Must send `User-Agent: QuarkOrbit/1.0 (mailto:bhanu@quarkorbit.in)` for polite pool (100K req/day)
- Timeout: 10s (same as INSPIRE-HEP)

### Domain → Concept ID Mapping

```python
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
```

### Query Construction
- Filter: `from_publication_date:YYYY-MM-DD` (if year_from set), `concepts.id:CID` (domain), text search via `search=` param
- Sort: `relevance_score` (default for text search)
- Fields selected: `id,title,authorships,abstract_inverted_index,publication_date,cited_by_count,concepts,ids,open_access,related_works`

### Abstract Reconstruction
OpenAlex stores abstracts as an inverted index `{word: [position, ...]}`. Reconstruct by sorting positions:
```python
def _reconstruct_abstract(inv: dict) -> str:
    if not inv:
        return ""
    slots = [""] * (max(max(p) for p in inv.values()) + 1)
    for word, positions in inv.items():
        for pos in positions:
            slots[pos] = word
    return " ".join(slots)
```

### Paper Schema Output
Adds one new field `openalex_id` to the existing paper schema:
```python
{
    "id": work["id"],                          # OpenAlex URL as ID
    "title": work["title"] or "",
    "authors": [a["author"]["display_name"] for a in work["authorships"][:20]],
    "summary": _reconstruct_abstract(work.get("abstract_inverted_index")),
    "published": work["publication_date"] or "",
    "categories": [c["display_name"] for c in work.get("concepts", [])[:5]],
    "pdf_url": work.get("open_access", {}).get("oa_url") or "",
    "arxiv_id": (work.get("ids", {}).get("arxiv") or "").split("/")[-1] or None,
    "domain": domain,
    "citations": work.get("cited_by_count") or 0,
    "influential_citations": None,
    "source": "openalex",
    "doi": work.get("ids", {}).get("doi"),
    "primary_category": work["concepts"][0]["display_name"] if work.get("concepts") else "",
    "openalex_id": work["id"],                 # NEW: e.g. "https://openalex.org/W2741809807"
}
```

### Error Handling
Any exception returns `[]` — same pattern as INSPIRE-HEP (graceful degradation).

---

## 2. Fan-out Integration (`main.py`)

Add OpenAlex to the existing parallel gather:
```python
arxiv_results, inspire_results, openalex_results = await asyncio.gather(
    search_arxiv(q, domain, max_results, year_from, year_to),
    search_inspirehep(q, domain, max_results, year_from, year_to),
    search_openalex(q, domain, max_results, year_from, year_to),
    return_exceptions=True,
)
```

Each source result must be guarded with the same exception-check pattern already used for arXiv and INSPIRE:
```python
if isinstance(openalex_results, Exception):
    logger.warning("OpenAlex search failed: %s", openalex_results)
    openalex_results = []
else:
    if openalex_results:
        sources_used.append("openalex")
papers.extend(openalex_results or [])
```

OpenAlex papers are added after INSPIRE but before arXiv in the `papers` list, so dedup prioritises INSPIRE → OpenAlex → arXiv order. Existing dedup by `arxiv_id` (primary) and `doi` (secondary) handles overlaps.

`openalex_id` is added as a pass-through field in the search response. Frontend uses it to enable the "Similar papers" button.

---

## 3. Semantic Scholar Fix (`sources/semantic_scholar.py`)

Strip version suffix before sending IDs to Semantic Scholar:
```python
import re

def _clean_arxiv_id(arxiv_id: str) -> str:
    return re.sub(r'v\d+$', '', arxiv_id.strip()) if arxiv_id else ""
```

Apply in the batch-ID construction loop. Recovers citation enrichment for ~60% of papers previously returning 0.

---

## 4. Related Papers Endpoint (`/api/related`)

### Endpoint
`GET /api/related?openalex_id=W2741809807`

### Logic
1. Accept `openalex_id` as either a bare ID (`W2741809807`) or full URL (`https://openalex.org/W2741809807`). **Backend strips the prefix**: `raw_id.replace("https://openalex.org/", "")`. Frontend passes `paper.openalex_id` as-is (full URL), backend normalises it.
2. Fetch `related_works` list from `https://api.openalex.org/works/{bare_id}?select=related_works`
3. Take first 10 IDs, strip prefix to get bare IDs: `[u.split("/")[-1] for u in related_works[:10]]`
4. Batch-fetch full metadata: `filter=openalex:W1|W2|W3...&select=id,title,authorships,abstract_inverted_index,publication_date,cited_by_count,concepts,ids,open_access,related_works`
   - Note: the correct OpenAlex filter key is `openalex` (not `openalex_id`)
5. Parse each hit into the full paper schema including `openalex_id` (so the frontend can chain further related lookups)
6. Return `{"papers": [...], "total": N}`

### Validation
- `openalex_id` param required; return 400 if missing
- Return 404 if OpenAlex returns empty `related_works`

### Frontend API Route
New Next.js route: `app/api/related/route.ts` — proxies to `BACKEND_URL/api/related?openalex_id=...`

---

## 5. Trending Papers Endpoint (`/api/trending`)

### Endpoint
`GET /api/trending?domain=quantum`

### Logic
1. Compute rolling window start: `(date.today().replace(month=1, day=1) - timedelta(days=365)).strftime("%Y-%m-%d")` — always a 12-month rolling window, never stale.
2. Query OpenAlex:
   - `filter=from_publication_date:{window_start},concepts.id:{CIDS_pipe_separated}`
   - `sort=cited_by_count:desc`
   - `per-page=50`
   - `select=id,title,authorships,abstract_inverted_index,publication_date,cited_by_count,counts_by_year,concepts,ids,open_access`
   - **`counts_by_year` must be included in `select=`** for velocity calculation
3. For each paper, compute citation velocity:
   ```python
   def _velocity(counts_by_year: list) -> float:
       current_year = date.today().year
       this_year = next((c["cited_by_count"] for c in counts_by_year if c["year"] == current_year), 0)
       last_year = next((c["cited_by_count"] for c in counts_by_year if c["year"] == current_year - 1), 0)
       return this_year + last_year * 0.5  # weight recent citations more
   ```
4. Sort by velocity descending, return top 20
5. Return same response shape as `/api/search` but without `query` field; add `window: "{window_start}/present"`

### Frontend API Route
New Next.js route: `app/api/trending/route.ts`

---

## 6. Frontend: Trending Tab (`app/research/page.tsx`)

### UI Change
Add a "Trending" tab button next to the search form. Clicking it:
1. Sets `mode` state to `"trending"` (default: `"search"`)
2. Calls `/api/trending?domain=<current_domain>`
3. Displays results in the same paper card grid
4. In trending mode, hides the query input; only domain selector stays

### TypeScript `interface Paper` update
Add `openalex_id` to the existing `Paper` interface in `page.tsx`:
```typescript
interface Paper {
  // ... existing fields ...
  openalex_id: string | null   // NEW
}
```

### State additions
```typescript
const [mode, setMode] = useState<"search" | "trending">("search")
const [trendingPapers, setTrendingPapers] = useState<Paper[]>([])
```

---

## 7. Frontend: Related Papers (`app/research/page.tsx`)

### UI Change
Add "Similar papers →" link at the bottom of each paper card where `paper.openalex_id` is set.

Clicking it:
1. Sets `expandedRelated[paper.id]` state to `true`
2. Fetches `/api/related?openalex_id=<id>` (strips URL prefix)
3. Renders a compact inline list of up to 5 related paper titles (with PDF links) below the card

### State addition
```typescript
const [expandedRelated, setExpandedRelated] = useState<Record<string, Paper[]>>({})
```

---

## Schema Changes Summary

| Field | Where added | Type |
|-------|-------------|------|
| `openalex_id` | Paper schema (backend + frontend interface) | `string \| null` |

No other schema changes. All existing fields remain identical.

---

## Error Handling & Degradation

- OpenAlex down → returns `[]`, fan-out continues with arXiv + INSPIRE only; `sources_used` won't include `"openalex"`
- `/api/related` OpenAlex timeout → returns 503 with clear message
- `/api/trending` OpenAlex timeout → returns 503
- Semantic Scholar still enriches OpenAlex papers that have `arxiv_id` (after version strip)

---

## What Does NOT Change

- arXiv source module
- INSPIRE-HEP source module
- Deduplication logic
- Ranking formula
- All existing API endpoints
- Railway/Vercel deployment config
- No API keys introduced
