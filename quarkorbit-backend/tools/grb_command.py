"""
Gamma Ray Burst Command — Real GRB catalog from HEASARC Fermi GBM
with AI progenitor classification and burst physics analysis.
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

HEASARC_JSON_URL = (
    "https://heasarc.gsfc.nasa.gov/db-perl/W3Browse/w3query.pl"
)

HEASARC_JSON_PARAMS = {
    "tablehead": "name=fermigbrst",
    "Action": "Query",
    "ResultMax": "80",
    "displaymode": "JSONDataDisplay",
    "Fields": "name,trigger_time,ra,dec,t90,t50,fluence,flux_1024,lii,bii,error_radius",
}

HEASARC_TEXT_URL = (
    "https://heasarc.gsfc.nasa.gov/cgi-bin/W3Browse/w3table.pl"
)

HEASARC_TEXT_PARAMS = {
    "tablehead": "name=fermigbrst",
    "Action": "Parameter Search",
    "Coordinates": "Equatorial",
    "Equinox": "2000",
    "ResultMax": "80",
    "Fields": "name,trigger_time,ra,dec,t90,fluence,flux_1024",
    "displaymode": "PureTextDisplay",
}

# Assumed luminosity distance for z~1 in Mpc and cm
D_L_MPC = 6700.0
D_L_CM = D_L_MPC * 3.086e24  # Mpc to cm


def _safe_float(val) -> float | None:
    """Parse a float from various input types, returning None on failure."""
    if val is None:
        return None
    if isinstance(val, (int, float)):
        return float(val) if not math.isnan(val) else None
    s = str(val).strip()
    if not s or s in ("", "*", "N/A", "-", "n/a", "null", "NaN"):
        return None
    try:
        return float(s)
    except (ValueError, TypeError):
        return None


def _safe_str(val) -> str:
    """Clean a string value."""
    if val is None:
        return ""
    s = str(val).strip()
    if s in ("*", "N/A", "-", "null"):
        return ""
    return s


def _classify_grb(t90: float | None) -> tuple[str, str]:
    """Classify GRB type and progenitor hint based on T90 duration."""
    if t90 is None:
        return "unknown", "Classification requires T90 measurement"
    if t90 < 2.0:
        return "short", "Likely neutron star merger (kilonova progenitor) — compact binary coalescence"
    if t90 > 10000.0:
        return "ultra-long", "Rare ultra-long GRB — possibly tidal disruption event or blue supergiant collapse"
    return "long", "Likely massive star collapse (collapsar) — core-collapse supernova with relativistic jet"


def _galactic_context(galactic_lat: float | None) -> str:
    """Classify based on galactic latitude."""
    if galactic_lat is None:
        return "Unknown"
    if abs(galactic_lat) < 10.0:
        return "Galactic plane (possible Galactic source)"
    return "Extragalactic"


def _estimate_isotropic_energy(fluence: float | None) -> float | None:
    """Estimate isotropic energy assuming z~1: E_iso ≈ 4π * d_L² * fluence."""
    if fluence is None or fluence <= 0:
        return None
    return 4.0 * math.pi * D_L_CM ** 2 * fluence


def _format_energy(energy: float | None) -> str:
    """Format energy in scientific notation."""
    if energy is None:
        return "Unknown"
    exp = math.floor(math.log10(abs(energy))) if energy > 0 else 0
    mantissa = energy / (10 ** exp)
    return f"{mantissa:.1f}×10^{exp} erg"


def _format_fluence(fluence: float | None) -> str:
    """Format fluence for display."""
    if fluence is None:
        return "Unknown"
    exp = math.floor(math.log10(abs(fluence))) if fluence > 0 else 0
    mantissa = fluence / (10 ** exp)
    return f"{mantissa:.2f}×10^{exp} erg/cm²"


def _parse_json_response(data: dict) -> list[dict]:
    """Parse HEASARC JSON response into burst records."""
    bursts = []
    # HEASARC JSON structure varies; try common keys
    rows = []
    if isinstance(data, dict):
        for key in ("data", "rows", "Data", "Rows"):
            if key in data:
                rows = data[key]
                break
        if not rows:
            # Sometimes the structure is nested deeper
            for key in data:
                val = data[key]
                if isinstance(val, list) and len(val) > 0:
                    rows = val
                    break
                if isinstance(val, dict):
                    for subkey in val:
                        if isinstance(val[subkey], list) and len(val[subkey]) > 0:
                            rows = val[subkey]
                            break
    elif isinstance(data, list):
        rows = data

    for row in rows:
        if not isinstance(row, dict):
            continue
        name = _safe_str(row.get("name", row.get("NAME", "")))
        if not name:
            continue

        trigger_time = _safe_str(row.get("trigger_time", row.get("TRIGGER_TIME", "")))
        ra = _safe_float(row.get("ra", row.get("RA")))
        dec = _safe_float(row.get("dec", row.get("DEC")))
        t90 = _safe_float(row.get("t90", row.get("T90")))
        t50 = _safe_float(row.get("t50", row.get("T50")))
        fluence = _safe_float(row.get("fluence", row.get("FLUENCE")))
        peak_flux = _safe_float(row.get("flux_1024", row.get("FLUX_1024")))
        gal_lat = _safe_float(row.get("bii", row.get("BII")))
        gal_lon = _safe_float(row.get("lii", row.get("LII")))
        error_radius = _safe_float(row.get("error_radius", row.get("ERROR_RADIUS")))

        grb_type, progenitor = _classify_grb(t90)
        energy = _estimate_isotropic_energy(fluence)

        bursts.append({
            "name": name,
            "trigger_time": trigger_time,
            "ra": ra,
            "dec": dec,
            "t90_s": t90,
            "t50_s": t50,
            "fluence_erg_cm2": fluence,
            "fluence_display": _format_fluence(fluence),
            "peak_flux": peak_flux,
            "type": grb_type,
            "progenitor_hint": progenitor,
            "galactic_lat": gal_lat,
            "galactic_lon": gal_lon,
            "galactic_context": _galactic_context(gal_lat),
            "error_radius": error_radius,
            "energy_estimate_erg": energy,
            "energy_display": _format_energy(energy),
            "ai_analysis": None,
        })

    return bursts


def _parse_text_response(text: str) -> list[dict]:
    """Parse HEASARC plain text table response into burst records."""
    bursts = []
    lines = text.strip().split("\n")

    # Find header line to determine column positions
    header_idx = None
    for i, line in enumerate(lines):
        if "name" in line.lower() and "trigger_time" in line.lower():
            header_idx = i
            break

    if header_idx is None:
        return bursts

    # Find separator line (dashes)
    sep_idx = header_idx + 1
    if sep_idx < len(lines) and "---" in lines[sep_idx]:
        data_start = sep_idx + 1
    else:
        data_start = header_idx + 1

    headers = lines[header_idx].lower().split("|")
    headers = [h.strip() for h in headers]

    for line in lines[data_start:]:
        if not line.strip() or line.strip().startswith("#"):
            continue
        parts = line.split("|")
        if len(parts) < len(headers):
            parts = line.split()

        row = {}
        for j, header in enumerate(headers):
            if j < len(parts):
                row[header] = parts[j].strip()

        name = _safe_str(row.get("name", ""))
        if not name:
            continue

        trigger_time = _safe_str(row.get("trigger_time", ""))
        ra = _safe_float(row.get("ra"))
        dec = _safe_float(row.get("dec"))
        t90 = _safe_float(row.get("t90"))
        fluence = _safe_float(row.get("fluence"))
        peak_flux = _safe_float(row.get("flux_1024"))

        grb_type, progenitor = _classify_grb(t90)
        energy = _estimate_isotropic_energy(fluence)

        bursts.append({
            "name": name,
            "trigger_time": trigger_time,
            "ra": ra,
            "dec": dec,
            "t90_s": t90,
            "t50_s": None,
            "fluence_erg_cm2": fluence,
            "fluence_display": _format_fluence(fluence),
            "peak_flux": peak_flux,
            "type": grb_type,
            "progenitor_hint": progenitor,
            "galactic_lat": None,
            "galactic_lon": None,
            "galactic_context": "Unknown",
            "error_radius": None,
            "energy_estimate_erg": energy,
            "energy_display": _format_energy(energy),
            "ai_analysis": None,
        })

    return bursts


async def _fetch_ai_analyses(bursts: list[dict]) -> list[dict]:
    """Generate AI analysis for the top 5 most energetic bursts using OpenRouter."""
    api_key = os.environ.get("OPENROUTER_API_KEY")
    model = os.environ.get("OPENROUTER_MODEL", "google/gemini-2.0-flash-001")
    if not api_key:
        return bursts

    # Sort by energy to find top 5
    energetic = sorted(
        [b for b in bursts if b["energy_estimate_erg"] is not None],
        key=lambda b: b["energy_estimate_erg"],
        reverse=True,
    )[:5]

    if not energetic:
        return bursts

    energetic_names = {b["name"] for b in energetic}

    async with httpx.AsyncClient(timeout=30.0) as client:
        tasks = []
        for burst in energetic:
            prompt = (
                f"You are an astrophysics expert. Analyze this gamma-ray burst in 2-3 sentences:\n"
                f"Name: {burst['name']}\n"
                f"T90 duration: {burst['t90_s']} seconds\n"
                f"Type: {burst['type']} GRB\n"
                f"Fluence: {burst['fluence_display']}\n"
                f"Estimated isotropic energy: {burst['energy_display']}\n"
                f"Progenitor hint: {burst['progenitor_hint']}\n"
                f"Galactic context: {burst['galactic_context']}\n"
                f"Cover the burst classification, likely progenitor mechanism, and scientific significance."
            )
            tasks.append(_call_ai(client, api_key, model, prompt))

        results = await asyncio.gather(*tasks, return_exceptions=True)

        name_to_analysis = {}
        for burst, result in zip(energetic, results):
            if isinstance(result, str) and result:
                name_to_analysis[burst["name"]] = result

    updated = []
    for b in bursts:
        new_burst = dict(b)
        if b["name"] in name_to_analysis:
            new_burst["ai_analysis"] = name_to_analysis[b["name"]]
        updated.append(new_burst)

    return updated


async def _call_ai(client: httpx.AsyncClient, api_key: str, model: str, prompt: str) -> str:
    """Call OpenRouter API for AI analysis."""
    try:
        resp = await client.post(
            "https://openrouter.ai/api/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json={
                "model": model,
                "messages": [{"role": "user", "content": prompt}],
                "max_tokens": 200,
                "temperature": 0.7,
            },
        )
        resp.raise_for_status()
        data = resp.json()
        return data["choices"][0]["message"]["content"].strip()
    except Exception as e:
        print(f"[grb_command] AI analysis failed: {e}")
        return None


async def get_grb_command(search: str = None, grb_type: str = None) -> dict:
    """Fetch and analyze GRB catalog from HEASARC. Cached 30 minutes."""
    cache_key = "grb_command_all"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        cached = _cache[cache_key]["data"]
        return _filter_and_respond(cached["bursts"], search, grb_type, cached["last_updated"])

    bursts = []
    error_msg = None

    try:
        async with httpx.AsyncClient(
            timeout=30.0,
            headers={"User-Agent": "QuarkOrbit/1.0 (GRB command center)"},
            follow_redirects=True,
        ) as client:
            # Try JSON format first
            try:
                resp = await client.get(HEASARC_JSON_URL, params=HEASARC_JSON_PARAMS)
                resp.raise_for_status()
                content_type = resp.headers.get("content-type", "")
                if "json" in content_type:
                    data = resp.json()
                    bursts = _parse_json_response(data)
                else:
                    # Might have returned text/html with JSON-like content
                    text = resp.text
                    # Try parsing as JSON anyway
                    import json
                    try:
                        data = json.loads(text)
                        bursts = _parse_json_response(data)
                    except json.JSONDecodeError:
                        bursts = _parse_text_response(text)
            except Exception as e1:
                print(f"[grb_command] JSON fetch failed: {e1}, trying text format")

            # Fallback to text format
            if not bursts:
                try:
                    resp = await client.get(HEASARC_TEXT_URL, params=HEASARC_TEXT_PARAMS)
                    resp.raise_for_status()
                    bursts = _parse_text_response(resp.text)
                except Exception as e2:
                    print(f"[grb_command] Text fetch also failed: {e2}")

    except Exception as e:
        print(f"[grb_command] All fetches failed: {e}")
        error_msg = "Service temporarily unavailable"

    if not bursts:
        bursts = _get_fallback_bursts()
        if error_msg:
            print(f"[grb_command] Using fallback data due to: {error_msg}")

    # Run AI analysis for top bursts
    bursts = await _fetch_ai_analyses(bursts)

    last_updated = datetime.now(timezone.utc).isoformat()

    if len(_cache) >= _MAX_CACHE:
        oldest = min(_cache, key=lambda k: _cache[k].get("expires", 0))
        del _cache[oldest]
    _cache[cache_key] = {
        "data": {"bursts": bursts, "last_updated": last_updated},
        "expires": now + _CACHE_TTL,
    }

    result = _filter_and_respond(bursts, search, grb_type, last_updated)
    if error_msg and not bursts:
        result["error"] = error_msg
    return result


def _filter_and_respond(bursts: list[dict], search: str | None, grb_type: str | None, last_updated: str) -> dict:
    """Apply filters and compute stats for response."""
    filtered = bursts

    if search:
        q = search.lower()
        filtered = [b for b in filtered if q in b["name"].lower()]

    if grb_type and grb_type != "all":
        filtered = [b for b in filtered if b["type"] == grb_type]

    # Compute stats from full dataset
    short_count = sum(1 for b in bursts if b["type"] == "short")
    long_count = sum(1 for b in bursts if b["type"] == "long")
    ultra_long_count = sum(1 for b in bursts if b["type"] == "ultra-long")
    unknown_count = sum(1 for b in bursts if b["type"] == "unknown")

    t90_values = [b["t90_s"] for b in bursts if b["t90_s"] is not None]
    avg_t90 = sum(t90_values) / len(t90_values) if t90_values else None

    brightest = None
    most_recent = None
    for b in bursts:
        if b["fluence_erg_cm2"] is not None:
            if brightest is None or b["fluence_erg_cm2"] > (brightest.get("fluence_erg_cm2") or 0):
                brightest = b
        if b["trigger_time"]:
            if most_recent is None or b["trigger_time"] > (most_recent.get("trigger_time") or ""):
                most_recent = b

    stats = {
        "total": len(bursts),
        "filtered": len(filtered),
        "short_count": short_count,
        "long_count": long_count,
        "ultra_long_count": ultra_long_count,
        "unknown_count": unknown_count,
        "brightest": {
            "name": brightest["name"],
            "fluence_display": brightest["fluence_display"],
        } if brightest else None,
        "most_recent": {
            "name": most_recent["name"],
            "trigger_time": most_recent["trigger_time"],
        } if most_recent else None,
        "avg_t90_s": round(avg_t90, 2) if avg_t90 is not None else None,
    }

    return {
        "bursts": filtered,
        "stats": stats,
        "last_updated": last_updated,
    }


def _get_fallback_bursts() -> list[dict]:
    """Return notable GRBs as fallback data when HEASARC is unavailable."""
    fallback_data = [
        {"name": "GRB 130427A", "trigger_time": "2013-04-27 07:47:06", "ra": 173.14, "dec": 27.70, "t90": 138.0, "fluence": 5.5e-4, "flux": 360.0, "bii": 80.5},
        {"name": "GRB 080916C", "trigger_time": "2008-09-16 00:12:45", "ra": 119.85, "dec": -56.64, "t90": 63.0, "fluence": 2.4e-4, "flux": 23.0, "bii": -19.3},
        {"name": "GRB 090510", "trigger_time": "2009-05-10 00:23:00", "ra": 333.55, "dec": -26.58, "t90": 0.3, "fluence": 5.0e-6, "flux": 28.0, "bii": -52.7},
        {"name": "GRB 170817A", "trigger_time": "2017-08-17 12:41:06", "ra": 197.45, "dec": -23.38, "t90": 2.0, "fluence": 2.8e-7, "flux": 3.7, "bii": 39.3},
        {"name": "GRB 221009A", "trigger_time": "2022-10-09 13:16:59", "ra": 288.26, "dec": 19.77, "t90": 327.0, "fluence": 1.0e-2, "flux": 2500.0, "bii": 4.3},
        {"name": "GRB 050509B", "trigger_time": "2005-05-09 04:00:19", "ra": 189.04, "dec": 28.98, "t90": 0.04, "fluence": 9.0e-9, "flux": 2.5, "bii": 88.8},
        {"name": "GRB 030329", "trigger_time": "2003-03-29 11:37:14", "ra": 161.21, "dec": 21.52, "t90": 22.9, "fluence": 1.1e-4, "flux": 68.0, "bii": 67.2},
        {"name": "GRB 050724", "trigger_time": "2005-07-24 12:34:09", "ra": 246.22, "dec": -27.53, "t90": 0.25, "fluence": 3.0e-7, "flux": 4.1, "bii": 15.0},
        {"name": "GRB 090423", "trigger_time": "2009-04-23 07:55:19", "ra": 148.89, "dec": 18.15, "t90": 10.3, "fluence": 4.5e-7, "flux": 1.7, "bii": 52.1},
        {"name": "GRB 111209A", "trigger_time": "2011-12-09 07:12:08", "ra": 14.35, "dec": -46.80, "t90": 25000.0, "fluence": 2.1e-4, "flux": 5.3, "bii": -70.1},
        {"name": "GRB 140903A", "trigger_time": "2014-09-03 15:00:30", "ra": 238.02, "dec": 27.61, "t90": 0.3, "fluence": 1.2e-6, "flux": 12.0, "bii": 53.2},
        {"name": "GRB 160625B", "trigger_time": "2016-06-25 22:40:16", "ra": 308.59, "dec": 6.92, "t90": 453.0, "fluence": 5.7e-4, "flux": 44.0, "bii": -18.9},
        {"name": "GRB 180720B", "trigger_time": "2018-07-20 14:21:39", "ra": 0.59, "dec": -2.93, "t90": 48.9, "fluence": 2.2e-4, "flux": 62.0, "bii": -59.6},
        {"name": "GRB 190114C", "trigger_time": "2019-01-14 20:57:02", "ra": 54.51, "dec": -26.94, "t90": 116.0, "fluence": 3.6e-4, "flux": 240.0, "bii": -55.3},
        {"name": "GRB 200826A", "trigger_time": "2020-08-26 04:29:52", "ra": 6.79, "dec": 34.03, "t90": 1.13, "fluence": 8.3e-7, "flux": 7.8, "bii": -27.3},
        {"name": "GRB 211211A", "trigger_time": "2021-12-11 13:09:59", "ra": 211.20, "dec": 27.88, "t90": 51.4, "fluence": 4.5e-5, "flux": 85.0, "bii": 81.4},
        {"name": "GRB 230307A", "trigger_time": "2023-03-07 15:44:06", "ra": 61.39, "dec": -75.35, "t90": 35.0, "fluence": 3.0e-3, "flux": 480.0, "bii": -35.7},
        {"name": "GRB 131104A", "trigger_time": "2013-11-04 20:47:33", "ra": 90.29, "dec": -62.70, "t90": 1.1, "fluence": 6.1e-7, "flux": 5.9, "bii": -28.4},
        {"name": "GRB 150101B", "trigger_time": "2015-01-01 15:23:34", "ra": 188.02, "dec": -10.97, "t90": 0.018, "fluence": 1.5e-7, "flux": 16.0, "bii": 51.8},
        {"name": "GRB 101225A", "trigger_time": "2010-12-25 18:37:45", "ra": 0.23, "dec": 44.60, "t90": 14400.0, "fluence": 1.5e-5, "flux": 0.5, "bii": -18.0},
    ]

    bursts = []
    for fb in fallback_data:
        t90 = fb["t90"]
        fluence = fb["fluence"]
        grb_type, progenitor = _classify_grb(t90)
        energy = _estimate_isotropic_energy(fluence)
        gal_lat = fb.get("bii")

        bursts.append({
            "name": fb["name"],
            "trigger_time": fb["trigger_time"],
            "ra": fb["ra"],
            "dec": fb["dec"],
            "t90_s": t90,
            "t50_s": None,
            "fluence_erg_cm2": fluence,
            "fluence_display": _format_fluence(fluence),
            "peak_flux": fb.get("flux"),
            "type": grb_type,
            "progenitor_hint": progenitor,
            "galactic_lat": gal_lat,
            "galactic_lon": None,
            "galactic_context": _galactic_context(gal_lat),
            "error_radius": None,
            "energy_estimate_erg": energy,
            "energy_display": _format_energy(energy),
            "ai_analysis": None,
        })

    return bursts
