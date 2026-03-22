"""
AI Spectroscopy Lab — Real SDSS DR18 stellar & galaxy spectra
with derived astrophysical parameters and optional AI analysis.

Data source: SDSS SkyServer SQL API (public, no auth required).
AI analysis: OpenRouter (optional, requires OPENROUTER_API_KEY).
"""

import asyncio
import math
import os
import re
import time
from datetime import datetime, timezone

import httpx

# ── Cache ─────────────────────────────────────────────────────────────
_cache: dict = {}
_MAX_CACHE = 100
_CACHE_TTL = 1800  # 30 minutes

SDSS_SQL_URL = "https://skyserver.sdss.org/dr18/SkyServerWS/SearchTools/SqlSearch"
SPEED_OF_LIGHT_KMS = 299792.458
H0 = 70.0  # Hubble constant km/s/Mpc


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


async def _run_sdss_query(client: httpx.AsyncClient, sql: str) -> list[dict]:
    """Execute an SDSS SQL query and return rows as dicts."""
    try:
        resp = await client.get(
            SDSS_SQL_URL,
            params={"cmd": sql, "format": "json"},
            timeout=30.0,
        )
        resp.raise_for_status()
        data = resp.json()
        # SDSS returns [{"Rows": [...]}] or [{"columns": [...], "rows": [...]}]
        if isinstance(data, list) and len(data) > 0:
            first = data[0]
            if "Rows" in first:
                return first["Rows"]
            if "rows" in first:
                return first["rows"]
        return []
    except Exception as e:
        print(f"[spectroscopy_lab] SDSS query failed: {e}")
        return []


def _compute_radial_velocity(z: float) -> float:
    """Compute radial velocity from redshift. Relativistic for z >= 0.1."""
    if z < 0.1:
        return z * SPEED_OF_LIGHT_KMS
    # Relativistic formula: v = c * ((1+z)^2 - 1) / ((1+z)^2 + 1)
    z1sq = (1.0 + z) ** 2
    return SPEED_OF_LIGHT_KMS * (z1sq - 1.0) / (z1sq + 1.0)


def _compute_distance_mpc(z: float) -> float | None:
    """Hubble law distance for galaxies/QSOs: d = v / H0."""
    if z <= 0:
        return None
    v = z * SPEED_OF_LIGHT_KMS  # use simple Hubble flow for distance
    return round(v / H0, 2)


def _estimate_temperature(g_r: float) -> float | None:
    """Approximate stellar temperature from g-r color index."""
    if g_r is None:
        return None
    denom = g_r + 0.72
    if denom <= 0.05:
        return None
    temp = 7000.0 / denom
    if temp < 2000 or temp > 60000:
        return None
    return round(temp)


def _parse_spectrum(row: dict) -> dict:
    """Parse a raw SDSS row into a structured spectrum dict."""
    redshift = _safe_float(row.get("redshift"), 0.0)
    redshift_err = _safe_float(row.get("redshift_err"), 0.0)
    spec_class = _safe_str(row.get("class"), "UNKNOWN")
    sub_class = _safe_str(row.get("subClass"), "")
    sn_ratio = _safe_float(row.get("sn_ratio"), 0.0)

    mag_u = _safe_float(row.get("psfMag_u"))
    mag_g = _safe_float(row.get("psfMag_g"))
    mag_r = _safe_float(row.get("psfMag_r"))
    mag_i = _safe_float(row.get("psfMag_i"))
    mag_z = _safe_float(row.get("psfMag_z"))

    # Color indices
    u_g = round(mag_u - mag_g, 3) if mag_u is not None and mag_g is not None else None
    g_r = round(mag_g - mag_r, 3) if mag_g is not None and mag_r is not None else None
    r_i = round(mag_r - mag_i, 3) if mag_r is not None and mag_i is not None else None
    i_z = round(mag_i - mag_z, 3) if mag_i is not None and mag_z is not None else None

    # Radial velocity
    radial_velocity = round(_compute_radial_velocity(redshift), 2) if redshift else 0.0

    # Distance for galaxies/QSOs
    distance_mpc = None
    if spec_class in ("GALAXY", "QSO") and redshift and redshift > 0:
        distance_mpc = _compute_distance_mpc(redshift)

    # Temperature for stars
    temperature_k = None
    if spec_class == "STAR" and g_r is not None:
        temperature_k = _estimate_temperature(g_r)

    return {
        "spec_id": _safe_str(row.get("specObjID"), ""),
        "ra": round(_safe_float(row.get("ra"), 0.0), 5),
        "dec": round(_safe_float(row.get("dec"), 0.0), 5),
        "redshift": round(redshift, 6),
        "redshift_err": round(redshift_err, 6),
        "class": spec_class,
        "sub_class": sub_class,
        "plate": int(_safe_float(row.get("plate"), 0)),
        "mjd": int(_safe_float(row.get("mjd"), 0)),
        "fiber_id": int(_safe_float(row.get("fiberID"), 0)),
        "sn_ratio": round(sn_ratio, 2),
        "magnitudes": {
            "u": round(mag_u, 3) if mag_u is not None else None,
            "g": round(mag_g, 3) if mag_g is not None else None,
            "r": round(mag_r, 3) if mag_r is not None else None,
            "i": round(mag_i, 3) if mag_i is not None else None,
            "z": round(mag_z, 3) if mag_z is not None else None,
        },
        "color_indices": {
            "u_g": u_g,
            "g_r": g_r,
            "r_i": r_i,
            "i_z": i_z,
        },
        "radial_velocity_km_s": radial_velocity,
        "distance_mpc": distance_mpc,
        "temperature_k": temperature_k,
        "ai_analysis": None,
    }


async def _ai_analyze_spectrum(client: httpx.AsyncClient, spectrum: dict) -> str | None:
    """Generate AI analysis for a single spectrum via OpenRouter."""
    api_key = os.environ.get("OPENROUTER_API_KEY")
    model = os.environ.get("OPENROUTER_MODEL", "google/gemini-2.0-flash-001")
    if not api_key:
        return None

    prompt_data = (
        f"Class: {spectrum['class']}, SubClass: {spectrum['sub_class']}, "
        f"Redshift: {spectrum['redshift']}, SNR: {spectrum['sn_ratio']}, "
        f"Magnitudes u={spectrum['magnitudes']['u']} g={spectrum['magnitudes']['g']} "
        f"r={spectrum['magnitudes']['r']} i={spectrum['magnitudes']['i']} z={spectrum['magnitudes']['z']}, "
        f"Temperature: {spectrum['temperature_k']}K, "
        f"Radial velocity: {spectrum['radial_velocity_km_s']} km/s, "
        f"Distance: {spectrum['distance_mpc']} Mpc"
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
                            "You are an expert astrophysicist specializing in spectroscopy. "
                            "Given spectral data, provide a 2-3 sentence scientific analysis "
                            "covering: spectral classification, notable features, and "
                            "astrophysical significance."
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
        print(f"[spectroscopy_lab] AI analysis failed: {e}")
        return None


def _compute_stats(spectra: list[dict]) -> dict:
    """Compute aggregate statistics across all spectra."""
    by_class = {}
    snr_values = []
    redshifts = []
    star_temps = []

    for s in spectra:
        cls = s["class"]
        by_class[cls] = by_class.get(cls, 0) + 1
        if s["sn_ratio"]:
            snr_values.append(s["sn_ratio"])
        if s["redshift"] is not None:
            redshifts.append(s["redshift"])
        if s["temperature_k"] is not None:
            star_temps.append(s["temperature_k"])

    return {
        "total": len(spectra),
        "by_class": by_class,
        "avg_snr": round(sum(snr_values) / len(snr_values), 2) if snr_values else 0,
        "redshift_range": {
            "min": round(min(redshifts), 6) if redshifts else 0,
            "max": round(max(redshifts), 6) if redshifts else 0,
        },
        "temperature_range_k": {
            "min": min(star_temps) if star_temps else None,
            "max": max(star_temps) if star_temps else None,
        },
    }


async def get_spectroscopy_lab(search: str = None, spec_class: str = None) -> dict:
    """
    Fetch real SDSS spectra with derived astrophysical parameters.
    Optional AI analysis for the top 5 most interesting spectra.
    """
    cache_key = f"spectroscopy:{search or 'default'}:{spec_class or 'all'}"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    # Build SQL query
    select_cols = (
        "s.specObjID, s.ra, s.dec, s.z as redshift, s.zErr as redshift_err, "
        "s.class, s.subClass, s.plate, s.mjd, s.fiberID, s.snMedian as sn_ratio, "
        "p.psfMag_u, p.psfMag_g, p.psfMag_r, p.psfMag_i, p.psfMag_z"
    )
    from_clause = "FROM SpecObj s JOIN PhotoObj p ON s.bestObjID = p.objID"
    where_parts = ["s.snMedian > 10", "s.zWarning = 0"]

    if spec_class and spec_class.upper() in ("STAR", "GALAXY", "QSO"):
        where_parts.append(f"s.class = '{spec_class.upper()}'")

    limit = 80
    where_clause = " AND ".join(where_parts)
    sql = f"SELECT TOP {limit} {select_cols} {from_clause} WHERE {where_clause} ORDER BY s.snMedian DESC"

    try:
        async with httpx.AsyncClient(
            headers={"User-Agent": "QuarkOrbit/1.0 (spectroscopy-lab)"},
        ) as client:
            rows = await _run_sdss_query(client, sql)

            # Filter in Python if search term provided (avoids SQL injection)
            if search:
                rows = [r for r in rows if search.lower() in str(r.get("class", "")).lower() or search.lower() in str(r.get("subClass", "")).lower()]

            # Parse all spectra
            spectra = [_parse_spectrum(row) for row in rows]

            # AI analysis for top 5 most interesting (highest SNR)
            if spectra and os.environ.get("OPENROUTER_API_KEY"):
                top5 = sorted(spectra, key=lambda s: s["sn_ratio"], reverse=True)[:5]
                ai_tasks = [_ai_analyze_spectrum(client, s) for s in top5]
                ai_results = await asyncio.gather(*ai_tasks, return_exceptions=True)
                # Map results back
                top5_ids = {s["spec_id"] for s in top5}
                ai_map = {}
                for s, result in zip(top5, ai_results):
                    if isinstance(result, str):
                        ai_map[s["spec_id"]] = result
                for s in spectra:
                    if s["spec_id"] in ai_map:
                        s["ai_analysis"] = ai_map[s["spec_id"]]

            stats = _compute_stats(spectra)

            data = {
                "spectra": spectra,
                "stats": stats,
                "last_updated": datetime.now(timezone.utc).isoformat(),
            }

            if len(_cache) >= _MAX_CACHE:
                oldest = min(_cache, key=lambda k: _cache[k].get("expires", 0))
                del _cache[oldest]
            _cache[cache_key] = {"data": data, "expires": now + _CACHE_TTL}
            return data

    except Exception as e:
        print(f"[spectroscopy_lab] Critical error: {e}")
        if cache_key in _cache:
            return _cache[cache_key]["data"]
        return {
            "spectra": [],
            "stats": {"total": 0, "by_class": {}, "avg_snr": 0, "redshift_range": {"min": 0, "max": 0}, "temperature_range_k": {"min": None, "max": None}},
            "error": "Service temporarily unavailable",
            "last_updated": datetime.now(timezone.utc).isoformat(),
        }
