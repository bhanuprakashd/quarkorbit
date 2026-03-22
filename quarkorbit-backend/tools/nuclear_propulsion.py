"""
Nuclear Propulsion Lab — Compare space propulsion systems using the
Tsiolkovsky rocket equation.  Pure math, no external APIs.
All functions return dicts (never raise) so the LLM can report errors gracefully.
"""

import math
from typing import Optional

# ── Constants ────────────────────────────────────────────────────────

G0 = 9.80665  # m/s² standard gravity

# ── Propulsion Systems (real / theoretical data) ─────────────────────

PROPULSION_TYPES = {
    "chemical": {
        "name": "Chemical (RP-1/LOX)",
        "isp_s": 311,
        "thrust_n": 7_607_000,       # F-1 engine class
        "thrust_class": "high",
        "maturity": "operational",
        "description": "Traditional bipropellant rocket (Merlin/F-1 class). High thrust, low efficiency.",
    },
    "nuclear_thermal": {
        "name": "Nuclear Thermal (NERVA)",
        "isp_s": 900,
        "thrust_n": 334_000,         # NERVA design
        "thrust_class": "medium",
        "maturity": "tested",
        "description": "Hydrogen heated by fission reactor. Flight-tested in 1960s NERVA program.",
    },
    "nuclear_electric": {
        "name": "Nuclear Electric (Ion)",
        "isp_s": 3_000,
        "thrust_n": 5,               # NEXT-C class
        "thrust_class": "very_low",
        "maturity": "operational",
        "description": "Ion thruster powered by nuclear reactor. Very high Isp, very low thrust.",
    },
    "vasimr": {
        "name": "VASIMR",
        "isp_s": 5_000,
        "thrust_n": 6,               # 200 kW design
        "thrust_class": "very_low",
        "maturity": "experimental",
        "description": "Variable Specific Impulse Magnetoplasma Rocket. Adjustable Isp/thrust ratio.",
    },
    "fusion": {
        "name": "Fusion (D-He3)",
        "isp_s": 100_000,
        "thrust_n": 50_000,          # theoretical design
        "thrust_class": "medium",
        "maturity": "theoretical",
        "description": "Deuterium-Helium-3 fusion drive. Enormous Isp with moderate thrust. Decades away.",
    },
    "antimatter": {
        "name": "Antimatter",
        "isp_s": 1_000_000,
        "thrust_n": 100_000,         # theoretical
        "thrust_class": "medium",
        "maturity": "theoretical",
        "description": "Matter-antimatter annihilation. Ultimate propulsion. Requires picograms-to-grams of antimatter.",
    },
}

# ── Destination Delta-V Requirements (from LEO, km/s) ───────────────

DESTINATIONS = {
    "mars": {
        "name": "Mars",
        "delta_v_km_s": 3.6,
        "distance_au": 0.52,       # closest approach
        "hohmann_days": 259,
        "description": "Earth-Mars Hohmann transfer",
    },
    "jupiter": {
        "name": "Jupiter",
        "delta_v_km_s": 6.3,
        "distance_au": 4.2,
        "hohmann_days": 998,
        "description": "Earth-Jupiter Hohmann transfer",
    },
    "saturn": {
        "name": "Saturn",
        "delta_v_km_s": 7.3,
        "distance_au": 8.5,
        "hohmann_days": 2210,
        "description": "Earth-Saturn Hohmann transfer",
    },
    "alpha_centauri": {
        "name": "Alpha Centauri",
        "delta_v_km_s": 30_000.0,  # ~10% c for reasonable trip time
        "distance_au": 276_363,     # 4.37 ly
        "hohmann_days": None,       # not applicable
        "description": "Nearest star system at 4.37 light-years",
    },
}

# ── Tsiolkovsky Rocket Equation helpers ──────────────────────────────

def _exhaust_velocity(isp_s: float) -> float:
    """Exhaust velocity in m/s from specific impulse in seconds."""
    return isp_s * G0


def _mass_ratio(delta_v_m_s: float, v_e_m_s: float) -> float:
    """Mass ratio m0/mf from Tsiolkovsky equation."""
    exponent = delta_v_m_s / v_e_m_s
    if exponent > 700:  # prevent math.exp overflow (e^709 ≈ 8.2e307)
        return float("inf")
    return math.exp(exponent)


def _fuel_mass(payload_kg: float, mass_ratio: float) -> float:
    """Fuel mass required given payload and mass ratio.
    m0 = mf * R  →  fuel = m0 - mf  where mf ≈ payload (structure ignored for comparison).
    """
    m0 = payload_kg * mass_ratio
    return m0 - payload_kg


def _trip_time_days(delta_v_m_s: float, thrust_n: float, m0_kg: float,
                    distance_au: float) -> Optional[float]:
    """Rough trip time estimate.
    Uses constant-thrust approximation: a = F/m_avg, t_accel = Δv/a.
    Then coast phase fills remaining distance.
    """
    if thrust_n <= 0 or m0_kg <= 0:
        return None
    distance_m = distance_au * 1.496e11
    a = thrust_n / m0_kg  # initial acceleration m/s²
    if a <= 0:
        return None
    # Time to accelerate to delta_v
    t_accel = delta_v_m_s / a  # seconds
    d_accel = 0.5 * a * t_accel ** 2
    if d_accel >= distance_m:
        # Can reach in pure acceleration phase
        t_total = math.sqrt(2 * distance_m / a)
    else:
        # Coast remainder at delta_v
        d_coast = distance_m - d_accel
        t_coast = d_coast / delta_v_m_s if delta_v_m_s > 0 else float("inf")
        t_total = t_accel + t_coast
    return t_total / 86400.0  # convert to days


# ── Main Calculator ──────────────────────────────────────────────────

def calculate_propulsion(destination: str, payload_kg: float) -> dict:
    """Compare propulsion systems for a given destination and payload.

    Args:
        destination: One of 'mars', 'jupiter', 'saturn', 'alpha_centauri'.
        payload_kg: Payload mass in kg (e.g. 10000 for 10-tonne spacecraft).

    Returns:
        dict with comparison table, destination info, and narrative.
    """
    dest_key = destination.lower().replace(" ", "_")
    if dest_key not in DESTINATIONS:
        return {
            "error": f"Unknown destination '{destination}'. Choose from: {', '.join(DESTINATIONS.keys())}",
        }
    if payload_kg <= 0:
        return {"error": "payload_kg must be positive"}

    dest = DESTINATIONS[dest_key]
    delta_v_m_s = dest["delta_v_km_s"] * 1000.0  # convert to m/s

    comparisons = []
    for key, prop in PROPULSION_TYPES.items():
        isp = prop["isp_s"]
        v_e = _exhaust_velocity(isp)
        mr = _mass_ratio(delta_v_m_s, v_e)
        fuel = _fuel_mass(payload_kg, mr)
        m0 = payload_kg + fuel
        trip = _trip_time_days(delta_v_m_s, prop["thrust_n"], m0, dest["distance_au"])

        # Format trip time
        if trip is None:
            trip_str = "N/A"
            trip_years = None
        elif trip > 365.25:
            trip_years = trip / 365.25
            trip_str = f"{trip_years:,.1f} years"
        else:
            trip_years = trip / 365.25
            trip_str = f"{trip:,.0f} days"

        # Feasibility check
        feasible = True
        notes = []
        if mr > 1e6:
            feasible = False
            notes.append("Mass ratio impossibly high — propulsion insufficient for this destination")
        if fuel > 1e15:
            feasible = False
            notes.append("Fuel mass exceeds any practical limit")
        if prop["maturity"] == "theoretical":
            notes.append("Technology is theoretical / not yet demonstrated")

        comparisons.append({
            "propulsion_type": key,
            "name": prop["name"],
            "specific_impulse_s": isp,
            "exhaust_velocity_m_s": round(v_e, 1),
            "exhaust_velocity_km_s": round(v_e / 1000, 2),
            "thrust_n": prop["thrust_n"],
            "thrust_class": prop["thrust_class"],
            "mass_ratio": round(mr, 4) if math.isfinite(mr) and mr < 1e9 else f"{mr:.2e}" if math.isfinite(mr) else "∞",
            "fuel_mass_kg": round(fuel, 1) if math.isfinite(fuel) and fuel < 1e12 else f"{fuel:.2e}" if math.isfinite(fuel) else "∞",
            "total_mass_kg": round(m0, 1) if math.isfinite(m0) and m0 < 1e12 else f"{m0:.2e}" if math.isfinite(m0) else "∞",
            "estimated_trip_time": trip_str,
            "trip_time_years": round(trip_years, 2) if trip_years is not None else None,
            "feasible": feasible,
            "maturity": prop["maturity"],
            "notes": notes,
            "description": prop["description"],
        })

    # Find best feasible option
    feasible_options = [c for c in comparisons if c["feasible"]]
    best = None
    if feasible_options:
        # Prefer lowest fuel mass among feasible
        numeric_fuel = []
        for c in feasible_options:
            fm = c["fuel_mass_kg"]
            numeric_fuel.append(fm if isinstance(fm, (int, float)) else float("inf"))
        best_idx = numeric_fuel.index(min(numeric_fuel))
        best = feasible_options[best_idx]["name"]

    # Build narrative
    narrative = _build_narrative(dest, payload_kg, comparisons, best)

    return {
        "destination": dest,
        "payload_kg": payload_kg,
        "delta_v_required_km_s": dest["delta_v_km_s"],
        "delta_v_required_m_s": delta_v_m_s,
        "propulsion_comparison": comparisons,
        "best_feasible_option": best,
        "rocket_equation": "Δv = Isp × g₀ × ln(m₀/m_f)  — Tsiolkovsky rocket equation",
        "narrative": narrative,
    }


def _build_narrative(dest: dict, payload_kg: float,
                     comparisons: list, best: Optional[str]) -> str:
    """Generate an AI-style narrative summarising the trade-offs."""
    lines = [
        f"## Propulsion Analysis: {dest['name']}",
        f"**Payload:** {payload_kg:,.0f} kg | **Required Δv:** {dest['delta_v_km_s']:,.1f} km/s\n",
    ]

    feasible = [c for c in comparisons if c["feasible"]]
    infeasible = [c for c in comparisons if not c["feasible"]]

    if feasible:
        lines.append(f"**{len(feasible)} of {len(comparisons)} propulsion types are feasible** for this mission.\n")
        for c in feasible:
            lines.append(f"- **{c['name']}** — Isp {c['specific_impulse_s']:,}s, "
                         f"trip ≈ {c['estimated_trip_time']}, "
                         f"fuel {c['fuel_mass_kg'] if isinstance(c['fuel_mass_kg'], str) else f'{c[\"fuel_mass_kg\"]:,.0f} kg'}")
    if infeasible:
        lines.append(f"\n**Infeasible options** (mass ratio too extreme):")
        for c in infeasible:
            lines.append(f"- {c['name']}: {'; '.join(c['notes'])}")

    if best:
        lines.append(f"\n**Recommended:** {best} offers the best balance of fuel efficiency and technological readiness.")

    lines.append(
        "\n*Note: Trip times use simplified constant-thrust approximation. "
        "Real missions use gravity assists, aerobraking, and multi-stage designs.*"
    )
    return "\n".join(lines)
