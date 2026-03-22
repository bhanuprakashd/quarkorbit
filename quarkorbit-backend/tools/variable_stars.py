"""
Variable Star Observatory — Search and classify variable stars via AAVSO VSX and SIMBAD.
Includes period-luminosity relations, category classification, and AI analysis.
No API keys required (AI analysis optional via OpenRouter).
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

# ── API URLs ─────────────────────────────────────────────────────────
AAVSO_BASE = "https://www.aavso.org/vsx/index.php"
SIMBAD_TAP = "https://simbad.cds.unistra.fr/simbad/sim-tap/sync"

SIMBAD_VAR_QUERY = (
    "SELECT TOP 100 main_id, ra, dec, otype_txt, sp_type, flux_V, flux_B "
    "FROM basic "
    "WHERE (otype_txt LIKE '%Cepheid%' OR otype_txt LIKE '%RR Lyr%' "
    "OR otype_txt LIKE '%Mira%' OR otype_txt LIKE '%eclipsing%' "
    "OR otype_txt LIKE '%delta Sct%') "
    "AND flux_V IS NOT NULL "
    "ORDER BY flux_V ASC"
)

# ── Category classification ──────────────────────────────────────────
CATEGORY_MAP = {
    # Pulsating
    "CEP": "Pulsating", "DCEP": "Pulsating", "DCEPS": "Pulsating",
    "CW": "Pulsating", "CWA": "Pulsating", "CWB": "Pulsating",
    "RRAB": "Pulsating", "RRC": "Pulsating", "RR": "Pulsating",
    "M": "Pulsating", "MIRA": "Pulsating",
    "DSCT": "Pulsating", "DSCTC": "Pulsating", "SXPHE": "Pulsating",
    "SR": "Pulsating", "SRA": "Pulsating", "SRB": "Pulsating",
    "SRC": "Pulsating", "SRD": "Pulsating",
    "RV": "Pulsating", "PVTEL": "Pulsating", "BCEP": "Pulsating",
    "SPB": "Pulsating", "GDOR": "Pulsating", "ROAP": "Pulsating",
    # Eclipsing
    "EA": "Eclipsing", "EB": "Eclipsing", "EW": "Eclipsing",
    "ECL": "Eclipsing", "E": "Eclipsing",
    # Eruptive
    "TTS": "Eruptive", "FUOR": "Eruptive", "UV": "Eruptive",
    "GCAS": "Eruptive", "BE": "Eruptive", "SDOR": "Eruptive",
    "WR": "Eruptive", "RCB": "Eruptive", "UVN": "Eruptive",
    # Cataclysmic
    "N": "Cataclysmic", "NA": "Cataclysmic", "NB": "Cataclysmic",
    "NC": "Cataclysmic", "NR": "Cataclysmic",
    "UG": "Cataclysmic", "UGSS": "Cataclysmic", "UGSU": "Cataclysmic",
    "UGWZ": "Cataclysmic", "UGZC": "Cataclysmic",
    "ZAND": "Cataclysmic", "SN": "Cataclysmic", "AM": "Cataclysmic",
    # Rotating
    "BY": "Rotating", "RS": "Rotating", "ACV": "Rotating",
    "ELL": "Rotating", "FKCOM": "Rotating", "PSR": "Rotating",
    "SXARI": "Rotating",
}


# ── Helpers ──────────────────────────────────────────────────────────
def _safe_float(val, default=None):
    if val is None:
        return default
    try:
        return float(val)
    except (ValueError, TypeError):
        return default


def _safe_str(val, default=""):
    if val is None:
        return default
    return str(val).strip()


def _classify_type(var_type_str: str) -> str:
    """Map variability type code to category."""
    if not var_type_str:
        return "Unknown"
    # Try exact match first, then prefix match
    code = var_type_str.strip().upper().replace(" ", "")
    # Handle compound types like "EA/DM"
    primary = code.split("/")[0].split("+")[0].split(":")[0]
    if primary in CATEGORY_MAP:
        return CATEGORY_MAP[primary]
    # Try substring match
    for key, cat in CATEGORY_MAP.items():
        if key in code:
            return cat
    return "Unknown"


def _cepheid_absolute_mag(period_days: float) -> float:
    """Period-luminosity relation for Cepheids: M_V = -2.43*(log10(P)-1) - 4.05"""
    if period_days and period_days > 0:
        return -2.43 * (math.log10(period_days) - 1) - 4.05
    return None


def _distance_from_mags(apparent_mag: float, absolute_mag: float) -> float:
    """Distance modulus: d = 10^((m - M + 5) / 5) in parsecs."""
    if apparent_mag is not None and absolute_mag is not None:
        return 10 ** ((apparent_mag - absolute_mag + 5) / 5)
    return None


# ── AAVSO VSX fetcher ────────────────────────────────────────────────
async def _fetch_aavso(client: httpx.AsyncClient, search: str = None,
                        var_type: str = None) -> list[dict]:
    """Fetch variable stars from AAVSO VSX API."""
    try:
        params = {
            "view": "api.list",
            "format": "json",
            "maxRecords": "100",
        }
        if search:
            params["ident"] = search
        if var_type:
            # Map category back to type code
            type_codes = {
                "pulsating": "CEP",
                "eclipsing": "EA",
                "eruptive": "UV",
                "cataclysmic": "UG",
                "rotating": "BY",
            }
            code = type_codes.get(var_type.lower(), var_type)
            params["varType"] = code

        resp = await client.get(AAVSO_BASE, params=params)
        resp.raise_for_status()

        data = resp.json()
        vsx_data = data.get("VSXObjects", {})
        records = vsx_data.get("VSXObject", [])

        if isinstance(records, dict):
            records = [records]

        results = []
        for rec in records:
            name = _safe_str(rec.get("Name"))
            if not name:
                continue

            auid = _safe_str(rec.get("AUID"))
            ra = _safe_str(rec.get("RA2000"))
            dec_val = _safe_str(rec.get("Declination2000"))
            var_type_code = _safe_str(rec.get("VariabilityType"))
            max_mag = _safe_float(rec.get("MaxMag"))
            min_mag = _safe_float(rec.get("MinMag"))
            period = _safe_float(rec.get("Period"))
            spectral = _safe_str(rec.get("SpectralType"))
            epoch = _safe_float(rec.get("Epoch"))
            category_val = _safe_str(rec.get("Category"))

            # Parse RA/Dec strings to float degrees
            ra_deg = _parse_ra(ra) if ra else None
            dec_deg = _parse_dec(dec_val) if dec_val else None

            # Compute derived values
            amplitude = None
            if max_mag is not None and min_mag is not None:
                amplitude = abs(min_mag - max_mag)

            frequency = None
            if period and period > 0:
                frequency = 1.0 / period

            category = _classify_type(var_type_code)

            # Cepheid distance
            distance_pc = None
            absolute_mag = None
            if category == "Pulsating" and var_type_code and "CEP" in var_type_code.upper():
                if period and period > 0:
                    absolute_mag = _cepheid_absolute_mag(period)
                    if max_mag is not None and absolute_mag is not None:
                        distance_pc = _distance_from_mags(max_mag, absolute_mag)

            results.append({
                "name": name,
                "auid": auid,
                "ra": ra_deg,
                "dec": dec_deg,
                "ra_str": ra,
                "dec_str": dec_val,
                "variability_type": var_type_code,
                "category": category,
                "max_mag": max_mag,
                "min_mag": min_mag,
                "amplitude": round(amplitude, 3) if amplitude is not None else None,
                "period_days": round(period, 6) if period else None,
                "frequency_cpd": round(frequency, 6) if frequency else None,
                "spectral_type": spectral,
                "epoch": epoch,
                "distance_pc": round(distance_pc, 1) if distance_pc else None,
                "absolute_mag": round(absolute_mag, 2) if absolute_mag else None,
                "source": "AAVSO VSX",
                "ai_analysis": None,
            })

        return results
    except Exception as e:
        print(f"[variable_stars] AAVSO fetch failed: {e}")
        return []


def _parse_ra(ra_str: str) -> float:
    """Parse RA string (HH:MM:SS.ss or decimal) to degrees."""
    try:
        if ":" in ra_str:
            parts = ra_str.split(":")
            h = float(parts[0])
            m = float(parts[1]) if len(parts) > 1 else 0
            s = float(parts[2]) if len(parts) > 2 else 0
            return round((h + m / 60 + s / 3600) * 15, 5)
        return round(float(ra_str), 5)
    except (ValueError, IndexError):
        return None


def _parse_dec(dec_str: str) -> float:
    """Parse Dec string (+DD:MM:SS.ss or decimal) to degrees."""
    try:
        if ":" in dec_str:
            sign = -1 if dec_str.strip().startswith("-") else 1
            clean = dec_str.strip().lstrip("+-")
            parts = clean.split(":")
            d = float(parts[0])
            m = float(parts[1]) if len(parts) > 1 else 0
            s = float(parts[2]) if len(parts) > 2 else 0
            return round(sign * (d + m / 60 + s / 3600), 5)
        return round(float(dec_str), 5)
    except (ValueError, IndexError):
        return None


# ── SIMBAD fallback ──────────────────────────────────────────────────
async def _fetch_simbad_variables(client: httpx.AsyncClient) -> list[dict]:
    """Fallback: fetch variable stars from SIMBAD TAP."""
    try:
        resp = await client.get(SIMBAD_TAP, params={
            "request": "doQuery",
            "lang": "adql",
            "format": "json",
            "query": SIMBAD_VAR_QUERY,
        })
        resp.raise_for_status()
        data = resp.json()
        rows = data.get("data", [])
        columns = [c.get("name", "") for c in data.get("metadata", [])]

        results = []
        for row in rows:
            rec = dict(zip(columns, row))
            name = _safe_str(rec.get("main_id"))
            ra = _safe_float(rec.get("ra"))
            dec = _safe_float(rec.get("dec"))
            otype = _safe_str(rec.get("otype_txt"))
            flux_v = _safe_float(rec.get("flux_V"))
            flux_b = _safe_float(rec.get("flux_B"))
            spectral = _safe_str(rec.get("sp_type"))

            # Determine category from SIMBAD otype
            category = "Unknown"
            var_type = otype
            if "Cepheid" in otype:
                category = "Pulsating"
                var_type = "CEP"
            elif "RR Lyr" in otype:
                category = "Pulsating"
                var_type = "RRAB"
            elif "Mira" in otype:
                category = "Pulsating"
                var_type = "M"
            elif "eclipsing" in otype.lower():
                category = "Eclipsing"
                var_type = "EA"
            elif "delta Sct" in otype or "dSct" in otype:
                category = "Pulsating"
                var_type = "DSCT"

            amplitude = None
            if flux_v is not None and flux_b is not None:
                amplitude = abs(flux_b - flux_v)

            results.append({
                "name": name,
                "auid": None,
                "ra": round(ra, 5) if ra is not None else None,
                "dec": round(dec, 5) if dec is not None else None,
                "ra_str": None,
                "dec_str": None,
                "variability_type": var_type,
                "category": category,
                "max_mag": flux_v,
                "min_mag": None,
                "amplitude": round(amplitude, 3) if amplitude is not None else None,
                "period_days": None,
                "frequency_cpd": None,
                "spectral_type": spectral,
                "epoch": None,
                "distance_pc": None,
                "absolute_mag": None,
                "source": "SIMBAD",
                "ai_analysis": None,
            })
        return results
    except Exception as e:
        print(f"[variable_stars] SIMBAD fallback failed: {e}")
        return []


# ── AI analysis ──────────────────────────────────────────────────────
async def _ai_analysis(stars: list[dict]) -> list[dict]:
    """Add AI analysis for top 5 most interesting stars."""
    api_key = os.environ.get("OPENROUTER_API_KEY")
    model = os.environ.get("OPENROUTER_MODEL", "google/gemini-2.0-flash-001")
    if not api_key or not stars:
        return stars

    # Pick most interesting: shortest period, largest amplitude
    scored = []
    for i, s in enumerate(stars):
        score = 0
        if s.get("period_days") and s["period_days"] < 1:
            score += 3
        elif s.get("period_days") and s["period_days"] < 10:
            score += 1
        if s.get("amplitude") and s["amplitude"] > 2:
            score += 3
        elif s.get("amplitude") and s["amplitude"] > 1:
            score += 1
        if s.get("distance_pc"):
            score += 1
        scored.append((score, i))
    scored.sort(reverse=True)
    top5_indices = {idx for _, idx in scored[:5]}

    async def _analyze_one(client: httpx.AsyncClient, star: dict) -> str:
        prompt = (
            f"In 2-3 sentences, explain the scientific significance of {star['name']}. "
            f"It is a {star['category']} variable star (type {star['variability_type']}). "
            f"Period: {star.get('period_days', 'unknown')} days, "
            f"Amplitude: {star.get('amplitude', 'unknown')} mag. "
            f"Focus on what makes this star observationally interesting."
        )
        try:
            resp = await client.post(
                "https://openrouter.ai/api/v1/chat/completions",
                headers={"Authorization": f"Bearer {api_key}"},
                json={
                    "model": model,
                    "messages": [{"role": "user", "content": prompt}],
                    "max_tokens": 150,
                },
                timeout=15.0,
            )
            resp.raise_for_status()
            return resp.json()["choices"][0]["message"]["content"].strip()
        except Exception:
            return None

    async with httpx.AsyncClient(timeout=15.0) as client:
        tasks = []
        indices = []
        for idx in top5_indices:
            tasks.append(_analyze_one(client, stars[idx]))
            indices.append(idx)

        if tasks:
            results = await asyncio.gather(*tasks, return_exceptions=True)
            for idx, result in zip(indices, results):
                if isinstance(result, str):
                    stars[idx]["ai_analysis"] = result

    return stars


# ── Main entry ───────────────────────────────────────────────────────
async def get_variable_stars(search: str = None, var_type: str = None) -> dict:
    """Fetch and return variable star catalog."""
    cache_key = f"varstars_{search or 'all'}_{var_type or 'all'}"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            stars = await _fetch_aavso(client, search=search, var_type=var_type)

            # Fallback to SIMBAD if AAVSO returns nothing
            if not stars:
                print("[variable_stars] AAVSO returned no data, falling back to SIMBAD")
                stars = await _fetch_simbad_variables(client)

        # Filter by search (if not already filtered at API level)
        if search and len(stars) > 0:
            q = search.lower()
            filtered = [
                s for s in stars
                if q in s["name"].lower()
                or q in s.get("variability_type", "").lower()
                or q in s.get("category", "").lower()
            ]
            if filtered:
                stars = filtered

        # Filter by category
        if var_type:
            vt = var_type.lower()
            stars = [s for s in stars if s.get("category", "").lower() == vt]

        # AI analysis
        stars = await _ai_analysis(stars)

        # Stats
        by_category: dict = {}
        type_distribution: dict = {}
        shortest_period = None
        largest_amplitude = None
        brightest = None

        for s in stars:
            cat = s.get("category", "Unknown")
            by_category[cat] = by_category.get(cat, 0) + 1

            vtype = s.get("variability_type", "Unknown")
            type_distribution[vtype] = type_distribution.get(vtype, 0) + 1

            if s.get("period_days") and s["period_days"] > 0:
                if shortest_period is None or s["period_days"] < shortest_period["period_days"]:
                    shortest_period = {"name": s["name"], "period_days": s["period_days"]}

            if s.get("amplitude") and s["amplitude"] > 0:
                if largest_amplitude is None or s["amplitude"] > largest_amplitude["amplitude"]:
                    largest_amplitude = {"name": s["name"], "amplitude": s["amplitude"]}

            if s.get("max_mag") is not None:
                if brightest is None or s["max_mag"] < brightest["max_mag"]:
                    brightest = {"name": s["name"], "max_mag": s["max_mag"]}

        data = {
            "stars": stars,
            "stats": {
                "total": len(stars),
                "by_category": by_category,
                "shortest_period": shortest_period,
                "largest_amplitude": largest_amplitude,
                "brightest": brightest,
                "type_distribution": type_distribution,
            },
            "last_updated": datetime.now(timezone.utc).isoformat(),
        }

        if len(_cache) >= _MAX_CACHE:
            oldest = min(_cache, key=lambda k: _cache[k].get("expires", 0))
            del _cache[oldest]
        _cache[cache_key] = {"data": data, "expires": now + _CACHE_TTL}
        return data

    except Exception as e:
        print(f"[variable_stars] Failed: {e}")
        if cache_key in _cache:
            return _cache[cache_key]["data"]
        return {
            "error": "Service temporarily unavailable",
            "stars": [],
            "stats": {"total": 0, "by_category": {}},
            "last_updated": datetime.now(timezone.utc).isoformat(),
        }
