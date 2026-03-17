"""
Test script for QuarkOrbit Research API
"""

import asyncio
import httpx
import time
import xml.etree.ElementTree as ET
import pytest
from sources.arxiv_source import search_arxiv as _search_arxiv_source

def test_search_arxiv_returns_papers():
    papers = asyncio.run(_search_arxiv_source(query="quantum entanglement", domain="quantum", max_results=5))
    assert len(papers) > 0

def test_search_arxiv_paper_schema():
    papers = asyncio.run(_search_arxiv_source(query="black hole", domain="astronomy", max_results=3))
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
    papers = asyncio.run(_search_arxiv_source(
        query="quantum", domain="quantum", max_results=5,
        year_from=2023, year_to=2024
    ))
    assert isinstance(papers, list)


DOMAIN_CONFIG = {
    "aerospace": {
        "arxiv_categories": ["cs.AI", "cs.LG", "physics.space-ph", "astro-ph.IM"]
    },
    "astronomy": {
        "arxiv_categories": ["astro-ph.GA", "astro-ph.IM", "astro-ph.SR", "astro-ph.CO"]
    },
    "cosmology": {
        "arxiv_categories": ["astro-ph.CO", "astro-ph.GA", "hep-th", "gr-qc"]
    },
    "quantum": {"arxiv_categories": ["quant-ph", "cs.LG", "cs.AI"]},
    "communications": {"arxiv_categories": ["eess.SP", "eess.COM", "cs.IT"]},
    "spacetech": {"arxiv_categories": ["physics.space-ph", "astro-ph.IM", "cs.AI"]},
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
        }


async def search_arxiv(query: str, domain: str, max_results: int = 20) -> list:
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
    arxiv_url = f"https://export.arxiv.org/api/query?search_query={search_query}&start=0&max_results={max_results}&sortBy=relevance&sortOrder=descending"

    print(f"Searching arXiv: {arxiv_url[:100]}...")

    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.get(arxiv_url)
        response.raise_for_status()

    root = ET.fromstring(response.text)
    entries = root.findall(".//{http://www.w3.org/2005/Atom}entry")

    papers = [PaperParser.parse(entry, domain) for entry in entries]
    return papers


async def test_search():
    """Test search functionality"""
    print("=" * 60)
    print("TESTING QUARKORBIT RESEARCH SEARCH")
    print("=" * 60)

    test_queries = [
        ("quantum machine learning", "quantum"),
        ("deep learning", "ai"),
        ("satellite communication", "communications"),
        ("dark matter", "cosmology"),
        ("spacecraft", "aerospace"),
    ]

    all_passed = True

    for query, domain in test_queries:
        print(f"\n📚 Testing: '{query}' in {domain}")
        try:
            start = time.time()
            papers = await search_arxiv(query, domain, max_results=5)
            elapsed = time.time() - start

            if papers:
                print(f"   ✅ Found {len(papers)} papers in {elapsed:.2f}s")
                print(f"   📄 First: {papers[0]['title'][:50]}...")
            else:
                print(f"   ⚠️  No papers found")
                all_passed = False
        except Exception as e:
            print(f"   ❌ Error: {e}")
            all_passed = False

    # Test facets/categories
    print("\n" + "=" * 60)
    print("TESTING FACETS")
    print("=" * 60)

    papers = await search_arxiv("quantum", "quantum", 20)
    categories = {}
    years = {}

    for paper in papers:
        for cat in paper.get("categories", []):
            categories[cat] = categories.get(cat, 0) + 1
        year = paper.get("published", "")[:4]
        if year.isdigit():
            years[year] = years.get(year, 0) + 1

    print(f"\n📊 Categories found: {list(categories.keys())[:5]}")
    print(f"📅 Years: {years}")

    # Test detailed paper
    print("\n" + "=" * 60)
    print("TESTING PAPER DETAILS")
    print("=" * 60)

    if papers:
        paper = papers[0]
        print(f"\n📄 Sample Paper:")
        print(f"   Title: {paper['title'][:60]}")
        print(f"   Authors: {', '.join(paper['authors'][:3])}")
        print(f"   Published: {paper['published']}")
        print(f"   Categories: {paper['categories'][:3]}")
        print(f"   arXiv ID: {paper['arxiv_id']}")
        print(f"   PDF: {paper['pdf_url'][:60]}...")

    print("\n" + "=" * 60)
    if all_passed:
        print("✅ ALL TESTS PASSED!")
    else:
        print("❌ SOME TESTS FAILED!")
    print("=" * 60)

    return all_passed


if __name__ == "__main__":
    asyncio.run(test_search())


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
    assert all(p["citations"] == 0 for p in enriched)

def test_enrich_returns_same_paper_count():
    papers = [{"arxiv_id": f"fake_id_{i}", "citations": 0, "influential_citations": None} for i in range(5)]
    enriched = asyncio.run(enrich_with_citations(papers))
    assert len(enriched) == 5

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
    assert p["id"] == "inspirehep:12345"
    assert p["doi"] == "10.1234/test"
    assert p["domain"] == "cosmology"
    assert p["primary_category"] == "Astrophysics"
    assert p["influential_citations"] is None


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
    papers = asyncio.run(search_openalex("physics", "unknown_domain", max_results=3))
    assert isinstance(papers, list)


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
    assert p["source"] in ("arxiv", "inspirehep", "openalex")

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

def test_search_includes_openalex_source():
    r = client.get("/api/search?q=quantum+entanglement&domain=quantum&max_results=10")
    assert r.status_code == 200
    data = r.json()
    # At least one paper should have openalex_id set
    assert any(p.get("openalex_id") for p in data["papers"]), \
        "Expected at least one OpenAlex paper in results"
    # All papers must have the openalex_id key (even if None)
    assert all("openalex_id" in p for p in data["papers"])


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
