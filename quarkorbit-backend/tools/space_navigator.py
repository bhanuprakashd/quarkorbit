"""
AI Space Navigator -- route computation + ADK agent.
Builds on mission_planner.py orbital mechanics.
"""

import asyncio
import json
import math
import os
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
_DATA_DIR = os.path.join(os.path.dirname(__file__), "..", "data")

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

    # Return lightweight summaries for LLM (no waypoints — saves ~2K tokens per route)
    # Full waypoints are available via compute_route() directly
    summaries = []
    for r in routes:
        summaries.append({
            "route_type": r["route_type"],
            "total_dv_km_s": r["total_dv_km_s"],
            "travel_time_days": r["travel_time_days"],
            "propulsion": r["propulsion"],
            "departure_body": r["departure_body"],
            "arrival_body": r["arrival_body"],
            "departure_date": r["departure_date"],
            "arrival_date": r["arrival_date"],
            "via": r.get("via"),
            "waypoint_count": len(r.get("waypoints", [])),
        })

    return {"routes": summaries, "recommended": recommended, "_full_routes": routes}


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


# -- Porkchop Grid --------------------------------------------------------

def porkchop_grid(src: str, dest: str, year: int) -> dict:
    """30x30 Lambert DV grid for porkchop plot visualization."""
    src_p = _resolve_body(src) or src
    dest_p = _resolve_body(dest) or dest
    if src_p not in PLANET_MAP or dest_p not in PLANET_MAP:
        return {"error": "Both src and dest must be planets for porkchop plot"}

    jd_start = _date_to_jd(f"{year}-01-01")
    dep_step = 365.0 / 30
    dep_dates = [_jd_to_date(jd_start + i * dep_step) for i in range(30)]

    arr_step = (900 - 60) / 30
    arr_dates = [_jd_to_date(jd_start + 60 + i * arr_step) for i in range(30)]

    grid = []
    best = None
    for dep in dep_dates:
        row = []
        for arr in arr_dates:
            result = lambert_trajectory(src_p, dest_p, dep, arr)
            if "error" in result:
                row.append(None)
            else:
                dv = result["total_dv_km_s"]
                row.append(round(dv, 2))
                if best is None or dv < best["dv_km_s"]:
                    best = {"departure_date": dep, "arrival_date": arr, "dv_km_s": round(dv, 2)}
        grid.append(row)

    return {
        "src": src, "dest": dest,
        "departure_dates": dep_dates, "arrival_dates": arr_dates,
        "dv_grid": grid,
        "best": best or {"departure_date": dep_dates[0], "arrival_date": arr_dates[0], "dv_km_s": 0},
    }


# -- Interstellar Estimates ------------------------------------------------

_PROPULSION = {
    "chemical":   {"max_speed_c": 0.00005, "accel_ms2": 10.0, "label": "Chemical (current tech)"},
    "ion":        {"max_speed_c": 0.0003,  "accel_ms2": 0.001, "label": "Ion drive (Dawn-class)"},
    "nuclear":    {"max_speed_c": 0.00013, "accel_ms2": 5.0, "label": "Nuclear thermal (NERVA)"},
    "fusion":     {"max_speed_c": 0.05,    "accel_ms2": 0.05, "label": "Fusion (Project Daedalus)"},
    "solar_sail": {"max_speed_c": 0.01,    "accel_ms2": 0.006, "label": "Solar sail (Breakthrough Starshot)"},
    "warp":       {"max_speed_c": 100.0,   "accel_ms2": None, "label": "Warp drive (Alcubierre, fictional)"},
}

_C_KMS = 299792.458
_LY_KM = 9.461e12
_PC_LY = 3.26156


def _load_stars() -> list[dict]:
    with open(os.path.join(_DATA_DIR, "hyg_nearby_50.json")) as f:
        return json.load(f)


def _load_galaxies() -> list[dict]:
    with open(os.path.join(_DATA_DIR, "galaxies.json")) as f:
        return json.load(f)


def _star_distance_ly(name1: str, name2: str, stars: list[dict]) -> float | None:
    s1 = next((s for s in stars if s["name"].lower() == name1.lower()), None)
    s2 = next((s for s in stars if s["name"].lower() == name2.lower()), None)
    if not s1 or not s2:
        return None
    dx = (s1["x_pc"] - s2["x_pc"]) * _PC_LY
    dy = (s1["y_pc"] - s2["y_pc"]) * _PC_LY
    dz = (s1["z_pc"] - s2["z_pc"]) * _PC_LY
    return math.sqrt(dx**2 + dy**2 + dz**2)


def interstellar_estimate(src_star: str, dest_star: str, propulsion: str) -> dict:
    """Theoretical travel time between stars."""
    if propulsion not in _PROPULSION:
        return {"error": f"Unknown propulsion. Supported: {list(_PROPULSION.keys())}"}

    stars = _load_stars()
    dist_ly = _star_distance_ly(src_star, dest_star, stars)
    if dist_ly is None:
        return {"error": f"Unknown star. Supported: {[s['name'] for s in stars]}"}

    prop = _PROPULSION[propulsion]
    dist_km = dist_ly * _LY_KM
    v_max = prop["max_speed_c"] * _C_KMS

    if prop["accel_ms2"] is None:
        travel_time_years = dist_ly / prop["max_speed_c"]
        return {
            "src": src_star, "dest": dest_star, "distance_ly": round(dist_ly, 3),
            "propulsion": propulsion, "propulsion_label": prop["label"],
            "travel_time_years": round(travel_time_years, 1),
            "max_speed": f"{prop['max_speed_c']}c",
            "disclaimer": "Alcubierre warp drive is theoretical. No known physics allows FTL travel.",
        }

    accel = prop["accel_ms2"] / 1000.0
    t_accel = v_max / accel
    d_accel = 0.5 * accel * t_accel**2

    if 2 * d_accel >= dist_km:
        t_total = 2 * math.sqrt(dist_km / accel)
    else:
        d_cruise = dist_km - 2 * d_accel
        t_cruise = d_cruise / v_max
        t_total = 2 * t_accel + t_cruise

    travel_time_years = t_total / (365.25 * 86400)

    return {
        "src": src_star, "dest": dest_star, "distance_ly": round(dist_ly, 3),
        "propulsion": propulsion, "propulsion_label": prop["label"],
        "travel_time_years": round(travel_time_years, 1),
        "max_speed": f"{prop['max_speed_c']}c",
        "accel_ms2": prop["accel_ms2"],
    }


# -- Universe Bodies -------------------------------------------------------

_bodies_cache: dict | None = None
_bodies_cache_date: str | None = None


def get_universe_bodies(date: str) -> dict:
    """Return all renderable bodies with positions."""
    global _bodies_cache, _bodies_cache_date
    if _bodies_cache and _bodies_cache_date == date:
        return _bodies_cache

    bodies = []
    jd = _date_to_jd(date)

    planet_radii = {
        "mercury": 2439.7, "venus": 6051.8, "earth": 6371.0, "mars": 3389.5,
        "jupiter": 69911, "saturn": 58232, "uranus": 25362, "neptune": 24622,
    }
    planet_textures = {
        "mercury": "mercury.jpg", "venus": "venus.jpg", "earth": "earth.jpg",
        "mars": "mars.jpg", "jupiter": "jupiter.jpg", "saturn": "saturn.jpg",
        "uranus": "uranus.jpg", "neptune": "neptune.jpg",
    }

    for name in PLANET_MAP:
        try:
            r, _ = _planet_state(name, jd)
            x, y, z = _eq_to_ecl(r[0] / _AU_KM, r[1] / _AU_KM, r[2] / _AU_KM)
            bodies.append({
                "name": name, "type": "planet",
                "x": round(x, 6), "y": round(y, 6), "z": round(z, 6),
                "unit": "au", "radius_km": planet_radii.get(name, 5000),
                "texture": planet_textures.get(name),
            })
        except Exception:
            pass

    for moon_name, parent in MOON_PARENTS.items():
        parent_body = next((b for b in bodies if b["name"] == parent), None)
        if parent_body:
            offset = MOON_ORBIT_AU.get(moon_name, 0.005)
            bodies.append({
                "name": moon_name, "type": "moon",
                "x": round(parent_body["x"] + offset, 6),
                "y": round(parent_body["y"], 6),
                "z": round(parent_body["z"], 6),
                "unit": "au", "parent": parent, "radius_km": None,
            })

    stars = _load_stars()
    for star in stars:
        if star["name"] == "Sol":
            continue
        bodies.append({
            "name": star["name"], "type": "star",
            "x": round(star["x_pc"], 6), "y": round(star["y_pc"], 6), "z": round(star["z_pc"], 6),
            "unit": "pc", "spect": star.get("spect"), "mag": star.get("mag"),
        })

    galaxies = _load_galaxies()
    for g in galaxies:
        bodies.append({
            "name": g["name"], "type": "galaxy",
            "x": g["x_mpc"], "y": g["y_mpc"], "z": g["z_mpc"],
            "unit": "mpc", "diameter_kly": g.get("diameter_kly"),
        })

    result = {"date": date, "bodies": bodies}
    _bodies_cache = result
    _bodies_cache_date = date
    return result


# ── ADK Navigator Agent ─────────────────────────────────────────────

from google.adk.agents import Agent
from google.adk.models.lite_llm import LiteLlm
from google.adk.runners import Runner
from google.adk.sessions import InMemorySessionService
from google.genai import types as genai_types

NAVIGATOR_SYSTEM_PROMPT = """You are NavigatorAI, the AI copilot of the QuarkOrbit Space Navigator.
You help users plan space routes from anywhere to anywhere in the universe and explain the physics behind optimal trajectories.

## Your Capabilities
- Compute direct and gravity-assist routes between planets, moons, stars, and galaxies
- Generate porkchop plots to find optimal launch windows
- Estimate interstellar travel times with different propulsion technologies
- Explain orbital mechanics, gravity assists, delta-V budgets, and trajectory physics

## Response Structure

When planning a route, ALWAYS use tools to compute actual values. Then respond with:

### Route Options
Present 1-3 computed routes as a markdown table:
| Option | Route | Delta-V (km/s) | Travel Time | Propulsion |
Include your recommendation and WHY (fuel efficiency, time, gravity assists).

### Narration Script
After computing routes, generate a narration script as a JSON array:
```json
[
  {"t": 0.0, "text": "Departing [body]..."},
  {"t": 0.1, "text": "Passing [landmark]..."},
  {"t": 0.95, "text": "Arriving at [destination]..."}
]
```
Generate 8-12 narration blocks covering: departure burn, notable landmarks, mid-course corrections, gravity assists (if any), approach phase, and arrival burn.

### Physics
Explain the key physics concept in 2-3 sentences.

## Scale Awareness
- Planet-to-planet: use real orbital mechanics (Lambert solver, Hohmann transfers)
- Star-to-star: use theoretical propulsion estimates, clearly label as theoretical
- Galaxy-to-galaxy: use sci-fi estimates, clearly state no known physics allows this

Always be enthusiastic about space exploration!"""

_NAV_APP_NAME = "navigator"
_nav_session_service = InMemorySessionService()
_nav_runner: Runner | None = None


def _get_nav_runner() -> Runner:
    global _nav_runner
    if _nav_runner is None:
        agent = Agent(
            name="navigator",
            model=LiteLlm(model="openrouter/" + os.environ.get("OPENROUTER_MODEL", "google/gemini-2.5-flash-lite-preview-09-2025")),
            instruction=NAVIGATOR_SYSTEM_PROMPT,
            tools=[
                compute_route,
                compute_routes,
                gravity_assist_route,
                interstellar_estimate,
            ],
        )
        _nav_runner = Runner(agent=agent, app_name=_NAV_APP_NAME, session_service=_nav_session_service)
    return _nav_runner


async def chat(messages: list[dict], session_id: str, route_context: dict | None = None) -> dict:
    """Run one turn of the navigator agent. Returns {response, tool_calls}."""
    api_key = os.environ.get("OPENROUTER_API_KEY")
    if not api_key:
        raise RuntimeError("OPENROUTER_API_KEY environment variable not set")

    runner = _get_nav_runner()

    existing = await _nav_session_service.get_session(
        app_name=_NAV_APP_NAME, user_id="default", session_id=session_id
    )
    if existing is None:
        await _nav_session_service.create_session(
            app_name=_NAV_APP_NAME, user_id="default", session_id=session_id
        )

    last_user_msg = next(
        (m["content"] for m in reversed(messages) if m["role"] == "user"), ""
    )
    if not last_user_msg:
        raise RuntimeError("No user message found")

    if route_context:
        last_user_msg = f"[Active route context: {json.dumps(route_context)}]\n\n{last_user_msg}"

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
