"""
Space Weather Communications Impact — Assesses how current solar/geomagnetic
conditions affect each radio-frequency band used in space communications.

Sources: NOAA SWPC free JSON APIs (no auth).
"""

import asyncio
import time
from datetime import datetime, timezone

import httpx

# ── Cache ─────────────────────────────────────────────────────────────
_cache: dict = {}
_CACHE_TTL = 600  # 10 minutes

# ── NOAA SWPC endpoints ──────────────────────────────────────────────
SWPC_SOLAR_WIND = "https://services.swpc.noaa.gov/products/summary/solar-wind-mag-field.json"
SWPC_KP_INDEX = "https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json"
SWPC_XRAY_FLUX = "https://services.swpc.noaa.gov/json/goes/primary/xray-flares-latest.json"
SWPC_SOLAR_WIND_SPEED = "https://services.swpc.noaa.gov/products/summary/solar-wind-speed.json"
SWPC_10CM_FLUX = "https://services.swpc.noaa.gov/products/summary/10cm-flux.json"
SWPC_ALERTS = "https://services.swpc.noaa.gov/products/alerts.json"

# ── Frequency bands ──────────────────────────────────────────────────
FREQUENCY_BANDS = [
    {
        "id": "hf",
        "name": "HF",
        "range": "3 – 30 MHz",
        "min_mhz": 3,
        "max_mhz": 30,
        "uses": "Shortwave radio, amateur, aviation, OTH radar",
        "vulnerability": "critical",
        "description": "Heavily affected by ionospheric absorption during solar storms. D-layer absorption increases proportionally with solar X-ray flux.",
    },
    {
        "id": "vhf",
        "name": "VHF",
        "range": "30 – 300 MHz",
        "min_mhz": 30,
        "max_mhz": 300,
        "uses": "FM radio, satellite downlink, aircraft, ISS voice",
        "vulnerability": "high",
        "description": "Ionospheric scintillation during geomagnetic storms causes signal fading and phase errors. Auroral effects at high latitudes.",
    },
    {
        "id": "uhf",
        "name": "UHF",
        "range": "300 – 3000 MHz",
        "min_mhz": 300,
        "max_mhz": 3000,
        "uses": "GPS L-band, satellite phones, UHF SATCOM, Starlink",
        "vulnerability": "moderate",
        "description": "Moderate scintillation during high Kp. GPS accuracy degrades from ionospheric TEC variations.",
    },
    {
        "id": "l_band",
        "name": "L-Band",
        "range": "1 – 2 GHz",
        "min_mhz": 1000,
        "max_mhz": 2000,
        "uses": "GPS L1/L2, Iridium, Inmarsat, GNSS",
        "vulnerability": "moderate",
        "description": "GPS signals affected by ionospheric delay errors during storms. Dual-frequency receivers can partially correct.",
    },
    {
        "id": "s_band",
        "name": "S-Band",
        "range": "2 – 4 GHz",
        "min_mhz": 2000,
        "max_mhz": 4000,
        "uses": "Weather radar, ISS telemetry, DSN uplink, WiFi",
        "vulnerability": "low",
        "description": "Minimal ionospheric impact. Primary concern is increased noise floor during intense solar radio bursts.",
    },
    {
        "id": "c_band",
        "name": "C-Band",
        "range": "4 – 8 GHz",
        "min_mhz": 4000,
        "max_mhz": 8000,
        "uses": "Satellite TV, DSN, weather satellites, 5G",
        "vulnerability": "low",
        "description": "Largely transparent to ionospheric effects. Rain fade begins to be a factor. Solar radio bursts can cause brief interference.",
    },
    {
        "id": "x_band",
        "name": "X-Band",
        "range": "8 – 12 GHz",
        "min_mhz": 8000,
        "max_mhz": 12000,
        "uses": "Deep space downlink, military SATCOM, radar",
        "vulnerability": "minimal",
        "description": "No significant ionospheric effects. Rain attenuation increases. DSN primary downlink band for planetary missions.",
    },
    {
        "id": "ku_band",
        "name": "Ku-Band",
        "range": "12 – 18 GHz",
        "min_mhz": 12000,
        "max_mhz": 18000,
        "uses": "Direct broadcast satellite, VSAT, Starlink",
        "vulnerability": "minimal",
        "description": "Immune to ionospheric weather. Rain fade is the primary concern — heavy rain can cause 10+ dB attenuation.",
    },
    {
        "id": "ka_band",
        "name": "Ka-Band",
        "range": "26.5 – 40 GHz",
        "min_mhz": 26500,
        "max_mhz": 40000,
        "uses": "High-throughput satellites, JWST, deep space high-rate",
        "vulnerability": "minimal",
        "description": "No ionospheric impact but very susceptible to rain fade (20+ dB in heavy rain). Highest bandwidth capacity.",
    },
]


def _compute_band_impact(band: dict, kp: float, solar_flux: float, xray_class: str) -> dict:
    """Compute impact score and status for a frequency band."""
    bid = band["id"]

    # Parse X-ray class to numeric (C1=1e-6, M1=1e-5, X1=1e-4)
    xray_level = 0
    if xray_class:
        cl = xray_class.upper().strip()
        if cl.startswith("X"):
            xray_level = 3
        elif cl.startswith("M"):
            xray_level = 2
        elif cl.startswith("C"):
            xray_level = 1
        elif cl.startswith("B"):
            xray_level = 0.5

    # HF: most affected — absorption proportional to solar flux + X-ray
    if bid == "hf":
        score = min(100, (solar_flux / 250) * 40 + kp * 8 + xray_level * 15)
    elif bid == "vhf":
        score = min(100, kp * 7 + xray_level * 10 + (solar_flux / 300) * 10)
    elif bid == "uhf":
        score = min(100, kp * 5 + xray_level * 6 + (solar_flux / 300) * 5)
    elif bid == "l_band":
        score = min(100, kp * 4 + xray_level * 5 + (solar_flux / 300) * 3)
    elif bid == "s_band":
        score = min(100, kp * 2 + xray_level * 4)
    elif bid == "c_band":
        score = min(100, kp * 1.5 + xray_level * 3)
    elif bid == "x_band":
        score = min(100, kp * 0.8 + xray_level * 2)
    elif bid == "ku_band":
        score = min(100, kp * 0.4 + xray_level * 1)
    elif bid == "ka_band":
        score = min(100, kp * 0.2 + xray_level * 0.5)
    else:
        score = 0

    score = round(score, 1)

    if score >= 70:
        status = "severe"
        color = "#ef4444"
        recommendation = "Avoid this band if possible. Expect major signal degradation or blackout."
    elif score >= 40:
        status = "degraded"
        color = "#f59e0b"
        recommendation = "Expect reduced performance. Increase link margins and retry on failures."
    elif score >= 15:
        status = "minor"
        color = "#eab308"
        recommendation = "Slight impact possible. Monitor conditions."
    else:
        status = "nominal"
        color = "#22c55e"
        recommendation = "Normal operations. No space weather impact expected."

    return {
        **band,
        "impact_score": score,
        "status": status,
        "color": color,
        "recommendation": recommendation,
    }


def _generate_prediction(kp: float, solar_flux: float, xray_class: str) -> dict:
    """Simple 24h prediction based on current conditions trending."""
    # If already elevated, likely to persist for 12-24h
    if kp >= 7:
        outlook = "G3+ geomagnetic storm conditions expected to continue. HF blackouts likely for 12-24 hours."
        severity = "severe"
    elif kp >= 5:
        outlook = "Active geomagnetic conditions. HF degradation expected. VHF/UHF scintillation at high latitudes."
        severity = "degraded"
    elif kp >= 3:
        outlook = "Unsettled conditions. Minor HF absorption possible, especially at polar paths."
        severity = "minor"
    else:
        outlook = "Quiet geomagnetic conditions expected. All frequency bands should operate normally."
        severity = "nominal"

    return {
        "outlook_24h": outlook,
        "severity": severity,
        "kp_trend": "elevated" if kp >= 4 else "quiet",
        "hf_outlook": "blackout" if kp >= 7 else "degraded" if kp >= 4 else "normal",
        "gps_outlook": "degraded" if kp >= 5 else "minor_errors" if kp >= 3 else "normal",
    }


async def get_comms_impact() -> dict:
    """Get current space weather communications impact. Cached 10 minutes."""
    cache_key = "comms_impact"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    kp = 2.0
    solar_flux = 120.0
    xray_class = ""
    wind_speed = 400.0
    bz = 0.0
    alerts = []

    async with httpx.AsyncClient(
        headers={"User-Agent": "QuarkOrbit/1.0 (space-weather-comms)"},
        timeout=12.0,
    ) as client:
        tasks = {
            "kp": client.get(SWPC_KP_INDEX),
            "flux": client.get(SWPC_10CM_FLUX),
            "wind": client.get(SWPC_SOLAR_WIND_SPEED),
            "mag": client.get(SWPC_SOLAR_WIND),
            "xray": client.get(SWPC_XRAY_FLUX),
            "alerts": client.get(SWPC_ALERTS),
        }

        results = await asyncio.gather(*tasks.values(), return_exceptions=True)
        fetched = dict(zip(tasks.keys(), results))

        # Parse Kp index
        try:
            if not isinstance(fetched["kp"], Exception):
                kp_data = fetched["kp"].json()
                if len(kp_data) > 1:
                    kp = float(kp_data[-1][1])
        except Exception:
            pass

        # Parse 10.7cm solar flux
        try:
            if not isinstance(fetched["flux"], Exception):
                flux_data = fetched["flux"].json()
                solar_flux = float(flux_data.get("Flux", 120))
        except Exception:
            pass

        # Parse solar wind speed
        try:
            if not isinstance(fetched["wind"], Exception):
                wind_data = fetched["wind"].json()
                wind_speed = float(wind_data.get("WindSpeed", 400))
        except Exception:
            pass

        # Parse Bz
        try:
            if not isinstance(fetched["mag"], Exception):
                mag_data = fetched["mag"].json()
                bz = float(mag_data.get("Bz", 0))
        except Exception:
            pass

        # Parse X-ray flare class
        try:
            if not isinstance(fetched["xray"], Exception):
                xray_data = fetched["xray"].json()
                if xray_data and len(xray_data) > 0:
                    xray_class = xray_data[0].get("max_class", "")
        except Exception:
            pass

        # Parse alerts
        try:
            if not isinstance(fetched["alerts"], Exception):
                alert_data = fetched["alerts"].json()
                for a in alert_data[:5]:
                    alerts.append({
                        "product_id": a.get("product_id", ""),
                        "message": a.get("message", "")[:200],
                        "issue_datetime": a.get("issue_datetime", ""),
                    })
        except Exception:
            pass

    # Compute per-band impacts
    band_impacts = []
    for band in FREQUENCY_BANDS:
        impact = _compute_band_impact(band, kp, solar_flux, xray_class)
        band_impacts.append(impact)

    # Overall severity
    max_score = max(b["impact_score"] for b in band_impacts)
    if max_score >= 70:
        overall_status = "severe"
    elif max_score >= 40:
        overall_status = "degraded"
    elif max_score >= 15:
        overall_status = "minor"
    else:
        overall_status = "nominal"

    # 24h prediction
    prediction = _generate_prediction(kp, solar_flux, xray_class)

    data = {
        "current_conditions": {
            "kp_index": kp,
            "solar_flux_sfu": solar_flux,
            "xray_class": xray_class or "quiet",
            "solar_wind_speed_kms": wind_speed,
            "bz_nt": bz,
            "overall_status": overall_status,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        },
        "band_impacts": band_impacts,
        "prediction": prediction,
        "alerts": alerts,
        "cached_at": datetime.now(timezone.utc).isoformat(),
    }

    _cache[cache_key] = {"data": data, "expires": now + _CACHE_TTL}
    return data
