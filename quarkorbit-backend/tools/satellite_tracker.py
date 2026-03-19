"""
Satellite TLE fetcher with in-memory cache.
Fetches TLEs from Celestrak for key categories, merges, deduplicates by NORAD ID.
"""

import asyncio
import logging
import time
from datetime import datetime, timezone
from typing import Optional

import httpx

logger = logging.getLogger(__name__)

# Categories to fetch — order determines priority (first wins on dedup)
CATEGORIES = ["stations", "starlink", "weather", "gps-ops", "active"]

# Priority for deduplication: lower index = higher priority
_CATEGORY_PRIORITY = {cat: i for i, cat in enumerate(CATEGORIES)}

CELESTRAK_BASE = "https://celestrak.org/SATCAT/elements.php"

_cache: Optional[dict] = None
_cached_at: float = 0.0
_CACHE_TTL = 3600  # seconds
_cache_lock = asyncio.Lock()


def parse_tle_text(text: str, category: str) -> list[dict]:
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
        satellites.append({
            "id": norad_id,
            "name": name_line,
            "category": category,
            "line1": line1,
            "line2": line2,
        })
        i += 3
    return satellites


def deduplicate_satellites(satellites: list[dict]) -> list[dict]:
    """
    Deduplicate by NORAD ID. Among duplicates, keep the one with the
    most specific category (lowest index in CATEGORIES list).
    """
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


async def fetch_tles() -> dict:
    """Fetch TLEs from Celestrak for all categories, merge and deduplicate."""
    global _cache, _cached_at

    now = time.time()
    if _cache and (now - _cached_at) < _CACHE_TTL:
        return _cache

    async with _cache_lock:
        # Re-check after acquiring lock (another coroutine may have populated it)
        now = time.time()
        if _cache and (now - _cached_at) < _CACHE_TTL:
            return _cache

        all_satellites: list[dict] = []
        fetch_errors: list[str] = []

        async with httpx.AsyncClient(timeout=30.0) as client:
            tasks = [
                client.get(CELESTRAK_BASE, params={"GROUP": cat, "FORMAT": "TLE"})
                for cat in CATEGORIES
            ]
            responses = await asyncio.gather(*tasks, return_exceptions=True)

        for cat, resp in zip(CATEGORIES, responses):
            if isinstance(resp, Exception):
                logger.warning("Celestrak fetch failed for %s: %s", cat, resp)
                fetch_errors.append(cat)
                continue
            if resp.status_code != 200:
                logger.warning("Celestrak %s returned %s", cat, resp.status_code)
                fetch_errors.append(cat)
                continue
            sats = parse_tle_text(resp.text, cat)
            all_satellites.extend(sats)
            logger.info("Fetched %d satellites for category %s", len(sats), cat)

        if fetch_errors:
            logger.warning("Failed to fetch Celestrak categories: %s", fetch_errors)

        if not all_satellites and _cache:
            logger.warning("All Celestrak fetches failed; serving stale cache")
            return _cache

        if not all_satellites:
            return {"error": "Celestrak unavailable and no cached data", "satellites": [], "count": 0}

        deduped = deduplicate_satellites(all_satellites)
        result = {
            "satellites": deduped,
            "cached_at": datetime.now(timezone.utc).isoformat(),
            "count": len(deduped),
        }
        _cache = result
        _cached_at = time.time()
        return result
