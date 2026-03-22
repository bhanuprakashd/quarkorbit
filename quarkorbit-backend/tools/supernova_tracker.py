"""
Supernova Tracker — Real supernova catalog from the Open Supernova Catalog
(astrocats) with derived astrophysical parameters and optional AI analysis.

Data source: https://api.astrocats.space (public, no auth required).
AI analysis: OpenRouter (optional, requires OPENROUTER_API_KEY).
"""

import asyncio
import math
import os
import time
from datetime import datetime, timezone

import httpx

# ── Cache ─────────────────────────────────────────────────────────────
_cache: dict = {}
_MAX_CACHE = 100
_CACHE_TTL = 1800  # 30 minutes

ASTROCATS_CATALOG_URL = (
    "https://api.astrocats.space/catalog"
    "?item=1&quantity=name,alias,claimedtype,ra,dec,redshift,lumdist,"
    "maxappmag,maxdate,host,discoverdate,discoverer,maxband&format=json&limit=100"
)
ASTROCATS_SINGLE_URL = "https://api.astrocats.space/{name}?quantity=name,claimedtype,ra,dec,redshift,lumdist,maxappmag,maxdate,host,discoverdate,discoverer&format=json"

SPEED_OF_LIGHT_KMS = 299792.458


def _safe_float(val, default=None):
    """Safely convert a value to float."""
    if val is None:
        return default
    try:
        f = float(val)
        if math.isnan(f) or math.isinf(f):
            return default
        return f
    except (ValueError, TypeError):
        return default


def _safe_str(val, default=""):
    """Safely convert a value to string."""
    if val is None:
        return default
    return str(val).strip()


def _extract_value(field_list):
    """Extract the first value from astrocats nested format: [{"value": "..."}]."""
    if not field_list:
        return None
    if isinstance(field_list, list) and len(field_list) > 0:
        first = field_list[0]
        if isinstance(first, dict):
            return first.get("value")
        return first
    if isinstance(field_list, (str, int, float)):
        return field_list
    return None


def _classify_sn_type(sn_type: str) -> str:
    """Classify supernova into broad group."""
    if not sn_type:
        return "Other"
    t = sn_type.strip().upper()
    if t.startswith("IA") or t == "IA" or t.startswith("SN IA") or "IA" in t.split():
        # Check it's not Ib misread
        if t.startswith("IB") or t.startswith("IC"):
            return "Core-collapse"
        return "Thermonuclear"
    if any(t.startswith(prefix) for prefix in ("II", "IB", "IC", "IIB", "IIN", "IIP", "IIL")):
        return "Core-collapse"
    if "IA" in t and "IB" not in t and "IC" not in t:
        return "Thermonuclear"
    if any(sub in t for sub in ("II", "IB", "IC")):
        return "Core-collapse"
    return "Other"


def _parse_supernova(name: str, data: dict) -> dict:
    """Parse a single supernova from astrocats format."""
    sn_type = _safe_str(_extract_value(data.get("claimedtype")))
    ra_str = _safe_str(_extract_value(data.get("ra")))
    dec_str = _safe_str(_extract_value(data.get("dec")))
    redshift = _safe_float(_extract_value(data.get("redshift")))
    lumdist = _safe_float(_extract_value(data.get("lumdist")))
    peak_mag = _safe_float(_extract_value(data.get("maxappmag")))
    peak_date = _safe_str(_extract_value(data.get("maxdate")))
    host = _safe_str(_extract_value(data.get("host")))
    disc_date = _safe_str(_extract_value(data.get("discoverdate")))
    discoverer = _safe_str(_extract_value(data.get("discoverer")))
    max_band = _safe_str(_extract_value(data.get("maxband")))

    # Parse RA from sexagesimal or decimal
    ra_val = _parse_coord(ra_str)
    dec_val = _parse_coord(dec_str)

    # Distance: use lumdist if available, else estimate from redshift
    distance_mpc = lumdist
    if distance_mpc is None and redshift is not None and redshift > 0:
        v = redshift * SPEED_OF_LIGHT_KMS
        distance_mpc = round(v / 70.0, 2)  # H0 = 70 km/s/Mpc

    # Absolute magnitude: M = m - 5*log10(d_Mpc) - 25
    absolute_mag = None
    if peak_mag is not None and distance_mpc is not None and distance_mpc > 0:
        try:
            absolute_mag = round(peak_mag - 5.0 * math.log10(distance_mpc) - 25.0, 2)
        except (ValueError, ZeroDivisionError):
            pass

    # Lookback time: d_Mpc * 3.26 million years (approx)
    lookback_time_myr = None
    if distance_mpc is not None and distance_mpc > 0:
        lookback_time_myr = round(distance_mpc * 3.26, 2)

    # Energy estimate for Type Ia (standard candle)
    classification_group = _classify_sn_type(sn_type)
    energy_estimate = None
    if classification_group == "Thermonuclear":
        energy_estimate = "~1-2 x 10^44 joules (standard candle)"
    elif classification_group == "Core-collapse":
        energy_estimate = "~3 x 10^46 joules (gravitational binding energy)"

    return {
        "name": name,
        "type": sn_type,
        "classification_group": classification_group,
        "ra": ra_val,
        "dec": dec_val,
        "redshift": round(redshift, 6) if redshift is not None else None,
        "distance_mpc": round(distance_mpc, 2) if distance_mpc is not None else None,
        "peak_magnitude": peak_mag,
        "absolute_magnitude": absolute_mag,
        "peak_date": peak_date,
        "peak_band": max_band,
        "host_galaxy": host,
        "discovery_date": disc_date,
        "discoverer": discoverer,
        "lookback_time_myr": lookback_time_myr,
        "energy_estimate": energy_estimate,
        "ai_analysis": None,
    }


def _parse_coord(coord_str: str) -> float | None:
    """Parse coordinate from sexagesimal (HH:MM:SS.s or DD:MM:SS.s) or decimal."""
    if not coord_str:
        return None
    try:
        return round(float(coord_str), 5)
    except ValueError:
        pass
    # Sexagesimal
    parts = coord_str.replace("+", "").split(":")
    if len(parts) >= 2:
        try:
            sign = -1 if coord_str.startswith("-") else 1
            d = abs(float(parts[0]))
            m = float(parts[1])
            s = float(parts[2]) if len(parts) > 2 else 0.0
            return round(sign * (d + m / 60.0 + s / 3600.0), 5)
        except (ValueError, IndexError):
            pass
    return None


async def _fetch_astrocats(client: httpx.AsyncClient) -> list[dict]:
    """Fetch latest supernovae from astrocats API."""
    try:
        resp = await client.get(ASTROCATS_CATALOG_URL, timeout=30.0)
        resp.raise_for_status()
        data = resp.json()

        supernovae = []
        if isinstance(data, dict):
            for sn_name, sn_data in data.items():
                if isinstance(sn_data, dict):
                    supernovae.append(_parse_supernova(sn_name, sn_data))
        elif isinstance(data, list):
            for item in data:
                if isinstance(item, dict):
                    for sn_name, sn_data in item.items():
                        if isinstance(sn_data, dict):
                            supernovae.append(_parse_supernova(sn_name, sn_data))

        return supernovae
    except Exception as e:
        print(f"[supernova_tracker] Astrocats fetch failed: {e}")
        return []


async def _fetch_fallback(client: httpx.AsyncClient) -> list[dict]:
    """Fallback: fetch from sne.space catalog.min.json."""
    try:
        resp = await client.get(
            "https://sne.space/astrocats/astrocats/supernovae/output/catalog.min.json",
            timeout=30.0,
        )
        resp.raise_for_status()
        data = resp.json()
        supernovae = []
        if isinstance(data, list):
            for item in data[:100]:
                if isinstance(item, dict):
                    for sn_name, sn_data in item.items():
                        if isinstance(sn_data, dict):
                            supernovae.append(_parse_supernova(sn_name, sn_data))
        elif isinstance(data, dict):
            for sn_name, sn_data in list(data.items())[:100]:
                if isinstance(sn_data, dict):
                    supernovae.append(_parse_supernova(sn_name, sn_data))
        return supernovae
    except Exception as e:
        print(f"[supernova_tracker] Fallback fetch also failed: {e}")
        return []


async def _ai_analyze_supernova(client: httpx.AsyncClient, sn: dict) -> str | None:
    """Generate AI analysis for a supernova via OpenRouter."""
    api_key = os.environ.get("OPENROUTER_API_KEY")
    model = os.environ.get("OPENROUTER_MODEL", "google/gemini-2.0-flash-001")
    if not api_key:
        return None

    prompt_data = (
        f"Supernova: {sn['name']}, Type: {sn['type']}, "
        f"Classification: {sn['classification_group']}, "
        f"Host galaxy: {sn['host_galaxy']}, "
        f"Redshift: {sn['redshift']}, Distance: {sn['distance_mpc']} Mpc, "
        f"Peak magnitude: {sn['peak_magnitude']}, "
        f"Absolute magnitude: {sn['absolute_magnitude']}, "
        f"Discovery date: {sn['discovery_date']}, "
        f"Discoverer: {sn['discoverer']}"
    )

    try:
        resp = await client.post(
            "https://openrouter.ai/api/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json={
                "model": model,
                "messages": [
                    {
                        "role": "system",
                        "content": (
                            "You are an expert astrophysicist specializing in supernovae. "
                            "Given supernova data, provide a 2-3 sentence analysis covering: "
                            "the supernova type, likely progenitor scenario, and scientific importance."
                        ),
                    },
                    {"role": "user", "content": prompt_data},
                ],
                "max_tokens": 200,
                "temperature": 0.7,
            },
            timeout=20.0,
        )
        resp.raise_for_status()
        data = resp.json()
        return data.get("choices", [{}])[0].get("message", {}).get("content", "").strip() or None
    except Exception as e:
        print(f"[supernova_tracker] AI analysis failed: {e}")
        return None


def _compute_stats(supernovae: list[dict]) -> dict:
    """Compute aggregate statistics."""
    by_type: dict[str, int] = {}
    by_group: dict[str, int] = {"Thermonuclear": 0, "Core-collapse": 0, "Other": 0}
    redshifts = []
    brightest = None
    most_recent = None

    for sn in supernovae:
        t = sn["type"] or "Unknown"
        by_type[t] = by_type.get(t, 0) + 1
        grp = sn["classification_group"]
        by_group[grp] = by_group.get(grp, 0) + 1

        if sn["redshift"] is not None:
            redshifts.append(sn["redshift"])

        if sn["peak_magnitude"] is not None:
            if brightest is None or sn["peak_magnitude"] < brightest["peak_magnitude"]:
                brightest = {"name": sn["name"], "peak_magnitude": sn["peak_magnitude"], "type": sn["type"]}

        if sn["discovery_date"]:
            if most_recent is None or sn["discovery_date"] > most_recent["discovery_date"]:
                most_recent = {"name": sn["name"], "discovery_date": sn["discovery_date"], "type": sn["type"]}

    return {
        "total": len(supernovae),
        "by_type": by_type,
        "by_group": by_group,
        "brightest": brightest,
        "most_recent": most_recent,
        "avg_redshift": round(sum(redshifts) / len(redshifts), 6) if redshifts else None,
    }


async def get_supernova_tracker(search: str = None, sn_type: str = None) -> dict:
    """
    Fetch real supernova data with derived astrophysical parameters.
    Optional AI analysis for the top 5 most notable events.
    """
    cache_key = f"supernova:{search or 'default'}:{sn_type or 'all'}"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    try:
        async with httpx.AsyncClient(
            headers={"User-Agent": "QuarkOrbit/1.0 (supernova-tracker)"},
        ) as client:
            supernovae = await _fetch_astrocats(client)

            # Fallback if primary source fails
            if not supernovae:
                supernovae = await _fetch_fallback(client)

            # Apply filters
            if search:
                search_lower = search.lower()
                supernovae = [
                    sn for sn in supernovae
                    if search_lower in sn["name"].lower()
                    or search_lower in (sn["host_galaxy"] or "").lower()
                ]

            if sn_type:
                type_upper = sn_type.upper()
                supernovae = [
                    sn for sn in supernovae
                    if type_upper in (sn["type"] or "").upper()
                ]

            # Sort by discovery date (most recent first), then by brightness
            supernovae.sort(
                key=lambda s: (s["discovery_date"] or "", -(s["peak_magnitude"] or 99)),
                reverse=True,
            )

            # AI analysis for top 5 (most recent with data)
            if supernovae and os.environ.get("OPENROUTER_API_KEY"):
                top5 = supernovae[:5]
                ai_tasks = [_ai_analyze_supernova(client, sn) for sn in top5]
                ai_results = await asyncio.gather(*ai_tasks, return_exceptions=True)
                for sn, result in zip(top5, ai_results):
                    if isinstance(result, str):
                        sn["ai_analysis"] = result

            stats = _compute_stats(supernovae)

            data = {
                "supernovae": supernovae,
                "stats": stats,
                "last_updated": datetime.now(timezone.utc).isoformat(),
            }

            if len(_cache) >= _MAX_CACHE:
                oldest = min(_cache, key=lambda k: _cache[k].get("expires", 0))
                del _cache[oldest]
            _cache[cache_key] = {"data": data, "expires": now + _CACHE_TTL}
            return data

    except Exception as e:
        print(f"[supernova_tracker] Critical error: {e}")
        if cache_key in _cache:
            return _cache[cache_key]["data"]
        return {
            "supernovae": [],
            "stats": {"total": 0, "by_type": {}, "by_group": {"Thermonuclear": 0, "Core-collapse": 0, "Other": 0}, "brightest": None, "most_recent": None, "avg_redshift": None},
            "error": "Service temporarily unavailable",
            "last_updated": datetime.now(timezone.utc).isoformat(),
        }
