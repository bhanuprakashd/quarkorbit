"""
AI Research for Space Tech — Aggregates latest AI research papers,
LLM studies, AI agent projects, GitHub repos, and Python tools/frameworks
at the intersection of AI and space sciences.

Sources: arXiv, Semantic Scholar, CrossRef (Nature/Science/IEEE/APS),
NASA ADS (optional), Papers With Code, GitHub Search, PyPI.
"""

import asyncio
import os
import time
import defusedxml.ElementTree as ET
from datetime import datetime, timezone, timedelta

import httpx

# ── Cache ─────────────────────────────────────────────────────────────
_cache: dict = {}
_CACHE_TTL = 1800  # 30 minutes
_DIGEST_CACHE_TTL = 21600  # 6 hours

# ── Domain config ────────────────────────────────────────────────────
DOMAINS = {
    "astronomy": {
        "label": "Astronomy",
        "arxiv_terms": ["astronomy", "telescope", "stellar", "exoplanet", "galaxy", "nebula", "JWST", "Hubble", "Chandra", "Spitzer"],
        "s2_terms": ["astronomy artificial intelligence", "telescope machine learning", "exoplanet detection AI", "JWST deep learning"],
        "crossref_terms": ["astronomy artificial intelligence", "stellar machine learning", "James Webb Space Telescope"],
        "github_queries": ["astronomy machine-learning", "telescope AI", "JWST data analysis"],
        "ads_terms": ["astronomy machine learning", "exoplanet neural network", "JWST"],
        "inspire_terms": "find t (telescope or astronomy or JWST or Hubble) and (machine learning or deep learning or AI)",
    },
    "cosmology": {
        "label": "Cosmology",
        "arxiv_terms": ["cosmology", "dark matter", "dark energy", "cosmic microwave", "universe simulation", "gravitational wave", "LIGO", "VIRGO"],
        "s2_terms": ["cosmology deep learning", "dark matter neural network", "LIGO gravitational wave AI", "cosmic simulation AI"],
        "crossref_terms": ["cosmology machine learning", "dark matter deep learning", "gravitational wave detection"],
        "github_queries": ["cosmology deep-learning", "LIGO data analysis", "gravitational-wave"],
        "ads_terms": ["cosmology deep learning", "dark energy machine learning", "LIGO machine learning"],
        "inspire_terms": "find t (cosmology or dark matter or gravitational wave or LIGO) and (machine learning or deep learning or neural network)",
    },
    "aerospace": {
        "label": "Aerospace",
        "arxiv_terms": ["satellite", "orbit", "spacecraft", "trajectory", "space mission", "launch vehicle", "ISS", "Mars rover"],
        "s2_terms": ["satellite autonomy AI", "spacecraft trajectory optimization", "space mission planning AI", "Mars rover autonomous"],
        "crossref_terms": ["spacecraft autonomous", "satellite machine learning", "space station AI"],
        "github_queries": ["satellite AI", "spacecraft machine-learning", "orbit-determination"],
        "ads_terms": ["spacecraft autonomy", "satellite orbit AI", "Mars rover machine learning"],
        "inspire_terms": "find t (spacecraft or satellite or orbit or trajectory) and (machine learning or autonomous or AI)",
    },
    "quantum": {
        "label": "Quantum",
        "arxiv_terms": ["quantum computing", "quantum simulation", "quantum algorithm", "qubit", "quantum key distribution", "quantum entanglement"],
        "s2_terms": ["quantum computing machine learning", "quantum error correction AI", "quantum communication", "CERN quantum"],
        "crossref_terms": ["quantum computing artificial intelligence", "quantum machine learning", "CERN accelerator"],
        "github_queries": ["quantum computing simulation", "quantum machine-learning", "CERN open data"],
        "ads_terms": ["quantum computing astrophysics", "quantum simulation physics", "particle physics machine learning"],
        "inspire_terms": "find t (quantum computing or quantum communication or particle physics or LHC) and (machine learning or deep learning or AI)",
    },
    "communications": {
        "label": "Communications",
        "arxiv_terms": ["satellite communication", "deep space network", "radio frequency", "signal processing space", "radio telescope", "SETI", "SKA"],
        "s2_terms": ["satellite communication AI", "deep space network machine learning", "radio telescope signal processing", "Square Kilometre Array"],
        "crossref_terms": ["satellite communication machine learning", "space signal processing", "radio astronomy AI"],
        "github_queries": ["satellite communication", "space radio signal", "radio-telescope"],
        "ads_terms": ["satellite communication AI", "radio telescope machine learning", "SKA signal processing"],
        "inspire_terms": "find t (satellite communication or radio telescope or signal processing or SKA) and (machine learning or AI)",
    },
}

# ── Curated tools & frameworks ───────────────────────────────────────
CURATED_TOOLS = [
    {"name": "astropy", "description": "Core Python astronomy library for celestial coordinates, FITS, units, and tables", "url": "https://github.com/astropy/astropy", "category": "Astronomy", "pip_install": "pip install astropy", "domain": "astronomy"},
    {"name": "sunpy", "description": "Solar physics data analysis — solar imagery, time series, and coordinate transforms", "url": "https://github.com/sunpy/sunpy", "category": "Astronomy", "pip_install": "pip install sunpy", "domain": "astronomy"},
    {"name": "poliastro", "description": "Astrodynamics and orbital mechanics — orbit propagation, maneuvers, and plotting", "url": "https://github.com/poliastro/poliastro", "category": "Aerospace", "pip_install": "pip install poliastro", "domain": "aerospace"},
    {"name": "qiskit", "description": "IBM's quantum computing SDK — quantum circuits, algorithms, and simulators", "url": "https://github.com/Qiskit/qiskit", "category": "Quantum", "pip_install": "pip install qiskit", "domain": "quantum"},
    {"name": "skyfield", "description": "High-precision astronomy position computations — satellites, planets, and stars", "url": "https://github.com/skyfielders/python-skyfield", "category": "Astronomy", "pip_install": "pip install skyfield", "domain": "astronomy"},
    {"name": "rebound", "description": "N-body gravitational dynamics simulator for planetary systems", "url": "https://github.com/hannorein/rebound", "category": "Aerospace", "pip_install": "pip install rebound", "domain": "aerospace"},
    {"name": "lightkurve", "description": "Kepler & TESS time-series analysis for exoplanet transit detection", "url": "https://github.com/lightkurve/lightkurve", "category": "Astronomy", "pip_install": "pip install lightkurve", "domain": "astronomy"},
    {"name": "healpy", "description": "HEALPix pixelization of the sphere — CMB analysis and sky mapping", "url": "https://github.com/healpy/healpy", "category": "Cosmology", "pip_install": "pip install healpy", "domain": "cosmology"},
    {"name": "gwpy", "description": "Gravitational-wave detector data analysis — LIGO/Virgo time series and spectra", "url": "https://github.com/gwpy/gwpy", "category": "Cosmology", "pip_install": "pip install gwpy", "domain": "cosmology"},
    {"name": "pycbc", "description": "Gravitational-wave data analysis toolkit — matched filtering and signal detection", "url": "https://github.com/gwastro/pycbc", "category": "Cosmology", "pip_install": "pip install pycbc", "domain": "cosmology"},
    {"name": "spacepy", "description": "Space science data analysis — radiation belt models, magnetosphere, and space weather", "url": "https://github.com/spacepy/spacepy", "category": "Aerospace", "pip_install": "pip install spacepy", "domain": "aerospace"},
    {"name": "cirq", "description": "Google's quantum computing framework — NISQ algorithms and quantum circuits", "url": "https://github.com/quantumlib/Cirq", "category": "Quantum", "pip_install": "pip install cirq", "domain": "quantum"},
    {"name": "pennylane", "description": "Differentiable quantum computing — quantum ML, variational circuits, and auto-differentiation", "url": "https://github.com/PennyLaneAI/pennylane", "category": "Quantum", "pip_install": "pip install pennylane", "domain": "quantum"},
    {"name": "hera_sim", "description": "Radio interferometry simulator for 21-cm cosmology with HERA", "url": "https://github.com/HERA-Team/hera_sim", "category": "Communications", "pip_install": "pip install hera-sim", "domain": "communications"},
    {"name": "galpy", "description": "Galactic dynamics — orbit integration, potentials, and distribution functions", "url": "https://github.com/jobovy/galpy", "category": "Astronomy", "pip_install": "pip install galpy", "domain": "astronomy"},
    {"name": "astroml", "description": "Machine learning for astronomy — classification, regression, and dimensionality reduction", "url": "https://github.com/astroML/astroML", "category": "Astronomy", "pip_install": "pip install astroML", "domain": "astronomy"},
    {"name": "camb", "description": "CMB power spectrum and matter transfer functions for cosmological parameter estimation", "url": "https://github.com/cmbant/CAMB", "category": "Cosmology", "pip_install": "pip install camb", "domain": "cosmology"},
    {"name": "orekit", "description": "Python wrapper for the Orekit space dynamics library — orbit determination and propagation", "url": "https://gitlab.orekit.org/orekit-labs/python-wrapper", "category": "Aerospace", "pip_install": "pip install orekit", "domain": "aerospace"},
    {"name": "ligo.skymap", "description": "LIGO/Virgo/KAGRA sky localization and distance estimation for gravitational-wave events", "url": "https://github.com/lscsoft/ligo.skymap", "category": "Cosmology", "pip_install": "pip install ligo.skymap", "domain": "cosmology"},
    {"name": "bilby", "description": "Bayesian inference library for gravitational-wave astronomy — parameter estimation for LIGO/Virgo", "url": "https://github.com/lscsoft/bilby", "category": "Cosmology", "pip_install": "pip install bilby", "domain": "cosmology"},
    {"name": "gammapy", "description": "High-energy gamma-ray astronomy analysis — Fermi, HESS, CTA, MAGIC telescope data", "url": "https://github.com/gammapy/gammapy", "category": "Astronomy", "pip_install": "pip install gammapy", "domain": "astronomy"},
    {"name": "ctapipe", "description": "CTA (Cherenkov Telescope Array) data processing pipeline — event reconstruction and analysis", "url": "https://github.com/cta-observatory/ctapipe", "category": "Astronomy", "pip_install": "pip install ctapipe", "domain": "astronomy"},
    {"name": "heasoft", "description": "NASA's high-energy astrophysics software — X-ray telescope data (Chandra, XMM-Newton, NuSTAR)", "url": "https://github.com/HEASARC/heasoft", "category": "Astronomy", "pip_install": "pip install heasoftpy", "domain": "astronomy"},
    {"name": "jwst", "description": "James Webb Space Telescope calibration pipeline — official STScI data reduction", "url": "https://github.com/spacetelescope/jwst", "category": "Astronomy", "pip_install": "pip install jwst", "domain": "astronomy"},
    {"name": "drizzlepac", "description": "Hubble Space Telescope image combination and astrometric alignment — STScI tools", "url": "https://github.com/spacetelescope/drizzlepac", "category": "Astronomy", "pip_install": "pip install drizzlepac", "domain": "astronomy"},
    {"name": "uproot", "description": "Read ROOT files (CERN particle physics data format) in pure Python — no ROOT installation needed", "url": "https://github.com/scikit-hep/uproot5", "category": "Quantum", "pip_install": "pip install uproot", "domain": "quantum"},
    {"name": "pyhf", "description": "Pure-Python HistFactory for statistical analysis of particle physics data — CERN ATLAS/CMS", "url": "https://github.com/scikit-hep/pyhf", "category": "Quantum", "pip_install": "pip install pyhf", "domain": "quantum"},
    {"name": "pyradiosky", "description": "Radio astronomy sky model objects — interferometry simulation for SKA and HERA", "url": "https://github.com/RadioAstronomySoftwareGroup/pyradiosky", "category": "Communications", "pip_install": "pip install pyradiosky", "domain": "communications"},
    {"name": "casatools", "description": "CASA radio astronomy toolkit — interferometry calibration for ALMA, VLA, and SKA", "url": "https://github.com/casacore/casacore", "category": "Communications", "pip_install": "pip install casatools", "domain": "communications"},
]


def _classify_domain(text: str) -> str:
    """Classify text into a space domain."""
    t = text.lower()
    if any(w in t for w in ["quantum", "qiskit", "qubit", "entanglement", "cern", "lhc", "particle physics", "accelerator", "hadron"]):
        return "quantum"
    if any(w in t for w in ["cosmology", "dark matter", "dark energy", "cmb", "cosmic", "ligo", "virgo", "gravitational wave", "kagra"]):
        return "cosmology"
    if any(w in t for w in ["satellite", "orbit", "spacecraft", "trajectory", "aerospace", "launch", "iss", "mars rover", "spacex"]):
        return "aerospace"
    if any(w in t for w in ["communication", "signal processing", "radio frequency", "antenna", "network protocol", "ska", "seti", "deep space network"]):
        return "communications"
    if any(w in t for w in ["astronomy", "telescope", "stellar", "exoplanet", "galaxy", "nebula", "star", "jwst", "hubble", "chandra", "eso", "observatory"]):
        return "astronomy"
    return "astronomy"


def _classify_domain_from_categories(categories: list[str], title: str, abstract: str) -> str:
    """Classify a paper into a space domain based on arXiv categories and text."""
    text = (title + " " + abstract).lower()
    cat_str = " ".join(categories).lower()
    if "quant-ph" in cat_str or "quantum" in text:
        return "quantum"
    if "astro-ph" in cat_str or any(w in text for w in ["astronomy", "telescope", "stellar", "exoplanet"]):
        return "astronomy"
    if any(w in text for w in ["cosmology", "dark matter", "dark energy", "cmb", "cosmic"]):
        return "cosmology"
    if any(w in text for w in ["satellite", "orbit", "spacecraft", "trajectory", "aerospace"]):
        return "aerospace"
    if any(w in text for w in ["communication", "signal processing", "radio frequency", "antenna"]):
        return "communications"
    return "astronomy"


# ══════════════════════════════════════════════════════════════════════
# SOURCE 1: arXiv API (free, no auth)
# ══════════════════════════════════════════════════════════════════════

async def _fetch_arxiv_papers(client: httpx.AsyncClient, query: str, max_results: int = 15) -> list[dict]:
    """Fetch papers from arXiv API."""
    try:
        resp = await client.get(
            "http://export.arxiv.org/api/query",
            params={
                "search_query": query,
                "start": 0,
                "max_results": max_results,
                "sortBy": "submittedDate",
                "sortOrder": "descending",
            },
            timeout=20.0,
        )
        resp.raise_for_status()
        root = ET.fromstring(resp.text)
        ns = {"atom": "http://www.w3.org/2005/Atom"}

        papers = []
        for entry in root.findall("atom:entry", ns):
            title = (entry.findtext("atom:title", "", ns) or "").strip().replace("\n", " ")
            abstract = (entry.findtext("atom:summary", "", ns) or "").strip().replace("\n", " ")
            if len(abstract) > 300:
                abstract = abstract[:300] + "..."

            authors = [a.findtext("atom:name", "", ns) for a in entry.findall("atom:author", ns)]
            published = (entry.findtext("atom:published", "", ns) or "")[:10]

            categories = []
            for cat in entry.findall("atom:category", ns):
                cat_term = cat.get("term", "")
                if cat_term:
                    categories.append(cat_term)

            link = ""
            for l in entry.findall("atom:link", ns):
                if l.get("type") == "text/html":
                    link = l.get("href", "")
                    break
            if not link:
                link = entry.findtext("atom:id", "", ns) or ""

            domain = _classify_domain_from_categories(categories, title, abstract)

            papers.append({
                "title": title,
                "authors": authors[:5],
                "abstract": abstract,
                "url": link,
                "published": published,
                "citations": 0,
                "domain": domain,
                "source": "arXiv",
                "categories": categories[:5],
                "venue": "arXiv Preprint",
            })
        return papers
    except Exception as e:
        print(f"[ai_space_research] arXiv fetch failed: {e}")
        return []


# ══════════════════════════════════════════════════════════════════════
# SOURCE 2: Semantic Scholar API (free, no auth, 100 req/sec)
# Covers: Nature, Science, MNRAS, ApJ, A&A, PRL, IEEE, ACM, etc.
# ══════════════════════════════════════════════════════════════════════

async def _fetch_semantic_scholar(client: httpx.AsyncClient, query: str, limit: int = 10) -> list[dict]:
    """Fetch papers from Semantic Scholar — covers all major journals."""
    try:
        resp = await client.get(
            "https://api.semanticscholar.org/graph/v1/paper/search",
            params={
                "query": query,
                "limit": limit,
                "fields": "title,authors,abstract,url,venue,year,citationCount,influentialCitationCount,externalIds,publicationDate,openAccessPdf",
                "sort": "citationCount:desc",
            },
            headers={"Accept": "application/json"},
            timeout=15.0,
        )
        if resp.status_code == 429:
            print("[ai_space_research] Semantic Scholar rate limited")
            return []
        resp.raise_for_status()
        data = resp.json()

        papers = []
        for p in data.get("data", []):
            title = p.get("title", "")
            abstract = p.get("abstract") or ""
            if len(abstract) > 300:
                abstract = abstract[:300] + "..."

            authors = [a.get("name", "") for a in (p.get("authors") or [])[:5]]
            venue = p.get("venue") or ""
            year = p.get("year") or ""
            pub_date = p.get("publicationDate") or (str(year) if year else "")

            # Build URL — prefer DOI, then S2 URL
            ext_ids = p.get("externalIds") or {}
            doi = ext_ids.get("DOI", "")
            arxiv_id = ext_ids.get("ArXiv", "")
            url = p.get("url", "")
            if doi:
                url = f"https://doi.org/{doi}"
            elif arxiv_id:
                url = f"https://arxiv.org/abs/{arxiv_id}"

            # Open access PDF
            pdf = p.get("openAccessPdf") or {}
            pdf_url = pdf.get("url", "")

            domain = _classify_domain(title + " " + abstract + " " + venue)

            papers.append({
                "title": title,
                "authors": authors,
                "abstract": abstract,
                "url": url,
                "published": pub_date[:10] if pub_date else "",
                "citations": p.get("citationCount", 0),
                "influential_citations": p.get("influentialCitationCount", 0),
                "domain": domain,
                "source": "Semantic Scholar",
                "categories": [],
                "venue": venue,
                "pdf_url": pdf_url,
            })
        return papers
    except Exception as e:
        print(f"[ai_space_research] Semantic Scholar fetch failed for '{query}': {e}")
        return []


# ══════════════════════════════════════════════════════════════════════
# SOURCE 3: CrossRef API (free, no auth)
# Covers: Nature Astronomy, Nature Physics, Science, ApJ, MNRAS,
#         A&A, Physical Review Letters, IEEE Transactions, etc.
# ══════════════════════════════════════════════════════════════════════

async def _fetch_crossref(client: httpx.AsyncClient, query: str, limit: int = 10) -> list[dict]:
    """Fetch published journal articles from CrossRef — covers Nature, Science, IEEE, APS."""
    try:
        resp = await client.get(
            "https://api.crossref.org/works",
            params={
                "query": query,
                "rows": limit,
                "sort": "published",
                "order": "desc",
                "filter": "type:journal-article",
                "select": "DOI,title,author,abstract,container-title,published,is-referenced-by-count,URL,link",
            },
            headers={
                "User-Agent": "QuarkOrbit/1.0 (mailto:hello@quarkorbit.space)",
            },
            timeout=15.0,
        )
        resp.raise_for_status()
        data = resp.json()

        papers = []
        for item in data.get("message", {}).get("items", []):
            title_list = item.get("title", [])
            title = title_list[0] if title_list else ""
            if not title:
                continue

            abstract = item.get("abstract", "")
            # CrossRef abstracts often have HTML tags
            import re
            abstract = re.sub(r"<[^>]+>", "", abstract).strip()
            if len(abstract) > 300:
                abstract = abstract[:300] + "..."

            authors = []
            for a in (item.get("author") or [])[:5]:
                name = f"{a.get('given', '')} {a.get('family', '')}".strip()
                if name:
                    authors.append(name)

            venue_list = item.get("container-title", [])
            venue = venue_list[0] if venue_list else ""

            # Extract date
            pub_parts = item.get("published", {}).get("date-parts", [[]])
            pub_date = ""
            if pub_parts and pub_parts[0]:
                parts = pub_parts[0]
                pub_date = "-".join(str(p).zfill(2) for p in parts)

            doi = item.get("DOI", "")
            url = f"https://doi.org/{doi}" if doi else item.get("URL", "")
            citations = item.get("is-referenced-by-count", 0)

            domain = _classify_domain(title + " " + abstract + " " + venue)

            papers.append({
                "title": title,
                "authors": authors,
                "abstract": abstract,
                "url": url,
                "published": pub_date,
                "citations": citations,
                "domain": domain,
                "source": venue or "CrossRef",
                "categories": [],
                "venue": venue,
            })
        return papers
    except Exception as e:
        print(f"[ai_space_research] CrossRef fetch failed for '{query}': {e}")
        return []


# ══════════════════════════════════════════════════════════════════════
# SOURCE 4: NASA ADS (free, optional token via ADS_API_KEY)
# The gold standard for astronomy/astrophysics literature
# ══════════════════════════════════════════════════════════════════════

async def _fetch_nasa_ads(client: httpx.AsyncClient, query: str, limit: int = 10) -> list[dict]:
    """Fetch papers from NASA ADS — requires free ADS_API_KEY env var."""
    ads_key = os.environ.get("ADS_API_KEY", "")
    if not ads_key:
        return []  # Silently skip if no key configured

    try:
        resp = await client.get(
            "https://api.adsabs.harvard.edu/v1/search/query",
            params={
                "q": query,
                "rows": limit,
                "sort": "date desc",
                "fl": "title,author,abstract,bibcode,doi,pub,year,citation_count,pubdate,identifier",
            },
            headers={
                "Authorization": f"Bearer {ads_key}",
                "Accept": "application/json",
            },
            timeout=15.0,
        )
        if resp.status_code == 429:
            print("[ai_space_research] NASA ADS rate limited")
            return []
        resp.raise_for_status()
        data = resp.json()

        papers = []
        for doc in data.get("response", {}).get("docs", []):
            title_list = doc.get("title", [])
            title = title_list[0] if title_list else ""
            if not title:
                continue

            abstract = doc.get("abstract", "") or ""
            if len(abstract) > 300:
                abstract = abstract[:300] + "..."

            authors = (doc.get("author") or [])[:5]
            venue = doc.get("pub", "") or ""
            pub_date = doc.get("pubdate", "") or ""
            if pub_date:
                pub_date = pub_date[:10]

            bibcode = doc.get("bibcode", "")
            doi_list = doc.get("doi") or []
            doi = doi_list[0] if doi_list else ""
            url = f"https://doi.org/{doi}" if doi else f"https://ui.adsabs.harvard.edu/abs/{bibcode}"

            citations = doc.get("citation_count", 0) or 0
            domain = _classify_domain(title + " " + abstract + " " + venue)

            papers.append({
                "title": title,
                "authors": authors,
                "abstract": abstract,
                "url": url,
                "published": pub_date,
                "citations": citations,
                "domain": domain,
                "source": "NASA ADS",
                "categories": [],
                "venue": venue,
            })
        return papers
    except Exception as e:
        print(f"[ai_space_research] NASA ADS fetch failed for '{query}': {e}")
        return []


# ══════════════════════════════════════════════════════════════════════
# SOURCE 5: Papers With Code API (free, no auth)
# AI papers with linked implementations
# ══════════════════════════════════════════════════════════════════════

async def _fetch_papers_with_code(client: httpx.AsyncClient, query: str, limit: int = 10) -> list[dict]:
    """Fetch AI papers with code implementations from Papers With Code."""
    try:
        resp = await client.get(
            "https://paperswithcode.com/api/v1/search/",
            params={"q": query, "page": 1, "items_per_page": limit},
            timeout=15.0,
        )
        if resp.status_code != 200:
            return []
        data = resp.json()

        papers = []
        for item in data.get("results", []):
            paper = item.get("paper", {})
            if not paper:
                continue

            title = paper.get("title", "")
            abstract = paper.get("abstract", "") or ""
            if len(abstract) > 300:
                abstract = abstract[:300] + "..."

            authors_list = paper.get("authors", []) or []
            authors = authors_list[:5] if isinstance(authors_list, list) else []

            url = paper.get("url_abs", "") or paper.get("paper_url", "")
            pub_date = paper.get("published", "") or ""
            if pub_date:
                pub_date = pub_date[:10]

            # Get repo info
            repo_count = item.get("repository_count", 0) or 0

            domain = _classify_domain(title + " " + abstract)

            papers.append({
                "title": title,
                "authors": authors,
                "abstract": abstract,
                "url": url,
                "published": pub_date,
                "citations": 0,
                "domain": domain,
                "source": "Papers With Code",
                "categories": [],
                "venue": "",
                "has_code": repo_count > 0,
                "repo_count": repo_count,
            })
        return papers
    except Exception as e:
        print(f"[ai_space_research] Papers With Code fetch failed for '{query}': {e}")
        return []


# ══════════════════════════════════════════════════════════════════════
# SOURCE 6: OpenAlex API (free, no auth, 250M+ works)
# Covers: All academic journals, conferences, repositories worldwide
# ══════════════════════════════════════════════════════════════════════

async def _fetch_openalex(client: httpx.AsyncClient, query: str, limit: int = 10) -> list[dict]:
    """Fetch papers from OpenAlex — largest open catalog of scholarly works."""
    try:
        resp = await client.get(
            "https://api.openalex.org/works",
            params={
                "search": query,
                "per_page": limit,
                "sort": "cited_by_count:desc",
                "select": "id,title,authorships,abstract_inverted_index,publication_date,cited_by_count,primary_location,open_access,ids",
            },
            headers={"User-Agent": "QuarkOrbit/1.0 (mailto:hello@quarkorbit.space)"},
            timeout=15.0,
        )
        resp.raise_for_status()
        data = resp.json()

        papers = []
        for work in data.get("results", []):
            title = work.get("title", "")
            if not title:
                continue

            # Reconstruct abstract from inverted index
            abstract = ""
            inv_idx = work.get("abstract_inverted_index")
            if inv_idx:
                words: list[tuple[int, str]] = []
                for word, positions in inv_idx.items():
                    for pos in positions:
                        words.append((pos, word))
                words.sort()
                abstract = " ".join(w for _, w in words)
                if len(abstract) > 300:
                    abstract = abstract[:300] + "..."

            authors = []
            for a in (work.get("authorships") or [])[:5]:
                name = a.get("author", {}).get("display_name", "")
                if name:
                    authors.append(name)

            pub_date = work.get("publication_date", "") or ""
            citations = work.get("cited_by_count", 0) or 0

            # Venue
            venue = ""
            loc = work.get("primary_location") or {}
            source = loc.get("source") or {}
            venue = source.get("display_name", "")

            # URL
            doi = (work.get("ids") or {}).get("doi", "")
            url = doi if doi and doi.startswith("http") else work.get("id", "")

            domain = _classify_domain(title + " " + abstract + " " + venue)

            papers.append({
                "title": title,
                "authors": authors,
                "abstract": abstract,
                "url": url,
                "published": pub_date[:10] if pub_date else "",
                "citations": citations,
                "domain": domain,
                "source": "OpenAlex",
                "categories": [],
                "venue": venue,
            })
        return papers
    except Exception as e:
        print(f"[ai_space_research] OpenAlex fetch failed for '{query}': {e}")
        return []


# ══════════════════════════════════════════════════════════════════════
# SOURCE 7: CERN INSPIRE-HEP API (free, no auth)
# Covers: High-energy physics, quantum field theory, cosmology,
#         astrophysics, accelerators — the CERN literature database
# ══════════════════════════════════════════════════════════════════════

async def _fetch_inspire_hep(client: httpx.AsyncClient, query: str, limit: int = 10) -> list[dict]:
    """Fetch papers from CERN INSPIRE-HEP — high-energy physics literature."""
    try:
        resp = await client.get(
            "https://inspirehep.net/api/literature",
            params={
                "q": query,
                "size": limit,
                "sort": "mostrecent",
                "fields": "titles,authors,abstracts,arxiv_eprints,dois,citation_count,earliest_date,inspire_categories",
            },
            timeout=15.0,
        )
        resp.raise_for_status()
        data = resp.json()

        papers = []
        for hit in data.get("hits", {}).get("hits", []):
            meta = hit.get("metadata", {})

            titles = meta.get("titles", [])
            title = titles[0].get("title", "").strip() if titles else ""
            if not title:
                continue

            abstract = ""
            for ab in meta.get("abstracts", []):
                abstract = ab.get("value", "").replace("\n", " ").strip()
                if abstract:
                    break
            if len(abstract) > 300:
                abstract = abstract[:300] + "..."

            authors = []
            for a in meta.get("authors", [])[:5]:
                name = a.get("full_name", "")
                if name:
                    authors.append(name)

            arxiv_id = ""
            for ep in meta.get("arxiv_eprints", []):
                arxiv_id = ep.get("value", "")
                if arxiv_id:
                    break

            doi = ""
            for d in meta.get("dois", []):
                doi = d.get("value", "")
                if doi:
                    break

            url = f"https://doi.org/{doi}" if doi else (
                f"https://arxiv.org/abs/{arxiv_id}" if arxiv_id else
                f"https://inspirehep.net/literature/{meta.get('control_number', '')}"
            )

            pub_date = meta.get("earliest_date", "") or ""
            citations = meta.get("citation_count", 0) or 0

            # INSPIRE categories
            cats = [c.get("term", "") for c in meta.get("inspire_categories", [])]

            domain = _classify_domain(title + " " + abstract + " " + " ".join(cats))

            papers.append({
                "title": title,
                "authors": authors,
                "abstract": abstract,
                "url": url,
                "published": pub_date[:10] if pub_date else "",
                "citations": citations,
                "domain": domain,
                "source": "INSPIRE-HEP (CERN)",
                "categories": cats[:5],
                "venue": "INSPIRE-HEP",
            })
        return papers
    except Exception as e:
        print(f"[ai_space_research] INSPIRE-HEP fetch failed for '{query}': {e}")
        return []


# ══════════════════════════════════════════════════════════════════════
# SOURCE 8: GitHub Search API (free, 60 req/hr unauthenticated)
# ══════════════════════════════════════════════════════════════════════

async def _fetch_github_repos(client: httpx.AsyncClient, domain: str = "all") -> list[dict]:
    """Fetch trending GitHub repos for space + AI."""
    if domain == "all":
        queries = [
            "space artificial intelligence",
            "satellite machine learning",
            "astronomy deep learning",
            "quantum computing python",
            "astrophysics neural network",
        ]
    else:
        queries = DOMAINS.get(domain, {}).get("github_queries", ["space AI"])

    all_repos: dict[str, dict] = {}

    for q in queries:
        try:
            resp = await client.get(
                "https://api.github.com/search/repositories",
                params={"q": q, "sort": "stars", "order": "desc", "per_page": 10},
                headers={"Accept": "application/vnd.github.v3+json"},
                timeout=15.0,
            )
            if resp.status_code == 403:
                print(f"[ai_space_research] GitHub rate limited for query: {q}")
                continue
            resp.raise_for_status()
            data = resp.json()

            for repo in data.get("items", []):
                full_name = repo.get("full_name", "")
                if full_name not in all_repos:
                    text = f"{repo.get('name', '')} {repo.get('description', '')} {' '.join(repo.get('topics', []))}".lower()
                    repo_domain = _classify_domain(text)
                    if domain != "all" and repo_domain != domain:
                        repo_domain = domain
                    all_repos[full_name] = {
                        "name": repo.get("name", ""),
                        "full_name": full_name,
                        "description": (repo.get("description") or "")[:200],
                        "url": repo.get("html_url", ""),
                        "stars": repo.get("stargazers_count", 0),
                        "forks": repo.get("forks_count", 0),
                        "language": repo.get("language", ""),
                        "topics": repo.get("topics", [])[:8],
                        "updated_at": (repo.get("updated_at") or "")[:10],
                        "domain": repo_domain,
                    }
        except Exception as e:
            print(f"[ai_space_research] GitHub search failed for '{q}': {e}")
            continue

        await asyncio.sleep(0.5)

    repos = sorted(all_repos.values(), key=lambda r: r["stars"], reverse=True)
    return repos[:25]


# ══════════════════════════════════════════════════════════════════════
# SOURCE 9: PyPI (free, no auth) — version info for curated tools
# ══════════════════════════════════════════════════════════════════════

async def _fetch_tools_frameworks(client: httpx.AsyncClient, domain: str = "all") -> list[dict]:
    """Return curated tools with latest version info from PyPI."""
    tools = CURATED_TOOLS if domain == "all" else [
        t for t in CURATED_TOOLS if t["domain"] == domain
    ]

    async def _get_version(tool: dict) -> dict:
        try:
            resp = await client.get(f"https://pypi.org/pypi/{tool['name']}/json", timeout=8.0)
            if resp.status_code == 200:
                info = resp.json().get("info", {})
                return {**tool, "latest_version": info.get("version", ""), "summary": info.get("summary", "")}
        except Exception:
            pass
        return {**tool, "latest_version": ""}

    results = await asyncio.gather(*[_get_version(t) for t in tools])
    return list(results)


# ══════════════════════════════════════════════════════════════════════
# Aggregated fetchers per category
# ══════════════════════════════════════════════════════════════════════

async def _fetch_research_papers(client: httpx.AsyncClient, domain: str = "all") -> list[dict]:
    """Fetch AI + space research papers from arXiv + Semantic Scholar + CrossRef + NASA ADS."""
    if domain == "all":
        arxiv_q = "(cat:cs.AI OR cat:cs.LG OR cat:cs.CL) AND (satellite OR orbit OR astronomy OR cosmology OR quantum OR spacecraft)"
        s2_q = "artificial intelligence space astronomy satellite"
        cr_q = "artificial intelligence astronomy space satellite"
        ads_q = "machine learning OR deep learning OR artificial intelligence"
    else:
        d = DOMAINS.get(domain, DOMAINS["astronomy"])
        terms = d["arxiv_terms"]
        arxiv_q = f"(cat:cs.AI OR cat:cs.LG) AND ({' OR '.join(terms)})"
        s2_q = d["s2_terms"][0] if d.get("s2_terms") else f"AI {domain}"
        cr_q = d["crossref_terms"][0] if d.get("crossref_terms") else f"machine learning {domain}"
        ads_q = d["ads_terms"][0] if d.get("ads_terms") else f"machine learning {domain}"

    d_conf = DOMAINS.get(domain, {})
    inspire_q = d_conf.get("inspire_terms", "") if domain != "all" else "find t (machine learning or deep learning or artificial intelligence) and (astrophysics or cosmology or quantum or satellite or telescope)"
    oa_q = f"artificial intelligence {domain if domain != 'all' else 'astronomy satellite cosmology quantum'}"

    results = await asyncio.gather(
        _fetch_arxiv_papers(client, arxiv_q, max_results=15),
        _fetch_semantic_scholar(client, s2_q, limit=10),
        _fetch_crossref(client, cr_q, limit=8),
        _fetch_nasa_ads(client, ads_q, limit=8),
        _fetch_inspire_hep(client, inspire_q, limit=8),
        _fetch_openalex(client, oa_q, limit=8),
        return_exceptions=True,
    )

    all_papers = []
    for r in results:
        if isinstance(r, list):
            all_papers.extend(r)

    # Deduplicate by title similarity
    return _dedupe_papers(all_papers)


async def _fetch_llm_research(client: httpx.AsyncClient, domain: str = "all") -> list[dict]:
    """Fetch LLM-specific research from arXiv + Semantic Scholar."""
    base = '"large language model" OR "LLM" OR "foundation model" OR "GPT" OR "transformer"'
    if domain == "all":
        space_terms = "space OR astronomy OR satellite OR cosmology OR quantum OR aerospace"
    else:
        terms = DOMAINS.get(domain, {}).get("arxiv_terms", [])
        space_terms = " OR ".join(terms)

    arxiv_q = f"(cat:cs.CL OR cat:cs.AI OR cat:cs.LG) AND ({base}) AND ({space_terms})"
    s2_q = f"large language model {space_terms.split(' OR ')[0]}"

    results = await asyncio.gather(
        _fetch_arxiv_papers(client, arxiv_q, max_results=12),
        _fetch_semantic_scholar(client, s2_q, limit=8),
        return_exceptions=True,
    )

    all_papers = []
    for r in results:
        if isinstance(r, list):
            all_papers.extend(r)

    return _dedupe_papers(all_papers)


async def _fetch_ai_agents(client: httpx.AsyncClient, domain: str = "all") -> list[dict]:
    """Fetch AI agent research from arXiv + Semantic Scholar + Papers With Code."""
    base = '"AI agent" OR "autonomous agent" OR "multi-agent" OR "agentic" OR "reinforcement learning"'
    if domain == "all":
        space_terms = "space OR satellite OR mission OR orbit OR spacecraft OR telescope OR astronomy"
    else:
        terms = DOMAINS.get(domain, {}).get("arxiv_terms", [])
        space_terms = " OR ".join(terms)

    arxiv_q = f"(cat:cs.AI OR cat:cs.MA OR cat:cs.RO OR cat:cs.LG) AND ({base}) AND ({space_terms})"
    s2_q = f"autonomous agent spacecraft satellite mission"
    pwc_q = f"AI agent {space_terms.split(' OR ')[0]}"

    results = await asyncio.gather(
        _fetch_arxiv_papers(client, arxiv_q, max_results=12),
        _fetch_semantic_scholar(client, s2_q, limit=8),
        _fetch_papers_with_code(client, pwc_q, limit=6),
        return_exceptions=True,
    )

    all_papers = []
    for r in results:
        if isinstance(r, list):
            all_papers.extend(r)

    return _dedupe_papers(all_papers)


def _dedupe_papers(papers: list[dict]) -> list[dict]:
    """Deduplicate papers by normalized title, keeping the one with more citations."""
    seen: dict[str, dict] = {}
    for p in papers:
        key = p["title"].lower().strip()[:80]
        if key in seen:
            if p.get("citations", 0) > seen[key].get("citations", 0):
                seen[key] = p
        else:
            seen[key] = p
    # Sort by citations descending, then by date
    result = sorted(seen.values(), key=lambda x: (x.get("citations", 0), x.get("published", "")), reverse=True)
    return result


# ══════════════════════════════════════════════════════════════════════
# AI Digest
# ══════════════════════════════════════════════════════════════════════

async def _generate_ai_digest(papers: list[dict], repos: list[dict]) -> str:
    """Generate a brief AI-powered summary of trending research themes."""
    cache_key = "ai_digest"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    api_key = os.environ.get("OPENROUTER_API_KEY", "")
    if not api_key:
        return "AI digest unavailable — configure OPENROUTER_API_KEY."

    paper_titles = [f"{p['title']} ({p.get('venue') or p.get('source', '')})" for p in papers[:12]]
    repo_names = [f"{r['name']} ({r['stars']} stars)" for r in repos[:8]]
    sources = set(p.get("source", "") for p in papers[:12])

    if not paper_titles and not repo_names:
        return "No research papers found to summarize. Try refreshing."

    prompt = f"""Based on these recent AI + Space research papers and GitHub repos, write a 2-3 sentence digest of the key trending themes and breakthroughs.

Papers (from {', '.join(sources)}): {'; '.join(paper_titles)}
Top Repos: {'; '.join(repo_names)}

Focus on what's new and notable at the intersection of AI and space sciences. Mention specific journals/venues when relevant. Be specific and concise."""

    try:
        model = os.environ.get("OPENROUTER_MODEL", "mistralai/mistral-small-2603")
        async with httpx.AsyncClient(timeout=45.0) as client:
            resp = await client.post(
                "https://openrouter.ai/api/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "HTTP-Referer": "https://quarkorbit.in",
                    "X-Title": "QuarkOrbit AI Research",
                },
                json={
                    "model": model,
                    "messages": [{"role": "user", "content": prompt}],
                    "max_tokens": 250,
                    "temperature": 0.5,
                },
            )
            resp.raise_for_status()
            result = resp.json()
            if "error" in result:
                print(f"[ai_space_research] OpenRouter error: {result['error']}")
                return "AI digest temporarily unavailable."
            choices = result.get("choices") or []
            if not choices:
                print(f"[ai_space_research] No choices in response: {str(result)[:200]}")
                return "AI digest temporarily unavailable."
            message = choices[0].get("message") or {}
            digest = (message.get("content") or "").strip()
            _cache[cache_key] = {"data": digest, "expires": now + _DIGEST_CACHE_TTL}
            return digest
    except httpx.TimeoutException:
        print("[ai_space_research] AI digest timed out")
        return "AI digest timed out — the model is taking longer than expected."
    except Exception as e:
        print(f"[ai_space_research] AI digest generation failed: {e}")
        return f"Unable to generate AI digest: {type(e).__name__}"


# ══════════════════════════════════════════════════════════════════════
# Main entry point
# ══════════════════════════════════════════════════════════════════════

async def fetch_ai_space_research(domain: str = "all") -> dict:
    """Fetch all AI space research data. Cached 30 minutes."""
    cache_key = f"ai_space_research:{domain}"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    async with httpx.AsyncClient(
        headers={"User-Agent": "QuarkOrbit/1.0 (AI space research aggregator)"},
    ) as client:
        results = await asyncio.gather(
            _fetch_research_papers(client, domain),
            _fetch_llm_research(client, domain),
            _fetch_ai_agents(client, domain),
            _fetch_github_repos(client, domain),
            _fetch_tools_frameworks(client, domain),
            return_exceptions=True,
        )

    categories = {}
    names = ["research_papers", "llm_research", "ai_agents", "github_repos", "tools_frameworks"]
    for name, result in zip(names, results):
        if isinstance(result, Exception):
            print(f"[ai_space_research] {name} fetch failed: {result}")
            categories[name] = []
        else:
            categories[name] = result

    # Domain summary
    domain_summary: dict[str, int] = {}
    for cat_name in ["research_papers", "llm_research", "ai_agents", "github_repos"]:
        for item in categories.get(cat_name, []):
            d = item.get("domain", "other")
            domain_summary[d] = domain_summary.get(d, 0) + 1

    # Collect active sources
    active_sources = set()
    for cat_name in ["research_papers", "llm_research", "ai_agents"]:
        for item in categories.get(cat_name, []):
            src = item.get("source", "")
            if src:
                active_sources.add(src)

    # Generate AI digest
    all_papers = categories.get("research_papers", []) + categories.get("llm_research", [])
    repos = categories.get("github_repos", [])
    ai_digest = await _generate_ai_digest(all_papers, repos)

    data = {
        "domain": domain,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "ai_digest": ai_digest,
        "categories": categories,
        "domain_summary": domain_summary,
        "sources": sorted(active_sources),
        "cached_at": datetime.now(timezone.utc).isoformat(),
    }

    _cache[cache_key] = {"data": data, "expires": now + _CACHE_TTL}
    return data
