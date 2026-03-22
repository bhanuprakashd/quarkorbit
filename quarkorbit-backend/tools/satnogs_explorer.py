"""
SatNOGS Ground Station Explorer — Fetches the worldwide network of
amateur radio ground stations and recent satellite observations.

Source: SatNOGS Network API (free, no auth).
"""

import asyncio
import time
from datetime import datetime, timezone

import httpx

# ── Cache ─────────────────────────────────────────────────────────────
_cache: dict = {}
_CACHE_TTL = 1800  # 30 minutes

SATNOGS_STATIONS_URL = "https://network.satnogs.org/api/stations/"
SATNOGS_OBSERVATIONS_URL = "https://network.satnogs.org/api/observations/"

# ── Status mapping ────────────────────────────────────────────────────
STATUS_MAP = {
    0: {"label": "Offline", "color": "#6b7280"},
    1: {"label": "Testing", "color": "#f59e0b"},
    2: {"label": "Online", "color": "#22c55e"},
}


async def get_satnogs_stations() -> dict:
    """Get SatNOGS ground stations and recent observations. Cached 30 minutes."""
    cache_key = "satnogs"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    stations = []
    observations = []

    async with httpx.AsyncClient(
        headers={"User-Agent": "QuarkOrbit/1.0 (SatNOGS explorer)"},
        timeout=20.0,
    ) as client:
        # Fetch stations and observations in parallel
        station_resp, obs_resp = await asyncio.gather(
            client.get(SATNOGS_STATIONS_URL, params={"format": "json", "limit": 500}),
            client.get(SATNOGS_OBSERVATIONS_URL, params={"format": "json", "limit": 20}),
            return_exceptions=True,
        )

        # Parse stations
        if not isinstance(station_resp, Exception) and station_resp.status_code == 200:
            try:
                raw_stations = station_resp.json()
                for s in raw_stations:
                    status_code = s.get("status", 0)
                    status_info = STATUS_MAP.get(status_code, STATUS_MAP[0])
                    stations.append({
                        "id": s.get("id"),
                        "name": s.get("name", ""),
                        "lat": s.get("lat", 0),
                        "lng": s.get("lng", 0),
                        "altitude": s.get("altitude", 0),
                        "status": status_info["label"],
                        "status_color": status_info["color"],
                        "observations": s.get("observations", 0),
                        "description": (s.get("description") or "")[:200],
                        "created": s.get("created"),
                        "qth_locator": s.get("qthlocator", ""),
                        "min_horizon": s.get("min_horizon", 0),
                    })
            except Exception:
                pass

        # Parse observations
        if not isinstance(obs_resp, Exception) and obs_resp.status_code == 200:
            try:
                raw_obs = obs_resp.json()
                for o in raw_obs:
                    observations.append({
                        "id": o.get("id"),
                        "satellite_name": o.get("norad_cat_id", ""),
                        "station": o.get("ground_station"),
                        "start": o.get("start"),
                        "end": o.get("end"),
                        "frequency": o.get("transmitter_downlink_low"),
                        "mode": o.get("transmitter_mode", ""),
                        "status": o.get("vetted_status", "unknown"),
                        "waterfall": o.get("waterfall"),
                    })
            except Exception:
                pass

    # Compute stats
    online = sum(1 for s in stations if s["status"] == "Online")
    testing = sum(1 for s in stations if s["status"] == "Testing")
    offline = sum(1 for s in stations if s["status"] == "Offline")
    total_obs = sum(s.get("observations", 0) for s in stations)

    # Top stations by observation count
    top_stations = sorted(stations, key=lambda s: s.get("observations", 0), reverse=True)[:10]

    data = {
        "stations": stations,
        "recent_observations": observations,
        "stats": {
            "total_stations": len(stations),
            "online": online,
            "testing": testing,
            "offline": offline,
            "total_observations": total_obs,
        },
        "top_stations": top_stations,
        "cached_at": datetime.now(timezone.utc).isoformat(),
    }

    _cache[cache_key] = {"data": data, "expires": now + _CACHE_TTL}
    return data
