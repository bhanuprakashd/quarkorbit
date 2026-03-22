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

# ── Curated fallback (real supernovae when APIs are down) ────────────
_CURATED_SUPERNOVAE = [
    {"name": "SN 2024ggi", "type": "II", "ra": "174.14", "dec": "-29.87", "redshift": 0.0024, "peak_mag": 11.2, "host": "NGC 3621", "date": "2024/04/11", "discoverer": "ATLAS"},
    {"name": "SN 2023ixf", "type": "II", "ra": "210.91", "dec": "54.31", "redshift": 0.0008, "peak_mag": 10.8, "host": "M101", "date": "2023/05/19", "discoverer": "K. Itagaki"},
    {"name": "SN 2022hrs", "type": "Ia", "ra": "186.27", "dec": "15.98", "redshift": 0.0054, "peak_mag": 12.4, "host": "NGC 4647", "date": "2022/04/16", "discoverer": "K. Itagaki"},
    {"name": "SN 2021aefx", "type": "Ia", "ra": "64.63", "dec": "-36.73", "redshift": 0.0049, "peak_mag": 12.0, "host": "NGC 1566", "date": "2021/11/12", "discoverer": "ATLAS"},
    {"name": "SN 2020jfo", "type": "II", "ra": "185.52", "dec": "4.48", "redshift": 0.0051, "peak_mag": 13.5, "host": "M61", "date": "2020/05/06", "discoverer": "ZTF"},
    {"name": "SN 2019ehk", "type": "Ib", "ra": "185.73", "dec": "4.48", "redshift": 0.005, "peak_mag": 14.7, "host": "M100", "date": "2019/04/29", "discoverer": "J. Burke"},
    {"name": "SN 2018oh", "type": "Ia", "ra": "130.02", "dec": "19.35", "redshift": 0.011, "peak_mag": 14.3, "host": "UGC 4780", "date": "2018/01/19", "discoverer": "K2/KEGS"},
    {"name": "SN 2017eaw", "type": "IIP", "ra": "308.28", "dec": "60.19", "redshift": 0.001, "peak_mag": 12.8, "host": "NGC 6946", "date": "2017/05/14", "discoverer": "P. Wiggins"},
    {"name": "SN 2017ein", "type": "Ic", "ra": "196.29", "dec": "35.91", "redshift": 0.0027, "peak_mag": 15.9, "host": "NGC 3938", "date": "2017/05/25", "discoverer": "R. Arbour"},
    {"name": "SN 2014J", "type": "Ia", "ra": "148.93", "dec": "69.67", "redshift": 0.0007, "peak_mag": 10.5, "host": "M82", "date": "2014/01/21", "discoverer": "S. Fossey"},
    {"name": "SN 2013ej", "type": "IIP", "ra": "24.17", "dec": "15.76", "redshift": 0.0022, "peak_mag": 12.5, "host": "M74", "date": "2013/07/25", "discoverer": "LOSS"},
    {"name": "SN 2012aw", "type": "IIP", "ra": "160.99", "dec": "11.67", "redshift": 0.0025, "peak_mag": 12.6, "host": "M95", "date": "2012/03/16", "discoverer": "P. Fagotti"},
    {"name": "SN 2011fe", "type": "Ia", "ra": "210.77", "dec": "54.27", "redshift": 0.0008, "peak_mag": 10.0, "host": "M101", "date": "2011/08/24", "discoverer": "PTF"},
    {"name": "SN 2011dh", "type": "IIb", "ra": "202.52", "dec": "47.17", "redshift": 0.0015, "peak_mag": 12.1, "host": "M51", "date": "2011/05/31", "discoverer": "A. Riou"},
    {"name": "SN 2010jl", "type": "IIn", "ra": "145.72", "dec": "9.49", "redshift": 0.0107, "peak_mag": 13.5, "host": "UGC 5189A", "date": "2010/11/03", "discoverer": "J. Newton"},
    {"name": "SN 2009ip", "type": "IIn", "ra": "338.36", "dec": "-28.76", "redshift": 0.006, "peak_mag": 14.2, "host": "NGC 7259", "date": "2009/08/26", "discoverer": "LOSS"},
    {"name": "SN 2008D", "type": "Ib", "ra": "143.44", "dec": "33.09", "redshift": 0.0065, "peak_mag": 17.6, "host": "NGC 2770", "date": "2008/01/09", "discoverer": "Swift XRT"},
    {"name": "SN 2006gy", "type": "IIn", "ra": "35.31", "dec": "41.51", "redshift": 0.019, "peak_mag": 15.2, "host": "NGC 1260", "date": "2006/09/18", "discoverer": "LOSS/TNS"},
    {"name": "SN 2005cs", "type": "IIP", "ra": "202.47", "dec": "47.18", "redshift": 0.0015, "peak_mag": 14.5, "host": "M51", "date": "2005/06/28", "discoverer": "W. Kloehr"},
    {"name": "SN 2004dj", "type": "IIP", "ra": "114.32", "dec": "65.60", "redshift": 0.0008, "peak_mag": 11.2, "host": "NGC 2403", "date": "2004/07/31", "discoverer": "K. Itagaki"},
    {"name": "SN 2003fg", "type": "Ia", "ra": "220.39", "dec": "52.22", "redshift": 0.244, "peak_mag": 21.1, "host": "Anonymous", "date": "2003/09", "discoverer": "SNLS"},
    {"name": "SN 2002cx", "type": "Ia-pec", "ra": "200.17", "dec": "12.38", "redshift": 0.0235, "peak_mag": 17.6, "host": "CGCG 044-035", "date": "2002/05/12", "discoverer": "W. Li"},
    {"name": "SN 1999em", "type": "IIP", "ra": "67.85", "dec": "-2.86", "redshift": 0.0024, "peak_mag": 13.5, "host": "NGC 1637", "date": "1999/10/29", "discoverer": "LOSS"},
    {"name": "SN 1998bw", "type": "Ic-BL", "ra": "292.81", "dec": "-52.63", "redshift": 0.0085, "peak_mag": 13.8, "host": "ESO 184-G82", "date": "1998/04/25", "discoverer": "GRB 980425"},
    {"name": "SN 1998S", "type": "IIn", "ra": "177.18", "dec": "47.49", "redshift": 0.003, "peak_mag": 12.2, "host": "NGC 3877", "date": "1998/03/02", "discoverer": "Z. Wan"},
    {"name": "SN 1994I", "type": "Ic", "ra": "202.47", "dec": "47.20", "redshift": 0.0015, "peak_mag": 13.5, "host": "M51", "date": "1994/04/02", "discoverer": "Puckett/Armstrong"},
    {"name": "SN 1993J", "type": "IIb", "ra": "148.85", "dec": "69.02", "redshift": 0.00012, "peak_mag": 10.8, "host": "M81", "date": "1993/03/28", "discoverer": "F. Garcia"},
    {"name": "SN 1987A", "type": "II-pec", "ra": "83.87", "dec": "-69.27", "redshift": 0.0009, "peak_mag": 3.0, "host": "LMC", "date": "1987/02/24", "discoverer": "Shelton/Duhalde"},
    {"name": "SN 1885A", "type": "Ia-pec", "ra": "10.68", "dec": "41.27", "redshift": 0.001, "peak_mag": 6.3, "host": "M31", "date": "1885/08/20", "discoverer": "E. Hartwig"},
    {"name": "SN 1054", "type": "II", "ra": "83.63", "dec": "22.01", "redshift": 0.0005, "peak_mag": -6.0, "host": "Milky Way", "date": "1054/07/04", "discoverer": "Chinese/Arab astronomers"},
]


def _build_curated_fallback() -> list[dict]:
    """Build supernova list from curated real data."""
    M_ABS = -19.3  # Type Ia absolute magnitude
    results = []
    for sn in _CURATED_SUPERNOVAE:
        z = sn["redshift"]
        peak_mag = sn["peak_mag"]

        # Distance from redshift (Hubble law)
        d_mpc = (z * SPEED_OF_LIGHT_KMS) / 70.0 if z > 0 else None

        # Absolute magnitude
        abs_mag = None
        if d_mpc and d_mpc > 0:
            abs_mag = round(peak_mag - 5 * math.log10(d_mpc * 1e6) + 5, 2)

        # Lookback time
        lookback = round(d_mpc * 3.26, 1) if d_mpc and d_mpc > 0 else None

        # Classification group
        sn_type = sn["type"]
        if "Ia" in sn_type:
            group = "Thermonuclear"
            energy = "~1.0 x 10^44 J (standard candle)"
        elif sn_type in ("Ib", "Ic", "Ic-BL") or "Ib" in sn_type or "Ic" in sn_type:
            group = "Core-collapse (stripped)"
            energy = "~1.0 x 10^44 J"
        else:
            group = "Core-collapse"
            energy = "~3.0 x 10^43 J (typical)"

        results.append({
            "name": sn["name"],
            "type": sn_type,
            "classification_group": group,
            "ra": float(sn["ra"]) if sn["ra"] else None,
            "dec": float(sn["dec"]) if sn["dec"] else None,
            "redshift": z,
            "distance_mpc": round(d_mpc, 2) if d_mpc else None,
            "peak_magnitude": peak_mag,
            "absolute_magnitude": abs_mag,
            "peak_date": None,
            "peak_band": None,
            "host_galaxy": sn["host"],
            "discovery_date": sn["date"],
            "discoverer": sn["discoverer"],
            "lookback_time_myr": lookback,
            "energy_estimate": energy,
            "ai_analysis": None,
        })
    results.sort(key=lambda s: s["discovery_date"] or "", reverse=True)
    return results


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

            # Curated fallback if both APIs are down
            if not supernovae:
                print("[supernova_tracker] Both APIs failed, using curated dataset")
                supernovae = _build_curated_fallback()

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
