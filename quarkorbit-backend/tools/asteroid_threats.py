"""
Asteroid Threat Dashboard — near-Earth object monitoring.
Data from NASA JPL Sentry, Close Approach, and Fireball APIs (free, no auth).
"""

import asyncio
import math
import time
from datetime import datetime, timezone

import httpx

# ── Cache ─────────────────────────────────────────────────────────────
_cache: dict = {}
_CACHE_TTL = 1800  # 30 minutes

# ── Endpoints ─────────────────────────────────────────────────────────
URL_SENTRY = "https://ssd-api.jpl.nasa.gov/sentry.api"
URL_CAD = "https://ssd-api.jpl.nasa.gov/cad.api?date_min=now&date_max=%2B60&dist_max=0.05&sort=dist"
URL_FIREBALL = "https://ssd-api.jpl.nasa.gov/fireball.api?limit=20&sort=-date"

# Default albedo for diameter estimation
DEFAULT_ALBEDO = 0.14


def _safe_float(val, default=0.0) -> float:
    try:
        if val is None or val == "":
            return default
        return float(val)
    except (ValueError, TypeError):
        return default


def _estimate_diameter_km(h_mag: float, albedo: float = DEFAULT_ALBEDO) -> float:
    """Estimate asteroid diameter in km from absolute magnitude H.
    D_km = 1329 / sqrt(albedo) * 10^(-H/5)
    """
    if h_mag == 0:
        return 0.0
    try:
        return round(1329.0 / math.sqrt(albedo) * (10 ** (-h_mag / 5.0)), 4)
    except (ValueError, ZeroDivisionError):
        return 0.0


def _au_to_km(au: float) -> float:
    """Convert astronomical units to kilometers."""
    return round(au * 149_597_870.7, 1)


def _parse_sentry(data: dict) -> list:
    """Parse Sentry API response into risk objects."""
    if not data or "data" not in data:
        return []

    objects = []
    for obj in data["data"]:
        h_mag = _safe_float(obj.get("h"))
        objects.append({
            "designation": obj.get("des", ""),
            "ip": _safe_float(obj.get("ip")),
            "ip_str": obj.get("ip", ""),
            "ps": _safe_float(obj.get("ps")),
            "ts": int(_safe_float(obj.get("ts", 0))),
            "v_inf": _safe_float(obj.get("v_inf")),
            "h": h_mag,
            "diameter_est_km": _estimate_diameter_km(h_mag),
            "last_obs": obj.get("last_obs", ""),
            "n_imp": int(_safe_float(obj.get("n_imp", 0))),
            "range": obj.get("range", ""),
        })

    # Sort by Palermo scale descending (higher = more concerning)
    objects.sort(key=lambda x: x["ps"], reverse=True)
    return objects


def _parse_cad(data: dict) -> list:
    """Parse Close Approach Data API response."""
    if not data or "data" not in data:
        return []

    fields = data.get("fields", [])
    # Map field names to indices
    fi = {name: i for i, name in enumerate(fields)}

    approaches = []
    for row in data["data"]:
        h_mag = _safe_float(row[fi["h"]] if "h" in fi else 0)
        dist_au = _safe_float(row[fi["dist"]] if "dist" in fi else 0)
        approaches.append({
            "des": row[fi["des"]] if "des" in fi else "",
            "cd": row[fi["cd"]] if "cd" in fi else "",
            "dist_au": round(dist_au, 6),
            "dist_km": _au_to_km(dist_au),
            "dist_ld": round(dist_au * 389.17, 2),  # lunar distances
            "v_rel": _safe_float(row[fi["v_rel"]] if "v_rel" in fi else 0),
            "h": h_mag,
            "diameter_est_km": _estimate_diameter_km(h_mag),
            "fullname": row[fi["fullname"]] if "fullname" in fi else "",
        })

    return approaches


def _parse_fireballs(data: dict) -> list:
    """Parse Fireball API response."""
    if not data or "data" not in data:
        return []

    fields = data.get("fields", [])
    fi = {name: i for i, name in enumerate(fields)}

    fireballs = []
    for row in data["data"]:
        lat_val = _safe_float(row[fi["lat"]] if "lat" in fi else 0)
        lat_dir = row[fi["lat-dir"]] if "lat-dir" in fi else "N"
        lon_val = _safe_float(row[fi["lon"]] if "lon" in fi else 0)
        lon_dir = row[fi["lon-dir"]] if "lon-dir" in fi else "E"

        lat = lat_val if lat_dir == "N" else -lat_val
        lon = lon_val if lon_dir == "E" else -lon_val

        fireballs.append({
            "date": row[fi["date"]] if "date" in fi else "",
            "lat": round(lat, 2),
            "lon": round(lon, 2),
            "alt_km": _safe_float(row[fi["alt"]] if "alt" in fi else 0),
            "energy_kt": _safe_float(row[fi["energy"]] if "energy" in fi else 0),
            "vel_kms": _safe_float(row[fi["vel"]] if "vel" in fi else 0),
            "impact_e": _safe_float(row[fi["impact-e"]] if "impact-e" in fi else 0),
        })

    return fireballs


async def _fetch_json(client: httpx.AsyncClient, url: str) -> dict | None:
    """Fetch JSON from URL, return None on failure."""
    try:
        resp = await client.get(url, timeout=20.0)
        resp.raise_for_status()
        return resp.json()
    except Exception:
        return None


async def get_asteroid_threats() -> dict:
    """Fetch all asteroid/NEO data and return unified threat dashboard."""
    cache_key = "asteroid_threats"
    now = time.time()
    if cache_key in _cache and (now - _cache[cache_key]["ts"]) < _CACHE_TTL:
        return _cache[cache_key]["data"]

    async with httpx.AsyncClient() as client:
        results = await asyncio.gather(
            _fetch_json(client, URL_SENTRY),
            _fetch_json(client, URL_CAD),
            _fetch_json(client, URL_FIREBALL),
            return_exceptions=True,
        )

    sentry_raw = results[0] if not isinstance(results[0], Exception) else None
    cad_raw = results[1] if not isinstance(results[1], Exception) else None
    fireball_raw = results[2] if not isinstance(results[2], Exception) else None

    sentry_objects = _parse_sentry(sentry_raw)
    close_approaches = _parse_cad(cad_raw)
    fireballs = _parse_fireballs(fireball_raw)

    # Stats
    highest_torino = max((o["ts"] for o in sentry_objects), default=0)
    closest = close_approaches[0] if close_approaches else None
    largest_fireball = max((f["energy_kt"] for f in fireballs), default=0)

    stats = {
        "total_sentry_tracked": int(_safe_float((sentry_raw or {}).get("count", 0))),
        "close_approaches_next_60d": len(close_approaches),
        "highest_torino_scale": highest_torino,
        "closest_approach": {
            "name": closest["des"] if closest else "",
            "date": closest["cd"] if closest else "",
            "dist_km": closest["dist_km"] if closest else 0,
            "dist_ld": closest["dist_ld"] if closest else 0,
        } if closest else None,
        "largest_fireball_energy_kt": largest_fireball,
        "recent_fireballs_count": len(fireballs),
    }

    data = {
        "sentry_objects": sentry_objects[:50],  # top 50 by Palermo scale
        "close_approaches": close_approaches,
        "fireballs": fireballs,
        "stats": stats,
        "last_updated": datetime.now(timezone.utc).isoformat(),
    }

    _cache[cache_key] = {"ts": now, "data": data}
    return data
