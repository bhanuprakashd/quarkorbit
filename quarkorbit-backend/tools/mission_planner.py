"""
Mission planning computation tools + Google ADK agent loop.
All tool functions return dicts (never raise) so the LLM can report errors gracefully.
"""

import copy
import math
import os
import asyncio
from datetime import date, datetime
from typing import Optional

# ── Constants ────────────────────────────────────────────────────────

MU_EARTH = 398600.4418  # km³/s²
G0 = 9.80665e-3         # km/s² (standard gravity, for Tsiolkovsky)

# ── Tool 1: Hohmann Transfer ─────────────────────────────────────────

def hohmann_transfer(r1_km: float, r2_km: float) -> dict:
    """Delta-V and transfer time between two circular Earth orbits.

    Args:
        r1_km: Departure orbit radius from Earth center in km. LEO=6771, GEO=42164.
        r2_km: Arrival orbit radius from Earth center in km.

    Returns:
        dict with dv1_km_s, dv2_km_s, total_dv_km_s, transfer_time_days or error.
    """
    if r1_km <= 0 or r2_km <= 0:
        return {"error": "Radii must be positive"}
    if r1_km == r2_km:
        return {"error": "r1 and r2 must be different"}

    a = (r1_km + r2_km) / 2.0
    v_circ1 = math.sqrt(MU_EARTH / r1_km)
    v_circ2 = math.sqrt(MU_EARTH / r2_km)
    v_t1 = math.sqrt(MU_EARTH * (2.0 / r1_km - 1.0 / a))
    v_t2 = math.sqrt(MU_EARTH * (2.0 / r2_km - 1.0 / a))
    dv1 = abs(v_t1 - v_circ1)
    dv2 = abs(v_circ2 - v_t2)
    transfer_time_s = math.pi * math.sqrt(a**3 / MU_EARTH)

    return {
        "r1_km": r1_km,
        "r2_km": r2_km,
        "dv1_km_s": round(dv1, 4),
        "dv2_km_s": round(dv2, 4),
        "total_dv_km_s": round(dv1 + dv2, 4),
        "transfer_time_days": round(transfer_time_s / 86400.0, 2),
    }


# ── Tool 2: Lambert Trajectory ───────────────────────────────────────

PLANET_MAP = {
    "mercury": "mercury", "venus": "venus", "earth": "earth",
    "mars": "mars", "jupiter": "jupiter", "saturn": "saturn",
    "uranus": "uranus", "neptune": "neptune",
}

# ── Pure-Python ephemeris + Lambert (replaces pykep) ─────────────────
# JPL "Approximate Positions of the Planets", Table 1 (1800–2050)
# [a(AU), e, i(°), L(°), ω̄(°), Ω(°), + rates per Julian century]

_MU_SUN = 1.32712440018e11   # km³/s²
_AU_KM  = 1.495978707e8      # km per AU

# J2000 mean obliquity — rotates ICRF (equatorial) → ecliptic
_EPS = math.radians(23.439291111)
_CE  = math.cos(_EPS)
_SE  = math.sin(_EPS)

def _eq_to_ecl(x: float, y: float, z: float) -> tuple:
    """Rotate heliocentric ICRF → ecliptic (rotation about X-axis by obliquity)."""
    return (x, _CE * y + _SE * z, -_SE * y + _CE * z)

_JPL_EL = {
    "mercury": [0.38709927, 0.20563593,  7.00497902, 252.25032350,  77.45779628,  48.33076593,
                0.00000037, 0.00001906, -0.00594749, 149472.67411175,  0.16047689, -0.12534081],
    "venus":   [0.72333566, 0.00677672,  3.39467605, 181.97909950, 131.60246718,  76.67984255,
                0.00000390,-0.00004107, -0.00078890,  58517.81538729,  0.00268329, -0.27769418],
    "earth":   [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193,   0.0,
                0.00000562,-0.00004392, -0.01294668,  35999.37244981,  0.32327364,  0.0],
    "mars":    [1.52371034, 0.09339410,  1.84969142,  -4.55343205, -23.94362959,  49.55953891,
                0.00001847, 0.00007882, -0.00813131,  19140.30268499,  0.44441088, -0.29257343],
    "jupiter": [5.20288700, 0.04838624,  1.30439695,  34.39644051,  14.72847983, 100.47390909,
               -0.00011607,-0.00013253, -0.00183714,   3034.74612775,  0.21252668,  0.20469106],
    "saturn":  [9.53667594, 0.05386179,  2.48599187,  49.95424423,  92.59887831, 113.66242448,
               -0.00125060,-0.00050991,  0.00193609,   1222.49362201, -0.41897216, -0.28867794],
    "uranus":  [19.18916464,0.04725744,  0.77263783, 313.23810451, 170.95427630,  74.01692503,
               -0.00196176,-0.00004397, -0.00242939,    428.48202785,  0.40805281,  0.04240589],
    "neptune": [30.06992276,0.00859048,  1.77004347, -55.12002969,  44.96476227, 131.78422574,
                0.00026291, 0.00005105,  0.00035372,    218.45945325, -0.32241464, -0.00508664],
}


def _date_to_jd(date_str: str) -> float:
    d = datetime.strptime(date_str, "%Y-%m-%d")
    y, m, day = d.year, d.month, d.day
    return 367*y - int(7*(y + int((m+9)/12))/4) + int(275*m/9) + day + 1721013.5


def _jd_to_date(jd: float) -> str:
    from datetime import timedelta
    base = datetime(2000, 1, 1)
    return (base + timedelta(days=jd - 2451544.5)).strftime("%Y-%m-%d")


_SKYFIELD_BODY_MAP_LAMBERT = {
    "mercury": "mercury", "venus": "venus", "earth": "earth",
    "mars": "mars", "jupiter": "jupiter barycenter", "saturn": "saturn barycenter",
    "uranus": "uranus barycenter", "neptune": "neptune barycenter",
}


def _planet_state(planet: str, jd: float):
    """Return (r_km, v_km_s) heliocentric state. Uses skyfield/DE421 when available,
    falls back to JPL low-precision analytical elements."""
    try:
        from skyfield.api import load
        ts = load.timescale()
        planets = load("de421.bsp")
        t = ts.tt_jd(jd)
        body = planets[_SKYFIELD_BODY_MAP_LAMBERT[planet]]
        sun  = planets["sun"]
        bp = body.at(t)
        sp = sun.at(t)
        r = tuple(float(x) for x in (bp.position.km - sp.position.km))
        v = tuple(float(x) for x in (bp.velocity.km_per_s - sp.velocity.km_per_s))
        return r, v
    except Exception:
        return _planet_state_analytical(planet, jd)


def _planet_state_analytical(planet: str, jd: float):
    """JPL low-precision analytical fallback (Table 1, 1800–2050)."""
    el = _JPL_EL[planet]
    a0, e0, i0, L0, p0, n0 = el[:6]
    da, de, di, dL, dp, dn = el[6:]
    T = (jd - 2451545.0) / 36525.0

    a  = (a0 + da*T) * _AU_KM
    e  =  e0 + de*T
    i  = math.radians(i0 + di*T)
    L  = math.radians(math.fmod(L0 + dL*T, 360.0))
    peri = math.radians(math.fmod(p0 + dp*T, 360.0))
    node = math.radians(math.fmod(n0 + dn*T, 360.0))

    omega = peri - node
    M = math.fmod(L - peri, 2*math.pi)
    if M < 0:
        M += 2*math.pi

    E = M
    for _ in range(50):
        dE = (M - E + e*math.sin(E)) / (1.0 - e*math.cos(E))
        E += dE
        if abs(dE) < 1e-12:
            break

    nu = 2.0 * math.atan2(math.sqrt(1+e)*math.sin(E/2), math.sqrt(1-e)*math.cos(E/2))
    r_mag = a * (1.0 - e*math.cos(E))

    mu = _MU_SUN
    p  = a * (1.0 - e*e)
    h  = math.sqrt(mu * p)
    cn, sn = math.cos(nu), math.sin(nu)

    rx_p = r_mag * cn;  ry_p = r_mag * sn
    vx_p = -mu/h * sn;  vy_p =  mu/h * (e + cn)

    co, so = math.cos(omega), math.sin(omega)
    cW, sW = math.cos(node),  math.sin(node)
    ci, si = math.cos(i),     math.sin(i)

    def pf2ec(x, y):
        xe = (cW*co - sW*so*ci)*x + (-cW*so - sW*co*ci)*y
        ye = (sW*co + cW*so*ci)*x + (-sW*so + cW*co*ci)*y
        ze = (si*so)*x + (si*co)*y
        return (xe, ye, ze)

    return pf2ec(rx_p, ry_p), pf2ec(vx_p, vy_p)


def _lambert(r1, r2, tof_s, mu=_MU_SUN):
    """Universal-variable Lambert solver (Bate-Mueller-White). Returns (v1, v2) km/s."""
    r1m = math.sqrt(sum(x**2 for x in r1))
    r2m = math.sqrt(sum(x**2 for x in r2))
    cos_dnu = max(-1.0, min(1.0, sum(a*b for a,b in zip(r1,r2)) / (r1m*r2m)))
    cross_z = r1[0]*r2[1] - r1[1]*r2[0]
    A = math.copysign(math.sqrt(r1m*r2m*(1.0+cos_dnu)), cross_z)
    if abs(A) < 1e-6:
        raise ValueError("Degenerate geometry")

    def S(z):
        if z > 1e-6:
            s = math.sqrt(z); return (s - math.sin(s)) / s**3
        if z < -1e-6:
            s = math.sqrt(-z); return (math.sinh(s) - s) / s**3
        return 1.0/6.0

    def C(z):
        if z > 1e-6:  return (1.0 - math.cos(math.sqrt(z))) / z
        if z < -1e-6: return (math.cosh(math.sqrt(-z)) - 1.0) / (-z)
        return 0.5

    def y(z):  return r1m + r2m + A*(z*S(z) - 1.0)/math.sqrt(C(z))

    def F(z):
        yv = y(z)
        if yv < 0: return float('nan')
        return (yv/C(z))**1.5 * S(z) + A*math.sqrt(yv) - math.sqrt(mu)*tof_s

    z = 0.0
    for _ in range(200):
        fz = F(z)
        if math.isnan(fz): z += 0.5; continue
        dz = 1e-5
        dfz = (F(z+dz) - fz) / dz
        if abs(dfz) < 1e-30: break
        step = max(-5.0, min(5.0, -fz/dfz))
        z += step
        if abs(step) < 1e-9: break

    yv = y(z)
    if yv < 0: raise ValueError("No real Lambert solution")
    f_val = 1.0 - yv/r1m
    g_val = A * math.sqrt(yv/mu)
    g_dot = 1.0 - yv/r2m
    v1 = tuple((r2[j] - f_val*r1[j]) / g_val for j in range(3))
    v2 = tuple((g_dot*r2[j] - r1[j])  / g_val for j in range(3))
    return v1, v2


def lambert_trajectory(
    departure_body: str,
    arrival_body: str,
    departure_date: str,
    arrival_date: str,
) -> dict:
    """Delta-V for an interplanetary transfer between two specific dates.

    Args:
        departure_body: Departure planet lowercase: earth, mars, venus, jupiter, saturn, uranus, neptune.
        arrival_body: Arrival planet lowercase.
        departure_date: Departure date YYYY-MM-DD.
        arrival_date: Arrival date YYYY-MM-DD. Must be after departure_date.

    Returns:
        dict with dv_departure_km_s, dv_arrival_km_s, total_dv_km_s, tof_days or error.
    """
    db = departure_body.lower()
    ab = arrival_body.lower()
    if db not in PLANET_MAP or ab not in PLANET_MAP:
        return {"error": f"Unknown body. Supported: {list(PLANET_MAP.keys())}"}

    try:
        jd1 = _date_to_jd(departure_date)
        jd2 = _date_to_jd(arrival_date)
    except Exception:
        return {"error": "Invalid date format. Use YYYY-MM-DD."}

    tof_s = (jd2 - jd1) * 86400.0
    if tof_s <= 0:
        return {"error": "arrival_date must be after departure_date"}

    try:
        r1, v1 = _planet_state(db, jd1)
        r2, v2 = _planet_state(ab, jd2)
        v_sc_dep, v_sc_arr = _lambert(r1, r2, tof_s)
    except Exception as exc:
        return {"error": f"No valid Lambert solution for these dates and bodies: {exc}"}

    dv_dep = math.sqrt(sum((a - b)**2 for a, b in zip(v_sc_dep, v1)))
    dv_arr = math.sqrt(sum((a - b)**2 for a, b in zip(v_sc_arr, v2)))

    return {
        "departure_body": db,
        "arrival_body": ab,
        "departure_date": departure_date,
        "arrival_date": arrival_date,
        "tof_days": round(tof_s / 86400),
        "dv_departure_km_s": round(dv_dep, 3),
        "dv_arrival_km_s": round(dv_arr, 3),
        "total_dv_km_s": round(dv_dep + dv_arr, 3),
        "r1_au": list(round(v, 6) for v in _eq_to_ecl(r1[0]/_AU_KM, r1[1]/_AU_KM, r1[2]/_AU_KM)),
        "r2_au": list(round(v, 6) for v in _eq_to_ecl(r2[0]/_AU_KM, r2[1]/_AU_KM, r2[2]/_AU_KM)),
    }


# ── Tool 3: Launch Windows ───────────────────────────────────────────

def launch_windows(
    departure_body: str,
    arrival_body: str,
    year_start: int,
    year_end: int,
) -> dict:
    """Find top 5 lowest delta-V launch windows within a date range.

    Args:
        departure_body: Departure planet lowercase.
        arrival_body: Arrival planet lowercase.
        year_start: Start year e.g. 2026.
        year_end: End year. Max 2 years from year_start.

    Returns:
        dict with windows list, best_window or error.
    """
    if year_end - year_start > 2:
        return {"error": "Maximum search range is 2 years"}

    db = departure_body.lower()
    ab = arrival_body.lower()
    if db not in PLANET_MAP or ab not in PLANET_MAP:
        return {"error": f"Unknown body. Supported: {list(PLANET_MAP.keys())}"}

    tof_options = [60, 90, 120, 150, 180, 210, 240, 300]  # days

    jd_start = _date_to_jd(f"{year_start}-01-01")
    jd_end   = _date_to_jd(f"{year_end}-12-31")
    step_days = 14

    results = []
    jd = jd_start
    while jd < jd_end:
        try:
            r1, v1 = _planet_state(db, jd)
        except Exception:
            jd += step_days
            continue
        for tof_days in tof_options:
            try:
                r2, v2 = _planet_state(ab, jd + tof_days)
                v_sc_dep, v_sc_arr = _lambert(r1, r2, tof_days * 86400.0)
                dv_dep = math.sqrt(sum((a-b)**2 for a,b in zip(v_sc_dep, v1)))
                dv_arr = math.sqrt(sum((a-b)**2 for a,b in zip(v_sc_arr, v2)))
                results.append({
                    "departure_date": _jd_to_date(jd),
                    "arrival_date":   _jd_to_date(jd + tof_days),
                    "tof_days": tof_days,
                    "total_dv_km_s": round(dv_dep + dv_arr, 3),
                    "r1_au": list(round(v, 6) for v in _eq_to_ecl(r1[0]/_AU_KM, r1[1]/_AU_KM, r1[2]/_AU_KM)),
                    "r2_au": list(round(v, 6) for v in _eq_to_ecl(r2[0]/_AU_KM, r2[1]/_AU_KM, r2[2]/_AU_KM)),
                })
            except Exception:
                pass
        jd += step_days

    if not results:
        return {"error": "No valid launch windows found in the specified range"}

    results.sort(key=lambda x: x["total_dv_km_s"])
    top5 = results[:5]

    return {
        "departure_body": db,
        "arrival_body": ab,
        "windows": top5,
        "best_window": top5[0],
        "note": f"Computed over {year_start}-01-01 to {year_end}-12-31, 14-day grid",
    }


# ── Tool 4: Planetary Positions ──────────────────────────────────────

SKYFIELD_BODY_MAP = {
    "mercury": "mercury",
    "venus": "venus",
    "earth": "earth",
    "mars": "mars",
    "jupiter": "jupiter barycenter",
    "saturn": "saturn barycenter",
    "uranus": "uranus barycenter",
    "neptune": "neptune barycenter",
}


def planetary_positions(bodies: list, date: str) -> dict:
    """Return positions of planets at a given date.

    Args:
        bodies: List of planet names lowercase: mercury, venus, mars, jupiter, saturn, uranus, neptune.
        date: Date YYYY-MM-DD or 'today'.

    Returns:
        dict with positions list containing distance_from_sun_au, distance_from_earth_au, ra_hours, dec_deg.
    """
    from skyfield.api import load

    ts = load.timescale()
    planets = load("de421.bsp")

    if date == "today":
        t = ts.now()
        date_str = datetime.utcnow().strftime("%Y-%m-%d")
    else:
        try:
            d = datetime.strptime(date, "%Y-%m-%d")
            t = ts.utc(d.year, d.month, d.day)
            date_str = date
        except ValueError:
            return {"error": "Invalid date format. Use YYYY-MM-DD or 'today'."}

    positions = []
    earth = planets["earth"]

    for body_name in bodies:
        name = body_name.lower()
        skyfield_name = SKYFIELD_BODY_MAP.get(name)
        if not skyfield_name:
            positions.append({"body": name, "error": f"Unknown body '{name}'"})
            continue
        try:
            body = planets[skyfield_name]
            astrometric = earth.at(t).observe(body)
            ra, dec, distance_earth = astrometric.radec()
            sun = planets["sun"]
            body_pos = body.at(t)
            sun_pos = sun.at(t)
            diff = body_pos.position.au - sun_pos.position.au
            distance_sun_au = float(math.sqrt(sum(x**2 for x in diff)))
            xe, ye, ze = _eq_to_ecl(float(diff[0]), float(diff[1]), float(diff[2]))

            positions.append({
                "body": name,
                "distance_from_sun_au": round(distance_sun_au, 4),
                "distance_from_earth_au": round(float(distance_earth.au), 4),
                "ra_hours": round(float(ra.hours), 4),
                "dec_deg": round(float(dec.degrees), 4),
                "x_au": round(xe, 6),
                "y_au": round(ye, 6),
                "z_au": round(ze, 6),
            })
        except Exception as exc:
            positions.append({"body": name, "error": str(exc)})

    return {"date": date_str, "positions": positions}


# ── Tool 5: Delta-V Budget ───────────────────────────────────────────

_DV_BUDGETS = {
    "earth_orbit": {
        "phases": [
            {"phase": "Launch to LEO", "dv_km_s": 9.4, "notes": "Typical rocket ascent including gravity/drag losses"},
            {"phase": "Orbit circularisation", "dv_km_s": 0.1, "notes": "Minor correction burn"},
        ],
        "isp_s": 450,
    },
    "gto_to_geo": {
        "phases": [
            {"phase": "Launch to GTO", "dv_km_s": 9.5, "notes": "Typical GTO insertion"},
            {"phase": "GTO to GEO (apogee kick)", "dv_km_s": 1.8, "notes": "Apogee kick motor"},
        ],
        "isp_s": 450,
    },
    "lunar": {
        "phases": [
            {"phase": "Launch to LEO", "dv_km_s": 9.4, "notes": "Ascent"},
            {"phase": "Trans-Lunar Injection", "dv_km_s": 3.1, "notes": "TLI burn from LEO"},
            {"phase": "Lunar Orbit Insertion", "dv_km_s": 0.9, "notes": "Braking into lunar orbit"},
            {"phase": "Descent / Landing", "dv_km_s": 1.9, "notes": "Powered descent"},
        ],
        "isp_s": 450,
    },
    "interplanetary": None,
}

_INTERPLANETARY_DEFAULTS = {
    "mars": [
        {"phase": "Launch to LEO",        "dv_km_s": 9.4, "notes": "Ascent"},
        {"phase": "Trans-Mars Injection", "dv_km_s": 3.6, "notes": "Typical 2026 opportunity"},
        {"phase": "Mars Orbit Insertion", "dv_km_s": 1.0, "notes": "Aerobraking saves ~0.5 km/s"},
        {"phase": "Descent/Landing",      "dv_km_s": 0.0, "notes": "Aerobraking + retrorockets"},
    ],
    "venus": [
        {"phase": "Launch to LEO",         "dv_km_s": 9.4, "notes": "Ascent"},
        {"phase": "Trans-Venus Injection", "dv_km_s": 3.5, "notes": "Typical opportunity"},
        {"phase": "Venus Orbit Insertion", "dv_km_s": 0.7, "notes": "Aerobraking available"},
    ],
    "jupiter": [
        {"phase": "Launch to LEO",           "dv_km_s": 9.4, "notes": "Ascent"},
        {"phase": "Trans-Jupiter Injection", "dv_km_s": 6.3, "notes": "Direct trajectory"},
        {"phase": "Jupiter Orbit Insertion", "dv_km_s": 0.9, "notes": "Gravity capture"},
    ],
}


def delta_v_budget(
    mission_type: str,
    destination: str,
    departure_date: Optional[str] = None,
) -> dict:
    """Full-mission delta-V budget with phase breakdown and propellant estimate.

    Args:
        mission_type: One of: earth_orbit, lunar, interplanetary, gto_to_geo.
        destination: Mission destination e.g. 'LEO 400km', 'Mars', 'GEO', 'Moon'.
        departure_date: Optional ISO date for interplanetary missions.

    Returns:
        dict with phases list, total_dv_km_s, propellant_fraction or error.
    """
    mt = mission_type.lower()
    dest = destination.lower()

    if mt not in _DV_BUDGETS and mt != "interplanetary":
        return {"error": f"Unknown mission_type '{mission_type}'. Use: earth_orbit, lunar, interplanetary, gto_to_geo"}

    if mt == "interplanetary":
        if departure_date and dest in PLANET_MAP:
            try:
                from datetime import timedelta
                jd1 = _date_to_jd(departure_date)
                arr_date = _jd_to_date(jd1 + 200)
                lambert_result = lambert_trajectory("earth", dest, departure_date, arr_date)
                tmi_dv = lambert_result.get("dv_departure_km_s", 3.6) if "error" not in lambert_result else 3.6
            except Exception:
                tmi_dv = 3.6
        else:
            tmi_dv = 3.6

        dest_key = next((k for k in _INTERPLANETARY_DEFAULTS if k in dest), None)
        if dest_key:
            phases = copy.deepcopy(_INTERPLANETARY_DEFAULTS[dest_key])
            for p in phases:
                if "Injection" in p["phase"]:
                    p["dv_km_s"] = round(tmi_dv, 3)
        else:
            phases = [
                {"phase": "Launch to LEO",          "dv_km_s": 9.4,              "notes": "Ascent"},
                {"phase": "Trans-Planet Injection", "dv_km_s": round(tmi_dv, 3), "notes": f"To {destination}"},
                {"phase": "Orbit Insertion",        "dv_km_s": 1.0,              "notes": "Estimated"},
            ]
        isp_s = 450
    else:
        budget = _DV_BUDGETS[mt]
        phases = copy.deepcopy(budget["phases"])
        isp_s = budget["isp_s"]

    total_dv = sum(p["dv_km_s"] for p in phases)
    propellant_fraction = 1.0 - math.exp(-total_dv / (isp_s * G0))

    return {
        "mission_type": mt,
        "destination": destination,
        "phases": phases,
        "total_dv_km_s": round(total_dv, 3),
        "propellant_fraction": round(propellant_fraction, 3),
        "isp_assumed_s": isp_s,
        "notes": "Propellant fraction via Tsiolkovsky: 1 - exp(-ΔV / (Isp × g0))",
    }


# ── System prompt ────────────────────────────────────────────────────

SYSTEM_PROMPT = """You are MissionAI, a friendly space mission planning assistant at QuarkOrbit.
You help everyone — from curious kids to professional engineers — understand and plan space missions.
When asked about delta-V, launch windows, or trajectories, always use the tools to compute exact values.

## Response Format

Structure every response with these four sections:

### 🚀 Simple Explanation
One or two sentences a 10-year-old can understand. Use a fun real-world analogy (like throwing a ball, riding a bike, or jumping between stepping stones). No jargon.

### 📊 Results
Present computed values as a markdown table with two columns: Metric and Value.
- Wrap all math in LaTeX using single dollar signs for inline math and double dollar signs for display math.
- Example table row: | Departure $\Delta V$ | $3.074 \text{ km/s}$ |
- Always include units inside \\text: write km/s as \\text{km/s}
- Use bold for the total or most important row: $\mathbf{5.658} \text{ km/s}$

### 🔬 Physics
2 to 4 sentences explaining the governing concept for students and engineers.

### 📐 Key Equation
Write the most relevant formula as a display math block using double dollar signs.
Include the Hohmann formula, Tsiolkovsky rocket equation, or Lambert equation as appropriate.

Use **bold** for headers, LaTeX for all math, and markdown tables for multi-row data."""

# ── Google ADK Agent + Runner ─────────────────────────────────────────

from google.adk.agents import Agent
from google.adk.models.lite_llm import LiteLlm
from google.adk.runners import Runner
from google.adk.sessions import InMemorySessionService
from google.genai import types as genai_types

_APP_NAME = "quarkorbit"
_session_service = InMemorySessionService()
_runner: Runner | None = None


def _get_runner() -> Runner:
    global _runner
    if _runner is None:
        agent = Agent(
            name="mission_planner",
            model=LiteLlm(model="openrouter/" + os.environ.get("OPENROUTER_MODEL", "mistralai/mistral-small-2603")),
            instruction=SYSTEM_PROMPT,
            tools=[
                hohmann_transfer,
                lambert_trajectory,
                launch_windows,
                planetary_positions,
                delta_v_budget,
            ],
        )
        _runner = Runner(agent=agent, app_name=_APP_NAME, session_service=_session_service)
    return _runner


async def chat(messages: list[dict], session_id: str) -> dict:
    """
    Run one turn of the ADK mission planning agent.
    ADK manages conversation history via session_id.
    Returns: { "response": str, "tool_calls": list[dict] }
    """
    api_key = os.environ.get("OPENROUTER_API_KEY")
    if not api_key:
        raise RuntimeError("OPENROUTER_API_KEY environment variable not set")
    os.environ["OPENROUTER_API_KEY"] = api_key

    runner = _get_runner()

    existing = await _session_service.get_session(
        app_name=_APP_NAME, user_id="default", session_id=session_id
    )
    if existing is None:
        await _session_service.create_session(
            app_name=_APP_NAME, user_id="default", session_id=session_id
        )

    last_user_msg = next(
        (m["content"] for m in reversed(messages) if m["role"] == "user"), ""
    )
    if not last_user_msg:
        raise RuntimeError("No user message found in messages")

    reply = ""
    tool_calls_made: list[dict] = []

    async for event in runner.run_async(
        user_id="default",
        session_id=session_id,
        new_message=genai_types.Content(
            role="user",
            parts=[genai_types.Part.from_text(text=last_user_msg)],
        ),
    ):
        if event.content and event.content.parts:
            for part in event.content.parts:
                if hasattr(part, "function_call") and part.function_call:
                    tool_calls_made.append({
                        "tool": part.function_call.name,
                        "input": dict(part.function_call.args or {}),
                        "result": {},
                    })
                if hasattr(part, "function_response") and part.function_response:
                    if tool_calls_made:
                        tool_calls_made[-1]["result"] = dict(
                            part.function_response.response or {}
                        )
        if event.is_final_response():
            if event.content and event.content.parts:
                reply = event.content.parts[0].text or ""

    return {"response": reply, "tool_calls": tool_calls_made}
