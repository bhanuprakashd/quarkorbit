"""
Earth Crisis Monitor — real-time natural disaster events from NASA EONET v3.
No API key required.
"""

import asyncio
import math
import time
from collections import Counter
from datetime import datetime, timezone

import httpx

# ── Cache ─────────────────────────────────────────────────────────────
_cache: dict = {}
_CACHE_TTL = 600  # 10 minutes

# ── Endpoints ─────────────────────────────────────────────────────────
EONET_BASE = "https://eonet.gsfc.nasa.gov/api/v3"
URL_EVENTS = f"{EONET_BASE}/events?status=open&limit=100"
URL_CATEGORIES = f"{EONET_BASE}/categories"


def _safe_str(val, default="") -> str:
    return str(val) if val is not None else default


def _safe_float(val, default=0.0) -> float:
    try:
        return float(val) if val is not None else default
    except (ValueError, TypeError):
        return default


# ── Severity heuristic ────────────────────────────────────────────────
_HIGH_SEVERITY_CATS = {"wildfires", "volcanoes", "earthquakes"}
_MODERATE_CATS = {"severeStorms", "floods", "landslides"}


def _compute_severity(category_id: str, geometry_count: int, days_active: int) -> str:
    """Determine severity from category, spatial extent, and duration."""
    score = 0
    if category_id in _HIGH_SEVERITY_CATS:
        score += 3
    elif category_id in _MODERATE_CATS:
        score += 2
    else:
        score += 1

    if geometry_count >= 20:
        score += 3
    elif geometry_count >= 5:
        score += 2
    elif geometry_count >= 2:
        score += 1

    if days_active >= 30:
        score += 3
    elif days_active >= 7:
        score += 2
    elif days_active >= 1:
        score += 1

    if score >= 8:
        return "critical"
    if score >= 5:
        return "high"
    if score >= 3:
        return "moderate"
    return "low"


def _region_from_coords(lat: float, lon: float) -> str:
    """Rough world-region label from lat/lon."""
    if lat > 60:
        return "Arctic"
    if lat < -60:
        return "Antarctic"
    if lat > 15:
        if lon < -30:
            return "North America"
        if lon < 60:
            return "Europe/Africa"
        return "Asia"
    if lat > -15:
        if lon < -30:
            return "Central America"
        if lon < 60:
            return "Africa"
        return "Southeast Asia"
    if lon < -30:
        return "South America"
    if lon < 60:
        return "Southern Africa"
    return "Oceania"


def _parse_event(raw: dict) -> dict:
    """Parse a single EONET v3 event."""
    categories = raw.get("categories") or []
    cat_id = categories[0].get("id", "") if categories else ""
    cat_title = categories[0].get("title", "") if categories else ""

    geometries = raw.get("geometry") or []
    parsed_geom = []
    for g in geometries:
        coords = g.get("coordinates", [])
        g_type = g.get("type", "Point")
        date_str = _safe_str(g.get("date"))
        if g_type == "Point" and len(coords) >= 2:
            parsed_geom.append({
                "date": date_str,
                "lon": _safe_float(coords[0]),
                "lat": _safe_float(coords[1]),
                "type": "Point",
            })
        elif g_type == "Polygon" and coords:
            # Use centroid of first ring
            ring = coords[0] if isinstance(coords[0], list) and isinstance(coords[0][0], list) else coords
            if ring:
                avg_lon = sum(c[0] for c in ring if len(c) >= 2) / max(len(ring), 1)
                avg_lat = sum(c[1] for c in ring if len(c) >= 2) / max(len(ring), 1)
                parsed_geom.append({
                    "date": date_str,
                    "lon": round(avg_lon, 4),
                    "lat": round(avg_lat, 4),
                    "type": "Polygon",
                })

    # Days active
    days_active = 0
    if parsed_geom:
        dates = []
        for g in parsed_geom:
            try:
                dt = datetime.fromisoformat(g["date"].replace("Z", "+00:00"))
                dates.append(dt)
            except (ValueError, TypeError):
                pass
        if dates:
            earliest = min(dates)
            latest = max(dates)
            days_active = max(1, (latest - earliest).days)
            # Also check against now
            now = datetime.now(timezone.utc)
            days_since_start = (now - earliest).days
            days_active = max(days_active, days_since_start)

    sources = []
    for s in (raw.get("sources") or []):
        sources.append({
            "id": _safe_str(s.get("id")),
            "url": _safe_str(s.get("url")),
        })

    severity = _compute_severity(cat_id, len(parsed_geom), days_active)

    return {
        "id": _safe_str(raw.get("id")),
        "title": _safe_str(raw.get("title")),
        "category_id": cat_id,
        "category_title": cat_title,
        "status": "open",
        "geometry": parsed_geom,
        "sources": sources,
        "severity": severity,
        "days_active": days_active,
        "description": _safe_str(raw.get("description")),
    }


async def _fetch_json(client: httpx.AsyncClient, url: str) -> dict | list | None:
    """Fetch JSON from URL, return None on failure."""
    try:
        resp = await client.get(url, timeout=25.0)
        resp.raise_for_status()
        return resp.json()
    except Exception:
        return None


async def get_earth_events(category: str | None = None, days: int = 60) -> dict:
    """Fetch active EONET events, compute stats, return dashboard data."""
    cache_key = f"earth_events:{category}:{days}"
    now = time.time()
    if cache_key in _cache and (now - _cache[cache_key]["ts"]) < _CACHE_TTL:
        return _cache[cache_key]["data"]

    # Build event URL
    event_url = URL_EVENTS
    if category:
        event_url = f"{EONET_BASE}/events?status=open&limit=100&category={category}&days={days}"
    elif days != 60:
        event_url = f"{EONET_BASE}/events?status=open&limit=100&days={days}"

    async with httpx.AsyncClient() as client:
        events_raw, categories_raw = await asyncio.gather(
            _fetch_json(client, event_url),
            _fetch_json(client, URL_CATEGORIES),
            return_exceptions=True,
        )

    # Parse events
    event_list_raw = []
    if isinstance(events_raw, dict):
        event_list_raw = events_raw.get("events", [])
    elif isinstance(events_raw, list):
        event_list_raw = events_raw

    events = [_parse_event(e) for e in event_list_raw]

    # Parse categories
    cat_list_raw = []
    if isinstance(categories_raw, dict):
        cat_list_raw = categories_raw.get("categories", [])
    elif isinstance(categories_raw, list):
        cat_list_raw = categories_raw

    # Count events per category
    cat_counter = Counter(e["category_id"] for e in events if e["category_id"])
    categories_out = []
    for c in cat_list_raw:
        cid = _safe_str(c.get("id"))
        categories_out.append({
            "id": cid,
            "title": _safe_str(c.get("title")),
            "count": cat_counter.get(cid, 0),
        })

    # Stats
    by_category = dict(cat_counter)
    longest_event = max(events, key=lambda e: e["days_active"]) if events else None

    # Most active region
    region_counter: Counter = Counter()
    for e in events:
        if e["geometry"]:
            g = e["geometry"][0]
            region = _region_from_coords(g["lat"], g["lon"])
            region_counter[region] += 1
    most_active_region = region_counter.most_common(1)[0][0] if region_counter else "Unknown"

    stats = {
        "total_active": len(events),
        "by_category": by_category,
        "most_active_region": most_active_region,
        "longest_event_days": longest_event["days_active"] if longest_event else 0,
    }

    data = {
        "events": events,
        "categories": categories_out,
        "stats": stats,
        "last_updated": datetime.now(timezone.utc).isoformat(),
    }

    _cache[cache_key] = {"ts": now, "data": data}
    return data
