# AI-First Search Optimization Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make every QuarkOrbit search surface AI-applied papers first, regardless of the scientific domain selected, by injecting AI/ML terms into queries, concepts into OpenAlex filters, and adding an AI relevance signal to ranking.

**Architecture:** Three-layer change — (1) query construction in each source module injects AI categories/terms, (2) ranking in `main.py` adds a 30%-weighted AI relevance score, (3) frontend labels and default queries reflect the AI-first identity. All changes are additive; no existing API contracts change.

**Tech Stack:** Python 3.11 / FastAPI (backend), Next.js 14 / TypeScript (frontend), pytest (tests), arXiv pip library, httpx for OpenAlex/INSPIRE-HEP.

---

## File Map

| File | Change |
|------|--------|
| `quarkorbit-backend/sources/arxiv_source.py` | Add AI categories to every domain; add AI keyword clause to query |
| `quarkorbit-backend/sources/openalex.py` | Add AI + ML concept IDs to every domain in `OPENALEX_CONCEPTS` |
| `quarkorbit-backend/main.py` | Add `_ai_relevance_score(paper)`, update `_rank_papers` formula |
| `quarkorbit-backend/tests/test_ai_first.py` | New unit test file for all backend logic |
| `quarkorbit/app/research/page.tsx` | Domain labels, `defaultQuery`, placeholder text, page subtitle |

---

## Task 1: Unit test scaffolding

**Files:**
- Create: `quarkorbit-backend/tests/__init__.py`
- Create: `quarkorbit-backend/tests/test_ai_first.py`

- [ ] **Step 1.1: Create the tests directory and empty `__init__.py`**

```bash
mkdir -p quarkorbit-backend/tests
touch quarkorbit-backend/tests/__init__.py
```

- [ ] **Step 1.2: Write failing tests for arXiv query augmentation**

Create `quarkorbit-backend/tests/test_ai_first.py`:

```python
"""Unit tests for AI-first search optimizations."""
import sys
import os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

from sources.arxiv_source import _build_query, DOMAIN_CATEGORIES
from sources.openalex import OPENALEX_CONCEPTS
from main import _ai_relevance_score, _rank_papers

AI_ARXIV_CATEGORIES = {"cs.AI", "cs.LG", "stat.ML"}
AI_OPENALEX_CONCEPTS = {"C154945302", "C119857082"}  # AI, ML


# ── arXiv query tests ────────────────────────────────────────────────

def test_astronomy_categories_include_ai():
    """Every domain must include AI arXiv categories."""
    cats = set(DOMAIN_CATEGORIES["astronomy"])
    assert AI_ARXIV_CATEGORIES.issubset(cats), (
        f"astronomy missing AI categories: {AI_ARXIV_CATEGORIES - cats}"
    )


def test_cosmology_categories_include_ai():
    cats = set(DOMAIN_CATEGORIES["cosmology"])
    assert AI_ARXIV_CATEGORIES.issubset(cats)


def test_communications_categories_include_ai():
    cats = set(DOMAIN_CATEGORIES["communications"])
    assert AI_ARXIV_CATEGORIES.issubset(cats)


def test_all_domains_include_ai_categories():
    for domain, cats in DOMAIN_CATEGORIES.items():
        cat_set = set(cats)
        missing = AI_ARXIV_CATEGORIES - cat_set
        assert not missing, f"Domain '{domain}' missing AI categories: {missing}"


def test_query_contains_ai_clause():
    """Built arXiv query must AND-join an AI keyword clause."""
    q = _build_query("galaxy formation", "astronomy", None, None)
    # Must contain at least one AI keyword
    ai_terms = ["machine learning", "neural network", "deep learning", "artificial intelligence"]
    assert any(term in q.lower() for term in ai_terms), (
        f"Query missing AI clause. Got: {q}"
    )


def test_query_contains_user_keywords():
    """User keywords must still appear in the built query."""
    q = _build_query("dark matter simulation", "cosmology", None, None)
    assert "dark" in q and "matter" in q and "simulation" in q, (
        f"User keywords lost. Got: {q}"
    )


# ── OpenAlex concept tests ───────────────────────────────────────────

def test_all_openalex_domains_include_ai_concepts():
    for domain, concepts in OPENALEX_CONCEPTS.items():
        concept_set = set(concepts)
        missing = AI_OPENALEX_CONCEPTS - concept_set
        assert not missing, f"OpenAlex domain '{domain}' missing AI concepts: {missing}"


# ── AI relevance score tests ─────────────────────────────────────────

def _paper(**kwargs):
    defaults = {"title": "", "categories": [], "summary": "", "citations": 0, "published": "2024-01-01"}
    defaults.update(kwargs)
    return defaults


def test_ai_score_title_match():
    p = _paper(title="Deep Learning for Galaxy Classification")
    assert _ai_relevance_score(p) == 1.0


def test_ai_score_title_case_insensitive():
    p = _paper(title="NEURAL NETWORK approach to cosmology")
    assert _ai_relevance_score(p) == 1.0


def test_ai_score_category_match():
    p = _paper(title="Galaxy Formation Study", categories=["Machine Learning", "Astrophysics"])
    assert _ai_relevance_score(p) == 0.7


def test_ai_score_abstract_match():
    p = _paper(title="Galaxy Formation Study", summary="We use a transformer model to analyze spectra.")
    assert _ai_relevance_score(p) == 0.4


def test_ai_score_no_match():
    p = _paper(title="Hubble Constant Measurement", summary="Using spectroscopic observations.")
    assert _ai_relevance_score(p) == 0.0


def test_ai_score_max_not_sum():
    """When multiple tiers match, take max not sum."""
    p = _paper(
        title="Deep learning for dark matter",
        categories=["Machine Learning"],
        summary="We train a neural network."
    )
    score = _ai_relevance_score(p)
    assert score == 1.0  # title match wins, not 1.0 + 0.7 + 0.4


# ── Ranking formula tests ─────────────────────────────────────────────

def test_ranking_boosts_ai_paper_over_high_citation_non_ai():
    """A recent AI paper with few citations should rank above an old high-citation non-AI paper."""
    ai_paper = _paper(
        title="Deep Learning for Pulsar Detection",
        summary="neural network classifier",
        citations=50,
        published="2025-12-01",
    )
    non_ai_paper = _paper(
        title="Classic Radio Astronomy Survey",
        summary="We observed 10,000 pulsars with the telescope.",
        citations=800,
        published="2015-01-01",
    )
    ranked = _rank_papers([non_ai_paper, ai_paper])
    assert ranked[0]["title"] == ai_paper["title"], (
        "AI paper should rank first despite fewer citations"
    )
```

- [ ] **Step 1.3: Run tests to confirm they all fail**

```bash
cd quarkorbit-backend && python -m pytest tests/test_ai_first.py -v 2>&1 | head -60
```

Expected: multiple FAILED / ImportError for `_ai_relevance_score` (not yet defined). This confirms the tests are wired correctly.

---

## Task 2: AI category injection in arXiv source

**Files:**
- Modify: `quarkorbit-backend/sources/arxiv_source.py`

- [ ] **Step 2.1: Update `DOMAIN_CATEGORIES` to include AI categories for every domain**

In `arxiv_source.py`, replace the `DOMAIN_CATEGORIES` dict:

```python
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
```

- [ ] **Step 2.2: Add AI keyword augmentation to `_build_query`**

Replace the `_build_query` function:

```python
_AI_CLAUSE = (
    '(all:"machine learning" OR all:"neural network" OR all:"deep learning" '
    'OR all:"artificial intelligence" OR all:transformer OR all:"reinforcement learning" '
    'OR all:"large language model" OR all:"foundation model" OR all:"convolutional")'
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
```

- [ ] **Step 2.3: Run arXiv-related tests**

```bash
cd quarkorbit-backend && python -m pytest tests/test_ai_first.py -k "arxiv or category or query" -v
```

Expected: `test_all_domains_include_ai_categories`, `test_query_contains_ai_clause`, `test_query_contains_user_keywords` all PASS.

- [ ] **Step 2.4: Commit**

```bash
git add quarkorbit-backend/sources/arxiv_source.py quarkorbit-backend/tests/
git commit -m "feat: inject AI categories and keyword clause into every arXiv domain query"
```

---

## Task 3: AI concept injection in OpenAlex source

**Files:**
- Modify: `quarkorbit-backend/sources/openalex.py`

- [ ] **Step 3.1: Update `OPENALEX_CONCEPTS` to include AI + ML for every domain**

In `openalex.py`, replace the `OPENALEX_CONCEPTS` dict:

```python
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
```

- [ ] **Step 3.2: Run OpenAlex tests**

```bash
cd quarkorbit-backend && python -m pytest tests/test_ai_first.py -k "openalex" -v
```

Expected: `test_all_openalex_domains_include_ai_concepts` PASS.

- [ ] **Step 3.3: Commit**

```bash
git add quarkorbit-backend/sources/openalex.py
git commit -m "feat: inject AI and ML concept IDs into every OpenAlex domain filter"
```

---

## Task 4: AI relevance scoring in ranking

**Files:**
- Modify: `quarkorbit-backend/main.py`

- [ ] **Step 4.1: Add `_AI_TERMS` constant and `_ai_relevance_score` function**

In `main.py`, add after the existing constants (after the imports, before `_recency_score`):

```python
_AI_TERMS = [
    "machine learning", "neural network", "deep learning", "artificial intelligence",
    "transformer", "reinforcement learning", "large language model", "llm",
    "foundation model", "diffusion model", "convolutional", "lstm",
    "random forest", "gradient boosting", "classification", "regression",
    "clustering", "generative", "attention mechanism", "autoencoder",
]


def _ai_relevance_score(paper: dict) -> float:
    """Return AI relevance score [0, 1]. Uses max across tiers (not sum)."""
    def _has_ai(text: str) -> bool:
        t = text.lower()
        return any(term in t for term in _AI_TERMS)

    if _has_ai(paper.get("title") or ""):
        return 1.0
    cats = " ".join(paper.get("categories") or [])
    if _has_ai(cats):
        return 0.7
    if _has_ai(paper.get("summary") or ""):
        return 0.4
    return 0.0
```

- [ ] **Step 4.2: Update `_rank_papers` to use the new 40/30/30 formula**

Replace the `_rank_papers` function:

```python
def _rank_papers(papers: list) -> list:
    for p in papers:
        citation_score = min((p.get("citations") or 0) / 1000, 1.0)
        recency = _recency_score(p.get("published", ""))
        ai_score = _ai_relevance_score(p)
        p["_score"] = citation_score * 0.4 + recency * 0.3 + ai_score * 0.3
    return sorted(papers, key=lambda p: p["_score"], reverse=True)
```

- [ ] **Step 4.3: Run ranking tests**

```bash
cd quarkorbit-backend && python -m pytest tests/test_ai_first.py -k "score or rank" -v
```

Expected: all `test_ai_score_*` and `test_ranking_*` tests PASS.

- [ ] **Step 4.4: Run full test suite**

```bash
cd quarkorbit-backend && python -m pytest tests/test_ai_first.py -v
```

Expected: all tests PASS (green).

- [ ] **Step 4.5: Commit**

```bash
git add quarkorbit-backend/main.py
git commit -m "feat: add AI relevance scoring to paper ranking (40/30/30 formula)"
```

---

## Task 5: Frontend AI-first UX

**Files:**
- Modify: `quarkorbit/app/research/page.tsx`

- [ ] **Step 5.1: Update the `DOMAINS` array**

In `research/page.tsx`, replace the `DOMAINS` array:

```ts
const DOMAINS = [
  { id: 'aerospace',      label: 'AI for Aerospace',      icon: Rocket,    color: '#00d4ff', defaultQuery: 'deep learning aerospace',       keywords: 'deep learning aerospace autonomous flight neural network' },
  { id: 'astronomy',      label: 'AI for Astronomy',      icon: Telescope, color: '#7c3aed', defaultQuery: 'deep learning astronomy',       keywords: 'deep learning astronomy galaxy neural network telescope' },
  { id: 'cosmology',      label: 'AI for Cosmology',      icon: Zap,       color: '#f59e0b', defaultQuery: 'neural network cosmology',      keywords: 'neural network cosmology dark matter simulation structure' },
  { id: 'quantum',        label: 'AI for Quantum',        icon: Atom,      color: '#00d4ff', defaultQuery: 'machine learning quantum',      keywords: 'machine learning quantum computing entanglement optimization' },
  { id: 'communications', label: 'AI for Communications', icon: Wifi,      color: '#7c3aed', defaultQuery: 'AI communications',            keywords: 'AI communications 6G networks wireless deep learning' },
  { id: 'spacetech',      label: 'AI for Space Tech',     icon: Cpu,       color: '#10b981', defaultQuery: 'machine learning satellite',   keywords: 'machine learning satellite CubeSat on-orbit autonomous' },
];
```

- [ ] **Step 5.2: Update `handleDomainClick` to use `defaultQuery`**

Find this block in `handleDomainClick`:

```ts
const domain = DOMAINS.find(d => d.id === domainId);
if (domain) {
  setQuery(domain.keywords.split(' ')[0]);
}
```

Replace with:

```ts
const domain = DOMAINS.find(d => d.id === domainId);
if (domain) {
  setQuery(domain.defaultQuery);
}
```

- [ ] **Step 5.3: Update the search input placeholder**

Find:
```ts
placeholder={`Search ${DOMAINS.find(d => d.id === selectedDomain)?.label} papers...`}
```

Replace with:
```ts
placeholder={`Search AI applications in ${DOMAINS.find(d => d.id === selectedDomain)?.label.replace('AI for ', '')}...`}
```

- [ ] **Step 5.4: Update the page subtitle**

Find:
```ts
Discover high-quality research in AI for aerospace, astronomy, cosmology, quantum mechanics, communications, and space technology.
```

Replace with:
```ts
Discover AI-driven research across aerospace, astronomy, cosmology, quantum, communications, and space technology — because AI is how we solve these problems.
```

- [ ] **Step 5.5: Update the TypeScript interface to include `defaultQuery`**

The `DOMAINS` array is not typed with an interface — it is inferred. No interface change needed. Verify TypeScript compiles cleanly:

```bash
cd quarkorbit && npx tsc --noEmit 2>&1 | head -20
```

Expected: no errors.

- [ ] **Step 5.6: Commit**

```bash
git add quarkorbit/app/research/page.tsx
git commit -m "feat: AI-for-X domain labels, defaultQuery, updated subtitle and placeholder"
```

---

## Task 6: Smoke test end-to-end

- [ ] **Step 6.1: Start the backend locally**

```bash
cd quarkorbit-backend && uvicorn main:app --reload --port 8000
```

- [ ] **Step 6.2: Test that an astronomy search returns AI-focused papers**

In a second terminal:

```bash
curl -s "http://localhost:8000/api/search?q=galaxy+formation&domain=astronomy&max_results=5" \
  | python3 -c "import sys,json; data=json.load(sys.stdin); [print(p['title']) for p in data['papers']]"
```

Expected: titles containing words like "neural", "deep learning", "machine learning", "classifier", "model" — not purely observational astronomy papers.

- [ ] **Step 6.3: Verify the AI relevance score is working via ranking**

```bash
curl -s "http://localhost:8000/api/search?q=galaxy+formation&domain=astronomy&max_results=10" \
  | python3 -c "
import sys, json
data = json.load(sys.stdin)
for p in data['papers'][:5]:
    cats = ', '.join(p.get('categories', [])[:2])
    print(f\"{p['title'][:70]} | {cats}\")
"
```

Expected: first 5 results mention AI/ML in title or categories.

- [ ] **Step 6.4: Final commit if any fixes were made**

```bash
git add -p  # stage only intentional changes
git commit -m "fix: smoke test corrections"
```
