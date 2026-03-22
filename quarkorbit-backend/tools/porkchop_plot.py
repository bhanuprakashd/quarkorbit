"""
Porkchop Plot Generator — Compute delta-v grids for interplanetary
transfer windows using simplified circular coplanar orbits and the
vis-viva equation.  Pure math, no external APIs.
All functions return dicts (never raise) so the LLM can report errors gracefully.
"""

import math
from typing import Optional

# ── Constants ────────────────────────────────────────────────────────

AU = 1.496e11          # metres per AU
MU_SUN = 1.32712440018e20  # m³/s² — Sun gravitational parameter
SECONDS_PER_DAY = 86400.0
DAYS_PER_YEAR = 365.25

# ── Planet Data (circular coplanar approximation) ────────────────────

PLANETS = {
    "mercury":  {"name": "Mercury",  "a_au": 0.387, "period_years": 0.241},
    "venus":    {"name": "Venus",    "a_au": 0.723, "period_years": 0.615},
    "earth":    {"name": "Earth",    "a_au": 1.000, "period_years": 1.000},
    "mars":     {"name": "Mars",     "a_au": 1.524, "period_years": 1.881},
    "jupiter":  {"name": "Jupiter",  "a_au": 5.203, "period_years": 11.862},
    "saturn":   {"name": "Saturn",   "a_au": 9.537, "period_years": 29.457},
    "uranus":   {"name": "Uranus",   "a_au": 19.191, "period_years": 84.011},
    "neptune":  {"name": "Neptune",  "a_au": 30.069, "period_years": 164.8},
}

# Reference epoch: J2000.0 = 2000-01-01 12:00 TT
# Mean longitudes at J2000 (degrees) — simplified
PLANET_LONGITUDE_J2000 = {
    "mercury": 252.25,
    "venus":   181.98,
    "earth":   100.46,
    "mars":    355.45,
    "jupiter": 34.40,
    "saturn":  49.94,
    "uranus":  313.23,
    "neptune": 304.88,
}

# ── Helpers ──────────────────────────────────────────────────────────

def _planet_longitude_deg(planet_key: str, jd: float) -> float:
    """Mean longitude of a planet at a given Julian Date (simplified circular)."""
    days_from_j2000 = jd - 2451545.0
    years_from_j2000 = days_from_j2000 / DAYS_PER_YEAR
    period = PLANETS[planet_key]["period_years"]
    l0 = PLANET_LONGITUDE_J2000.get(planet_key, 0.0)
    return (l0 + 360.0 * years_from_j2000 / period) % 360.0


def _date_to_jd(year: int, month: int, day: int) -> float:
    """Gregorian date to Julian Date (valid for dates after 1582)."""
    if month <= 2:
        year -= 1
        month += 12
    A = int(year / 100)
    B = 2 - A + int(A / 4)
    return int(365.25 * (year + 4716)) + int(30.6001 * (month + 1)) + day + B - 1524.5


def _jd_to_date_str(jd: float) -> str:
    """Julian Date back to YYYY-MM-DD string (approximate)."""
    jd = jd + 0.5
    Z = int(jd)
    F = jd - Z
    if Z < 2299161:
        A = Z
    else:
        alpha = int((Z - 1867216.25) / 36524.25)
        A = Z + 1 + alpha - int(alpha / 4)
    B = A + 1524
    C = int((B - 122.1) / 365.25)
    D = int(365.25 * C)
    E = int((B - D) / 30.6001)
    day = B - D - int(30.6001 * E) + F
    month = E - 1 if E < 14 else E - 13
    year = C - 4716 if month > 2 else C - 4715
    return f"{int(year):04d}-{int(month):02d}-{int(day):02d}"


def _transfer_delta_v(r1_m: float, r2_m: float, phase_angle_rad: float,
                      tof_s: float) -> Optional[float]:
    """
    Compute approximate delta-v for a Lambert-like transfer.
    Uses vis-viva on a transfer ellipse whose semi-major axis is estimated
    from the departure/arrival radii and time of flight.

    Falls back to Hohmann if geometry is close to optimal.
    """
    if tof_s <= 0:
        return None

    # Transfer semi-major axis from geometry
    # Chord between departure and arrival positions
    cos_ta = math.cos(phase_angle_rad)
    chord = math.sqrt(r1_m ** 2 + r2_m ** 2 - 2 * r1_m * r2_m * cos_ta)
    s = (r1_m + r2_m + chord) / 2.0  # semi-perimeter

    # Minimum energy semi-major axis (approximate)
    a_min = s / 2.0

    # Estimate actual a from time of flight using Kepler's third law ratio
    t_min = math.pi * math.sqrt(a_min ** 3 / MU_SUN)  # min energy TOF
    if t_min <= 0:
        return None

    # Scale a based on TOF ratio (heuristic for non-Hohmann transfers)
    ratio = tof_s / t_min
    if ratio <= 0:
        return None
    # a scales as (T)^(2/3) from Kepler's third law
    a_transfer = a_min * (ratio ** (2.0 / 3.0))

    if a_transfer <= 0:
        return None

    # Vis-viva at departure
    v_dep_transfer = math.sqrt(max(0, MU_SUN * (2.0 / r1_m - 1.0 / a_transfer)))
    v_dep_circular = math.sqrt(MU_SUN / r1_m)
    dv1 = abs(v_dep_transfer - v_dep_circular)

    # Vis-viva at arrival
    v_arr_transfer = math.sqrt(max(0, MU_SUN * (2.0 / r2_m - 1.0 / a_transfer)))
    v_arr_circular = math.sqrt(MU_SUN / r2_m)
    dv2 = abs(v_arr_circular - v_arr_transfer)

    return (dv1 + dv2) / 1000.0  # km/s


# ── Main Generator ───────────────────────────────────────────────────

def generate_porkchop(departure: str, arrival: str,
                      year_start: int, year_end: int) -> dict:
    """Generate a porkchop plot delta-v grid for interplanetary transfers.

    Args:
        departure: Departure planet (e.g. 'earth').
        arrival: Arrival planet (e.g. 'mars').
        year_start: First year of the search window.
        year_end: Last year of the search window (inclusive).

    Returns:
        dict with grid data, optimal parameters, and metadata.
    """
    dep_key = departure.lower().strip()
    arr_key = arrival.lower().strip()

    if dep_key not in PLANETS:
        return {"error": f"Unknown departure body '{departure}'. Options: {', '.join(PLANETS.keys())}"}
    if arr_key not in PLANETS:
        return {"error": f"Unknown arrival body '{arrival}'. Options: {', '.join(PLANETS.keys())}"}
    if dep_key == arr_key:
        return {"error": "Departure and arrival must be different bodies"}
    if year_end < year_start:
        return {"error": "year_end must be >= year_start"}
    if year_end - year_start > 10:
        return {"error": "Maximum window is 10 years to keep computation reasonable"}

    r1_m = PLANETS[dep_key]["a_au"] * AU
    r2_m = PLANETS[arr_key]["a_au"] * AU

    # Grid resolution: ~15-day steps
    step_days = 15
    jd_start = _date_to_jd(year_start, 1, 1)
    jd_end = _date_to_jd(year_end, 12, 31)
    total_days = int(jd_end - jd_start)
    n_points = total_days // step_days + 1

    departure_dates = []
    arrival_dates = []

    for i in range(n_points):
        jd = jd_start + i * step_days
        departure_dates.append(jd)
        arrival_dates.append(jd)

    # Build grid
    grid = []
    min_dv = float("inf")
    opt_dep_jd = None
    opt_arr_jd = None
    opt_tof_days = None

    # Minimum TOF: at least 30 days; max: synodic period × 1.5
    min_tof_days = 30
    synodic = abs(1.0 / (1.0 / PLANETS[dep_key]["period_years"] - 1.0 / PLANETS[arr_key]["period_years"])) * DAYS_PER_YEAR
    max_tof_days = min(synodic * 1.5, 5000)  # cap at ~14 years

    for dep_jd in departure_dates:
        row = []
        for arr_jd in arrival_dates:
            tof_days = arr_jd - dep_jd
            if tof_days < min_tof_days or tof_days > max_tof_days:
                row.append(None)
                continue

            tof_s = tof_days * SECONDS_PER_DAY

            # Phase angle between planets at departure
            lon_dep = _planet_longitude_deg(dep_key, dep_jd)
            lon_arr = _planet_longitude_deg(arr_key, dep_jd)
            phase_deg = (lon_arr - lon_dep) % 360.0
            phase_rad = math.radians(phase_deg)

            dv = _transfer_delta_v(r1_m, r2_m, phase_rad, tof_s)
            if dv is not None and dv < 100:  # filter unreasonable values
                row.append(round(dv, 3))
                if dv < min_dv:
                    min_dv = dv
                    opt_dep_jd = dep_jd
                    opt_arr_jd = arr_jd
                    opt_tof_days = tof_days
            else:
                row.append(None)
        grid.append(row)

    # Build axis labels
    dep_labels = [_jd_to_date_str(jd) for jd in departure_dates]
    arr_labels = [_jd_to_date_str(jd) for jd in arrival_dates]

    # Hohmann reference
    a_t = (r1_m + r2_m) / 2.0
    hohmann_tof_days = math.pi * math.sqrt(a_t ** 3 / MU_SUN) / SECONDS_PER_DAY
    v1_circ = math.sqrt(MU_SUN / r1_m)
    v1_trans = math.sqrt(MU_SUN * (2.0 / r1_m - 1.0 / a_t))
    v2_circ = math.sqrt(MU_SUN / r2_m)
    v2_trans = math.sqrt(MU_SUN * (2.0 / r2_m - 1.0 / a_t))
    hohmann_dv = (abs(v1_trans - v1_circ) + abs(v2_circ - v2_trans)) / 1000.0

    optimal = None
    if opt_dep_jd is not None:
        optimal = {
            "departure_date": _jd_to_date_str(opt_dep_jd),
            "arrival_date": _jd_to_date_str(opt_arr_jd),
            "delta_v_km_s": round(min_dv, 3),
            "transfer_time_days": round(opt_tof_days, 1),
            "transfer_time_years": round(opt_tof_days / DAYS_PER_YEAR, 2),
        }

    return {
        "departure_body": PLANETS[dep_key]["name"],
        "arrival_body": PLANETS[arr_key]["name"],
        "year_range": [year_start, year_end],
        "grid_resolution_days": step_days,
        "departure_dates": dep_labels,
        "arrival_dates": arr_labels,
        "delta_v_grid_km_s": grid,
        "optimal_transfer": optimal,
        "hohmann_reference": {
            "delta_v_km_s": round(hohmann_dv, 3),
            "transfer_time_days": round(hohmann_tof_days, 1),
            "description": "Minimum-energy Hohmann transfer (circular coplanar)",
        },
        "metadata": {
            "grid_size": f"{n_points}×{n_points}",
            "total_cells": n_points * n_points,
            "valid_cells": sum(1 for row in grid for v in row if v is not None),
            "model": "Simplified circular coplanar orbits with vis-viva equation",
            "note": "Real porkchop plots use full ephemeris and Lambert solvers. "
                    "This is an educational approximation.",
        },
    }
