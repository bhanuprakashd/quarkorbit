# AI-First Search Optimization — Design Spec
**Date:** 2026-03-18
**Status:** Approved for Implementation (not yet implemented)

## Context

QuarkOrbit is a research discovery engine for aerospace, astronomy, cosmology, quantum, communications, and space technology. The platform has no laboratory or equipment investment — its sole approach is **AI as the solver** across all these domains. The search engine must reflect this: every result should be a paper that uses AI/ML to work on the domain problem, not a generic domain paper.

Currently, domains like `astronomy` and `cosmology` search only physics arXiv categories with zero AI signal in query construction or ranking. A search for "galaxy formation" returns pure astrophysics papers, not papers about neural networks for galaxy classification.

---

## Goals

- Every search, in every domain, surfaces AI-applied papers at the top
- The AI focus is structural (query + ranking), not a user toggle
- Frontend labels communicate the platform's identity clearly

---

## Design

### 1. Backend — Query Construction (`arxiv_source.py`, `openalex.py`)

**arXiv category injection**
Every domain's category list gains `cs.AI`, `cs.LG`, `stat.ML` in addition to its existing domain categories. Example:

```python
"astronomy": ["astro-ph.GA", "astro-ph.IM", "astro-ph.SR", "astro-ph.CO", "astro-ph.EP", "cs.AI", "cs.LG", "stat.ML"]
```

**arXiv query augmentation**
The user's keyword(s) are AND-joined with an AI context clause:

```
(cat:astro-ph.GA OR ... OR cat:cs.AI OR cat:cs.LG OR cat:stat.ML)
AND (all:<user query>)
AND (all:"machine learning" OR all:"neural network" OR all:"deep learning" OR all:"artificial intelligence" OR all:transformer OR all:"reinforcement learning")
```

**OpenAlex concept injection**
AI concept IDs are appended to every domain's concept filter:
- `C154945302` — Artificial Intelligence
- `C119857082` — Machine Learning

Every domain in `OPENALEX_CONCEPTS` will include these alongside domain-specific concept IDs.

---

### 2. Backend — AI Relevance Scoring (`main.py`)

A new `_ai_relevance_score(paper)` function scans title, categories, and summary for AI/ML terms.

**AI term list:** `machine learning`, `neural network`, `deep learning`, `artificial intelligence`, `transformer`, `reinforcement learning`, `large language model`, `LLM`, `foundation model`, `diffusion model`, `convolutional`, `LSTM`, `random forest`, `gradient boosting`, `classification`, `regression`, `clustering`

**Score tiers (use `max`, not sum — a paper matching multiple tiers takes the highest):**
| Signal | Score |
|--------|-------|
| AI term in title | 1.0 |
| AI term in categories | 0.7 |
| AI term in abstract only | 0.4 |
| No AI signal | 0.0 |

**Case sensitivity:** all matching is case-insensitive (lowercase both the term list and the field being matched).

**New ranking formula** (replaces current 50/50):
```
_score = citation_score * 0.4 + recency_score * 0.3 + ai_score * 0.3
```

- `citation_score = min(citations / 1000, 1.0)` — unchanged from current. The `1000` threshold is a reasonable ceiling for physics/AI papers; papers with 0–50 citations score low on this signal but can still rise via `ai_score` and `recency_score`.
- `recency_score` — computed by `_recency_score(published)` already in `main.py` (line 61–67). Returns `max(0.0, 1.0 - age_days / 3650)` — range is `[0, 1]`, confirmed safe.
- `ai_score` — range `[0, 1]`, new function described above.

---

### 3. Frontend — UX (`quarkorbit/app/research/page.tsx`)

**Domain labels** renamed to AI-for-X format:

| Old | New |
|-----|-----|
| Aerospace | AI for Aerospace |
| Astronomy | AI for Astronomy |
| Cosmology | AI for Cosmology |
| Quantum | AI for Quantum |
| Communications | AI for Communications |
| Space Tech | AI for Space Tech |

**Domain keywords** (used for auto-query on domain click) updated to include AI terms:
```ts
{ id: 'astronomy', keywords: 'machine learning astronomy galaxy neural network' }
{ id: 'cosmology', keywords: 'deep learning cosmology dark matter simulation' }
// etc.
```

**Search placeholder:** `"Search AI applications in {Domain}..."`

**Page subtitle:** `"Discover AI-driven research across aerospace, astronomy, cosmology, quantum, communications, and space technology — because AI is how we solve these problems."`

---

## Files Changed

| File | Change |
|------|--------|
| `quarkorbit-backend/sources/arxiv_source.py` | Inject AI categories + query augmentation |
| `quarkorbit-backend/sources/openalex.py` | Inject AI concept IDs into every domain |
| `quarkorbit-backend/main.py` | Add `_ai_relevance_score`, update `_rank_papers` formula |
| `quarkorbit/app/research/page.tsx` | Domain labels, keywords, placeholder, subtitle |

---

## Non-Goals

- No new UI components or pages
- No API key requirements
- No change to `/api/related` or `/api/trending` endpoints

## INSPIRE-HEP Handling

INSPIRE-HEP query construction is left unchanged (it is already free-text keyword search — user query passes through directly, and it naturally finds AI-applied papers if the query contains AI terms). However, **`_ai_relevance_score` is applied post-fetch to all papers regardless of source** — INSPIRE-HEP results are scored and ranked by the same formula as arXiv and OpenAlex results. No INSPIRE-HEP paper is exempt from the AI relevance signal in ranking.

## OpenAlex Concept Map Reference

The existing `OPENALEX_CONCEPTS` dict lives in `quarkorbit-backend/sources/openalex.py`. Current structure:

```python
OPENALEX_CONCEPTS = {
    "quantum":        ["C62520636", "C119382340"],
    "ai":             ["C154945302"],
    "ml":             ["C119857082"],
    "astronomy":      ["C1276947"],
    "cosmology":      ["C26405456"],
    "aerospace":      ["C146978453"],
    "communications": ["C76155785"],
    "spacetech":      ["C104060986"],
}
```

After this change, every entry gains `"C154945302"` (AI) and `"C119857082"` (ML) unless already present:

```python
OPENALEX_CONCEPTS = {
    "quantum":        ["C62520636", "C119382340", "C154945302", "C119857082"],
    "ai":             ["C154945302", "C119857082"],
    "ml":             ["C119857082", "C154945302"],
    "astronomy":      ["C1276947",   "C154945302", "C119857082"],
    "cosmology":      ["C26405456",  "C154945302", "C119857082"],
    "aerospace":      ["C146978453", "C154945302", "C119857082"],
    "communications": ["C76155785",  "C154945302", "C119857082"],
    "spacetech":      ["C104060986", "C154945302", "C119857082"],
}
```

## Frontend Domain Keywords Behavior

The current code in `research/page.tsx` does `setQuery(domain.keywords.split(' ')[0])` — taking only the **first word** as the auto-query when a domain is clicked. This spec requires changing this to use a new `defaultQuery` field per domain instead, so we can set a meaningful multi-word AI-focused default without breaking the `keywords` field semantics:

```ts
// Add to each DOMAIN object:
{ id: 'astronomy', label: 'AI for Astronomy', defaultQuery: 'deep learning astronomy', keywords: '...' }
```

The `handleDomainClick` handler changes from:
```ts
setQuery(domain.keywords.split(' ')[0]);
```
to:
```ts
setQuery(domain.defaultQuery);
```

Each domain's `defaultQuery`:
| Domain | defaultQuery |
|--------|-------------|
| aerospace | deep learning aerospace |
| astronomy | deep learning astronomy |
| cosmology | neural network cosmology |
| quantum | machine learning quantum |
| communications | AI communications |
| spacetech | machine learning satellite |

## OpenAlex Concept Map Clarification

The `ai` domain originally has `["C154945302"]` (AI only) — gains `C119857082` (ML). The `ml` domain originally has `["C119857082"]` (ML only) — gains `C154945302` (AI). Both are genuine additions, not duplicates. No deduplication logic needed.
