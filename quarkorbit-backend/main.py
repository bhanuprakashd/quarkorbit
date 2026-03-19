"""
QuarkOrbit Research Search Engine — FastAPI
Multi-source: arXiv + INSPIRE-HEP, enriched with Semantic Scholar citations.
Zero API keys required.
"""

import asyncio
import logging
import os
import time
import httpx
import requests
from datetime import date, timedelta, datetime
from typing import Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from sources.arxiv_source import search_arxiv
from sources.inspirehep import search_inspirehep
from sources.semantic_scholar import enrich_with_citations
from sources.openalex import (
    search_openalex,
    parse_openalex_work,
    OPENALEX_CONCEPTS,
    OPENALEX_HEADERS,
    OPENALEX_SELECT,
    OPENALEX_TRENDING_SELECT,
)
from tools.mission_planner import chat as mission_chat
from tools import satellite_tracker
from tools.debris_predictor import fetch_debris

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
        "http://localhost:3000",
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

DOMAIN_CONFIG = {
    "aerospace": {
        "arxiv_categories": ["cs.AI", "cs.LG", "physics.space-ph", "astro-ph.IM"]
    },
    "astronomy": {
        "arxiv_categories": [
            "astro-ph.GA",
            "astro-ph.IM",
            "astro-ph.SR",
            "astro-ph.CO",
            "astro-ph.EP",
        ]
    },
    "cosmology": {
        "arxiv_categories": ["astro-ph.CO", "astro-ph.GA", "hep-th", "gr-qc"]
    },
    "quantum": {
        "arxiv_categories": ["quant-ph", "cs.LG", "cs.AI", "cond-mat.supr-con"]
    },
    "communications": {"arxiv_categories": ["eess.SP", "eess.COM", "cs.IT", "math.IT"]},
    "spacetech": {
        "arxiv_categories": ["physics.space-ph", "astro-ph.IM", "cs.AI", "cs.RO"]
    },
    "ai": {"arxiv_categories": ["cs.AI", "cs.LG", "stat.ML"]},
    "ml": {"arxiv_categories": ["cs.LG", "stat.ML", "cs.AI"]},
}


_AI_TERMS = [
    "machine learning",
    "neural network",
    "deep learning",
    "artificial intelligence",
    "transformer",
    "reinforcement learning",
    "large language model",
    "foundation model",
    "diffusion model",
    "convolutional neural network",
    "lstm",
    "random forest",
    "gradient boosting",
    "attention mechanism",
    "autoencoder",
    "generative model",
    "language model",
]

_AI_ARXIV_CATS = {"cs.ai", "cs.lg", "stat.ml", "cs.cv", "cs.cl", "cs.ne"}


def _ai_relevance_score(paper: dict) -> float:
    """Return AI relevance score [0, 1]. Uses max across tiers (not sum)."""

    def _has_ai(text: str) -> bool:
        t = text.lower()
        return any(term in t for term in _AI_TERMS)

    if _has_ai(paper.get("title") or ""):
        return 1.0
    # Check categories: handle both arXiv codes (cs.LG) and OpenAlex names (Machine Learning)
    cats = paper.get("categories") or []
    cats_lower = {c.lower() for c in cats}
    if cats_lower & _AI_ARXIV_CATS or _has_ai(" ".join(cats)):
        return 0.7
    if _has_ai(paper.get("summary") or ""):
        return 0.4
    return 0.0


def _recency_score(published: str) -> float:
    try:
        d = date.fromisoformat(published)
        age_days = (date.today() - d).days
        return max(0.0, 1.0 - age_days / 3650)
    except (ValueError, TypeError):
        return 0.0


def _rank_papers(papers: list) -> list:
    for p in papers:
        citation_score = min((p.get("citations") or 0) / 1000, 1.0)
        recency = _recency_score(p.get("published", ""))
        ai_score = _ai_relevance_score(p)
        p["_score"] = citation_score * 0.4 + recency * 0.3 + ai_score * 0.3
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
        raise HTTPException(
            status_code=400, detail="max_results must be between 1 and 50"
        )

    current_year = date.today().year
    if year_from is not None and (year_from < 1900 or year_from > current_year + 1):
        raise HTTPException(
            status_code=400,
            detail=f"year_from must be between 1900 and {current_year + 1}",
        )
    if year_to is not None and (year_to < 1900 or year_to > current_year + 1):
        raise HTTPException(
            status_code=400,
            detail=f"year_to must be between 1900 and {current_year + 1}",
        )
    if year_from is not None and year_to is not None and year_from > year_to:
        raise HTTPException(status_code=400, detail="year_from must be <= year_to")

    if domain not in DOMAIN_CONFIG:
        domain = "quantum"  # safe fallback

    start_time = time.time()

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

    # If both sources failed/empty, return 503
    if not papers:
        raise HTTPException(status_code=503, detail="All search sources unavailable")

    # --- Deduplication ---
    papers = _deduplicate(papers)

    # --- Citation enrichment ---
    try:
        papers = await enrich_with_citations(papers)
    except Exception as e:
        logger.warning("Citation enrichment failed: %s", e)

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


@app.get("/api/related")
async def related_papers(
    openalex_id: str = Query(
        ..., description="OpenAlex work ID (full URL or bare W-ID)"
    ),
):
    """Return papers related to a given OpenAlex work."""
    # Normalize: strip URL prefix
    bare_id = openalex_id.replace("https://openalex.org/", "").strip()
    if not bare_id:
        raise HTTPException(status_code=400, detail="openalex_id is required")

    # Step 1: Fetch related_works list
    try:
        async with httpx.AsyncClient(timeout=10.0, headers=OPENALEX_HEADERS) as client:
            r = await client.get(
                f"https://api.openalex.org/works/{bare_id}",
                params={"select": "related_works"},
            )
            r.raise_for_status()
            related_ids = r.json().get("related_works", [])[:10]
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"OpenAlex unavailable: {exc}")

    if not related_ids:
        raise HTTPException(status_code=404, detail="No related works found")

    # Step 2: Batch-fetch full metadata
    bare_ids = [u.split("/")[-1] for u in related_ids]
    filter_str = "openalex:" + "|".join(bare_ids)

    try:
        async with httpx.AsyncClient(timeout=10.0, headers=OPENALEX_HEADERS) as client:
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
        raise HTTPException(status_code=503, detail=f"OpenAlex unavailable: {exc}")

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
        date.today().replace(month=1, day=1) - timedelta(days=365)
    ).strftime("%Y-%m-%d")

    filters = [f"from_publication_date:{window_start}"]
    if concept_ids:
        filters.append("concepts.id:" + "|".join(concept_ids))

    try:
        async with httpx.AsyncClient(timeout=10.0, headers=OPENALEX_HEADERS) as client:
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
        raise HTTPException(status_code=503, detail=f"OpenAlex unavailable: {exc}")

    current_year = date.today().year

    def _velocity(counts_by_year: list) -> float:
        this_year = next(
            (c["cited_by_count"] for c in counts_by_year if c["year"] == current_year),
            0,
        )
        last_year = next(
            (
                c["cited_by_count"]
                for c in counts_by_year
                if c["year"] == current_year - 1
            ),
            0,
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


class MissionChatRequest(BaseModel):
    messages: list[dict]
    session_id: str


class SatelliteAIInfoRequest(BaseModel):
    name: str
    norad_id: int


class PassEventData(BaseModel):
    riseUtc: int
    setUtc: int
    maxElDeg: float
    durationMin: float


class SatelliteContext(BaseModel):
    name: str
    norad_id: int
    altitude_km: Optional[float] = None
    lat: Optional[float] = None
    lon: Optional[float] = None
    next_passes: list[PassEventData] = []


class SatelliteChatRequest(BaseModel):
    satellite: SatelliteContext
    messages: list[dict]


@app.post("/api/mission-planner/chat")
async def mission_planner_chat(request: MissionChatRequest):
    if not request.messages:
        raise HTTPException(
            status_code=400, detail="messages list is required and must be non-empty"
        )
    try:
        result = await mission_chat(request.messages, request.session_id)
        return result
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc))
    except Exception as exc:
        logger.error("Mission planner error: %s", exc)
        raise HTTPException(
            status_code=503, detail="AI service temporarily unavailable"
        )


@app.get("/api/satellites/tle")
async def get_satellite_tles():
    """Return TLE data for all tracked satellites. Cached for 1 hour."""
    result = await satellite_tracker.fetch_tles()
    if "error" in result and not result.get("satellites"):
        raise HTTPException(status_code=503, detail=result["error"])
    return result


@app.get("/api/debris")
async def get_debris():
    """Return Near Earth Object close-approach data. Cached for 1 hour."""
    return fetch_debris()


async def _fetch_iss(client: httpx.AsyncClient) -> dict:
    r = await client.get("http://api.open-notify.org/iss-now.json")
    r.raise_for_status()
    pos = r.json()["iss_position"]
    return {"lat": float(pos["latitude"]), "lon": float(pos["longitude"]), "alt": 420}


async def _fetch_space_weather(client: httpx.AsyncClient, nasa_key: str) -> dict:
    yesterday = (date.today() - timedelta(days=1)).isoformat()
    flare_r, cme_r = await asyncio.gather(
        client.get(f"https://api.nasa.gov/DONKI/FLR?startDate={yesterday}&api_key={nasa_key}"),
        client.get(f"https://api.nasa.gov/DONKI/CME?startDate={yesterday}&api_key={nasa_key}"),
        return_exceptions=True,
    )
    flares = len(flare_r.json()) if not isinstance(flare_r, Exception) and flare_r.is_success else 0
    cmes = len(cme_r.json()) if not isinstance(cme_r, Exception) and cme_r.is_success else 0
    return {
        "status": "Elevated" if flares > 5 else "Normal",
        "flares": flares,
        "cmEs": cmes,
        "radiation": "Moderate" if flares > 3 else "Low",
    }


async def _fetch_exoplanets(client: httpx.AsyncClient) -> dict:
    r = await client.get(
        "https://exoplanetarchive.ipac.caltech.edu/TAP/sync",
        params={"query": "select count(*) from pscomppars", "format": "json"},
    )
    r.raise_for_status()
    count = r.json()[0].get("count(*)", 5700)
    return {
        "count": count,
        "habitable": 17,
        "nearest": [
            {"name": "Proxima Centauri b", "distance": 0.001},
            {"name": "TRAPPIST-1e", "distance": 0.012},
            {"name": "Kepler-442b", "distance": 0.034},
            {"name": "Kepler-452b", "distance": 0.044},
        ],
    }


async def _fetch_mars(client: httpx.AsyncClient, nasa_key: str) -> dict:
    r = await client.get(
        "https://api.nasa.gov/insight_weather/",
        params={"api_key": nasa_key, "feedtype": "json", "ver": "1.0"},
    )
    r.raise_for_status()
    data = r.json()
    sols = data.get("sol_keys", [])
    if not sols:
        raise ValueError("No InSight sol data")
    sol = data[sols[-1]]
    return {
        "temp": sol.get("AT", {}).get("av", -28.5),
        "pressure": sol.get("PRE", {}).get("av", 745),
        "wind": sol.get("HWS", {}).get("av", 5.2),
        "season": sol.get("Season", "Northern Winter"),
    }


@app.get("/api/nasa-dashboard")
async def get_nasa_dashboard():
    """Aggregate live NASA data: NEOs, ISS, space weather, exoplanets, Mars weather."""
    nasa_key = os.environ.get("NASA_API_KEY", "DEMO_KEY")

    # Debris is sync + cached — call before the async gather
    debris_data = fetch_debris()

    async with httpx.AsyncClient(timeout=12.0) as client:
        iss_r, weather_r, exo_r, mars_r, tle_r = await asyncio.gather(
            _fetch_iss(client),
            _fetch_space_weather(client, nasa_key),
            _fetch_exoplanets(client),
            _fetch_mars(client, nasa_key),
            satellite_tracker.fetch_tles(),
            return_exceptions=True,
        )

    # Asteroids
    objects = debris_data.get("debris", [])
    summary = debris_data.get("summary", {})
    asteroid_objects = [
        {
            "name": d["name"],
            "diameter": round(d["diameter_m"]),
            "distance": d["miss_distance_km"],
            "velocity": round(d["velocity_km_s"], 1),
            "risk": d["risk_score"],
            "date": d["close_approach_date"],
        }
        for d in objects
    ]

    iss = iss_r if not isinstance(iss_r, Exception) else {"lat": 34.52, "lon": -47.89, "alt": 420}
    if isinstance(iss_r, Exception):
        logger.warning("ISS fetch failed: %s", iss_r)

    weather = weather_r if not isinstance(weather_r, Exception) else {"status": "Normal", "flares": 0, "cmEs": 0, "radiation": "Low"}
    if isinstance(weather_r, Exception):
        logger.warning("Space weather fetch failed: %s", weather_r)

    exo = exo_r if not isinstance(exo_r, Exception) else {
        "count": 5700, "habitable": 17,
        "nearest": [
            {"name": "Proxima Centauri b", "distance": 0.001},
            {"name": "TRAPPIST-1e", "distance": 0.012},
            {"name": "Kepler-442b", "distance": 0.034},
            {"name": "Kepler-452b", "distance": 0.044},
        ],
    }
    if isinstance(exo_r, Exception):
        logger.warning("Exoplanet fetch failed: %s", exo_r)

    mars = mars_r if not isinstance(mars_r, Exception) else {"temp": -28.5, "pressure": 745, "wind": 5.2, "season": "Northern Winter"}
    if isinstance(mars_r, Exception):
        logger.warning("Mars weather fetch failed: %s", mars_r)

    sat_count = tle_r.get("count", 5840) if not isinstance(tle_r, Exception) else 5840

    return {
        "asteroids": {
            "total": summary.get("total_objects", len(asteroid_objects)),
            "hazardous": summary.get("high_risk", sum(1 for o in asteroid_objects if o["risk"] > 50)),
            "objects": asteroid_objects,
        },
        "satellites": {
            "iss": iss,
            "tianlong": {"lat": 41.23, "lon": 12.45, "alt": 390},
            "total": sat_count,
        },
        "spaceWeather": weather,
        "exoplanets": exo,
        "marsWeather": mars,
    }


@app.post("/api/satellites/ai-info")
async def satellite_ai_info(request: SatelliteAIInfoRequest):
    api_key = os.environ.get("OPENROUTER_API_KEY", "")
    if not api_key:
        return {"description": ""}
    try:
        resp = requests.post(
            "https://openrouter.ai/api/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
                "HTTP-Referer": "https://quarkorbit.in",
            },
            json={
                "model": os.environ.get("OPENROUTER_MODEL", "google/gemini-2.5-flash-lite-preview-09-2025"),
                "messages": [
                    {
                        "role": "user",
                        "content": (
                            f'In 2-3 sentences, describe what the satellite "{request.name}" '
                            f"(NORAD ID {request.norad_id}) does, who operates it, and one "
                            f"interesting fact. Be specific and concise. Do not start with "
                            f'"The satellite".'
                        ),
                    }
                ],
                "max_tokens": 150,
                "temperature": 0.3,
            },
            timeout=15,
        )
        resp.raise_for_status()
        data = resp.json()
        description = data["choices"][0]["message"]["content"]
        return {"description": description}
    except Exception as exc:
        logger.error("satellite ai-info error: %s", exc)
        return {"description": ""}


@app.post("/api/satellites/chat")
async def satellite_chat(request: SatelliteChatRequest):
    api_key = os.environ.get("OPENROUTER_API_KEY", "")
    if not api_key:
        return {"reply": "AI service not configured."}

    # Build satellite context for system prompt
    passes_text = ""
    if request.satellite.next_passes:
        lines = []
        for p in request.satellite.next_passes:
            rise = datetime.utcfromtimestamp(p.riseUtc / 1000).strftime("%H:%M UTC")
            lines.append(f"  - Rise {rise}, max elevation {p.maxElDeg:.0f}°, duration {p.durationMin:.0f} min")
        passes_text = "\nNext passes (from observer location):\n" + "\n".join(lines)

    position_text = ""
    if request.satellite.lat is not None and request.satellite.lon is not None:
        position_text = f"\nCurrent position: lat {request.satellite.lat:.1f}°, lon {request.satellite.lon:.1f}°"

    altitude_text = ""
    if request.satellite.altitude_km is not None:
        altitude_text = f"\nCurrent altitude: {request.satellite.altitude_km:.1f} km"

    system_prompt = (
        f"You are a satellite expert assistant. Answer questions about the following satellite.\n\n"
        f"Satellite: {request.satellite.name} (NORAD {request.satellite.norad_id})"
        f"{altitude_text}{position_text}{passes_text}\n\n"
        f"Answer concisely. Use the provided data when relevant to the question."
    )

    messages = [{"role": "system", "content": system_prompt}] + request.messages

    try:
        resp = requests.post(
            "https://openrouter.ai/api/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
                "HTTP-Referer": "https://quarkorbit.in",
            },
            json={
                "model": os.environ.get("OPENROUTER_MODEL", "google/gemini-2.5-flash-lite-preview-09-2025"),
                "messages": messages,
                "max_tokens": 400,
                "temperature": 0.5,
            },
            timeout=20,
        )
        resp.raise_for_status()
        data = resp.json()
        reply = data["choices"][0]["message"]["content"]
        return {"reply": reply}
    except Exception as exc:
        logger.error("satellite chat error: %s", exc)
        return {"reply": "Sorry, I couldn't answer that. Please try again."}
