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
