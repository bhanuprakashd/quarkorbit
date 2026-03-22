"""
Military Aircraft Tracker -- live data from OpenSky Network + defense news RSS.
NO caching. Every request hits real APIs.
"""

import asyncio
import re
import defusedxml.ElementTree as ET
from datetime import datetime

import httpx

# -- Military identification patterns (constants, NOT cached data) -----------

MILITARY_HEX_PREFIXES: list[tuple[str, str]] = [
    ("AE", "United States"),
    ("ADF", "United States"),
    ("43C", "United Kingdom"),
    ("3B", "France"),
    ("3F", "Germany"),
    ("33", "Italy"),
]

MILITARY_CALLSIGN_PREFIXES: list[str] = [
    "RCH",     # USAF C-17 Globemaster
    "DUKE",    # USAF
    "EVAC",    # USAF Medevac
    "REACH",   # USAF AMC
    "NATO",    # NATO
    "RRR",     # RAF
    "CTM",     # RAF
    "ASCOT",   # RAF VIP
    "FAF",     # French Air Force
    "GAF",     # German Air Force
    "IAM",     # Italian Air Force
    "INDIA",   # Indian Air Force
]

_CALLSIGN_CATEGORY: dict[str, str] = {
    "RCH": "transport",
    "REACH": "transport",
    "DUKE": "fighter/multirole",
    "EVAC": "medevac",
    "NATO": "reconnaissance",
    "ASCOT": "VIP transport",
    "RRR": "multirole",
    "CTM": "transport",
    "FAF": "multirole",
    "GAF": "multirole",
    "IAM": "multirole",
    "INDIA": "multirole",
}

# -- Defense news sources ----------------------------------------------------

NEWS_SOURCES: dict[str, dict] = {
    "breaking_defense": {
        "name": "Breaking Defense",
        "url": "https://breakingdefense.com/feed/",
        "color": "#dc2626",
        "type": "rss",
    },
    "war_zone": {
        "name": "The War Zone",
        "url": "https://www.thedrive.com/the-war-zone/feed",
        "color": "#ea580c",
        "type": "rss",
    },
    "defense_news": {
        "name": "Defense News",
        "url": "https://www.defensenews.com/arc/outboundfeeds/rss/",
        "color": "#2563eb",
        "type": "rss",
    },
    "defense_one": {
        "name": "Defense One",
        "url": "https://www.defenseone.com/rss/all/",
        "color": "#059669",
        "type": "rss",
    },
}


# -- OpenSky helpers ---------------------------------------------------------

def _is_military(icao24: str, callsign: str) -> bool:
    """Check if an aircraft is likely military based on ICAO hex or callsign."""
    icao_upper = icao24.upper()
    for prefix, _country in MILITARY_HEX_PREFIXES:
        if icao_upper.startswith(prefix):
            return True
    cs = callsign.strip().upper()
    if cs:
        for prefix in MILITARY_CALLSIGN_PREFIXES:
            if cs.startswith(prefix):
                return True
    return False


def _categorize(callsign: str) -> str:
    """Guess aircraft category from callsign prefix."""
    cs = callsign.strip().upper()
    for prefix, category in _CALLSIGN_CATEGORY.items():
        if cs.startswith(prefix):
            return category
    return "unknown"


def _country_from_icao(icao24: str, origin_country: str) -> str:
    """Return country from ICAO hex range, falling back to OpenSky origin."""
    icao_upper = icao24.upper()
    for prefix, country in MILITARY_HEX_PREFIXES:
        if icao_upper.startswith(prefix):
            return country
    return origin_country


async def _fetch_opensky(client: httpx.AsyncClient) -> list[dict]:
    """Fetch live aircraft from OpenSky and filter for likely military."""
    try:
        resp = await client.get(
            "https://opensky-network.org/api/states/all",
            timeout=30.0,
        )
        resp.raise_for_status()
        data = resp.json()
    except Exception as exc:
        print(f"[military_aircraft] OpenSky fetch failed: {exc}")
        return []

    states = data.get("states") or []
    aircraft: list[dict] = []

    for sv in states:
        if len(sv) < 17:
            continue
        icao24 = (sv[0] or "").strip()
        callsign = (sv[1] or "").strip()
        origin_country = sv[2] or ""
        longitude = sv[5]
        latitude = sv[6]
        baro_alt = sv[7]  # metres
        on_ground = sv[8] if sv[8] is not None else False
        velocity = sv[9]  # m/s
        heading = sv[10]  # degrees

        if not _is_military(icao24, callsign):
            continue

        aircraft.append({
            "icao24": icao24,
            "callsign": callsign if callsign else icao24.upper(),
            "origin_country": _country_from_icao(icao24, origin_country),
            "longitude": longitude,
            "latitude": latitude,
            "altitude_m": baro_alt,
            "velocity_ms": velocity,
            "heading": heading,
            "on_ground": bool(on_ground),
            "military_category": _categorize(callsign),
        })

    aircraft.sort(key=lambda a: a.get("callsign", ""))
    return aircraft[:500]


# -- RSS parser (matches space_agencies.py pattern) -------------------------

async def _parse_rss(client: httpx.AsyncClient, url: str, limit: int = 8) -> list[dict]:
    """Parse an RSS XML feed and return top N items."""
    try:
        resp = await client.get(url, timeout=15.0, follow_redirects=True)
        resp.raise_for_status()
        root = ET.fromstring(resp.text)

        items: list[dict] = []
        for item in root.findall(".//item"):
            if len(items) >= limit:
                break
            title = (item.findtext("title") or "").strip()
            link = (item.findtext("link") or "").strip()
            pub_date = (item.findtext("pubDate") or "").strip()
            desc = (item.findtext("description") or "").strip()
            desc = re.sub(r"<[^>]+>", "", desc).strip()
            if len(desc) > 200:
                desc = desc[:200] + "..."

            date_str = ""
            if pub_date:
                for fmt in (
                    "%a, %d %b %Y %H:%M:%S %z",
                    "%a, %d %b %Y %H:%M:%S %Z",
                    "%Y-%m-%dT%H:%M:%S%z",
                    "%Y-%m-%d",
                ):
                    try:
                        dt = datetime.strptime(pub_date.strip(), fmt)
                        date_str = dt.strftime("%Y-%m-%d")
                        break
                    except ValueError:
                        continue
                if not date_str:
                    date_str = pub_date[:10]

            if title:
                items.append({
                    "title": title,
                    "url": link,
                    "date": date_str,
                    "summary": desc,
                })
        return items
    except Exception as exc:
        print(f"[military_aircraft] RSS parse failed for {url}: {exc}")
        return []


async def _fetch_defense_news(
    client: httpx.AsyncClient, source_id: str
) -> list[dict]:
    """Fetch news from a single defense RSS source."""
    source = NEWS_SOURCES.get(source_id)
    if not source:
        return []
    return await _parse_rss(client, source["url"])


# -- Main entry point -------------------------------------------------------

async def fetch_military_aircraft() -> dict:
    """Fetch live military aircraft from OpenSky + defense news. NO CACHING."""
    async with httpx.AsyncClient(
        headers={"User-Agent": "QuarkOrbit/1.0 (military-aircraft-tracker)"},
    ) as client:
        # Launch OpenSky + all news feeds in parallel
        opensky_task = _fetch_opensky(client)
        news_tasks = {
            sid: _fetch_defense_news(client, sid) for sid in NEWS_SOURCES
        }

        all_tasks = [opensky_task, *news_tasks.values()]
        results = await asyncio.gather(*all_tasks, return_exceptions=True)

        # Unpack OpenSky result
        aircraft_result = results[0]
        aircraft = aircraft_result if isinstance(aircraft_result, list) else []

        # Unpack news results
        news: dict[str, list[dict]] = {}
        for idx, sid in enumerate(news_tasks):
            result = results[idx + 1]
            if isinstance(result, list):
                news[sid] = result
            else:
                print(f"[military_aircraft] News fetch failed for {sid}: {result}")
                news[sid] = []

    sources = {
        sid: {"name": src["name"], "color": src["color"]}
        for sid, src in NEWS_SOURCES.items()
    }

    return {
        "aircraft": aircraft,
        "aircraft_count": len(aircraft),
        "news": news,
        "sources": sources,
        "fetched_at": datetime.utcnow().isoformat() + "Z",
    }
