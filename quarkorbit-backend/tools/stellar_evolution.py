"""
Stellar Evolution Engine — Real star data from SIMBAD TAP
with derived astrophysical parameters, HR diagram placement,
lifecycle prediction, and stellar fate determination.

Data source: SIMBAD TAP (public, no auth required).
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

SIMBAD_TAP_URL = "https://simbad.cds.unistra.fr/simbad/sim-tap/sync"
T_SUN = 5778.0        # Solar effective temperature (K)
M_V_SUN = 4.83        # Solar absolute V magnitude
L_SUN = 3.828e26      # Solar luminosity (W)
R_SUN = 6.957e8       # Solar radius (m)

# Spectral class temperature ranges (midpoints for subclasses)
SPECTRAL_TEMP = {
    "O": {"range": (30000, 50000), "mid": 40000, "color": "#5599ff"},
    "B": {"range": (10000, 30000), "mid": 20000, "color": "#aaccff"},
    "A": {"range": (7500, 10000), "mid": 8750, "color": "#ffffff"},
    "F": {"range": (6000, 7500), "mid": 6750, "color": "#ffffcc"},
    "G": {"range": (5200, 6000), "mid": 5600, "color": "#ffff44"},
    "K": {"range": (3700, 5200), "mid": 4450, "color": "#ffaa33"},
    "M": {"range": (2400, 3700), "mid": 3050, "color": "#ff4422"},
}

# Luminosity class labels
LUM_CLASS_LABELS = {
    "I": "Supergiant",
    "Ia": "Luminous Supergiant",
    "Iab": "Intermediate Supergiant",
    "Ib": "Less Luminous Supergiant",
    "II": "Bright Giant",
    "III": "Giant",
    "IV": "Subgiant",
    "V": "Main Sequence Dwarf",
}


def _safe_float(val, default=None):
    """Safely convert a value to float."""
    if val is None:
        return default
    try:
        f = float(val)
        return default if (math.isnan(f) or math.isinf(f)) else f
    except (ValueError, TypeError):
        return default


def _safe_str(val, default=""):
    """Safely convert a value to string."""
    if val is None:
        return default
    return str(val).strip() or default


def _parse_spectral_class(sp_type: str) -> str:
    """Extract the main spectral class letter (O, B, A, F, G, K, M)."""
    if not sp_type:
        return ""
    sp = sp_type.strip()
    for ch in sp:
        if ch in SPECTRAL_TEMP:
            return ch
    return ""


def _parse_subclass_number(sp_type: str) -> float:
    """Extract subclass number (e.g., G2 -> 2, K5 -> 5)."""
    if not sp_type or len(sp_type) < 2:
        return 5.0  # default midpoint
    sp = sp_type.strip()
    main_idx = -1
    for i, ch in enumerate(sp):
        if ch in SPECTRAL_TEMP:
            main_idx = i
            break
    if main_idx < 0 or main_idx + 1 >= len(sp):
        return 5.0
    try:
        return float(sp[main_idx + 1])
    except ValueError:
        return 5.0


def _parse_luminosity_class(sp_type: str) -> str:
    """Extract Roman numeral luminosity class from spectral type string."""
    if not sp_type:
        return ""
    sp = sp_type.strip()
    # Look for Roman numerals after the spectral class + subclass
    for lc in ["Iab", "Ia", "Ib", "II", "III", "IV", "V"]:
        if lc in sp:
            return lc
    return ""


def _temperature_from_spectral(sp_type: str) -> float:
    """Estimate effective temperature from spectral type."""
    sp_class = _parse_spectral_class(sp_type)
    if sp_class not in SPECTRAL_TEMP:
        return 5600.0  # default solar

    t_range = SPECTRAL_TEMP[sp_class]["range"]
    subclass = _parse_subclass_number(sp_type)
    # Subclass 0 = hottest in class, 9 = coolest
    fraction = subclass / 9.0
    return t_range[0] + (t_range[1] - t_range[0]) * (1 - fraction)


def _evolutionary_stage(lum_class: str, mass_solar: float, luminosity_solar: float) -> str:
    """Determine evolutionary stage from luminosity class and stellar parameters."""
    if lum_class:
        label = LUM_CLASS_LABELS.get(lum_class, "")
        if label:
            return label

    # Estimate from luminosity/mass ratio
    if luminosity_solar is not None and mass_solar is not None and mass_solar > 0:
        l_m_ratio = luminosity_solar / mass_solar
        if l_m_ratio > 10000:
            return "Supergiant"
        elif l_m_ratio > 100:
            return "Giant"
        elif l_m_ratio > 10:
            return "Subgiant"
        else:
            return "Main Sequence Dwarf"

    return "Main Sequence Dwarf"


def _stellar_fate(mass_solar: float) -> dict:
    """Predict the ultimate fate of a star based on its mass."""
    if mass_solar is None or mass_solar <= 0:
        return {"fate": "Unknown", "description": "Insufficient data", "remnant": "Unknown"}

    if mass_solar < 0.08:
        return {
            "fate": "Brown Dwarf Cooling",
            "description": "Below hydrogen fusion threshold. Will slowly cool and fade over trillions of years.",
            "remnant": "Brown Dwarf",
            "color": "#8b6914",
        }
    elif mass_solar < 0.5:
        return {
            "fate": "Helium White Dwarf",
            "description": "Red dwarf with convective mixing. Will exhaust hydrogen over trillions of years, becoming a helium white dwarf.",
            "remnant": "White Dwarf",
            "color": "#00d4ff",
        }
    elif mass_solar < 8:
        return {
            "fate": "Planetary Nebula + White Dwarf",
            "description": "Will expand into a red giant, shed outer layers as a planetary nebula, leaving a carbon-oxygen white dwarf.",
            "remnant": "White Dwarf",
            "color": "#00d4ff",
        }
    elif mass_solar < 20:
        return {
            "fate": "Type II Supernova + Neutron Star",
            "description": "Will undergo core collapse supernova. The degenerate core forms a neutron star (pulsar).",
            "remnant": "Neutron Star",
            "color": "#7c3aed",
        }
    else:
        return {
            "fate": "Supernova/Hypernova + Black Hole",
            "description": "Massive star will end in a spectacular supernova or hypernova. Core collapses beyond the neutron degeneracy limit to form a stellar black hole.",
            "remnant": "Black Hole",
            "color": "#ef4444",
        }


def _remaining_lifetime_factor(stage: str) -> float:
    """Fraction of main sequence lifetime remaining based on evolutionary stage."""
    stage_lower = stage.lower()
    if "supergiant" in stage_lower:
        return 0.01
    elif "giant" in stage_lower and "sub" not in stage_lower:
        return 0.05
    elif "subgiant" in stage_lower:
        return 0.15
    elif "main sequence" in stage_lower or "dwarf" in stage_lower:
        return 0.5  # assume mid-life on average
    return 0.5


def _process_star(rec: dict) -> dict:
    """Process a single star record into full astrophysical parameters."""
    name = _safe_str(rec.get("main_id"))
    ra = _safe_float(rec.get("ra"))
    dec = _safe_float(rec.get("dec"))
    sp_type = _safe_str(rec.get("sp_type"))
    plx = _safe_float(rec.get("plx_value"))
    rv = _safe_float(rec.get("rvz_radvel"))

    # Distance from parallax
    distance_pc = None
    if plx is not None and plx > 0:
        distance_pc = 1000.0 / plx

    # Temperature from spectral type
    sp_class = _parse_spectral_class(sp_type)
    temperature_k = _temperature_from_spectral(sp_type)

    # Estimate luminosity from spectral type + luminosity class (no flux data available)
    # Use Stefan-Boltzmann-based estimates from spectral class
    lum_class = _parse_luminosity_class(sp_type)
    luminosity_solar = None
    abs_mag = None
    b_v = None

    # Estimate absolute magnitude from spectral type + luminosity class
    _sp_abs_mag_v = {"O": -5.0, "B": -1.5, "A": 1.0, "F": 2.5, "G": 4.5, "K": 6.5, "M": 10.0}
    if sp_class in _sp_abs_mag_v:
        abs_mag = _sp_abs_mag_v[sp_class]
        # Adjust for luminosity class
        if lum_class in ("Ia", "Iab", "Ib", "I"):
            abs_mag = min(abs_mag, -6.0)
        elif lum_class == "II":
            abs_mag = min(abs_mag, -3.0)
        elif lum_class == "III":
            abs_mag = min(abs_mag, -0.5)
        elif lum_class == "IV":
            abs_mag = min(abs_mag, abs_mag - 1.0)
        # Luminosity from absolute magnitude
        luminosity_solar = 10 ** ((M_V_SUN - abs_mag) / 2.5)

    # Mass estimate from luminosity (main sequence relation)
    mass_solar = None
    if luminosity_solar is not None and luminosity_solar > 0:
        # L ∝ M^3.5 for main sequence → M ∝ L^(1/3.5)
        mass_solar = luminosity_solar ** (1.0 / 3.5)
        # Clamp to reasonable range
        mass_solar = max(0.08, min(mass_solar, 150.0))

    # Radius estimate: L = 4π R² σ T⁴ → R/R☉ = (L/L☉)^0.5 * (T☉/T)²
    radius_solar = None
    if luminosity_solar is not None and temperature_k is not None and temperature_k > 0:
        radius_solar = math.sqrt(luminosity_solar) * (T_SUN / temperature_k) ** 2

    # Main sequence lifetime: t_ms ≈ M^(-2.5) * 10^10 years
    ms_lifetime_yr = None
    if mass_solar is not None and mass_solar > 0:
        ms_lifetime_yr = (mass_solar ** (-2.5)) * 1e10

    # Evolutionary stage
    stage = _evolutionary_stage(lum_class, mass_solar, luminosity_solar)

    # Stellar fate
    fate_info = _stellar_fate(mass_solar)

    # Remaining lifetime estimate
    remaining_yr = None
    if ms_lifetime_yr is not None:
        factor = _remaining_lifetime_factor(stage)
        remaining_yr = ms_lifetime_yr * factor

    # Surface gravity log(g) estimate: g ∝ M/R²
    log_g = None
    if mass_solar is not None and radius_solar is not None and radius_solar > 0:
        g_ratio = mass_solar / (radius_solar ** 2)
        log_g = math.log10(g_ratio) + 4.44  # solar log(g) ≈ 4.44

    return {
        "name": name,
        "ra": round(ra, 4) if ra is not None else None,
        "dec": round(dec, 4) if dec is not None else None,
        "spectral_type": sp_type,
        "spectral_class": sp_class,
        "luminosity_class": lum_class or None,
        "distance_pc": round(distance_pc, 2) if distance_pc is not None else None,
        "apparent_magnitude": None,
        "absolute_magnitude": round(abs_mag, 2) if abs_mag is not None else None,
        "luminosity_solar": round(luminosity_solar, 4) if luminosity_solar is not None else None,
        "temperature_k": round(temperature_k, 0) if temperature_k is not None else None,
        "mass_solar": round(mass_solar, 3) if mass_solar is not None else None,
        "radius_solar": round(radius_solar, 3) if radius_solar is not None else None,
        "b_v_color": round(b_v, 3) if b_v is not None else None,
        "radial_velocity_km_s": round(rv, 2) if rv is not None else None,
        "log_g": round(log_g, 2) if log_g is not None else None,
        "main_sequence_lifetime_yr": round(ms_lifetime_yr, 0) if ms_lifetime_yr is not None else None,
        "evolutionary_stage": stage,
        "stellar_fate": fate_info.get("fate", "Unknown"),
        "fate_description": fate_info.get("description", ""),
        "remnant": fate_info.get("remnant", "Unknown"),
        "fate_color": fate_info.get("color", "#606070"),
        "remaining_lifetime_yr": round(remaining_yr, 0) if remaining_yr is not None else None,
        "spectral_color": SPECTRAL_TEMP.get(sp_class, {}).get("color", "#ffffff"),
        "ai_analysis": None,
    }


# Curated famous O/B/A stars to ensure hot-star representation on the HR diagram.
# Nearby-star queries are dominated by K/M dwarfs, so these are merged in.
_CURATED_HOT_STARS: list[dict] = [
    {"main_id": "* alf Ori",   "ra": 88.7929,  "dec": 7.4070,   "sp_type": "M1-2Ia-Iab", "plx_value": 4.51,   "rvz_radvel": 21.91},   # Betelgeuse
    {"main_id": "* bet Ori",   "ra": 78.6345,  "dec": -8.2016,  "sp_type": "B8Ia",        "plx_value": 3.78,   "rvz_radvel": 17.80},   # Rigel
    {"main_id": "* alf CMa",   "ra": 101.2872, "dec": -16.7161, "sp_type": "A1V",         "plx_value": 379.21, "rvz_radvel": -5.50},   # Sirius
    {"main_id": "* alf Lyr",   "ra": 279.2347, "dec": 38.7837,  "sp_type": "A0V",         "plx_value": 130.23, "rvz_radvel": -13.90},  # Vega
    {"main_id": "* alf Vir",   "ra": 201.2983, "dec": -11.1614, "sp_type": "B1III-IV",    "plx_value": 13.06,  "rvz_radvel": 1.00},    # Spica
    {"main_id": "* zet Ori A", "ra": 85.1897,  "dec": -1.9426,  "sp_type": "O9.5Ib",      "plx_value": 4.43,   "rvz_radvel": 18.50},   # Alnitak
    {"main_id": "* del Ori A", "ra": 83.0017,  "dec": -0.2991,  "sp_type": "O9.5II",      "plx_value": 4.71,   "rvz_radvel": 16.00},   # Mintaka
    {"main_id": "* zet Pup",   "ra": 120.8962, "dec": -40.0033, "sp_type": "O4If",        "plx_value": 3.01,   "rvz_radvel": -24.00},  # Naos
    {"main_id": "* tet01 Ori C","ra": 83.8186, "dec": -5.3897,  "sp_type": "O6Vp",        "plx_value": 2.54,   "rvz_radvel": 25.00},   # Theta1 Ori C
    {"main_id": "* alf Eri",   "ra": 24.4285,  "dec": -57.2367, "sp_type": "B6Vep",       "plx_value": 22.68,  "rvz_radvel": 16.00},   # Achernar
    {"main_id": "* alf Leo",   "ra": 152.0930, "dec": 11.9672,  "sp_type": "B8IVn",       "plx_value": 41.13,  "rvz_radvel": 5.90},    # Regulus
    {"main_id": "* gam Ori",   "ra": 81.2828,  "dec": 6.3497,   "sp_type": "B2III",       "plx_value": 12.92,  "rvz_radvel": 18.20},   # Bellatrix
    {"main_id": "* eps Ori",   "ra": 84.0534,  "dec": -1.2019,  "sp_type": "B0Ia",        "plx_value": 1.65,   "rvz_radvel": 25.90},   # Alnilam
    {"main_id": "* bet Cen",   "ra": 210.9557, "dec": -60.3730, "sp_type": "B1III",       "plx_value": 6.21,   "rvz_radvel": 5.90},    # Hadar
    {"main_id": "* alf1 Cru",  "ra": 186.6496, "dec": -63.0990, "sp_type": "B0.5IV",      "plx_value": 10.13,  "rvz_radvel": -11.20},  # Acrux
]


async def _fetch_simbad_stars(client: httpx.AsyncClient) -> list[dict]:
    """Fetch nearby stars with spectral types from SIMBAD TAP, plus curated hot stars."""
    query = (
        "SELECT TOP 150 main_id, ra, dec, sp_type, plx_value, rvz_radvel "
        "FROM basic "
        "WHERE sp_type IS NOT NULL AND plx_value IS NOT NULL "
        "AND plx_value > 0 "
        "ORDER BY plx_value DESC"
    )
    try:
        resp = await client.get(
            SIMBAD_TAP_URL,
            params={
                "request": "doQuery",
                "lang": "adql",
                "format": "json",
                "query": query,
            },
            timeout=15.0,
        )
        resp.raise_for_status()
        data = resp.json()
        rows = data.get("data", [])
        columns = [c.get("name", "").lower() for c in data.get("metadata", [])]

        results = []
        for row in rows:
            rec = dict(zip(columns, row))
            results.append(rec)

        # Merge curated hot stars, avoiding duplicates by main_id
        existing_ids = {r.get("main_id", "").strip().lower() for r in results}
        for star in _CURATED_HOT_STARS:
            if star["main_id"].strip().lower() not in existing_ids:
                results.append(star)
                existing_ids.add(star["main_id"].strip().lower())

        return results
    except Exception as e:
        print(f"[stellar_evolution] SIMBAD fetch failed: {e}")
        # Return curated stars as fallback so the tool is never empty
        return list(_CURATED_HOT_STARS)


async def _ai_analyze_stars(stars: list[dict]) -> list[dict]:
    """Use OpenRouter to analyze the most interesting stars."""
    api_key = os.environ.get("OPENROUTER_API_KEY")
    model = os.environ.get("OPENROUTER_MODEL", "google/gemini-2.0-flash-001")
    if not api_key or not stars:
        return stars

    # Pick the 5 most interesting stars (extreme mass, temperature, or evolved)
    interesting = sorted(
        [s for s in stars if s.get("mass_solar") is not None],
        key=lambda s: abs(
            (s.get("mass_solar") or 1) * (1 if s.get("evolutionary_stage", "").lower() != "main sequence dwarf" else 0.1)
            + (s.get("luminosity_solar") or 1) * 0.001
        ),
        reverse=True,
    )[:5]

    if not interesting:
        return stars

    interesting_names = {s["name"] for s in interesting}

    prompt_lines = []
    for s in interesting:
        prompt_lines.append(
            f"- {s['name']}: {s['spectral_type']}, "
            f"T={s.get('temperature_k', '?')}K, M={s.get('mass_solar', '?')}M☉, "
            f"L={s.get('luminosity_solar', '?')}L☉, R={s.get('radius_solar', '?')}R☉, "
            f"stage={s.get('evolutionary_stage', '?')}, fate={s.get('stellar_fate', '?')}, "
            f"d={s.get('distance_pc', '?')}pc"
        )

    prompt = (
        "You are an astrophysicist. For each star below, provide a 2-3 sentence analysis "
        "covering what makes it scientifically interesting, its current evolutionary state, "
        "and any notable characteristics. Be concise and technical.\n\n"
        + "\n".join(prompt_lines)
        + "\n\nRespond as a JSON object mapping star name to analysis string. "
        "Example: {\"Proxima Centauri\": \"analysis text...\"}"
    )

    try:
        async with httpx.AsyncClient(timeout=20.0) as ai_client:
            resp = await ai_client.post(
                "https://openrouter.ai/api/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": model,
                    "messages": [{"role": "user", "content": prompt}],
                    "max_tokens": 1000,
                    "temperature": 0.3,
                },
            )
            resp.raise_for_status()
            content = resp.json()["choices"][0]["message"]["content"]

            # Parse JSON from response
            import json
            # Try to extract JSON from markdown code block
            start = content.find("{")
            end = content.rfind("}") + 1
            if start >= 0 and end > start:
                content = content[start:end]
            analyses = json.loads(content)

            # Apply analyses to stars
            for star in stars:
                if star["name"] in analyses:
                    star["ai_analysis"] = analyses[star["name"]]

    except Exception as e:
        print(f"[stellar_evolution] AI analysis failed: {e}")

    return stars


async def get_stellar_evolution(
    search: str = None,
    spectral_class: str = None,
) -> dict:
    """
    Stellar Evolution Engine — real star data with lifecycle prediction.

    Args:
        search: Filter by star name (case-insensitive substring match)
        spectral_class: Filter by spectral class letter (O/B/A/F/G/K/M)
    """
    cache_key = f"stellar_{search}_{spectral_class}"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    try:
        async with httpx.AsyncClient(
            headers={"User-Agent": "QuarkOrbit/1.0 (stellar evolution engine)"},
        ) as client:
            raw_stars = await _fetch_simbad_stars(client)

        # Process all stars
        stars = [_process_star(rec) for rec in raw_stars]

        # Filter out stars with no spectral class
        stars = [s for s in stars if s["spectral_class"]]

        # AI analysis (before filtering so we analyze the best stars)
        stars = await _ai_analyze_stars(stars)

        # Apply filters
        if search:
            search_lower = search.lower()
            stars = [s for s in stars if search_lower in s["name"].lower()]

        if spectral_class:
            sc_upper = spectral_class.upper()
            stars = [s for s in stars if s["spectral_class"] == sc_upper]

        # Build HR diagram data
        hr_diagram = []
        for s in stars:
            if s.get("temperature_k") and s.get("luminosity_solar"):
                hr_diagram.append({
                    "name": s["name"],
                    "temperature_k": s["temperature_k"],
                    "luminosity_solar": s["luminosity_solar"],
                    "spectral_class": s["spectral_class"],
                    "evolutionary_stage": s["evolutionary_stage"],
                    "mass_solar": s.get("mass_solar"),
                    "color": s.get("spectral_color", "#ffffff"),
                })

        # Compute stats
        by_class = {}
        by_fate = {}
        for s in stars:
            sc = s.get("spectral_class", "?")
            by_class[sc] = by_class.get(sc, 0) + 1
            fate = s.get("remnant", "Unknown")
            by_fate[fate] = by_fate.get(fate, 0) + 1

        temps = [s["temperature_k"] for s in stars if s.get("temperature_k")]
        masses = [s["mass_solar"] for s in stars if s.get("mass_solar")]
        lums = [s["luminosity_solar"] for s in stars if s.get("luminosity_solar")]
        dists = [s["distance_pc"] for s in stars if s.get("distance_pc")]

        hottest = max(stars, key=lambda s: s.get("temperature_k") or 0, default=None)
        coolest = min(stars, key=lambda s: s.get("temperature_k") or 99999, default=None)
        most_lum = max(stars, key=lambda s: s.get("luminosity_solar") or 0, default=None)
        closest = min(stars, key=lambda s: s.get("distance_pc") or 99999, default=None)
        most_massive = max(stars, key=lambda s: s.get("mass_solar") or 0, default=None)

        def _star_summary(s):
            if s is None:
                return None
            return {"name": s["name"], "value": s.get("temperature_k") or s.get("mass_solar") or s.get("distance_pc")}

        stats = {
            "total": len(stars),
            "by_spectral_class": by_class,
            "by_fate": by_fate,
            "avg_temperature": round(sum(temps) / len(temps), 0) if temps else None,
            "avg_mass": round(sum(masses) / len(masses), 3) if masses else None,
            "hottest": {"name": hottest["name"], "temperature_k": hottest["temperature_k"]} if hottest else None,
            "coolest": {"name": coolest["name"], "temperature_k": coolest["temperature_k"]} if coolest else None,
            "most_luminous": {"name": most_lum["name"], "luminosity_solar": most_lum["luminosity_solar"]} if most_lum else None,
            "most_massive": {"name": most_massive["name"], "mass_solar": most_massive["mass_solar"]} if most_massive else None,
            "closest": {"name": closest["name"], "distance_pc": closest["distance_pc"]} if closest else None,
        }

        data = {
            "stars": stars,
            "hr_diagram": hr_diagram,
            "stats": stats,
            "last_updated": datetime.now(timezone.utc).isoformat(),
        }

        if len(_cache) >= _MAX_CACHE:
            oldest = min(_cache, key=lambda k: _cache[k].get("expires", 0))
            del _cache[oldest]
        _cache[cache_key] = {"data": data, "expires": now + _CACHE_TTL}
        return data

    except Exception as e:
        print(f"[stellar_evolution] Critical error: {e}")
        if cache_key in _cache:
            return _cache[cache_key]["data"]
        return {"stars": [], "hr_diagram": [], "stats": {"total": 0}, "error": "Service temporarily unavailable"}
