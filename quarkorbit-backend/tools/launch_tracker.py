"""
Launch Tracker — upcoming and recent launches from SpaceDevs Launch Library 2.
Free API, no authentication required.
"""

import asyncio
import time
from collections import Counter
from datetime import datetime, timezone

import httpx

# ── Cache ─────────────────────────────────────────────────────────────
_cache: dict = {}
_CACHE_TTL = 300  # 5 minutes

# ── Endpoints ─────────────────────────────────────────────────────────
BASE = "https://ll.thespacedevs.com/2.2.0"
URL_UPCOMING = f"{BASE}/launch/upcoming/?limit=20&mode=detailed"
URL_RECENT = f"{BASE}/launch/previous/?limit=10&mode=detailed"


def _safe_str(val, default="") -> str:
    return str(val) if val is not None else default


def _parse_launch(raw: dict) -> dict:
    """Parse a single launch object from the LL2 API."""
    net = raw.get("net", "")
    countdown = None
    if net:
        try:
            launch_dt = datetime.fromisoformat(net.replace("Z", "+00:00"))
            delta = (launch_dt - datetime.now(timezone.utc)).total_seconds()
            countdown = round(delta) if delta > 0 else 0
        except (ValueError, TypeError):
            pass

    # Rocket info
    rocket_raw = raw.get("rocket", {}) or {}
    config = rocket_raw.get("configuration", {}) or {}
    rocket = {
        "name": _safe_str(config.get("name")),
        "family": _safe_str(config.get("family")),
        "variant": _safe_str(config.get("variant")),
        "full_name": _safe_str(config.get("full_name")),
        "image_url": _safe_str(config.get("image_url")),
    }

    # Mission info
    mission_raw = raw.get("mission") or {}
    mission = {
        "name": _safe_str(mission_raw.get("name")),
        "description": _safe_str(mission_raw.get("description")),
        "type": _safe_str(mission_raw.get("type")),
        "orbit": _safe_str((mission_raw.get("orbit") or {}).get("name")),
    }

    # Pad info
    pad_raw = raw.get("pad") or {}
    location_raw = pad_raw.get("location") or {}
    pad = {
        "name": _safe_str(pad_raw.get("name")),
        "location": _safe_str(location_raw.get("name")),
        "country": _safe_str(location_raw.get("country_code")),
        "latitude": _safe_str(pad_raw.get("latitude")),
        "longitude": _safe_str(pad_raw.get("longitude")),
    }

    # Agency info
    agency_raw = (raw.get("launch_service_provider") or {})
    agency = {
        "name": _safe_str(agency_raw.get("name")),
        "country": _safe_str(agency_raw.get("country_code")),
        "type": _safe_str(agency_raw.get("type")),
        "logo_url": _safe_str(agency_raw.get("logo_url")),
    }

    # Status
    status_raw = raw.get("status") or {}
    status_name = _safe_str(status_raw.get("name"))
    status_abbrev = _safe_str(status_raw.get("abbrev"))

    # Webcast
    vid_urls = raw.get("vidURLs") or []
    video_url = vid_urls[0].get("url", "") if vid_urls else ""
    webcast_live = raw.get("webcast_live", False)

    return {
        "id": _safe_str(raw.get("id")),
        "name": _safe_str(raw.get("name")),
        "status": status_name,
        "status_abbrev": status_abbrev,
        "net": net,
        "window_start": _safe_str(raw.get("window_start")),
        "window_end": _safe_str(raw.get("window_end")),
        "rocket": rocket,
        "mission": mission,
        "pad": pad,
        "agency": agency,
        "countdown_seconds": countdown,
        "webcast_live": webcast_live,
        "video_url": video_url,
        "image": _safe_str(raw.get("image")),
    }


async def _fetch_json(client: httpx.AsyncClient, url: str) -> dict | None:
    """Fetch JSON from URL, return None on failure."""
    try:
        resp = await client.get(url, timeout=20.0)
        resp.raise_for_status()
        return resp.json()
    except Exception:
        return None


async def get_launches() -> dict:
    """Fetch upcoming and recent launches, return unified dashboard."""
    cache_key = "launches"
    now = time.time()
    if cache_key in _cache and (now - _cache[cache_key]["ts"]) < _CACHE_TTL:
        return _cache[cache_key]["data"]

    async with httpx.AsyncClient() as client:
        upcoming_raw, recent_raw = await asyncio.gather(
            _fetch_json(client, URL_UPCOMING),
            _fetch_json(client, URL_RECENT),
            return_exceptions=True,
        )

    upcoming_results = (upcoming_raw or {}).get("results", []) if not isinstance(upcoming_raw, Exception) else []
    recent_results = (recent_raw or {}).get("results", []) if not isinstance(recent_raw, Exception) else []

    upcoming = [_parse_launch(l) for l in upcoming_results]
    recent = [_parse_launch(l) for l in recent_results]

    # Next launch is the first upcoming
    next_launch = upcoming[0] if upcoming else None

    # Stats
    agency_counter = Counter(l["agency"]["name"] for l in upcoming if l["agency"]["name"])
    country_counter = Counter(l["pad"]["country"] for l in upcoming if l["pad"]["country"])

    stats = {
        "total_upcoming": len(upcoming),
        "total_recent": len(recent),
        "by_agency": dict(agency_counter.most_common(10)),
        "by_pad_country": dict(country_counter.most_common(10)),
    }

    data = {
        "upcoming": upcoming,
        "recent": recent,
        "next_launch": next_launch,
        "stats": stats,
        "last_updated": datetime.now(timezone.utc).isoformat(),
    }

    _cache[cache_key] = {"ts": now, "data": data}
    return data
