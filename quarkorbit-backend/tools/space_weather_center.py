"""
Space Weather Command Center — unified real-time space weather dashboard.
All data from NOAA SWPC (free, no auth required).
"""

import asyncio
import time
from datetime import datetime, timezone

import httpx

# ── Cache ─────────────────────────────────────────────────────────────
_cache: dict = {}
_CACHE_TTL = 600  # 10 minutes

# ── SWPC endpoints ────────────────────────────────────────────────────
URLS = {
    "solar_wind": "https://services.swpc.noaa.gov/products/solar-wind/plasma-7-day.json",
    "mag_field": "https://services.swpc.noaa.gov/products/solar-wind/mag-7-day.json",
    "kp_index": "https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json",
    "xray_flux": "https://services.swpc.noaa.gov/json/goes/primary/xrays-6-hour.json",
    "solar_regions": "https://services.swpc.noaa.gov/json/solar_regions.json",
    "kp_forecast": "https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json",
    "alerts": "https://services.swpc.noaa.gov/products/alerts.json",
}


def _safe_float(val, default=0.0):
    """Safely convert a value to float."""
    try:
        if val is None or val == "":
            return default
        return float(val)
    except (ValueError, TypeError):
        return default


def _safe_int(val, default=0):
    try:
        if val is None or val == "":
            return default
        return int(float(val))
    except (ValueError, TypeError):
        return default


def _classify_xray(flux: float) -> str:
    """Classify X-ray flux into flare class."""
    if flux >= 1e-4:
        return "X" + f"{flux / 1e-4:.1f}"
    elif flux >= 1e-5:
        return "M" + f"{flux / 1e-5:.1f}"
    elif flux >= 1e-6:
        return "C" + f"{flux / 1e-6:.1f}"
    elif flux >= 1e-7:
        return "B" + f"{flux / 1e-7:.1f}"
    else:
        return "A"


def _storm_level(kp: float) -> str:
    """Determine geomagnetic storm level from Kp index."""
    if kp >= 9:
        return "G5 — Extreme Storm"
    elif kp >= 8:
        return "G4 — Severe Storm"
    elif kp >= 7:
        return "G3 — Strong Storm"
    elif kp >= 6:
        return "G2 — Moderate Storm"
    elif kp >= 5:
        return "G1 — Minor Storm"
    elif kp >= 4:
        return "Active"
    else:
        return "Quiet"


def _overall_status(kp: float, xray_flux: float, wind_speed: float) -> str:
    """Compute overall space weather status."""
    if kp >= 7 or xray_flux >= 1e-4:
        return "Severe Storm"
    elif kp >= 5 or xray_flux >= 1e-5 or wind_speed >= 700:
        return "Storm"
    elif kp >= 4 or xray_flux >= 1e-6 or wind_speed >= 500:
        return "Active"
    else:
        return "Quiet"


def _parse_solar_wind(data: list) -> dict:
    """Parse plasma-7-day.json → latest values + 24h chart data."""
    if not data or len(data) < 2:
        return {"speed": 0, "density": 0, "temperature": 0, "chart_24h": []}

    # First row is headers: ["time_tag","density","speed","temperature"]
    rows = data[1:]  # skip header
    latest = rows[-1] if rows else []

    speed = _safe_float(latest[2] if len(latest) > 2 else 0)
    density = _safe_float(latest[1] if len(latest) > 1 else 0)
    temperature = _safe_float(latest[3] if len(latest) > 3 else 0)

    # Last ~24 hours of data (data is 1-minute cadence, ~1440 points)
    recent = rows[-1440:] if len(rows) > 1440 else rows
    # Downsample to ~100 points for chart
    step = max(1, len(recent) // 100)
    chart_24h = []
    for i in range(0, len(recent), step):
        r = recent[i]
        if len(r) >= 4:
            chart_24h.append({
                "time": r[0],
                "speed": _safe_float(r[2]),
                "density": _safe_float(r[1]),
            })

    return {
        "speed": round(speed, 1),
        "density": round(density, 2),
        "temperature": round(temperature, 0),
        "chart_24h": chart_24h,
    }


def _parse_mag_field(data: list) -> dict:
    """Parse mag-7-day.json → latest Bz component."""
    if not data or len(data) < 2:
        return {"bz": 0, "bt": 0}

    # Headers: ["time_tag","bx_gsm","by_gsm","bz_gsm","lon_gsm","lat_gsm","bt"]
    latest = data[-1]
    bz = _safe_float(latest[3] if len(latest) > 3 else 0)
    bt = _safe_float(latest[6] if len(latest) > 6 else 0)
    return {"bz": round(bz, 2), "bt": round(bt, 2)}


def _parse_kp_index(data: list) -> dict:
    """Parse noaa-planetary-k-index.json → latest Kp value."""
    if not data or len(data) < 2:
        return {"kp": 0, "time": "", "history": []}

    # Headers: ["time_tag","Kp","a_running","station_count"]
    rows = data[1:]
    latest = rows[-1] if rows else []
    kp = _safe_float(latest[1] if len(latest) > 1 else 0)

    # Last 8 entries (24 hours, 3-hour cadence)
    history = []
    for r in rows[-8:]:
        if len(r) >= 2:
            history.append({"time": r[0], "kp": _safe_float(r[1])})

    return {
        "kp": round(kp, 2),
        "time": latest[0] if latest else "",
        "history": history,
    }


def _parse_xray_flux(data: list) -> dict:
    """Parse xrays-6-hour.json → latest flux + chart."""
    if not data:
        return {"flux": 0, "class": "A", "chart": []}

    latest = data[-1] if data else {}
    flux = _safe_float(latest.get("flux", 0))
    xclass = _classify_xray(flux)

    # Build chart from all entries
    chart = []
    step = max(1, len(data) // 100)
    for i in range(0, len(data), step):
        entry = data[i]
        chart.append({
            "time": entry.get("time_tag", ""),
            "flux": _safe_float(entry.get("flux", 0)),
        })

    return {"flux": flux, "class": xclass, "chart": chart}


def _parse_solar_regions(data: list) -> list:
    """Parse solar_regions.json → active regions with flare probabilities."""
    regions = []
    for r in (data or []):
        region_num = _safe_int(r.get("region", r.get("Region", 0)))
        if region_num == 0:
            continue
        regions.append({
            "region": region_num,
            "location": r.get("location", r.get("Location", "")),
            "spot_class": r.get("spot_class", r.get("Spot_class", "")),
            "num_spots": _safe_int(r.get("number_spots", r.get("Numberofspots", 0))),
            "area": _safe_int(r.get("area", r.get("Area", 0))),
            "c_flare_prob": _safe_int(r.get("c_flare_probability", r.get("C", 0))),
            "m_flare_prob": _safe_int(r.get("m_flare_probability", r.get("M", 0))),
            "x_flare_prob": _safe_int(r.get("x_flare_probability", r.get("X", 0))),
            "mag_class": r.get("mag_class", r.get("Magclass", "")),
        })
    return regions


def _parse_kp_forecast(data: list) -> list:
    """Parse noaa-planetary-k-index-forecast.json → Kp predictions."""
    if not data or len(data) < 2:
        return []

    # Headers: ["time_tag","Kp","observed","noaa_scale"]
    forecasts = []
    for row in data[1:]:
        if len(row) >= 4:
            forecasts.append({
                "time": row[0],
                "kp": _safe_float(row[1]),
                "observed": row[2],
                "noaa_scale": row[3],
            })
    return forecasts


def _parse_alerts(data: list) -> list:
    """Parse alerts.json → recent alert messages."""
    alerts = []
    for a in (data or [])[-20:]:
        alerts.append({
            "product_id": a.get("product_id", ""),
            "issue_datetime": a.get("issue_datetime", ""),
            "message": a.get("message", "")[:500],
        })
    alerts.reverse()  # most recent first
    return alerts


async def _fetch_json(client: httpx.AsyncClient, url: str) -> any:
    """Fetch JSON from a URL, return None on failure."""
    try:
        resp = await client.get(url, timeout=15.0)
        resp.raise_for_status()
        return resp.json()
    except Exception:
        return None


async def get_space_weather_center() -> dict:
    """Fetch all SWPC data and return unified space weather dashboard."""
    cache_key = "space_weather_center"
    now = time.time()
    if cache_key in _cache and (now - _cache[cache_key]["ts"]) < _CACHE_TTL:
        return _cache[cache_key]["data"]

    async with httpx.AsyncClient() as client:
        results = await asyncio.gather(
            _fetch_json(client, URLS["solar_wind"]),
            _fetch_json(client, URLS["mag_field"]),
            _fetch_json(client, URLS["kp_index"]),
            _fetch_json(client, URLS["xray_flux"]),
            _fetch_json(client, URLS["solar_regions"]),
            _fetch_json(client, URLS["kp_forecast"]),
            _fetch_json(client, URLS["alerts"]),
            return_exceptions=True,
        )

    solar_wind_raw = results[0] if not isinstance(results[0], Exception) else None
    mag_raw = results[1] if not isinstance(results[1], Exception) else None
    kp_raw = results[2] if not isinstance(results[2], Exception) else None
    xray_raw = results[3] if not isinstance(results[3], Exception) else None
    regions_raw = results[4] if not isinstance(results[4], Exception) else None
    forecast_raw = results[5] if not isinstance(results[5], Exception) else None
    alerts_raw = results[6] if not isinstance(results[6], Exception) else None

    solar_wind = _parse_solar_wind(solar_wind_raw)
    mag = _parse_mag_field(mag_raw)
    kp_data = _parse_kp_index(kp_raw)
    xray = _parse_xray_flux(xray_raw)
    regions = _parse_solar_regions(regions_raw)
    forecast = _parse_kp_forecast(forecast_raw)
    alerts = _parse_alerts(alerts_raw)

    kp_val = kp_data["kp"]
    wind_speed = solar_wind["speed"]
    xray_flux = xray["flux"]

    data = {
        "current_conditions": {
            "solar_wind_speed": solar_wind["speed"],
            "solar_wind_density": solar_wind["density"],
            "solar_wind_temperature": solar_wind["temperature"],
            "bz_component": mag["bz"],
            "bt_component": mag["bt"],
            "kp_index": kp_val,
            "kp_time": kp_data["time"],
            "xray_flux": xray["flux"],
            "xray_class": xray["class"],
            "storm_level": _storm_level(kp_val),
        },
        "active_regions": regions,
        "aurora_forecast": forecast,
        "recent_alerts": alerts,
        "xray_flux_chart": xray["chart"],
        "solar_wind_chart": solar_wind["chart_24h"],
        "kp_history": kp_data["history"],
        "overall_status": _overall_status(kp_val, xray_flux, wind_speed),
        "last_updated": datetime.now(timezone.utc).isoformat(),
    }

    _cache[cache_key] = {"ts": now, "data": data}
    return data
