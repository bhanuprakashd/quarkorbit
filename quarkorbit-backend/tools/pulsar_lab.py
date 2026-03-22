"""
Pulsar Timing Lab — Real pulsar data from ATNF Pulsar Catalogue with
spin-down physics, death line analysis, and gravitational wave strain estimates.
"""

import asyncio
import math
import re
import time
from datetime import datetime, timezone

import httpx

# ── Cache ─────────────────────────────────────────────────────────────
_cache: dict = {}
_MAX_CACHE = 100
_CACHE_TTL = 3600  # 1 hour

ATNF_URL = (
    "https://www.atnf.csiro.au/research/pulsar/psrcat/proc_form.php"
)

ATNF_PARAMS = {
    "Name": "Name",
    "JName": "JName",
    "P0": "P0",
    "P1": "P1",
    "DM": "DM",
    "S1400": "S1400",
    "Age": "Age",
    "Bsurf": "Bsurf",
    "Type": "Type",
    "Dist": "Dist",
    "PBdot": "PBdot",
    "startUserDefined": "true",
    "c1_val": "",
    "c2_val": "",
    "c3_val": "",
    "c4_val": "",
    "sort_attr": "jname",
    "sort_order": "asc",
    "condition": "",
    "pulession": "short",
    "ephession": "short",
    "submit_All": "Get Ephemeris",
    "state": "query",
    "table_bottom.x": "1",
    "table_bottom.y": "1",
}

# ── Physics Constants ─────────────────────────────────────────────────
NEUTRON_STAR_MOI = 1e45       # Moment of inertia, g·cm²
DEATH_LINE_THRESHOLD = 1.7e11  # B/P² threshold in G/s²
G_CGS = 6.674e-8              # Gravitational constant, cm³/(g·s²)
C_CGS = 2.998e10              # Speed of light, cm/s
ELLIPTICITY = 1e-6             # Assumed ellipticity for GW strain
KPC_TO_CM = 3.086e21           # 1 kpc in cm


def _safe_float(val: str) -> float | None:
    """Parse a float from a string, returning None on failure."""
    if not val or val.strip() in ("", "*", "N/A", "-", "n/a"):
        return None
    try:
        cleaned = val.strip().replace("D", "e").replace("d", "e")
        return float(cleaned)
    except (ValueError, TypeError):
        return None


def _safe_str(val: str) -> str:
    """Clean a string value."""
    if not val or val.strip() in ("*", "N/A", "-"):
        return ""
    return val.strip()


def _format_age(age_yr: float | None) -> str:
    """Format age in human-readable form."""
    if age_yr is None:
        return "Unknown"
    if age_yr >= 1e9:
        return f"{age_yr / 1e9:.1f} Gyr"
    if age_yr >= 1e6:
        return f"{age_yr / 1e6:.1f} Myr"
    if age_yr >= 1e3:
        return f"{age_yr / 1e3:.1f} kyr"
    return f"{age_yr:.0f} yr"


def _format_bfield(b_gauss: float | None) -> str:
    """Format magnetic field in human-readable form."""
    if b_gauss is None or b_gauss <= 0:
        return "Unknown"
    exp = math.floor(math.log10(b_gauss))
    mantissa = b_gauss / (10 ** exp)
    return f"{mantissa:.1f}×10^{exp} G"


def _format_luminosity(lum: float | None) -> str:
    """Format spin-down luminosity."""
    if lum is None or lum <= 0:
        return "Unknown"
    exp = math.floor(math.log10(lum))
    mantissa = lum / (10 ** exp)
    return f"{mantissa:.1f}×10^{exp} erg/s"


def _classify_pulsar(period: float | None, b_field: float | None, type_str: str) -> str:
    """Classify pulsar type based on period, B-field, and catalog type."""
    type_lower = type_str.lower() if type_str else ""
    if b_field is not None and b_field > 1e14:
        return "magnetar"
    if period is not None and period < 0.03:
        return "millisecond"
    if "binary" in type_lower or "bin" in type_lower:
        return "binary"
    return "normal"


def _compute_physics(period: float | None, pdot: float | None, dist_kpc: float | None) -> dict:
    """Compute derived physical quantities for a pulsar."""
    result = {
        "frequency_hz": None,
        "characteristic_age_yr": None,
        "surface_b_field_gauss": None,
        "spin_down_luminosity_erg_s": None,
        "above_death_line": None,
        "gw_strain_estimate": None,
    }

    if period is not None and period > 0:
        result["frequency_hz"] = 1.0 / period

    if period is not None and pdot is not None and period > 0 and pdot > 0:
        # Characteristic age: τ = P / (2 * Pdot)
        tau_s = period / (2.0 * pdot)
        result["characteristic_age_yr"] = tau_s / (365.25 * 24 * 3600)

        # Surface magnetic field: B = 3.2e19 * sqrt(P * Pdot)
        result["surface_b_field_gauss"] = 3.2e19 * math.sqrt(period * pdot)

        # Spin-down luminosity: Ė = 4π² * I * Pdot / P³
        result["spin_down_luminosity_erg_s"] = (
            4.0 * math.pi ** 2 * NEUTRON_STAR_MOI * pdot / (period ** 3)
        )

        # Death line: B / P² > 1.7e11 G/s²
        b_field = result["surface_b_field_gauss"]
        if b_field is not None:
            result["above_death_line"] = (b_field / (period ** 2)) > DEATH_LINE_THRESHOLD

        # GW strain for millisecond pulsars
        freq = result["frequency_hz"]
        if freq is not None and period < 0.03 and dist_kpc is not None and dist_kpc > 0:
            d_cm = dist_kpc * KPC_TO_CM
            # h ≈ 4π² * G * I * f² * ε / (c⁴ * d)
            result["gw_strain_estimate"] = (
                4.0 * math.pi ** 2 * G_CGS * NEUTRON_STAR_MOI
                * freq ** 2 * ELLIPTICITY / (C_CGS ** 4 * d_cm)
            )

    return result


def _parse_atnf_html(html_text: str) -> list[dict]:
    """Parse the ATNF HTML response to extract pulsar data from <pre> block.

    The ATNF response embeds ``<a href="...">ref</a>&nbsp`` reference tags
    between data values.  We strip all HTML first, then parse the remaining
    tokens by pattern-matching (pulsar names start with J/B, numbers are
    identified by regex, etc.).
    """
    pulsars = []

    # Find the <pre> block containing tabular data
    pre_match = re.search(r"<pre[^>]*>(.*?)</pre>", html_text, re.DOTALL)
    if not pre_match:
        print("[pulsar_lab] No <pre> block found in ATNF response")
        return pulsars

    pre_text = pre_match.group(1)

    for line in pre_text.split("\n"):
        # Strip ALL HTML tags and &nbsp entities
        clean = re.sub(r"<[^>]+>", " ", line).replace("&nbsp", " ").replace("&amp;", "&")
        clean = re.sub(r"\s+", " ", clean).strip()

        if not clean:
            continue

        # Skip separator lines
        if clean.startswith("-"):
            continue

        # Skip header / comment / unit lines
        if clean.startswith("#"):
            continue
        if any(tok in clean for tok in ("(s)", "(cm", "(mJy)", "(Yr)", "(G)", "(kpc)", "NAME", "PSRJ")):
            continue

        parts = clean.split()
        if not parts or not parts[0].isdigit():
            continue

        # ── Identify pulsar names (tokens starting with J or B + digits) ──
        pulsar_names: list[str] = []
        for token in parts[1:]:
            if re.match(r"^[BJ]\d{4}[+-]\d", token):
                pulsar_names.append(token)

        if len(pulsar_names) >= 2:
            name = pulsar_names[0]
            jname = pulsar_names[1]
        elif len(pulsar_names) == 1:
            name = pulsar_names[0]
            jname = pulsar_names[0]
        else:
            continue  # can't identify pulsar

        # ── Collect all numeric tokens (preserving order) ─────────────────
        numbers: list[float | None] = []
        for token in parts:
            if token == "*":
                numbers.append(None)
            elif re.match(r"^-?[\d.]+([eEdD][+-]?\d+)?$", token) and not re.match(r"^[BJ]\d", token):
                val = _safe_float(token)
                if val is not None:
                    numbers.append(val)

        # First number is the row index — skip it
        nums = numbers[1:] if numbers else []

        # Assign by position — the ATNF column order after stripping refs is:
        # P0, P0_err, P1, P1_err, DM, DM_err, S1400, S1400_err, AGE, BSURF, DIST
        # (each "err" is a single integer token that also parses as a number)
        p0 = nums[0] if len(nums) > 0 else None
        p1 = nums[2] if len(nums) > 2 else None     # skip P0_err
        dm = nums[4] if len(nums) > 4 else None      # skip P1_err
        s1400 = nums[6] if len(nums) > 6 else None   # skip DM_err

        # Last number is DIST
        dist = nums[-1] if len(nums) >= 1 else None

        # AGE and BSURF are the two numbers before DIST (after S1400_err)
        age = None
        bsurf = None
        if len(nums) >= 3:
            bsurf_candidate = nums[-2]
            age_candidate = nums[-3]
            if age_candidate is not None and age_candidate > 100:
                age = age_candidate
            if bsurf_candidate is not None and bsurf_candidate > 1e6:
                bsurf = bsurf_candidate

        # ── Detect TYPE from non-numeric, non-name tokens ─────────────────
        type_keywords = ("HE", "NRAD", "RRAT", "AXP", "SGR", "BINARY", "GRP", "SNR")
        ptype_parts: list[str] = []
        for token in parts:
            upper = token.upper().strip("[](),")
            for kw in type_keywords:
                if kw in upper and not token[0].isdigit():
                    ptype_parts.append(kw)
        type_str = ",".join(ptype_parts) if ptype_parts else ""

        pulsars.append({
            "name": name,
            "jname": jname,
            "period_s": p0,
            "period_derivative": p1,
            "dm": dm,
            "flux_1400_mjy": s1400,
            "catalog_age_yr": age,
            "catalog_bsurf": bsurf,
            "type_str": type_str,
            "distance_kpc": dist,
        })

    return pulsars


async def get_pulsar_lab(search: str = None, pulsar_type: str = None) -> dict:
    """Fetch and analyze pulsar data from ATNF catalogue. Cached 1 hour."""
    cache_key = "pulsar_lab_all"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        cached = _cache[cache_key]["data"]
        return _filter_and_respond(cached["pulsars_raw"], search, pulsar_type, cached["last_updated"])

    try:
        async with httpx.AsyncClient(
            timeout=30.0,
            headers={"User-Agent": "QuarkOrbit/1.0 (pulsar timing lab)"},
            follow_redirects=True,
        ) as client:
            resp = await client.get(ATNF_URL, params=ATNF_PARAMS)
            resp.raise_for_status()
            html = resp.text

        raw_pulsars = _parse_atnf_html(html)

        if not raw_pulsars:
            print("[pulsar_lab] No pulsars parsed, returning fallback data")
            raw_pulsars = _get_fallback_pulsars()

        last_updated = datetime.now(timezone.utc).isoformat()

        if len(_cache) >= _MAX_CACHE:
            oldest = min(_cache, key=lambda k: _cache[k].get("expires", 0))
            del _cache[oldest]
        _cache[cache_key] = {
            "data": {"pulsars_raw": raw_pulsars, "last_updated": last_updated},
            "expires": now + _CACHE_TTL,
        }

        return _filter_and_respond(raw_pulsars, search, pulsar_type, last_updated)

    except Exception as e:
        print(f"[pulsar_lab] Fetch failed: {e}")
        if cache_key in _cache:
            cached = _cache[cache_key]["data"]
            return _filter_and_respond(cached["pulsars_raw"], search, pulsar_type, cached["last_updated"])

        raw_pulsars = _get_fallback_pulsars()
        last_updated = datetime.now(timezone.utc).isoformat()
        return _filter_and_respond(raw_pulsars, search, pulsar_type, last_updated)


def _filter_and_respond(raw_pulsars: list[dict], search: str | None, pulsar_type: str | None, last_updated: str) -> dict:
    """Process raw pulsars, apply filters, compute physics, and return response."""
    processed = []
    for raw in raw_pulsars:
        period = raw["period_s"]
        pdot = raw["period_derivative"]
        dist = raw["distance_kpc"]

        physics = _compute_physics(period, pdot, dist)

        # Use computed values, fall back to catalog values
        age_yr = physics["characteristic_age_yr"] if physics["characteristic_age_yr"] is not None else raw.get("catalog_age_yr")
        b_field = physics["surface_b_field_gauss"] if physics["surface_b_field_gauss"] is not None else raw.get("catalog_bsurf")

        ptype = _classify_pulsar(period, b_field, raw.get("type_str", ""))

        pulsar = {
            "name": raw["name"],
            "jname": raw["jname"],
            "period_s": period,
            "period_derivative": pdot,
            "dm": raw["dm"],
            "flux_1400_mjy": raw["flux_1400_mjy"],
            "age_yr": age_yr,
            "age_display": _format_age(age_yr),
            "b_field_gauss": b_field,
            "b_field_display": _format_bfield(b_field),
            "spin_down_luminosity_erg_s": physics["spin_down_luminosity_erg_s"],
            "spin_down_display": _format_luminosity(physics["spin_down_luminosity_erg_s"]),
            "frequency_hz": physics["frequency_hz"],
            "distance_kpc": dist,
            "type": ptype,
            "is_millisecond": ptype == "millisecond",
            "is_magnetar": ptype == "magnetar",
            "above_death_line": physics["above_death_line"],
            "gw_strain_estimate": physics["gw_strain_estimate"],
        }
        processed.append(pulsar)

    # Apply filters
    filtered = processed
    if search:
        q = search.lower()
        filtered = [
            p for p in filtered
            if q in (p["name"] or "").lower() or q in (p["jname"] or "").lower()
        ]
    if pulsar_type and pulsar_type != "all":
        filtered = [p for p in filtered if p["type"] == pulsar_type]

    # Compute stats
    by_type: dict[str, int] = {}
    fastest_period = None
    strongest_field = None
    youngest = None
    closest = None

    for p in processed:
        t = p["type"]
        by_type[t] = by_type.get(t, 0) + 1

        if p["period_s"] is not None:
            if fastest_period is None or p["period_s"] < fastest_period["period_s"]:
                fastest_period = p

        if p["b_field_gauss"] is not None:
            if strongest_field is None or p["b_field_gauss"] > strongest_field["b_field_gauss"]:
                strongest_field = p

        if p["age_yr"] is not None:
            if youngest is None or p["age_yr"] < youngest["age_yr"]:
                youngest = p

        if p["distance_kpc"] is not None:
            if closest is None or p["distance_kpc"] < closest["distance_kpc"]:
                closest = p

    stats = {
        "total": len(processed),
        "filtered": len(filtered),
        "by_type": by_type,
        "fastest_period_ms": round(fastest_period["period_s"] * 1000, 4) if fastest_period and fastest_period["period_s"] else None,
        "fastest_name": fastest_period["jname"] if fastest_period else None,
        "strongest_field": {
            "name": strongest_field["jname"],
            "b_field_display": strongest_field["b_field_display"],
        } if strongest_field else None,
        "youngest": {
            "name": youngest["jname"],
            "age_display": youngest["age_display"],
        } if youngest else None,
        "closest": {
            "name": closest["jname"],
            "distance_kpc": closest["distance_kpc"],
        } if closest else None,
    }

    return {
        "pulsars": filtered,
        "stats": stats,
        "last_updated": last_updated,
    }


def _get_fallback_pulsars() -> list[dict]:
    """Return well-known pulsars as fallback data when ATNF is unavailable."""
    return [
        {"name": "B0531+21", "jname": "J0534+2200", "period_s": 0.0334, "period_derivative": 4.21e-13, "dm": 56.77, "flux_1400_mjy": 14.0, "catalog_age_yr": 1260, "catalog_bsurf": 3.78e12, "type_str": "", "distance_kpc": 2.0},
        {"name": "B0833-45", "jname": "J0835-4510", "period_s": 0.0893, "period_derivative": 1.25e-13, "dm": 67.97, "flux_1400_mjy": 1100.0, "catalog_age_yr": 11300, "catalog_bsurf": 3.38e12, "type_str": "", "distance_kpc": 0.28},
        {"name": "B1937+21", "jname": "J1939+2134", "period_s": 0.001558, "period_derivative": 1.05e-19, "dm": 71.04, "flux_1400_mjy": 16.0, "catalog_age_yr": 2.35e8, "catalog_bsurf": 4.1e8, "type_str": "", "distance_kpc": 3.6},
        {"name": "B1919+21", "jname": "J1921+2153", "period_s": 1.3373, "period_derivative": 1.35e-15, "dm": 12.44, "flux_1400_mjy": 30.0, "catalog_age_yr": 1.57e7, "catalog_bsurf": 1.36e12, "type_str": "", "distance_kpc": 0.77},
        {"name": "B0950+08", "jname": "J0953+0755", "period_s": 0.2531, "period_derivative": 2.29e-16, "dm": 2.97, "flux_1400_mjy": 400.0, "catalog_age_yr": 1.75e7, "catalog_bsurf": 2.44e11, "type_str": "", "distance_kpc": 0.26},
        {"name": "B1257+12", "jname": "J1300+1240", "period_s": 0.006219, "period_derivative": 1.14e-19, "dm": 10.18, "flux_1400_mjy": 2.0, "catalog_age_yr": 8.65e8, "catalog_bsurf": 8.5e8, "type_str": "", "distance_kpc": 0.7},
        {"name": "B0329+54", "jname": "J0332+5434", "period_s": 0.7145, "period_derivative": 2.05e-15, "dm": 26.76, "flux_1400_mjy": 1500.0, "catalog_age_yr": 5.53e6, "catalog_bsurf": 1.22e12, "type_str": "", "distance_kpc": 1.0},
        {"name": "B0355+54", "jname": "J0358+5413", "period_s": 0.1564, "period_derivative": 4.4e-15, "dm": 57.14, "flux_1400_mjy": 50.0, "catalog_age_yr": 5.64e5, "catalog_bsurf": 8.4e11, "type_str": "", "distance_kpc": 1.0},
        {"name": "B1821-24", "jname": "J1824-2452A", "period_s": 0.003054, "period_derivative": 1.62e-18, "dm": 119.86, "flux_1400_mjy": 2.3, "catalog_age_yr": 2.99e7, "catalog_bsurf": 2.24e9, "type_str": "", "distance_kpc": 5.5},
        {"name": "B1913+16", "jname": "J1915+1606", "period_s": 0.059, "period_derivative": 8.63e-18, "dm": 168.77, "flux_1400_mjy": 4.0, "catalog_age_yr": 1.08e8, "catalog_bsurf": 2.28e10, "type_str": "Binary", "distance_kpc": 7.13},
        {"name": "B0540-69", "jname": "J0540-6919", "period_s": 0.0506, "period_derivative": 4.79e-13, "dm": 146.5, "flux_1400_mjy": 0.6, "catalog_age_yr": 1670, "catalog_bsurf": 4.98e12, "type_str": "", "distance_kpc": 49.7},
        {"name": "B1509-58", "jname": "J1513-5908", "period_s": 0.1514, "period_derivative": 1.53e-12, "dm": 252.5, "flux_1400_mjy": 1.0, "catalog_age_yr": 1570, "catalog_bsurf": 1.54e13, "type_str": "", "distance_kpc": 4.4},
        {"name": "SGR1806-20", "jname": "J1808-2024", "period_s": 7.548, "period_derivative": 7.5e-10, "dm": None, "flux_1400_mjy": None, "catalog_age_yr": 160, "catalog_bsurf": 2.4e15, "type_str": "", "distance_kpc": 8.7},
        {"name": "SGR1900+14", "jname": "J1907+0919", "period_s": 5.199, "period_derivative": 9.2e-11, "dm": None, "flux_1400_mjy": None, "catalog_age_yr": 900, "catalog_bsurf": 7.0e14, "type_str": "", "distance_kpc": 12.5},
        {"name": "B1620-26", "jname": "J1623-2631", "period_s": 0.01108, "period_derivative": 8.63e-18, "dm": 62.86, "flux_1400_mjy": 2.0, "catalog_age_yr": 2.04e7, "catalog_bsurf": 9.9e8, "type_str": "Binary", "distance_kpc": 1.8},
        {"name": "B0656+14", "jname": "J0659+1414", "period_s": 0.3849, "period_derivative": 5.5e-14, "dm": 14.0, "flux_1400_mjy": 5.0, "catalog_age_yr": 1.11e5, "catalog_bsurf": 4.66e12, "type_str": "", "distance_kpc": 0.29},
        {"name": "B2127+11C", "jname": "J2129+1210C", "period_s": 0.03053, "period_derivative": 4.99e-18, "dm": 67.23, "flux_1400_mjy": 0.3, "catalog_age_yr": 9.69e7, "catalog_bsurf": 1.25e10, "type_str": "Binary", "distance_kpc": 10.0},
        {"name": "B1534+12", "jname": "J1537+1155", "period_s": 0.03790, "period_derivative": 2.42e-18, "dm": 11.62, "flux_1400_mjy": 7.0, "catalog_age_yr": 2.48e8, "catalog_bsurf": 9.68e9, "type_str": "Binary", "distance_kpc": 1.02},
        {"name": "B0037+56", "jname": "J0040+5716", "period_s": 1.1182, "period_derivative": 3.15e-16, "dm": 92.51, "flux_1400_mjy": 3.0, "catalog_age_yr": 5.62e7, "catalog_bsurf": 6.0e11, "type_str": "", "distance_kpc": 3.2},
        {"name": "B2334+61", "jname": "J2337+6151", "period_s": 0.4953, "period_derivative": 1.93e-13, "dm": 58.41, "flux_1400_mjy": 14.0, "catalog_age_yr": 4.07e4, "catalog_bsurf": 9.9e12, "type_str": "", "distance_kpc": 2.46},
    ]
