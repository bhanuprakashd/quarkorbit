"""
Radiation Environment Calculator — Estimate space radiation doses from
GCR, SPE, and trapped radiation with shielding attenuation.
Pure math, no external APIs.
All functions return dicts (never raise) so the LLM can report errors gracefully.
"""

import math
from typing import Optional

# ── Shielding Materials ──────────────────────────────────────────────

MATERIALS = {
    "aluminum": {
        "name": "Aluminum",
        "density_g_cm3": 2.7,
        "halving_thickness_gcm2": 18.0,  # approximate GCR halving thickness
        "spe_halving_gcm2": 3.0,         # SPE attenuates faster (lower energy)
        "description": "Standard aerospace structural material",
    },
    "polyethylene": {
        "name": "Polyethylene (HDPE)",
        "density_g_cm3": 0.95,
        "halving_thickness_gcm2": 14.0,
        "spe_halving_gcm2": 2.5,
        "description": "Hydrogen-rich polymer, excellent radiation shielding per unit mass",
    },
    "water": {
        "name": "Water",
        "density_g_cm3": 1.0,
        "halving_thickness_gcm2": 15.0,
        "spe_halving_gcm2": 2.8,
        "description": "Dual-use shielding (life support + radiation protection)",
    },
    "regolith": {
        "name": "Lunar/Martian Regolith",
        "density_g_cm3": 1.5,
        "halving_thickness_gcm2": 20.0,
        "spe_halving_gcm2": 4.0,
        "description": "In-situ resource for surface habitats",
    },
}

# ── Location Radiation Environments ─────────────────────────────────

LOCATIONS = {
    "leo": {
        "name": "Low Earth Orbit (LEO)",
        "altitude_km": 400,
        "gcr_rate_msv_day": 0.3,
        "trapped_rate_msv_day": 0.15,   # Van Allen inner belt fringe
        "spe_susceptibility": 0.3,       # partial magnetosphere protection
        "description": "ISS altitude. Partial protection from Earth's magnetosphere.",
    },
    "lunar_surface": {
        "name": "Lunar Surface",
        "altitude_km": 0,
        "gcr_rate_msv_day": 0.4,
        "trapped_rate_msv_day": 0.0,
        "spe_susceptibility": 0.5,       # surface shields half the sky
        "description": "No atmosphere, no magnetic field. Surface blocks 2π steradians.",
    },
    "mars_transit": {
        "name": "Mars Transit (Deep Space)",
        "altitude_km": None,
        "gcr_rate_msv_day": 0.5,
        "trapped_rate_msv_day": 0.0,
        "spe_susceptibility": 1.0,       # fully exposed
        "description": "Interplanetary cruise. Full GCR and SPE exposure.",
    },
    "mars_surface": {
        "name": "Mars Surface",
        "altitude_km": 0,
        "gcr_rate_msv_day": 0.22,        # thin atmosphere provides some shielding
        "trapped_rate_msv_day": 0.0,
        "spe_susceptibility": 0.4,
        "description": "Thin CO₂ atmosphere (~20 g/cm² shielding). No global magnetic field.",
    },
    "deep_space": {
        "name": "Deep Space (>1 AU)",
        "altitude_km": None,
        "gcr_rate_msv_day": 0.5,
        "trapped_rate_msv_day": 0.0,
        "spe_susceptibility": 1.0,
        "description": "Full interplanetary radiation environment.",
    },
    "jupiter": {
        "name": "Jupiter Orbit",
        "altitude_km": None,
        "gcr_rate_msv_day": 0.5,
        "trapped_rate_msv_day": 20.0,    # Jupiter's radiation belts are extreme
        "spe_susceptibility": 0.2,        # Jupiter's magnetosphere blocks most SPE
        "description": "Jupiter's radiation belts are the most intense in the solar system.",
    },
}

# ── SPE Event Models ────────────────────────────────────────────────

SPE_EVENTS = {
    "average_cycle": {
        "name": "Average Solar Cycle SPE",
        "total_dose_msv": 50.0,          # integrated over ~11 year cycle
        "peak_rate_msv_hr": 0.5,
        "description": "Typical accumulated SPE dose over one solar cycle",
    },
    "august_1972": {
        "name": "August 1972 Event",
        "total_dose_msv": 3810.0,        # unshielded BFO dose
        "peak_rate_msv_hr": 400.0,
        "description": "One of the largest recorded SPE events. Would have been lethal unshielded.",
    },
    "carrington_1859": {
        "name": "Carrington-Class Event",
        "total_dose_msv": 7000.0,        # estimated unshielded
        "peak_rate_msv_hr": 800.0,
        "description": "Extreme superflare event. Potentially fatal even with moderate shielding.",
    },
}

# ── Dose Limits ─────────────────────────────────────────────────────

DOSE_LIMITS = {
    "30_day":         {"limit_msv": 150,  "description": "NASA 30-day limit (BFO)"},
    "annual":         {"limit_msv": 250,  "description": "NASA annual limit (BFO)"},
    "career":         {"limit_msv": 600,  "description": "NASA career limit (~3% REID)"},
    "acute_sickness": {"limit_msv": 1000, "description": "Acute radiation sickness threshold"},
    "acute_lethal":   {"limit_msv": 5000, "description": "LD50 (lethal dose, 50% mortality)"},
}

# ── Shielding Model ────────────────────────────────────────────────

def _shielded_dose_rate(unshielded_rate: float, areal_density_gcm2: float,
                        halving_thickness: float) -> float:
    """Exponential attenuation model: D = D₀ × 2^(-x/x_half)."""
    if areal_density_gcm2 <= 0 or halving_thickness <= 0:
        return unshielded_rate
    return unshielded_rate * (2.0 ** (-areal_density_gcm2 / halving_thickness))


# ── Main Calculator ──────────────────────────────────────────────────

def calculate_radiation(location: str, duration_days: int,
                        shielding_material: str = "aluminum",
                        shielding_thickness_cm: float = 0.0) -> dict:
    """Calculate space radiation dose for a given scenario.

    Args:
        location: One of 'leo', 'lunar_surface', 'mars_transit', 'mars_surface',
                  'deep_space', 'jupiter'.
        duration_days: Mission duration in days.
        shielding_material: One of 'aluminum', 'polyethylene', 'water', 'regolith'.
        shielding_thickness_cm: Physical thickness in cm.

    Returns:
        dict with dose breakdown, comparisons, shielding effectiveness, recommendations.
    """
    loc_key = location.lower().strip().replace(" ", "_")
    mat_key = shielding_material.lower().strip()

    if loc_key not in LOCATIONS:
        return {"error": f"Unknown location '{location}'. Options: {', '.join(LOCATIONS.keys())}"}
    if mat_key not in MATERIALS:
        return {"error": f"Unknown material '{shielding_material}'. Options: {', '.join(MATERIALS.keys())}"}
    if duration_days <= 0:
        return {"error": "duration_days must be positive"}
    if shielding_thickness_cm < 0:
        return {"error": "shielding_thickness_cm cannot be negative"}

    loc = LOCATIONS[loc_key]
    mat = MATERIALS[mat_key]

    # Areal density (g/cm²)
    areal_density = shielding_thickness_cm * mat["density_g_cm3"]

    # ── GCR dose ──
    gcr_unshielded_rate = loc["gcr_rate_msv_day"]
    gcr_shielded_rate = _shielded_dose_rate(gcr_unshielded_rate, areal_density,
                                             mat["halving_thickness_gcm2"])
    gcr_total = gcr_shielded_rate * duration_days

    # ── Trapped radiation dose ──
    trapped_rate = loc["trapped_rate_msv_day"]
    # Trapped particles are lower energy, use SPE halving thickness
    trapped_shielded_rate = _shielded_dose_rate(trapped_rate, areal_density,
                                                 mat["spe_halving_gcm2"])
    trapped_total = trapped_shielded_rate * duration_days

    # ── SPE dose (probabilistic) ──
    # Expected SPE dose scales with duration and susceptibility
    spe_factor = loc["spe_susceptibility"]
    # Average SPE dose rate over solar cycle (~50 mSv / 4018 days active)
    spe_avg_rate = 50.0 / (11.0 * 365.25) * spe_factor  # mSv/day
    spe_shielded_rate = _shielded_dose_rate(spe_avg_rate, areal_density,
                                             mat["spe_halving_gcm2"])
    spe_expected_total = spe_shielded_rate * duration_days

    # Worst-case SPE (Aug 1972 class)
    spe_worst_unshielded = SPE_EVENTS["august_1972"]["total_dose_msv"] * spe_factor
    spe_worst_shielded = _shielded_dose_rate(spe_worst_unshielded, areal_density,
                                              mat["spe_halving_gcm2"])

    # ── Totals ──
    total_expected = gcr_total + trapped_total + spe_expected_total
    total_worst_case = gcr_total + trapped_total + spe_worst_shielded

    # ── Shielding effectiveness ──
    unshielded_total = (gcr_unshielded_rate + trapped_rate + spe_avg_rate * duration_days / duration_days) * duration_days
    if unshielded_total > 0:
        reduction_pct = (1.0 - total_expected / (
            gcr_unshielded_rate * duration_days +
            trapped_rate * duration_days +
            spe_avg_rate / spe_factor * spe_factor * duration_days
        )) * 100.0
    else:
        reduction_pct = 0.0

    # ── Comparison with limits ──
    limit_comparisons = {}
    for key, lim in DOSE_LIMITS.items():
        pct_of_limit = (total_expected / lim["limit_msv"]) * 100.0 if lim["limit_msv"] > 0 else 0
        limit_comparisons[key] = {
            "limit_msv": lim["limit_msv"],
            "description": lim["description"],
            "dose_as_percent_of_limit": round(pct_of_limit, 1),
            "within_limit": total_expected <= lim["limit_msv"],
        }

    # ── Recommendations ──
    recommendations = _generate_recommendations(
        total_expected, total_worst_case, duration_days, areal_density, loc, mat
    )

    # ── Material comparison ──
    material_comparison = []
    for mk, mv in MATERIALS.items():
        ad = shielding_thickness_cm * mv["density_g_cm3"]
        gcr_r = _shielded_dose_rate(gcr_unshielded_rate, ad, mv["halving_thickness_gcm2"])
        total_r = gcr_r * duration_days
        material_comparison.append({
            "material": mv["name"],
            "areal_density_gcm2": round(ad, 2),
            "gcr_dose_msv": round(gcr_r * duration_days, 2),
            "total_estimated_msv": round(total_r, 2),
        })

    return {
        "location": loc,
        "duration_days": duration_days,
        "shielding": {
            "material": mat["name"],
            "thickness_cm": shielding_thickness_cm,
            "areal_density_gcm2": round(areal_density, 2),
            "dose_reduction_percent": round(max(0, reduction_pct), 1),
        },
        "dose_breakdown": {
            "gcr_msv": round(gcr_total, 2),
            "gcr_daily_rate_msv": round(gcr_shielded_rate, 4),
            "trapped_radiation_msv": round(trapped_total, 2),
            "spe_expected_msv": round(spe_expected_total, 2),
            "spe_worst_case_msv": round(spe_worst_shielded, 2),
        },
        "total_dose_msv": round(total_expected, 2),
        "total_worst_case_msv": round(total_worst_case, 2),
        "comparison_with_limits": limit_comparisons,
        "material_comparison": material_comparison,
        "spe_events": {k: {**v, "shielded_dose_msv": round(
            _shielded_dose_rate(v["total_dose_msv"] * loc["spe_susceptibility"],
                                areal_density, mat["spe_halving_gcm2"]), 2)}
            for k, v in SPE_EVENTS.items()},
        "recommendations": recommendations,
    }


def _generate_recommendations(total_expected: float, total_worst: float,
                              duration_days: int, areal_density: float,
                              loc: dict, mat: dict) -> list:
    """Generate actionable recommendations based on radiation analysis."""
    recs = []

    if total_expected > 600:
        recs.append({
            "severity": "critical",
            "message": f"Expected dose ({total_expected:.0f} mSv) exceeds career limit (600 mSv). "
                       "Mission duration or shielding must be adjusted.",
        })
    elif total_expected > 250:
        recs.append({
            "severity": "warning",
            "message": f"Expected dose ({total_expected:.0f} mSv) exceeds annual limit (250 mSv). "
                       "Consider additional shielding or shorter mission duration.",
        })
    else:
        recs.append({
            "severity": "info",
            "message": f"Expected dose ({total_expected:.0f} mSv) is within annual limits.",
        })

    if total_worst > 1000:
        recs.append({
            "severity": "critical",
            "message": f"Worst-case SPE scenario ({total_worst:.0f} mSv) could cause acute radiation sickness. "
                       "A storm shelter with >20 g/cm² shielding is essential.",
        })

    if areal_density < 5.0:
        recs.append({
            "severity": "warning",
            "message": "Shielding areal density is low (<5 g/cm²). "
                       "Increase to at least 10 g/cm² for SPE protection.",
        })

    if loc.get("trapped_rate_msv_day", 0) > 5.0:
        recs.append({
            "severity": "critical",
            "message": f"Trapped radiation at {loc['name']} is extreme. "
                       "Minimize time in this environment and use heavy shielding.",
        })

    if mat["name"] != "Polyethylene (HDPE)":
        recs.append({
            "severity": "info",
            "message": "Polyethylene provides better shielding per unit mass than most metals "
                       "due to its high hydrogen content. Consider it for dedicated shielding.",
        })

    if duration_days > 365:
        recs.append({
            "severity": "info",
            "message": f"Multi-year mission ({duration_days} days). Track cumulative dose carefully "
                       "and plan for solar maximum/minimum cycle effects.",
        })

    return recs
