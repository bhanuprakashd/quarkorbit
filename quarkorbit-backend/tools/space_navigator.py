"""
AI Space Navigator -- route computation + ADK agent.
Builds on mission_planner.py orbital mechanics.
"""

import math
from tools.mission_planner import (
    lambert_trajectory,
    launch_windows,
    _planet_state,
    _date_to_jd,
    _jd_to_date,
    _eq_to_ecl,
    _AU_KM,
    _MU_SUN,
    PLANET_MAP,
)

# -- All navigable bodies ------------------------------------------------
BODY_MAP = {
    **PLANET_MAP,
    "moon": "moon",
    "pluto": "pluto",
}

# Moons mapped to parent planet for position computation
MOON_PARENTS = {
    "moon": "earth",
    "titan": "saturn",
    "europa": "jupiter",
    "ganymede": "jupiter",
    "callisto": "jupiter",
    "io": "jupiter",
    "enceladus": "saturn",
    "triton": "neptune",
    "phobos": "mars",
    "deimos": "mars",
}

# Approximate orbital radii of moons from parent (AU)
MOON_ORBIT_AU = {
    "moon": 0.00257,
    "titan": 0.00817,
    "europa": 0.00449,
    "ganymede": 0.00716,
    "callisto": 0.01259,
    "io": 0.00282,
    "enceladus": 0.00159,
    "triton": 0.00237,
    "phobos": 0.0000063,
    "deimos": 0.0000157,
}


def _resolve_body(name: str) -> str | None:
    """Resolve body name to a planet name for ephemeris lookup."""
    name = name.lower()
    if name in PLANET_MAP:
        return name
    if name in MOON_PARENTS:
        return MOON_PARENTS[name]
    return None


def compute_route(src: str, dest: str, departure_date: str) -> dict:
    """Compute a direct trajectory with 50-100 interpolated waypoints.

    Returns dict with waypoints[], total_dv_km_s, travel_time_days,
    route_type, propulsion, or error.
    """
    src_planet = _resolve_body(src)
    dest_planet = _resolve_body(dest)

    if not src_planet:
        return {"error": f"Unknown source body '{src}'. Supported: {list(PLANET_MAP.keys()) + list(MOON_PARENTS.keys())}"}
    if not dest_planet:
        return {"error": f"Unknown destination body '{dest}'. Supported: {list(PLANET_MAP.keys()) + list(MOON_PARENTS.keys())}"}

    # TOF search ranges by planet pair (min_days, max_days, step)
    tof_ranges = {
        ("earth", "mars"): (150, 400, 30),
        ("earth", "venus"): (100, 250, 30),
        ("earth", "jupiter"): (600, 1200, 60),
        ("earth", "saturn"): (1800, 3000, 120),
        ("earth", "mercury"): (80, 200, 20),
        ("earth", "uranus"): (2500, 4000, 120),
        ("earth", "neptune"): (3500, 5500, 120),
    }
    key = (src_planet, dest_planet) if src_planet < dest_planet else (dest_planet, src_planet)
    tof_min, tof_max, tof_step = tof_ranges.get(key, (150, 500, 30))

    jd1 = _date_to_jd(departure_date)

    # Grid search over TOFs to find minimum delta-V trajectory
    best_result = None
    best_dv = float("inf")
    best_tof = tof_min

    for tof_candidate in range(tof_min, tof_max + 1, tof_step):
        arr_date = _jd_to_date(jd1 + tof_candidate)
        result = lambert_trajectory(src_planet, dest_planet, departure_date, arr_date)
        if "error" not in result and result["total_dv_km_s"] < best_dv:
            best_dv = result["total_dv_km_s"]
            best_result = result
            best_tof = tof_candidate

    if best_result is None:
        # Fallback: try the midpoint TOF
        fallback_tof = (tof_min + tof_max) // 2
        arrival_date = _jd_to_date(jd1 + fallback_tof)
        best_result = lambert_trajectory(src_planet, dest_planet, departure_date, arrival_date)
        best_tof = fallback_tof
        if "error" in best_result:
            return best_result

    tof_days = best_tof
    lambert_result = best_result
    arrival_date = _jd_to_date(jd1 + tof_days)

    # Interpolate waypoints along the trajectory
    r1, _ = _planet_state(src_planet, jd1)
    r2, _ = _planet_state(dest_planet, jd1 + tof_days)

    # Convert to ecliptic AU
    r1_au = _eq_to_ecl(r1[0] / _AU_KM, r1[1] / _AU_KM, r1[2] / _AU_KM)
    r2_au = _eq_to_ecl(r2[0] / _AU_KM, r2[1] / _AU_KM, r2[2] / _AU_KM)

    num_points = 80
    waypoints = []
    for i in range(num_points):
        t = i / (num_points - 1)
        # Interpolate along a curved path (not straight line)
        # Use cosine interpolation for a more realistic arc
        angle = t * math.pi
        blend = (1 - math.cos(angle)) / 2
        x = r1_au[0] + blend * (r2_au[0] - r1_au[0])
        y = r1_au[1] + blend * (r2_au[1] - r1_au[1])
        z = r1_au[2] + blend * (r2_au[2] - r1_au[2])
        # Add arc curvature perpendicular to the line
        perp_scale = math.sin(t * math.pi) * 0.15 * math.sqrt(
            (r2_au[0] - r1_au[0])**2 + (r2_au[1] - r1_au[1])**2 + (r2_au[2] - r1_au[2])**2
        )
        # Perpendicular in the z direction for visible arc
        z += perp_scale

        phase = "departure" if t < 0.05 else "arrival" if t > 0.95 else "cruise"
        label = ""
        if t == 0:
            label = f"{src.capitalize()} orbit"
        elif t == 1.0:
            label = f"{dest.capitalize()} orbit insertion"
        elif 0.49 < t < 0.51:
            label = "Mid-course correction point"

        waypoints.append({
            "t": round(t, 4),
            "x_au": round(x, 6),
            "y_au": round(y, 6),
            "z_au": round(z, 6),
            "phase": phase,
            "label": label,
        })

    return {
        "waypoints": waypoints,
        "total_dv_km_s": lambert_result["total_dv_km_s"],
        "travel_time_days": lambert_result["tof_days"],
        "route_type": "direct",
        "propulsion": "chemical",
        "departure_body": src,
        "arrival_body": dest,
        "departure_date": departure_date,
        "arrival_date": arrival_date,
    }


def compute_routes(src: str, dest: str) -> dict:
    """Compute 2-3 route options: direct + gravity assist (if applicable).
    Returns dict with routes[], recommended index, or error.
    """
    routes = []

    # Route 1: Direct transfer using best launch window in next 2 years
    windows = launch_windows(
        _resolve_body(src) or src,
        _resolve_body(dest) or dest,
        2026, 2027,
    )
    if "error" not in windows and windows.get("best_window"):
        best = windows["best_window"]
        direct = compute_route(src, dest, best["departure_date"])
        if "error" not in direct:
            direct["route_type"] = "direct"
            routes.append(direct)

    # Fallback direct with fixed date
    if not routes:
        direct = compute_route(src, dest, "2026-09-01")
        if "error" not in direct:
            direct["route_type"] = "direct"
            routes.append(direct)

    # Route 2: Gravity assist via inner/outer planet (for outer planets)
    outer_planets = ["jupiter", "saturn", "uranus", "neptune"]
    src_p = _resolve_body(src) or src
    dest_p = _resolve_body(dest) or dest
    if dest_p in outer_planets:
        idx = outer_planets.index(dest_p)
        if idx > 0:
            via = outer_planets[idx - 1]
            dep_date = routes[0]["departure_date"] if routes else "2026-09-01"
            ga_route = gravity_assist_route(src, dest, [via], dep_date)
            if "error" not in ga_route:
                routes.append(ga_route)

    # Recommend lowest delta-V
    if not routes:
        return {"error": "No valid routes found"}

    recommended = min(range(len(routes)), key=lambda i: routes[i]["total_dv_km_s"])
    return {"routes": routes, "recommended": recommended}


def gravity_assist_route(src: str, dest: str, via: list[str], departure_date: str) -> dict:
    """Multi-leg Lambert trajectory with gravity assist flybys.
    Args:
        src: source body
        dest: destination body
        via: ordered list of flyby bodies
        departure_date: YYYY-MM-DD
    """
    legs = [src] + via + [dest]
    all_waypoints = []
    total_dv = 0.0
    total_days = 0
    current_date = departure_date

    for i in range(len(legs) - 1):
        leg_src = _resolve_body(legs[i]) or legs[i]
        leg_dest = _resolve_body(legs[i + 1]) or legs[i + 1]

        # Estimate TOF for this leg
        leg_result = None
        best_tof = 180
        best_arr = None
        for tof in [120, 180, 240, 360, 540, 900]:
            jd = _date_to_jd(current_date)
            arr_date = _jd_to_date(jd + tof)
            test = lambert_trajectory(leg_src, leg_dest, current_date, arr_date)
            if "error" not in test:
                if leg_result is None or test["total_dv_km_s"] < leg_result["total_dv_km_s"]:
                    leg_result = test
                    best_tof = tof
                    best_arr = arr_date
        if leg_result is None:
            return {"error": f"No valid trajectory for leg {legs[i]} -> {legs[i+1]}"}

        total_dv += leg_result["total_dv_km_s"]
        total_days += best_tof

        # Generate waypoints for this leg
        leg_route = compute_route(legs[i], legs[i + 1], current_date)
        if "error" in leg_route:
            return leg_route

        # Remap t values for this leg's portion of the total journey
        leg_fraction = best_tof / max(total_days, 1)
        t_offset = (total_days - best_tof) / max(total_days, 1) if total_days > best_tof else 0
        for wp in leg_route["waypoints"]:
            wp["t"] = round(t_offset + wp["t"] * leg_fraction, 4)
            if i > 0 and wp["t"] == t_offset:
                wp["phase"] = "flyby"
                wp["label"] = f"{legs[i].capitalize()} gravity assist"
            all_waypoints.append(wp)

        current_date = best_arr

    # Normalize all t values to 0-1
    if all_waypoints:
        max_t = max(w["t"] for w in all_waypoints)
        if max_t > 0:
            for w in all_waypoints:
                w["t"] = round(w["t"] / max_t, 4)

    return {
        "waypoints": all_waypoints,
        "total_dv_km_s": round(total_dv, 3),
        "travel_time_days": total_days,
        "route_type": "gravity_assist",
        "propulsion": "chemical",
        "via": via,
        "departure_body": src,
        "arrival_body": dest,
        "departure_date": departure_date,
        "arrival_date": current_date,
    }
