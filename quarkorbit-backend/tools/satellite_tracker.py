"""
Satellite TLE fetcher with in-memory cache.
Uses Space-Track.org (requires SPACETRACK_USER + SPACETRACK_PASS env vars).
Falls back to Celestrak pub files for local development without credentials.
"""

import asyncio
import logging
import os
import time
from datetime import datetime, timezone
from typing import Optional

import httpx

logger = logging.getLogger(__name__)

_CACHE_TTL = 3600  # seconds
_cache: Optional[dict] = None
_cached_at: float = 0.0
_cache_lock = asyncio.Lock()

# Space-Track.org API
_ST_LOGIN_URL = "https://www.space-track.org/ajaxauth/login"
# Active LEO satellites: epoch within 30 days, mean motion > 11.25 rev/day (orbital period < ~128 min)
_ST_TLE_URL = (
    "https://www.space-track.org/basicspacedata/query/class/gp"
    "/EPOCH/%3Enow-30/MEAN_MOTION/%3E11.25/ECCENTRICITY/%3C0.25"
    "/orderby/NORAD_CAT_ID/format/3le"
)

# Public TLE sources that work from cloud providers
_PUBLIC_SOURCES = [
    ("https://www.amsat.org/tle/current/nasabare.txt", "active"),
    ("https://celestrak.org/pub/TLE/stations.txt", "stations"),
    ("https://celestrak.org/pub/TLE/active.txt", "active"),
    ("https://celestrak.org/pub/TLE/starlink.txt", "starlink"),
]
_CELESTRAK_CATEGORIES = ["stations", "starlink", "active"]
_CATEGORY_PRIORITY = {cat: i for i, cat in enumerate(["stations", "starlink", "active"])}


def _classify_by_name(name: str) -> str:
    """Classify a satellite into a display category based on its name."""
    n = name.upper()
    if any(k in n for k in ("ISS", "TIANGONG", "CSS ", "SPACE STATION", "MIR", "ZARYA", "ZVEZDA", "UNITY")):
        return "stations"
    if "STARLINK" in n:
        return "starlink"
    if any(k in n for k in ("GPS", "NAVSTAR", "GLONASS", "GALILEO", "BEIDOU", "COMPASS-", "IRNSS", "QZSS")):
        return "gps-ops"
    if any(k in n for k in ("NOAA", "GOES", "METEOR", "DMSP", "METOP", "METEOSAT", "HIMAWARI", "FENGYUN", "FY-")):
        return "weather"
    return "active"


def parse_tle_text(text: str, category: str = "active") -> list[dict]:
    """Parse 3-line TLE format into list of satellite dicts."""
    lines = [ln.strip() for ln in text.strip().splitlines() if ln.strip()]
    satellites = []
    i = 0
    while i + 2 < len(lines):
        name_line = lines[i]
        line1 = lines[i + 1]
        line2 = lines[i + 2]
        if not line1.startswith("1 ") or not line2.startswith("2 "):
            i += 1
            continue
        try:
            norad_id = int(line1[2:7].strip())
        except ValueError:
            i += 3
            continue
        # Strip "0 " prefix used in Space-Track 3le format
        clean_name = name_line[2:].strip() if name_line.startswith("0 ") else name_line
        # If caller passes a fixed category (e.g. Celestrak files), use it;
        # if it's "active" (Space-Track bulk), classify by name for visual differentiation.
        sat_category = _classify_by_name(clean_name) if category == "active" else category
        satellites.append({
            "id": norad_id,
            "name": clean_name,
            "category": sat_category,
            "line1": line1,
            "line2": line2,
        })
        i += 3
    return satellites


def deduplicate_satellites(satellites: list[dict]) -> list[dict]:
    best: dict[int, dict] = {}
    for sat in satellites:
        nid = sat["id"]
        if nid not in best:
            best[nid] = sat
        else:
            existing_priority = _CATEGORY_PRIORITY.get(best[nid]["category"], 999)
            new_priority = _CATEGORY_PRIORITY.get(sat["category"], 999)
            if new_priority < existing_priority:
                best[nid] = sat
    return list(best.values())


async def _fetch_from_spacetrack(client: httpx.AsyncClient) -> list[dict]:
    user = os.environ["SPACETRACK_USER"]
    password = os.environ["SPACETRACK_PASS"]

    login_resp = await client.post(
        _ST_LOGIN_URL,
        data={"identity": user, "password": password},
    )
    if login_resp.status_code != 200:
        raise RuntimeError(f"Space-Track login failed: {login_resp.status_code}")

    tle_resp = await client.get(_ST_TLE_URL)
    if tle_resp.status_code != 200:
        raise RuntimeError(f"Space-Track TLE query failed: {tle_resp.status_code}")

    satellites = parse_tle_text(tle_resp.text, "active")
    logger.info("Fetched %d satellites from Space-Track.org", len(satellites))
    return satellites


async def _fetch_from_public_sources(client: httpx.AsyncClient) -> list[dict]:
    headers = {
        "User-Agent": "Mozilla/5.0 (compatible; QuarkOrbit/1.0; +https://quarkorbit.in)",
        "Accept": "text/plain",
    }
    tasks = [client.get(url, headers=headers) for url, _ in _PUBLIC_SOURCES]
    responses = await asyncio.gather(*tasks, return_exceptions=True)

    all_satellites: list[dict] = []
    for (url, category), resp in zip(_PUBLIC_SOURCES, responses):
        if isinstance(resp, Exception):
            logger.warning("TLE fetch failed for %s: %s", url, resp)
            continue
        if resp.status_code != 200:
            logger.warning("TLE source %s returned %s", url, resp.status_code)
            continue
        sats = parse_tle_text(resp.text, category)
        all_satellites.extend(sats)
        logger.info("%s: %d satellites", url, len(sats))

    return deduplicate_satellites(all_satellites)


async def fetch_tles() -> dict:
    """Fetch TLEs — Space-Track.org if credentials set, otherwise Celestrak."""
    global _cache, _cached_at

    now = time.time()
    if _cache and (now - _cached_at) < _CACHE_TTL:
        return _cache

    async with _cache_lock:
        now = time.time()
        if _cache and (now - _cached_at) < _CACHE_TTL:
            return _cache

        use_spacetrack = bool(os.environ.get("SPACETRACK_USER") and os.environ.get("SPACETRACK_PASS"))

        try:
            async with httpx.AsyncClient(timeout=30.0, follow_redirects=True) as client:
                if use_spacetrack:
                    satellites = await _fetch_from_spacetrack(client)
                else:
                    satellites = await _fetch_from_public_sources(client)
        except Exception as exc:
            logger.error("TLE fetch failed: %s", exc)
            if _cache:
                logger.warning("Serving stale cache after fetch failure")
                return _cache
            return {"error": str(exc), "satellites": [], "count": 0}

        if not satellites:
            if _cache:
                return _cache
            return {"error": "No satellite data returned", "satellites": [], "count": 0}

        result = {
            "satellites": satellites,
            "cached_at": datetime.now(timezone.utc).isoformat(),
            "count": len(satellites),
        }
        _cache = result
        _cached_at = time.time()
        return result
