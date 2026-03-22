"""
Solar Flare Predictor — Real-time solar activity monitoring and flare prediction.
Uses NOAA SWPC free APIs for active region data, flare probabilities, and X-ray flux.
"""

import asyncio
import math
import time
from datetime import datetime, timezone, timedelta

import httpx

# ── Cache ─────────────────────────────────────────────────────────────
_cache: dict = {}
_CACHE_TTL = 600  # 10 minutes (solar data changes frequently)

# ── SWPC API Endpoints (all free, no auth) ────────────────────────────
SWPC_BASE = "https://services.swpc.noaa.gov"
ENDPOINTS = {
    "solar_regions": f"{SWPC_BASE}/json/solar_regions.json",
    "xray_flux": f"{SWPC_BASE}/json/goes/primary/xrays-6-hour.json",
    "solar_wind": f"{SWPC_BASE}/products/summary/solar-wind-speed.json",
    "geomag_index": f"{SWPC_BASE}/products/noaa-planetary-k-index.json",
    "flare_probabilities": f"{SWPC_BASE}/json/solar_probabilities.json",
    "recent_flares": f"{SWPC_BASE}/json/goes/primary/xray-flares-latest.json",
    "notifications": f"{SWPC_BASE}/products/alerts.json",
}

# ── Flare class energy (relative to C1.0) ─────────────────────────────
FLARE_CLASSES = {
    "A": {"min_watts": 1e-8, "severity": "Minimal", "color": "#22c55e", "impact": "None"},
    "B": {"min_watts": 1e-7, "severity": "Minor", "color": "#84cc16", "impact": "None"},
    "C": {"min_watts": 1e-6, "severity": "Moderate", "color": "#eab308", "impact": "Minor HF radio degradation"},
    "M": {"min_watts": 1e-5, "severity": "Strong", "color": "#f97316", "impact": "HF radio blackouts, minor radiation storms"},
    "X": {"min_watts": 1e-4, "severity": "Extreme", "color": "#ef4444", "impact": "Severe HF blackouts, radiation storms, geomagnetic storms"},
}


def _classify_xray_flux(watts_per_m2: float) -> dict:
    """Classify X-ray flux into flare class."""
    if watts_per_m2 >= 1e-4:
        level = watts_per_m2 / 1e-4
        return {"class": f"X{level:.1f}", "category": "X", **FLARE_CLASSES["X"]}
    elif watts_per_m2 >= 1e-5:
        level = watts_per_m2 / 1e-5
        return {"class": f"M{level:.1f}", "category": "M", **FLARE_CLASSES["M"]}
    elif watts_per_m2 >= 1e-6:
        level = watts_per_m2 / 1e-6
        return {"class": f"C{level:.1f}", "category": "C", **FLARE_CLASSES["C"]}
    elif watts_per_m2 >= 1e-7:
        level = watts_per_m2 / 1e-7
        return {"class": f"B{level:.1f}", "category": "B", **FLARE_CLASSES["B"]}
    else:
        level = watts_per_m2 / 1e-8
        return {"class": f"A{level:.1f}", "category": "A", **FLARE_CLASSES["A"]}


def _calculate_risk_score(region: dict) -> int:
    """Calculate 0-100 risk score for a solar region based on multiple factors."""
    score = 0

    # Flare probabilities (C, M, X class)
    c_prob = region.get("c_prob", 0) or 0
    m_prob = region.get("m_prob", 0) or 0
    x_prob = region.get("x_prob", 0) or 0

    score += min(c_prob * 0.2, 15)   # C-class contributes up to 15
    score += min(m_prob * 0.5, 30)   # M-class contributes up to 30
    score += min(x_prob * 2.0, 40)   # X-class contributes up to 40

    # Sunspot area (larger = more energy)
    area = region.get("area", 0) or 0
    score += min(area / 50, 15)  # Large regions up to 15 pts

    # Magnetic complexity
    mag_class = region.get("mag_class", "")
    if "delta" in str(mag_class).lower() or "bgd" in str(mag_class).lower():
        score += 10  # Delta/BGD most flare-productive
    elif "gamma" in str(mag_class).lower() or "bg" in str(mag_class).lower():
        score += 5

    return min(round(score), 100)


async def get_solar_flare_data() -> dict:
    """Fetch all solar flare prediction data from SWPC."""
    cache_key = "solar_flare_predictor"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            tasks = {
                name: client.get(url)
                for name, url in ENDPOINTS.items()
            }
            responses = {}
            for name, coro in tasks.items():
                try:
                    resp = await coro
                    resp.raise_for_status()
                    responses[name] = resp.json()
                except Exception as e:
                    print(f"[solar_flare] Failed to fetch {name}: {e}")
                    responses[name] = None

        # ── Parse Active Regions ──────────────────────────────────────
        regions = []
        raw_regions = responses.get("solar_regions") or []
        for r in raw_regions:
            if not isinstance(r, dict):
                continue
            region_num = r.get("Region") or r.get("region")
            if not region_num:
                continue

            region = {
                "region_number": region_num,
                "latitude": r.get("Latitude") or r.get("latitude"),
                "longitude": r.get("Longitude") or r.get("longitude"),
                "location": r.get("Location") or r.get("location", ""),
                "area": r.get("Area") or r.get("area"),
                "num_spots": r.get("NumSpots") or r.get("num_spots"),
                "mag_class": r.get("MagClass") or r.get("mag_class", ""),
                "spot_class": r.get("SpotClass") or r.get("spot_class", ""),
                "c_prob": r.get("C") or r.get("c_prob"),
                "m_prob": r.get("M") or r.get("m_prob"),
                "x_prob": r.get("X") or r.get("x_prob"),
            }
            region["risk_score"] = _calculate_risk_score(region)
            regions.append(region)

        # Sort by risk score descending
        regions.sort(key=lambda r: r["risk_score"], reverse=True)

        # ── Parse Current X-ray Flux ──────────────────────────────────
        xray_data = responses.get("xray_flux") or []
        current_flux = None
        flux_history = []
        if isinstance(xray_data, list) and len(xray_data) > 0:
            for entry in xray_data[-120:]:  # Last ~2 hours at 1-min cadence
                try:
                    flux_val = float(entry.get("flux") or entry.get("observed_flux") or 0)
                    ts = entry.get("time_tag") or entry.get("time")
                    if flux_val > 0:
                        flux_history.append({
                            "time": ts,
                            "flux": flux_val,
                        })
                        current_flux = flux_val
                except (ValueError, TypeError):
                    continue

        current_class = _classify_xray_flux(current_flux) if current_flux else None

        # ── Parse Recent Flares ───────────────────────────────────────
        recent_flares = []
        raw_flares = responses.get("recent_flares") or []
        if isinstance(raw_flares, list):
            for f in raw_flares[:20]:
                if not isinstance(f, dict):
                    continue
                flare_class = f.get("classType") or f.get("class_type") or f.get("current_class", "")
                begin = f.get("beginTime") or f.get("begin_time") or f.get("time_tag", "")
                peak = f.get("peakTime") or f.get("peak_time", "")
                end = f.get("endTime") or f.get("end_time", "")
                recent_flares.append({
                    "class": flare_class,
                    "begin": begin,
                    "peak": peak,
                    "end": end,
                    "region": f.get("region") or f.get("active_region"),
                })

        # ── Parse Flare Probabilities ─────────────────────────────────
        probabilities = responses.get("flare_probabilities") or []
        forecast = None
        if isinstance(probabilities, list) and len(probabilities) > 0:
            # Get the most recent forecast
            for p in probabilities:
                if isinstance(p, dict):
                    forecast = {
                        "c_class": p.get("C") or p.get("c_class"),
                        "m_class": p.get("M") or p.get("m_class"),
                        "x_class": p.get("X") or p.get("x_class"),
                        "proton": p.get("P") or p.get("proton_probability"),
                        "valid_from": p.get("DateStamp") or p.get("date"),
                    }
                    break

        # ── Parse Geomagnetic Index ───────────────────────────────────
        kp_data = responses.get("geomag_index") or []
        current_kp = None
        kp_history = []
        if isinstance(kp_data, list):
            for entry in kp_data[-24:]:
                if isinstance(entry, list) and len(entry) >= 2:
                    try:
                        kp_val = float(entry[1])
                        kp_history.append({"time": entry[0], "kp": kp_val})
                        current_kp = kp_val
                    except (ValueError, TypeError, IndexError):
                        continue
                elif isinstance(entry, dict):
                    try:
                        kp_val = float(entry.get("kp_index") or entry.get("Kp") or 0)
                        kp_history.append({"time": entry.get("time_tag", ""), "kp": kp_val})
                        current_kp = kp_val
                    except (ValueError, TypeError):
                        continue

        # ── Overall Risk Assessment ───────────────────────────────────
        max_region_risk = regions[0]["risk_score"] if regions else 0
        overall_risk = "Low"
        overall_color = "#22c55e"
        if max_region_risk >= 70 or (forecast and (forecast.get("x_class") or 0) > 10):
            overall_risk = "High"
            overall_color = "#ef4444"
        elif max_region_risk >= 40 or (forecast and (forecast.get("m_class") or 0) > 30):
            overall_risk = "Moderate"
            overall_color = "#f97316"
        elif max_region_risk >= 20:
            overall_risk = "Elevated"
            overall_color = "#eab308"

        data = {
            "active_regions": regions,
            "current_xray": current_class,
            "xray_flux_history": flux_history[-60:],  # Last hour
            "recent_flares": recent_flares,
            "forecast": forecast,
            "kp_index": {
                "current": current_kp,
                "history": kp_history[-12:],
            },
            "overall_risk": {
                "level": overall_risk,
                "color": overall_color,
                "max_region_score": max_region_risk,
                "active_region_count": len(regions),
            },
            "flare_classes": FLARE_CLASSES,
            "cached_at": datetime.now(timezone.utc).isoformat(),
        }

        _cache[cache_key] = {"data": data, "expires": now + _CACHE_TTL}
        return data

    except Exception as e:
        print(f"[solar_flare] Critical error: {e}")
        if cache_key in _cache:
            return _cache[cache_key]["data"]
        return {"error": str(e)}
