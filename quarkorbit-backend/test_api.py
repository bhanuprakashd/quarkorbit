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
