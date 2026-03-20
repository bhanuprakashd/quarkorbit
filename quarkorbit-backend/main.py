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
from tools.space_navigator import (
    chat as navigator_chat,
    compute_routes as nav_compute_routes,
    porkchop_grid as nav_porkchop_grid,
    get_universe_bodies as nav_get_universe_bodies,
)
from tools.space_agencies import fetch_all_agencies
from tools.galaxy_classifier import get_featured_galaxies, search_galaxy, classify_galaxy
from tools.cosmic_events import fetch_all_events
from tools.starwhisper import get_observation_plan
from tools.satnet_optimizer import get_all_constellations_summary, fetch_constellation_data
from tools.universe_twin import get_universe_data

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

# --- NASA endpoint caches ---
_apod_cache: dict = {"data": None, "expires": 0.0}
_mars_rover_cache: dict = {"data": None, "expires": 0.0}
_epic_cache: dict = {"data": None, "expires": 0.0}
_eonet_cache: dict = {"data": None, "expires": 0.0}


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


class NavigatorPlanRequest(BaseModel):
    src: str
    dest: str
    departure_date: str | None = None


class NavigatorChatRequest(BaseModel):
    messages: list[dict]
    session_id: str
    route_context: dict | None = None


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


class NASAChatRequest(BaseModel):
    message: str
    history: list[dict] = []


@app.post("/api/nasa-dashboard/chat")
async def nasa_dashboard_chat(request: NASAChatRequest):
    """AI chat for NASA dashboard — uses live debris data as context."""
    api_key = os.environ.get("OPENROUTER_API_KEY", "")
    if not api_key:
        return {"response": "AI service not configured.", "type": "general"}

    # Fetch live debris for context
    debris_context = ""
    try:
        debris_data = fetch_debris()
        debris = debris_data.get("debris", [])
        summary = debris_data.get("summary", {})
        top5 = "\n".join(
            f"• {d['name']}: diameter {round(d['diameter_m'])}m, "
            f"velocity {d['velocity_km_s']:.1f} km/s, "
            f"miss distance {round(d['miss_distance_km']):,} km, "
            f"risk score {d['risk_score']}, close approach {d['close_approach_date']}"
            for d in debris[:5]
        )
        debris_context = (
            f"\n\nLive Near-Earth Object data (NASA NeoWs, next 7 days):\n"
            f"Total: {summary.get('total_objects', 0)}, "
            f"High risk: {summary.get('high_risk', 0)}, "
            f"Medium: {summary.get('medium_risk', 0)}, "
            f"Low: {summary.get('low_risk', 0)}\n"
            f"Next close approach: {summary.get('next_close_approach', 'N/A')}\n"
            f"Top objects:\n{top5}"
        )
    except Exception as exc:
        logger.warning("Debris context fetch failed: %s", exc)

    system_prompt = (
        "You are a NASA AI Assistant in the QuarkOrbit space analytics dashboard. "
        "You have access to real-time space data and help users understand near-Earth objects, "
        "satellites, space weather, exoplanets, and Mars.\n\n"
        "Be concise, accurate, and engaging. Format key numbers in bold."
        + debris_context
        + "\n\nFor topics without live data, use your training knowledge."
    )

    messages = [{"role": "system", "content": system_prompt}]
    for m in request.history[-6:]:
        if m.get("role") in ("user", "assistant") and m.get("content"):
            messages.append({"role": m["role"], "content": m["content"]})
    messages.append({"role": "user", "content": request.message})

    lower = request.message.lower()
    if any(w in lower for w in ["asteroid", "neo", "impact", "hazard"]):
        msg_type = "asteroid"
    elif any(w in lower for w in ["satellite", "iss", "space station", "orbit"]):
        msg_type = "satellite"
    elif any(w in lower for w in ["solar", "flare", "cme", "radiation", "storm"]):
        msg_type = "space-weather"
    elif any(w in lower for w in ["exoplanet", "habitable", "kepler", "trappist"]):
        msg_type = "exoplanet"
    elif any(w in lower for w in ["mars", "martian", "insight", "rover"]):
        msg_type = "mars-weather"
    else:
        msg_type = "general"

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
            },
            timeout=20,
        )
        resp.raise_for_status()
        response = resp.json()["choices"][0]["message"]["content"]
        return {"response": response, "type": msg_type}
    except Exception as exc:
        logger.error("NASA dashboard chat error: %s", exc)
        return {"response": "Sorry, I couldn't answer that. Please try again.", "type": msg_type}


@app.get("/api/nasa/apod")
async def nasa_apod():
    """Astronomy Picture of the Day. Cached for 6 hours."""
    now = time.time()
    if _apod_cache["data"] and now < _apod_cache["expires"]:
        return _apod_cache["data"]
    nasa_key = os.environ.get("NASA_API_KEY", "DEMO_KEY")
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.get(
                f"https://api.nasa.gov/planetary/apod?api_key={nasa_key}"
            )
            r.raise_for_status()
            d = r.json()
            result = {
                "title": d.get("title"),
                "explanation": d.get("explanation"),
                "url": d.get("url"),
                "hdurl": d.get("hdurl"),
                "media_type": d.get("media_type"),
                "date": d.get("date"),
                "copyright": d.get("copyright"),
            }
            _apod_cache["data"] = result
            _apod_cache["expires"] = now + 6 * 3600
            return result
    except Exception as exc:
        logger.error("APOD fetch failed: %s", exc)
        if _apod_cache["data"]:
            return _apod_cache["data"]
        raise HTTPException(status_code=503, detail="NASA APOD unavailable")


@app.get("/api/nasa/mars-rover")
async def nasa_mars_rover():
    """Latest Curiosity rover photos. Cached for 6 hours."""
    now = time.time()
    if _mars_rover_cache["data"] and now < _mars_rover_cache["expires"]:
        return _mars_rover_cache["data"]
    nasa_key = os.environ.get("NASA_API_KEY", "DEMO_KEY")
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.get(
                f"https://api.nasa.gov/mars-photos/api/v1/rovers/curiosity/latest_photos?api_key={nasa_key}"
            )
            r.raise_for_status()
            photos_raw = r.json().get("latest_photos", [])[:20]
            photos = [
                {
                    "id": p.get("id"),
                    "img_src": p.get("img_src"),
                    "earth_date": p.get("earth_date"),
                    "camera_name": p.get("camera", {}).get("name"),
                    "camera_full_name": p.get("camera", {}).get("full_name"),
                }
                for p in photos_raw
            ]
            result = {"photos": photos, "total": len(photos), "rover": "Curiosity"}
            _mars_rover_cache["data"] = result
            _mars_rover_cache["expires"] = now + 6 * 3600
            return result
    except Exception as exc:
        logger.error("Mars rover fetch failed: %s", exc)
        if _mars_rover_cache["data"]:
            return _mars_rover_cache["data"]
        raise HTTPException(status_code=503, detail="NASA Mars Rover API unavailable")


@app.get("/api/nasa/epic")
async def nasa_epic():
    """EPIC Earth Polychromatic Imaging Camera — latest natural color images. Cached for 6 hours."""
    now = time.time()
    if _epic_cache["data"] and now < _epic_cache["expires"]:
        return _epic_cache["data"]
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.get("https://epic.gsfc.nasa.gov/api/natural")
            r.raise_for_status()
            items = r.json()[:10]
            images = []
            for item in items:
                image_name = item.get("image", "")
                date_str = item.get("date", "")
                # Parse date to construct archive URL: "2024-03-18 00:12:34" -> 2024/03/18
                dt_part = date_str.split(" ")[0] if date_str else ""
                parts = dt_part.split("-")
                if len(parts) == 3:
                    year, month, day = parts
                    image_url = (
                        f"https://epic.gsfc.nasa.gov/archive/natural/"
                        f"{year}/{month}/{day}/png/{image_name}.png"
                    )
                else:
                    image_url = ""
                coords = item.get("centroid_coordinates", {})
                images.append({
                    "image_name": image_name,
                    "date": date_str,
                    "caption": item.get("caption", ""),
                    "image_url": image_url,
                    "lat": coords.get("lat"),
                    "lon": coords.get("lon"),
                })
            result = {"images": images}
            _epic_cache["data"] = result
            _epic_cache["expires"] = now + 6 * 3600
            return result
    except Exception as exc:
        logger.error("EPIC fetch failed: %s", exc)
        if _epic_cache["data"]:
            return _epic_cache["data"]
        raise HTTPException(status_code=503, detail="NASA EPIC API unavailable")


@app.get("/api/nasa/eonet")
async def nasa_eonet():
    """Earth Observatory Natural Event Tracker — open events. Cached for 1 hour."""
    now = time.time()
    if _eonet_cache["data"] and now < _eonet_cache["expires"]:
        return _eonet_cache["data"]
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.get(
                "https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=30"
            )
            r.raise_for_status()
            raw_events = r.json().get("events", [])
            events = []
            for ev in raw_events:
                categories = ev.get("categories", [])
                category = categories[0].get("title", "") if categories else ""
                geometries = ev.get("geometry", ev.get("geometries", []))
                coords = None
                ev_date = None
                if geometries:
                    last_geo = geometries[-1]
                    coords = last_geo.get("coordinates")
                    ev_date = last_geo.get("date")
                events.append({
                    "id": ev.get("id"),
                    "title": ev.get("title"),
                    "category": category,
                    "coordinates": coords or [],
                    "date": ev_date,
                })
            result = {"events": events, "total": len(events)}
            _eonet_cache["data"] = result
            _eonet_cache["expires"] = now + 3600
            return result
    except Exception as exc:
        logger.error("EONET fetch failed: %s", exc)
        if _eonet_cache["data"]:
            return _eonet_cache["data"]
        raise HTTPException(status_code=503, detail="NASA EONET API unavailable")


@app.get("/api/nasa/image-library")
async def nasa_image_library(
    q: str = Query("space", description="Search query"),
):
    """Search NASA Image and Video Library."""
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.get(
                "https://images-api.nasa.gov/search",
                params={"q": q, "media_type": "image", "page_size": 20},
            )
            r.raise_for_status()
            collection = r.json().get("collection", {})
            raw_items = collection.get("items", [])
            total = collection.get("metadata", {}).get("total_hits", len(raw_items))
            items = []
            for item in raw_items:
                data = (item.get("data") or [{}])[0]
                links = item.get("links") or [{}]
                thumbnail = links[0].get("href", "") if links else ""
                items.append({
                    "nasa_id": data.get("nasa_id"),
                    "title": data.get("title"),
                    "description": data.get("description"),
                    "date_created": data.get("date_created"),
                    "thumbnail": thumbnail,
                })
            return {"items": items, "total": total}
    except Exception as exc:
        logger.error("NASA Image Library fetch failed: %s", exc)
        raise HTTPException(status_code=503, detail="NASA Image Library unavailable")


# ── World Space Intelligence ─────────────────────────────────────────

@app.get("/api/space-agencies")
async def get_space_agencies():
    """World Space Intelligence Dashboard — all major agencies. Cached 1 hour."""
    result = await fetch_all_agencies()
    return result


# ── Galaxy Classifier ────────────────────────────────────────────────

@app.get("/api/galaxy-classifier/featured")
async def galaxy_featured():
    return await get_featured_galaxies()

@app.get("/api/galaxy-classifier/search")
async def galaxy_search(q: str = Query("M31", description="Galaxy name")):
    return await search_galaxy(q)

class GalaxyClassifyRequest(BaseModel):
    name: str
    image_url: str
    ra: float
    dec: float

@app.post("/api/galaxy-classifier/classify")
async def galaxy_classify(req: GalaxyClassifyRequest):
    return await classify_galaxy(req.name, req.image_url, req.ra, req.dec)


# ── Cosmic Event Detector ────────────────────────────────────────────

@app.get("/api/cosmic-events")
async def cosmic_events():
    return await fetch_all_events()


# ── StarWhisper-Lite ─────────────────────────────────────────────────

@app.get("/api/starwhisper/plan")
async def starwhisper_plan(
    lat: float = Query(40.7, description="Observer latitude"),
    lon: float = Query(-74.0, description="Observer longitude"),
):
    return await get_observation_plan(lat, lon)


# ── SatNet Optimizer ─────────────────────────────────────────────────

@app.get("/api/satnet/constellations")
async def satnet_constellations():
    return await get_all_constellations_summary()

@app.get("/api/satnet/coverage")
async def satnet_coverage(
    constellation: str = Query("gps", description="Constellation ID"),
):
    return await fetch_constellation_data(constellation)


# ── Universe Digital Twin ────────────────────────────────────────────

@app.get("/api/universe-twin")
async def universe_twin():
    return get_universe_data()


_sat_info_cache: dict[int, str] = {}  # norad_id -> description

@app.post("/api/satellites/ai-info")
async def satellite_ai_info(request: SatelliteAIInfoRequest):
    # Cache satellite descriptions — same satellite never needs re-describing
    if request.norad_id in _sat_info_cache:
        return {"description": _sat_info_cache[request.norad_id]}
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
        _sat_info_cache[request.norad_id] = description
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

    messages = [{"role": "system", "content": system_prompt}] + request.messages[-6:]  # limit history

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


# ── AI Space Navigator ──────────────────────────────────────────────

@app.post("/api/navigator/plan")
async def navigator_plan(req: NavigatorPlanRequest):
    """AI plans 2-3 route options with explanation and narration."""
    # Always compute routes first (no AI needed for this)
    from tools.space_navigator import compute_routes as _compute_routes
    routes_data = _compute_routes(req.src, req.dest)
    if "error" in routes_data:
        raise HTTPException(status_code=400, detail=routes_data["error"])

    # Prepare full routes (with waypoints) for frontend
    full_routes = routes_data.pop("_full_routes", routes_data.get("routes", []))
    full_routes_data = {**routes_data, "routes": full_routes}

    best_idx = routes_data.get("recommended", 0)
    best = full_routes[best_idx] if full_routes else {}

    # Try AI with 15s timeout, fall back to pure computation
    try:
        result = await asyncio.wait_for(
            navigator_chat(
                messages=[{
                    "role": "user",
                    "content": f"Plan routes from {req.src} to {req.dest}"
                    + (f" departing {req.departure_date}" if req.departure_date else "")
                    + ". Use compute_routes tool first, then explain the options and generate a narration script for the best route."
                }],
                session_id=f"plan-{req.src}-{req.dest}-{int(time.time())}",
            ),
            timeout=15,
        )
        # Always inject full routes (with waypoints) for the frontend
        result["tool_calls"] = [{
            "tool": "compute_routes",
            "input": {"src": req.src, "dest": req.dest},
            "result": full_routes_data,
        }]
        return result
    except Exception as e:
        logging.error(f"Navigator plan error: {type(e).__name__}: {e}", exc_info=True)
        # Fallback: return routes without AI explanation
        return {
            "response": f"**Route: {req.src.capitalize()} → {req.dest.capitalize()}**\n\n"
                f"- Type: {best.get('route_type', 'direct')}\n"
                f"- Total ΔV: {best.get('total_dv_km_s', '?')} km/s\n"
                f"- Travel time: {best.get('travel_time_days', '?')} days\n"
                f"- Propulsion: {best.get('propulsion', 'chemical')}\n\n"
                f"*AI narrator unavailable — showing computed trajectory.*",
            "tool_calls": [{
                "tool": "compute_routes",
                "input": {"src": req.src, "dest": req.dest},
                "result": full_routes_data,
            }],
        }


@app.post("/api/navigator/chat")
async def navigator_chat_endpoint(req: NavigatorChatRequest):
    """Mid-flight Q&A with route context."""
    try:
        result = await navigator_chat(
            messages=req.messages,
            session_id=req.session_id,
            route_context=req.route_context,
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=503, detail=str(e))


@app.get("/api/navigator/bodies")
async def navigator_bodies(date: str = Query(default="2026-06-15")):
    """All renderable bodies with positions for the 3D scene."""
    try:
        return nav_get_universe_bodies(date)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


_porkchop_cache: dict = {}
_porkchop_lock = asyncio.Lock()
_PORKCHOP_TTL = 86400


@app.get("/api/navigator/porkchop")
async def navigator_porkchop(
    src: str = Query(...),
    dest: str = Query(...),
    year: int = Query(default=2026),
):
    """30x30 Lambert DV grid for porkchop plot."""
    cache_key = f"{src}-{dest}-{year}"
    cached = _porkchop_cache.get(cache_key)
    if cached and (time.time() - cached["ts"]) < _PORKCHOP_TTL:
        return cached["data"]
    async with _porkchop_lock:
        cached = _porkchop_cache.get(cache_key)
        if cached and (time.time() - cached["ts"]) < _PORKCHOP_TTL:
            return cached["data"]
        try:
            result = nav_porkchop_grid(src, dest, year)
            _porkchop_cache[cache_key] = {"data": result, "ts": time.time()}
            return result
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))
