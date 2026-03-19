# AI Space Navigator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an AI-powered interplanetary/interstellar flight planner with cinematic 3D animated playback, AI route reasoning, and live narration.

**Architecture:** Backend extends `mission_planner.py` math with route computation + ADK narrator agent in a new `space_navigator.py`. Frontend creates a new `/tools/space-navigator` page with Three.js scene (React Three Fiber + drei), timeline scrubber, and AI chat panel. Spacekit.js is NOT used (the project already uses @react-three/fiber — adding a vanilla Three.js lib would conflict).

**Tech Stack:** Python/FastAPI (backend), Google ADK + OpenRouter (AI), React Three Fiber + drei (3D), Next.js (frontend), pytest (tests)

**Spec:** `docs/superpowers/specs/2026-03-19-ai-space-navigator-design.md`

---

## File Structure

### Backend (new files)

| File | Responsibility |
|---|---|
| `quarkorbit-backend/tools/space_navigator.py` | Route computation functions + ADK navigator agent |
| `quarkorbit-backend/data/hyg_nearby_50.json` | Pre-filtered HYG star catalog (~50 stars within 20 ly) |
| `quarkorbit-backend/data/galaxies.json` | Local Group galaxy positions (~10 entries) |
| `quarkorbit-backend/tests/test_space_navigator.py` | Unit tests for all route computation functions |

### Backend (modified files)

| File | Change |
|---|---|
| `quarkorbit-backend/main.py` | Add 4 new endpoints: `/api/navigator/plan`, `/api/navigator/chat`, `/api/navigator/bodies`, `/api/navigator/porkchop` |
| `quarkorbit-backend/tools/mission_planner.py` | No changes — import its functions from `space_navigator.py` |

### Frontend (new files)

| File | Responsibility |
|---|---|
| `quarkorbit/app/tools/space-navigator/page.tsx` | Main page — layout, state, API calls, chat panel |
| `quarkorbit/app/tools/space-navigator/components/UniverseScene.tsx` | Three.js scene — planets, stars, spacecraft, trail, animation |
| `quarkorbit/app/tools/space-navigator/components/FlightHUD.tsx` | Flight stats overlay — ΔV, fuel, speed, phase |
| `quarkorbit/app/tools/space-navigator/components/TimelineScrubber.tsx` | Playback controls — play/pause, seek, speed |
| `quarkorbit/app/tools/space-navigator/components/PorkchopPlot.tsx` | Canvas 2D heatmap for launch windows |
| `quarkorbit/app/tools/space-navigator/types.ts` | TypeScript types — RouteOption, Waypoint, BodyInfo, NarrationBlock |
| `quarkorbit/app/tools/space-navigator/bodies.ts` | Planet texture URLs, radii, colors — static data for the renderer |

### Frontend (modified files)

| File | Change |
|---|---|
| `quarkorbit/app/products/page.tsx` | Update "Orbital AI Platform" to "AI Space Navigator" with `href: '/tools/space-navigator'` |

---

## Task 1: Route Computation Core

**Files:**
- Create: `quarkorbit-backend/tools/space_navigator.py`
- Create: `quarkorbit-backend/tests/test_space_navigator.py`

This task creates the pure computation functions (no AI agent yet). Imports math from `mission_planner.py`.

- [ ] **Step 1: Write failing test for `compute_route`**

```python
# quarkorbit-backend/tests/test_space_navigator.py
import pytest
from tools.space_navigator import compute_route

def test_compute_route_earth_mars():
    result = compute_route("earth", "mars", "2026-07-01")
    assert "error" not in result
    assert "waypoints" in result
    assert len(result["waypoints"]) >= 50
    assert len(result["waypoints"]) <= 100
    # t values should be monotonically increasing 0 to 1
    ts = [w["t"] for w in result["waypoints"]]
    assert ts[0] == 0.0
    assert ts[-1] == 1.0
    assert all(ts[i] < ts[i+1] for i in range(len(ts)-1))
    # known Earth-Mars ΔV is roughly 3-7 km/s total
    assert 2.0 < result["total_dv_km_s"] < 10.0
    assert result["travel_time_days"] > 100
    assert result["route_type"] == "direct"
    assert result["propulsion"] == "chemical"

def test_compute_route_invalid_body():
    result = compute_route("earth", "pluto_moon_xyz", "2026-07-01")
    assert "error" in result

def test_waypoint_smoothness():
    """Verify no position jumps > 0.5 AU between consecutive waypoints."""
    result = compute_route("earth", "mars", "2026-07-01")
    assert "error" not in result
    wps = result["waypoints"]
    for i in range(1, len(wps)):
        dx = wps[i]["x_au"] - wps[i-1]["x_au"]
        dy = wps[i]["y_au"] - wps[i-1]["y_au"]
        dz = wps[i]["z_au"] - wps[i-1]["z_au"]
        jump = (dx**2 + dy**2 + dz**2) ** 0.5
        assert jump < 0.5, f"Position jump {jump:.3f} AU at waypoint {i}"
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd quarkorbit-backend && python -m pytest tests/test_space_navigator.py -v`
Expected: FAIL with `ModuleNotFoundError` or `ImportError`

- [ ] **Step 3: Implement `compute_route`**

```python
# quarkorbit-backend/tools/space_navigator.py
"""
AI Space Navigator — route computation + ADK agent.
Builds on mission_planner.py orbital mechanics.
"""

import math
from tools.mission_planner import (
    lambert_trajectory,
    _planet_state,
    _date_to_jd,
    _jd_to_date,
    _eq_to_ecl,
    _AU_KM,
    _MU_SUN,
    PLANET_MAP,
)

# ── All navigable bodies ────────────────────────────────────────────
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

    # Estimate good arrival date based on distance
    tof_estimates = {
        ("earth", "mars"): 210,
        ("earth", "venus"): 150,
        ("earth", "jupiter"): 900,
        ("earth", "saturn"): 2200,
        ("earth", "mercury"): 120,
        ("earth", "uranus"): 3000,
        ("earth", "neptune"): 4500,
    }
    key = (src_planet, dest_planet) if src_planet < dest_planet else (dest_planet, src_planet)
    tof_days = tof_estimates.get(key, 300)

    jd1 = _date_to_jd(departure_date)
    arrival_date = _jd_to_date(jd1 + tof_days)

    # Use existing Lambert solver
    lambert_result = lambert_trajectory(src_planet, dest_planet, departure_date, arrival_date)
    if "error" in lambert_result:
        return lambert_result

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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd quarkorbit-backend && python -m pytest tests/test_space_navigator.py::test_compute_route_earth_mars -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add quarkorbit-backend/tools/space_navigator.py quarkorbit-backend/tests/test_space_navigator.py
git commit -m "feat(navigator): add compute_route with Lambert-based waypoint interpolation"
```

---

## Task 2: Multi-Route Computation & Gravity Assists

**Files:**
- Modify: `quarkorbit-backend/tools/space_navigator.py`
- Modify: `quarkorbit-backend/tests/test_space_navigator.py`

- [ ] **Step 1: Write failing tests**

```python
# Add to tests/test_space_navigator.py
from tools.space_navigator import compute_routes, gravity_assist_route

def test_compute_routes_returns_multiple():
    result = compute_routes("earth", "mars")
    assert "routes" in result
    assert len(result["routes"]) >= 1
    assert len(result["routes"]) <= 3
    for route in result["routes"]:
        assert "waypoints" in route
        assert "total_dv_km_s" in route
        assert "route_type" in route

def test_compute_routes_has_recommended():
    result = compute_routes("earth", "mars")
    assert "recommended" in result
    assert 0 <= result["recommended"] < len(result["routes"])

def test_gravity_assist_earth_saturn_via_jupiter():
    result = gravity_assist_route("earth", "saturn", ["jupiter"], "2026-07-01")
    if "error" not in result:
        assert result["total_dv_km_s"] > 0
        assert result["route_type"] == "gravity_assist"
        assert len(result["waypoints"]) >= 50
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd quarkorbit-backend && python -m pytest tests/test_space_navigator.py -v -k "routes or gravity"`
Expected: FAIL with `ImportError`

- [ ] **Step 3: Implement `compute_routes` and `gravity_assist_route`**

```python
# Add to quarkorbit-backend/tools/space_navigator.py

from tools.mission_planner import launch_windows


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

    # Recommend lowest ΔV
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
            return {"error": f"No valid trajectory for leg {legs[i]} → {legs[i+1]}"}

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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd quarkorbit-backend && python -m pytest tests/test_space_navigator.py -v`
Expected: ALL PASS

- [ ] **Step 5: Commit**

```bash
git add quarkorbit-backend/tools/space_navigator.py quarkorbit-backend/tests/test_space_navigator.py
git commit -m "feat(navigator): add compute_routes and gravity_assist_route"
```

---

## Task 3: Porkchop Grid & Interstellar Estimates

**Files:**
- Modify: `quarkorbit-backend/tools/space_navigator.py`
- Create: `quarkorbit-backend/data/hyg_nearby_50.json`
- Create: `quarkorbit-backend/data/galaxies.json`
- Modify: `quarkorbit-backend/tests/test_space_navigator.py`

- [ ] **Step 1: Write failing tests**

```python
# Add to tests/test_space_navigator.py
from tools.space_navigator import porkchop_grid, interstellar_estimate, get_universe_bodies

def test_porkchop_grid_earth_mars():
    result = porkchop_grid("earth", "mars", 2026)
    assert "dv_grid" in result
    assert len(result["departure_dates"]) == 30
    assert len(result["arrival_dates"]) == 30
    assert len(result["dv_grid"]) == 30
    assert len(result["dv_grid"][0]) == 30
    assert "best" in result
    assert result["best"]["dv_km_s"] > 0

def test_interstellar_estimate_alpha_centauri():
    result = interstellar_estimate("sol", "alpha_centauri", "fusion")
    assert "error" not in result
    assert result["travel_time_years"] > 50  # ~85 years at 0.05c
    assert result["propulsion"] == "fusion"
    assert result["distance_ly"] > 4.0

def test_get_universe_bodies():
    result = get_universe_bodies("2026-06-15")
    assert "bodies" in result
    # Should have planets + moons + stars + galaxies
    types = set(b["type"] for b in result["bodies"])
    assert "planet" in types
    assert "star" in types
    assert len(result["bodies"]) > 30
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd quarkorbit-backend && python -m pytest tests/test_space_navigator.py -v -k "porkchop or interstellar or universe"`
Expected: FAIL

- [ ] **Step 3: Create data directory and data files**

Run: `mkdir -p quarkorbit-backend/data`

- [ ] **Step 3a: Create star and galaxy data files**

```json
// quarkorbit-backend/data/hyg_nearby_50.json
[
  {"name": "Sol", "x_pc": 0, "y_pc": 0, "z_pc": 0, "mag": -26.74, "spect": "G2V", "dist_ly": 0},
  {"name": "Proxima Centauri", "x_pc": -0.472, "y_pc": -0.361, "z_pc": -1.151, "mag": 11.13, "spect": "M5.5V", "dist_ly": 4.244},
  {"name": "Alpha Centauri A", "x_pc": -0.495, "y_pc": -0.363, "z_pc": -1.140, "mag": 0.01, "spect": "G2V", "dist_ly": 4.367},
  {"name": "Alpha Centauri B", "x_pc": -0.495, "y_pc": -0.363, "z_pc": -1.140, "mag": 1.33, "spect": "K1V", "dist_ly": 4.367},
  {"name": "Barnard's Star", "x_pc": -0.019, "y_pc": 1.531, "z_pc": 0.967, "mag": 9.51, "spect": "M4.0V", "dist_ly": 5.978},
  {"name": "Wolf 359", "x_pc": -2.090, "y_pc": 0.576, "z_pc": 1.327, "mag": 13.53, "spect": "M6.5V", "dist_ly": 7.856},
  {"name": "Lalande 21185", "x_pc": -1.641, "y_pc": 1.376, "z_pc": 2.026, "mag": 7.52, "spect": "M2.0V", "dist_ly": 8.307},
  {"name": "Sirius A", "x_pc": -1.613, "y_pc": -1.028, "z_pc": -0.540, "mag": -1.46, "spect": "A1V", "dist_ly": 8.611},
  {"name": "Sirius B", "x_pc": -1.613, "y_pc": -1.028, "z_pc": -0.540, "mag": 8.44, "spect": "DA2", "dist_ly": 8.611},
  {"name": "Luyten 726-8 A", "x_pc": -0.623, "y_pc": -0.831, "z_pc": -2.463, "mag": 12.56, "spect": "M5.5V", "dist_ly": 8.728},
  {"name": "Ross 154", "x_pc": 1.909, "y_pc": -0.576, "z_pc": -1.682, "mag": 10.43, "spect": "M3.5V", "dist_ly": 9.693},
  {"name": "Ross 248", "x_pc": 2.385, "y_pc": 2.366, "z_pc": 1.682, "mag": 12.29, "spect": "M5.5V", "dist_ly": 10.322},
  {"name": "Epsilon Eridani", "x_pc": 1.843, "y_pc": 0.906, "z_pc": -2.631, "mag": 3.73, "spect": "K2V", "dist_ly": 10.522},
  {"name": "Lacaille 9352", "x_pc": 0.490, "y_pc": -1.261, "z_pc": -3.092, "mag": 7.34, "spect": "M1.5V", "dist_ly": 10.742},
  {"name": "Ross 128", "x_pc": -2.976, "y_pc": 1.067, "z_pc": 1.367, "mag": 11.13, "spect": "M4.0V", "dist_ly": 11.007},
  {"name": "EZ Aquarii", "x_pc": -1.125, "y_pc": -0.605, "z_pc": -3.212, "mag": 13.33, "spect": "M5.0V", "dist_ly": 11.266},
  {"name": "61 Cygni A", "x_pc": 2.059, "y_pc": 3.068, "z_pc": 1.173, "mag": 5.21, "spect": "K5.0V", "dist_ly": 11.403},
  {"name": "Procyon A", "x_pc": -2.735, "y_pc": -1.399, "z_pc": 1.200, "mag": 0.34, "spect": "F5IV", "dist_ly": 11.446},
  {"name": "Struve 2398 A", "x_pc": 1.134, "y_pc": 3.488, "z_pc": 0.380, "mag": 8.94, "spect": "M3.0V", "dist_ly": 11.525},
  {"name": "Groombridge 34 A", "x_pc": 0.299, "y_pc": 2.793, "z_pc": 2.642, "mag": 8.08, "spect": "M1.5V", "dist_ly": 11.624},
  {"name": "Epsilon Indi", "x_pc": 1.605, "y_pc": 0.096, "z_pc": -3.338, "mag": 4.69, "spect": "K5V", "dist_ly": 11.824},
  {"name": "Tau Ceti", "x_pc": -1.690, "y_pc": -2.845, "z_pc": -2.290, "mag": 3.50, "spect": "G8V", "dist_ly": 11.912},
  {"name": "GJ 1061", "x_pc": -0.985, "y_pc": -1.455, "z_pc": -3.390, "mag": 13.09, "spect": "M5.5V", "dist_ly": 12.036},
  {"name": "YZ Ceti", "x_pc": -0.756, "y_pc": -2.686, "z_pc": -2.970, "mag": 12.17, "spect": "M4.5V", "dist_ly": 12.132},
  {"name": "Luyten's Star", "x_pc": -1.005, "y_pc": 2.556, "z_pc": 2.977, "mag": 9.87, "spect": "M3.5V", "dist_ly": 12.366},
  {"name": "Teegarden's Star", "x_pc": -2.262, "y_pc": 2.607, "z_pc": 1.752, "mag": 15.40, "spect": "M7.0V", "dist_ly": 12.497},
  {"name": "Kapteyn's Star", "x_pc": 1.554, "y_pc": -2.058, "z_pc": -3.271, "mag": 8.85, "spect": "M1.5V", "dist_ly": 12.777},
  {"name": "Lacaille 8760", "x_pc": 0.886, "y_pc": -1.327, "z_pc": -3.478, "mag": 6.67, "spect": "M0.0V", "dist_ly": 12.948},
  {"name": "Kruger 60 A", "x_pc": 1.251, "y_pc": 3.490, "z_pc": 1.632, "mag": 9.85, "spect": "M3.0V", "dist_ly": 13.149},
  {"name": "Wolf 1061", "x_pc": -3.107, "y_pc": -0.489, "z_pc": -2.257, "mag": 10.07, "spect": "M3.5V", "dist_ly": 14.050}
]
```

```json
// quarkorbit-backend/data/galaxies.json
[
  {"name": "Milky Way", "x_mpc": 0, "y_mpc": 0, "z_mpc": 0, "type": "SBbc", "diameter_kly": 105.7},
  {"name": "Andromeda (M31)", "x_mpc": 0.77, "y_mpc": 0, "z_mpc": 0, "type": "SA(s)b", "diameter_kly": 152.0},
  {"name": "Triangulum (M33)", "x_mpc": 0.86, "y_mpc": 0.12, "z_mpc": -0.05, "type": "SA(s)cd", "diameter_kly": 61.0},
  {"name": "Large Magellanic Cloud", "x_mpc": 0.05, "y_mpc": -0.03, "z_mpc": -0.01, "type": "SB(s)m", "diameter_kly": 14.0},
  {"name": "Small Magellanic Cloud", "x_mpc": 0.06, "y_mpc": -0.04, "z_mpc": -0.01, "type": "SB(s)mp", "diameter_kly": 7.0},
  {"name": "Sagittarius Dwarf", "x_mpc": 0.003, "y_mpc": 0.001, "z_mpc": -0.002, "type": "dE", "diameter_kly": 10.0},
  {"name": "Canis Major Dwarf", "x_mpc": 0.002, "y_mpc": -0.001, "z_mpc": 0.001, "type": "Irr", "diameter_kly": 5.0},
  {"name": "Ursa Minor Dwarf", "x_mpc": 0.06, "y_mpc": 0.02, "z_mpc": 0.03, "type": "dE", "diameter_kly": 2.0},
  {"name": "Draco Dwarf", "x_mpc": 0.08, "y_mpc": 0.01, "z_mpc": 0.04, "type": "dE", "diameter_kly": 1.5},
  {"name": "NGC 6822", "x_mpc": 0.49, "y_mpc": -0.10, "z_mpc": -0.05, "type": "IB(s)m", "diameter_kly": 7.0}
]
```

- [ ] **Step 4: Implement `porkchop_grid`, `interstellar_estimate`, `get_universe_bodies`**

```python
# Add to quarkorbit-backend/tools/space_navigator.py

import json
import os
import asyncio

_DATA_DIR = os.path.join(os.path.dirname(__file__), "..", "data")

# ── Porkchop Grid ───────────────────────────────────────────────────

def porkchop_grid(src: str, dest: str, year: int) -> dict:
    """30x30 Lambert ΔV grid for porkchop plot visualization."""
    src_p = _resolve_body(src) or src
    dest_p = _resolve_body(dest) or dest
    if src_p not in PLANET_MAP or dest_p not in PLANET_MAP:
        return {"error": "Both src and dest must be planets for porkchop plot"}

    # 30 departure dates across the year
    jd_start = _date_to_jd(f"{year}-01-01")
    dep_step = 365.0 / 30
    dep_dates = [_jd_to_date(jd_start + i * dep_step) for i in range(30)]

    # 30 arrival dates: 60-900 days after start of year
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
        "src": src,
        "dest": dest,
        "departure_dates": dep_dates,
        "arrival_dates": arr_dates,
        "dv_grid": grid,
        "best": best or {"departure_date": dep_dates[0], "arrival_date": arr_dates[0], "dv_km_s": 0},
    }


# ── Interstellar Estimates ──────────────────────────────────────────

_PROPULSION = {
    "chemical":       {"max_speed_c": 0.00005, "accel_ms2": 10.0, "label": "Chemical (current tech)"},
    "ion":            {"max_speed_c": 0.0003,  "accel_ms2": 0.001, "label": "Ion drive (Dawn-class)"},
    "nuclear":        {"max_speed_c": 0.00013, "accel_ms2": 5.0, "label": "Nuclear thermal (NERVA)"},
    "fusion":         {"max_speed_c": 0.05,    "accel_ms2": 0.05, "label": "Fusion (Project Daedalus)"},
    "solar_sail":     {"max_speed_c": 0.01,    "accel_ms2": 0.006, "label": "Solar sail (Breakthrough Starshot)"},
    "warp":           {"max_speed_c": 100.0,   "accel_ms2": None, "label": "Warp drive (Alcubierre, fictional)"},
}

_C_KMS = 299792.458  # speed of light km/s
_LY_KM = 9.461e12    # km per light-year
_PC_LY = 3.26156     # light-years per parsec

# Load star data
def _load_stars() -> list[dict]:
    path = os.path.join(_DATA_DIR, "hyg_nearby_50.json")
    with open(path) as f:
        return json.load(f)

def _load_galaxies() -> list[dict]:
    path = os.path.join(_DATA_DIR, "galaxies.json")
    with open(path) as f:
        return json.load(f)

def _star_distance_ly(name1: str, name2: str, stars: list[dict]) -> float | None:
    """Distance between two stars in light-years."""
    s1 = next((s for s in stars if s["name"].lower() == name1.lower()), None)
    s2 = next((s for s in stars if s["name"].lower() == name2.lower()), None)
    if not s1 or not s2:
        return None
    dx = (s1["x_pc"] - s2["x_pc"]) * _PC_LY
    dy = (s1["y_pc"] - s2["y_pc"]) * _PC_LY
    dz = (s1["z_pc"] - s2["z_pc"]) * _PC_LY
    return math.sqrt(dx**2 + dy**2 + dz**2)


def interstellar_estimate(src_star: str, dest_star: str, propulsion: str) -> dict:
    """Theoretical travel time between stars using specified propulsion.

    Uses constant-acceleration/deceleration model:
    Phase 1: accelerate to max speed
    Phase 2: cruise
    Phase 3: decelerate to zero
    """
    if propulsion not in _PROPULSION:
        return {"error": f"Unknown propulsion '{propulsion}'. Supported: {list(_PROPULSION.keys())}"}

    stars = _load_stars()
    dist_ly = _star_distance_ly(src_star, dest_star, stars)
    if dist_ly is None:
        return {"error": f"Unknown star name. Supported: {[s['name'] for s in stars]}"}

    prop = _PROPULSION[propulsion]
    dist_km = dist_ly * _LY_KM
    v_max = prop["max_speed_c"] * _C_KMS  # km/s

    if prop["accel_ms2"] is None:
        # Warp drive — fictional instant travel
        travel_time_years = dist_ly / prop["max_speed_c"]  # light-years / c
        return {
            "src": src_star,
            "dest": dest_star,
            "distance_ly": round(dist_ly, 3),
            "propulsion": propulsion,
            "propulsion_label": prop["label"],
            "travel_time_years": round(travel_time_years, 1),
            "max_speed": f"{prop['max_speed_c']}c",
            "disclaimer": "Alcubierre warp drive is a theoretical concept. No known physics allows FTL travel.",
        }

    accel = prop["accel_ms2"] / 1000.0  # convert to km/s²
    # Time to reach max speed
    t_accel = v_max / accel  # seconds
    d_accel = 0.5 * accel * t_accel**2  # km

    if 2 * d_accel >= dist_km:
        # No cruise phase — accelerate then decelerate
        t_total = 2 * math.sqrt(dist_km / accel)
    else:
        d_cruise = dist_km - 2 * d_accel
        t_cruise = d_cruise / v_max
        t_total = 2 * t_accel + t_cruise

    travel_time_years = t_total / (365.25 * 86400)

    return {
        "src": src_star,
        "dest": dest_star,
        "distance_ly": round(dist_ly, 3),
        "propulsion": propulsion,
        "propulsion_label": prop["label"],
        "travel_time_years": round(travel_time_years, 1),
        "max_speed": f"{prop['max_speed_c']}c",
        "accel_ms2": prop["accel_ms2"],
    }


# ── Universe Bodies ─────────────────────────────────────────────────

_bodies_cache: dict | None = None
_bodies_cache_date: str | None = None


def get_universe_bodies(date: str) -> dict:
    """Return all renderable bodies with positions for the Three.js scene."""
    global _bodies_cache, _bodies_cache_date
    if _bodies_cache and _bodies_cache_date == date:
        return _bodies_cache

    bodies = []

    # Planets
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
                "unit": "au",
                "radius_km": planet_radii.get(name, 5000),
                "texture": planet_textures.get(name),
            })
        except Exception:
            pass

    # Moons (approximate: offset from parent planet)
    for moon_name, parent in MOON_PARENTS.items():
        parent_body = next((b for b in bodies if b["name"] == parent), None)
        if parent_body:
            offset = MOON_ORBIT_AU.get(moon_name, 0.005)
            bodies.append({
                "name": moon_name, "type": "moon",
                "x": round(parent_body["x"] + offset, 6),
                "y": round(parent_body["y"], 6),
                "z": round(parent_body["z"], 6),
                "unit": "au",
                "parent": parent,
                "radius_km": None,
            })

    # Stars
    stars = _load_stars()
    for star in stars:
        if star["name"] == "Sol":
            continue  # Sun is the origin
        bodies.append({
            "name": star["name"], "type": "star",
            "x": round(star["x_pc"], 6),
            "y": round(star["y_pc"], 6),
            "z": round(star["z_pc"], 6),
            "unit": "pc",
            "spect": star.get("spect"),
            "mag": star.get("mag"),
        })

    # Galaxies
    galaxies = _load_galaxies()
    for g in galaxies:
        bodies.append({
            "name": g["name"], "type": "galaxy",
            "x": g["x_mpc"], "y": g["y_mpc"], "z": g["z_mpc"],
            "unit": "mpc",
            "diameter_kly": g.get("diameter_kly"),
        })

    result = {"date": date, "bodies": bodies}
    _bodies_cache = result
    _bodies_cache_date = date
    return result
```

- [ ] **Step 5: Run all tests**

Run: `cd quarkorbit-backend && python -m pytest tests/test_space_navigator.py -v`
Expected: ALL PASS

- [ ] **Step 6: Commit**

```bash
git add quarkorbit-backend/tools/space_navigator.py quarkorbit-backend/data/ quarkorbit-backend/tests/test_space_navigator.py
git commit -m "feat(navigator): add porkchop grid, interstellar estimates, universe bodies"
```

---

## Task 4: ADK Navigator Agent

**Files:**
- Modify: `quarkorbit-backend/tools/space_navigator.py`

Adds the ADK agent with system prompt and chat function, same pattern as `mission_planner.py`.

- [ ] **Step 1: Write failing test**

```python
# Add to tests/test_space_navigator.py
import asyncio
from tools.space_navigator import chat as navigator_chat

def test_navigator_chat_returns_response():
    """Integration test — requires OPENROUTER_API_KEY env var."""
    import os
    if not os.environ.get("OPENROUTER_API_KEY"):
        pytest.skip("OPENROUTER_API_KEY not set")
    result = asyncio.run(navigator_chat(
        messages=[{"role": "user", "content": "Plan a route from Earth to Mars"}],
        session_id="test-nav-001",
    ))
    assert "response" in result
    assert len(result["response"]) > 0
    assert "tool_calls" in result
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd quarkorbit-backend && python -m pytest tests/test_space_navigator.py::test_navigator_chat_returns_response -v`
Expected: FAIL with `ImportError`

- [ ] **Step 3: Implement ADK agent**

```python
# Add to quarkorbit-backend/tools/space_navigator.py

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
| Option | Route | ΔV (km/s) | Travel Time | Propulsion |
Include your recommendation and WHY (fuel efficiency, time, gravity assists).

### Narration Script
After the user selects a route, generate a narration script as a JSON array:
```json
[
  {"t": 0.0, "text": "Departing [body]..."},
  {"t": 0.1, "text": "Passing [landmark]..."},
  ...
  {"t": 0.95, "text": "Arriving at [destination]..."}
]
```
Generate 8-12 narration blocks covering: departure burn, notable landmarks along the path, mid-course corrections, gravity assists (if any), approach phase, and arrival/insertion burn.

### Physics
Explain the key physics concept (Hohmann transfer, Lambert problem, gravity assist, etc.) in 2-3 sentences.

## Scale Awareness
- Planet-to-planet: use real orbital mechanics (Lambert solver, Hohmann transfers)
- Star-to-star: use theoretical propulsion estimates, clearly label as theoretical
- Galaxy-to-galaxy: use sci-fi estimates, clearly state "no known physics allows this"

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
                porkchop_grid,
                interstellar_estimate,
                get_universe_bodies,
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

    # Inject route context if provided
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
```

- [ ] **Step 4: Run test (if API key available)**

Run: `cd quarkorbit-backend && python -m pytest tests/test_space_navigator.py::test_navigator_chat_returns_response -v`
Expected: PASS (or skip if no API key)

- [ ] **Step 5: Commit**

```bash
git add quarkorbit-backend/tools/space_navigator.py quarkorbit-backend/tests/test_space_navigator.py
git commit -m "feat(navigator): add ADK navigator agent with system prompt and tools"
```

---

## Task 5: Backend API Endpoints

**Files:**
- Modify: `quarkorbit-backend/main.py`

- [ ] **Step 1: Add Pydantic models and endpoints to `main.py`**

Add after the existing NASA dashboard endpoints (near the end of the file):

```python
# Add imports at top of main.py
from tools.space_navigator import (
    chat as navigator_chat,
    compute_routes as nav_compute_routes,
    porkchop_grid as nav_porkchop_grid,
    get_universe_bodies as nav_get_universe_bodies,
)

# Add Pydantic models after existing models
class NavigatorPlanRequest(BaseModel):
    src: str
    dest: str
    departure_date: str | None = None

class NavigatorChatRequest(BaseModel):
    messages: list[dict]
    session_id: str
    route_context: dict | None = None

# Add endpoints
@app.post("/api/navigator/plan")
async def navigator_plan(req: NavigatorPlanRequest):
    """AI plans 2-3 route options with explanation and narration."""
    try:
        result = await navigator_chat(
            messages=[{
                "role": "user",
                "content": f"Plan routes from {req.src} to {req.dest}"
                + (f" departing {req.departure_date}" if req.departure_date else "")
                + ". Use compute_routes tool first, then explain the options and generate a narration script for the best route."
            }],
            session_id=f"plan-{req.src}-{req.dest}",
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=503, detail=str(e))

@app.post("/api/navigator/chat")
async def navigator_chat_endpoint(req: NavigatorChatRequest):
    """Mid-flight Q&A with route context."""
    try:
        result = await navigator_chat(
            messages=req.messages,
            session_id=req.session_id,
            route_context=req.route_context,
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=503, detail=str(e))

@app.get("/api/navigator/bodies")
async def navigator_bodies(date: str = Query(default="2026-06-15")):
    """All renderable bodies with positions for the 3D scene."""
    try:
        return nav_get_universe_bodies(date)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# Porkchop cache with lock and 24-hour TTL
_porkchop_cache: dict = {}  # key -> {"data": ..., "ts": float}
_porkchop_lock = asyncio.Lock()
_PORKCHOP_TTL = 86400  # 24 hours

@app.get("/api/navigator/porkchop")
async def navigator_porkchop(
    src: str = Query(...),
    dest: str = Query(...),
    year: int = Query(default=2026),
):
    """30x30 Lambert ΔV grid for porkchop plot."""
    import time
    cache_key = f"{src}-{dest}-{year}"
    cached = _porkchop_cache.get(cache_key)
    if cached and (time.time() - cached["ts"]) < _PORKCHOP_TTL:
        return cached["data"]
    async with _porkchop_lock:
        cached = _porkchop_cache.get(cache_key)
        if cached and (time.time() - cached["ts"]) < _PORKCHOP_TTL:
            return cached["data"]
        try:
            result = nav_porkchop_grid(src, dest, year)
            _porkchop_cache[cache_key] = {"data": result, "ts": time.time()}
            return result
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))
```

- [ ] **Step 2: Add `import asyncio` to main.py if not present**

Check the top of `main.py` for `import asyncio`. If missing, add it.

- [ ] **Step 3: Run backend to verify endpoints start**

Run: `cd quarkorbit-backend && timeout 5 python -m uvicorn main:app --host 0.0.0.0 --port 8000 || true`
Expected: Server starts without import errors

- [ ] **Step 4: Commit**

```bash
git add quarkorbit-backend/main.py
git commit -m "feat(navigator): add /api/navigator/* endpoints to main.py"
```

---

## Task 6: Frontend Types & Body Data

**Files:**
- Create: `quarkorbit/app/tools/space-navigator/types.ts`
- Create: `quarkorbit/app/tools/space-navigator/bodies.ts`

- [ ] **Step 1: Create TypeScript types**

```typescript
// quarkorbit/app/tools/space-navigator/types.ts

export interface Waypoint {
  t: number;      // 0-1 normalized
  x_au: number;
  y_au: number;
  z_au: number;
  phase: 'departure' | 'cruise' | 'flyby' | 'arrival';
  label: string;
}

export interface NarrationBlock {
  t: number;
  text: string;
}

export interface RouteOption {
  waypoints: Waypoint[];
  total_dv_km_s: number;
  travel_time_days: number;
  route_type: 'direct' | 'gravity_assist' | 'fuel_optimal';
  propulsion: string;
  via?: string[];
  departure_body: string;
  arrival_body: string;
  departure_date: string;
  arrival_date: string;
  narration?: NarrationBlock[];
}

export interface BodyInfo {
  name: string;
  type: 'planet' | 'moon' | 'star' | 'galaxy';
  x: number;
  y: number;
  z: number;
  unit: 'au' | 'pc' | 'mpc';
  parent?: string;
  radius_km?: number;
  texture?: string;
  spect?: string;
  mag?: number;
  diameter_kly?: number;
}

export interface PlanResponse {
  response: string;
  tool_calls: { tool: string; input: Record<string, unknown>; result: Record<string, unknown> }[];
}

export interface Message {
  role: 'user' | 'assistant';
  content: string;
}
```

- [ ] **Step 2: Create body rendering data**

```typescript
// quarkorbit/app/tools/space-navigator/bodies.ts

// Planet texture URLs (NASA public domain via unpkg/three-globe)
const BASE = 'https://unpkg.com/three-globe/example/img';

export const PLANET_TEXTURES: Record<string, string> = {
  earth: `${BASE}/earth-blue-marble.jpg`,
  mars: `${BASE}/mars.jpg`,
};

// Fallback colors when textures aren't loaded
export const PLANET_COLORS: Record<string, string> = {
  mercury: '#a0a0a0',
  venus: '#e6c87a',
  earth: '#4a90d9',
  mars: '#c1440e',
  jupiter: '#c99039',
  saturn: '#e8d191',
  uranus: '#7ec8e3',
  neptune: '#5b5ddf',
};

// Display radii in scene units (not real scale — planets would be invisible)
export const PLANET_DISPLAY_RADIUS: Record<string, number> = {
  mercury: 0.02,
  venus: 0.035,
  earth: 0.04,
  mars: 0.03,
  jupiter: 0.08,
  saturn: 0.07,
  uranus: 0.05,
  neptune: 0.05,
};

// Star colors by spectral type
export const SPECTRAL_COLORS: Record<string, string> = {
  O: '#9bb0ff',
  B: '#aabfff',
  A: '#cad7ff',
  F: '#f8f7ff',
  G: '#fff4ea',
  K: '#ffd2a1',
  M: '#ffcc6f',
  D: '#ffffff',  // white dwarf
};

export function getStarColor(spect?: string): string {
  if (!spect) return '#ffffff';
  return SPECTRAL_COLORS[spect[0]] || '#ffffff';
}
```

- [ ] **Step 3: Commit**

```bash
git add quarkorbit/app/tools/space-navigator/
git commit -m "feat(navigator): add frontend TypeScript types and body rendering data"
```

---

## Task 7: Universe 3D Scene Component

**Files:**
- Create: `quarkorbit/app/tools/space-navigator/components/UniverseScene.tsx`

This is the core Three.js scene with planets, stars, spacecraft, trail, and animation.

- [ ] **Step 1: Create the UniverseScene component**

```tsx
// quarkorbit/app/tools/space-navigator/components/UniverseScene.tsx
'use client';

import { useRef, useMemo, useEffect } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Stars, Html, Line } from '@react-three/drei';
import * as THREE from 'three';
import { BodyInfo, Waypoint, NarrationBlock } from '../types';
import { PLANET_COLORS, PLANET_DISPLAY_RADIUS, getStarColor } from '../bodies';

// ── Planet Sphere ──────────────────────────────────────────────────

function Planet({ body }: { body: BodyInfo }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const color = PLANET_COLORS[body.name] || '#888888';
  const radius = PLANET_DISPLAY_RADIUS[body.name] || 0.02;

  useFrame((_, delta) => {
    if (meshRef.current) meshRef.current.rotation.y += delta * 0.1;
  });

  return (
    <group position={[body.x, body.z, body.y]}>
      <mesh ref={meshRef}>
        <sphereGeometry args={[radius, 32, 32]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <Html distanceFactor={5} style={{ pointerEvents: 'none' }}>
        <div style={{
          color: 'white', fontSize: '10px', textTransform: 'capitalize',
          background: 'rgba(0,0,0,0.6)', padding: '2px 6px', borderRadius: '4px',
          whiteSpace: 'nowrap',
        }}>
          {body.name}
        </div>
      </Html>
    </group>
  );
}

// ── Star Points ────────────────────────────────────────────────────

function StarField({ stars }: { stars: BodyInfo[] }) {
  const { positions, colors } = useMemo(() => {
    const pos = new Float32Array(stars.length * 3);
    const col = new Float32Array(stars.length * 3);
    stars.forEach((s, i) => {
      // Scale parsecs to scene units (1 pc = 50 scene units for visibility)
      pos[i * 3] = s.x * 50;
      pos[i * 3 + 1] = s.z * 50;
      pos[i * 3 + 2] = s.y * 50;
      const c = new THREE.Color(getStarColor(s.spect));
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    });
    return { positions: pos, colors: col };
  }, [stars]);

  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.3} vertexColors sizeAttenuation />
    </points>
  );
}

// ── Spacecraft ─────────────────────────────────────────────────────

function Spacecraft({
  splineRef,
  progressRef,
  playing,
}: {
  splineRef: React.MutableRefObject<THREE.CatmullRomCurve3 | null>;
  progressRef: React.MutableRefObject<number>;
  playing: boolean;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const trailRef = useRef<THREE.BufferGeometry>(null);
  const trailPositions = useRef<number[]>([]);

  useFrame((_, delta) => {
    if (!splineRef.current || !meshRef.current) return;
    const t = Math.min(1, Math.max(0, progressRef.current));
    const pos = splineRef.current.getPointAt(t);
    meshRef.current.position.copy(pos);

    // Look ahead for orientation
    const lookT = Math.min(1, t + 0.01);
    const lookPos = splineRef.current.getPointAt(lookT);
    meshRef.current.lookAt(lookPos);

    // Trail
    trailPositions.current.push(pos.x, pos.y, pos.z);
    if (trailPositions.current.length > 900) {
      trailPositions.current = trailPositions.current.slice(-900);
    }
    if (trailRef.current) {
      const arr = new Float32Array(trailPositions.current);
      trailRef.current.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    }
  });

  return (
    <>
      {/* Spacecraft */}
      <mesh ref={meshRef}>
        <coneGeometry args={[0.015, 0.05, 8]} />
        <meshStandardMaterial color="#00d4ff" emissive="#00d4ff" emissiveIntensity={0.5} />
      </mesh>
      {/* Engine glow */}
      <pointLight
        ref={(light) => {
          if (light && meshRef.current) light.position.copy(meshRef.current.position);
        }}
        color="#00d4ff"
        intensity={0.5}
        distance={0.5}
      />
      {/* Trail */}
      <line>
        <bufferGeometry ref={trailRef} />
        <lineBasicMaterial color="#00d4ff" transparent opacity={0.4} />
      </line>
    </>
  );
}

// ── Flight Path Line ───────────────────────────────────────────────

function FlightPath({ waypoints }: { waypoints: Waypoint[] }) {
  const points = useMemo(
    () => waypoints.map((w) => new THREE.Vector3(w.x_au, w.z_au, w.y_au)),
    [waypoints],
  );
  if (points.length < 2) return null;
  return (
    <Line
      points={points}
      color="#ffffff"
      lineWidth={1}
      transparent
      opacity={0.2}
      dashed
      dashScale={50}
      dashSize={0.02}
      gapSize={0.02}
    />
  );
}

// ── Camera Follow ──────────────────────────────────────────────────

function CameraFollow({
  splineRef,
  progressRef,
  following,
}: {
  splineRef: React.MutableRefObject<THREE.CatmullRomCurve3 | null>;
  progressRef: React.MutableRefObject<number>;
  following: boolean;
}) {
  const { camera } = useThree();

  useFrame(() => {
    if (!following || !splineRef.current) return;
    const t = Math.min(1, Math.max(0, progressRef.current));
    const pos = splineRef.current.getPointAt(t);
    // Offset camera behind and above
    const lookT = Math.min(1, t + 0.02);
    const lookPos = splineRef.current.getPointAt(lookT);
    const dir = lookPos.clone().sub(pos).normalize();
    const camPos = pos.clone().sub(dir.multiplyScalar(0.3)).add(new THREE.Vector3(0, 0.15, 0));
    camera.position.lerp(camPos, 0.05);
    camera.lookAt(pos);
  });

  return null;
}

// ── Main Scene ─────────────────────────────────────────────────────

interface UniverseSceneProps {
  bodies: BodyInfo[];
  waypoints: Waypoint[];
  progress: number;          // 0-1
  playing: boolean;
  speed: number;             // 1, 2, or 5
  onProgressUpdate: (t: number) => void;
}

function SceneContent(props: UniverseSceneProps) {
  const { bodies, waypoints, progress, playing, onProgressUpdate } = props;
  const splineRef = useRef<THREE.CatmullRomCurve3 | null>(null);
  const progressRef = useRef(0);
  progressRef.current = progress;

  // Build spline from waypoints
  useEffect(() => {
    if (waypoints.length < 2) {
      splineRef.current = null;
      return;
    }
    const points = waypoints.map((w) => new THREE.Vector3(w.x_au, w.z_au, w.y_au));
    splineRef.current = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.5);
  }, [waypoints]);

  // Animation tick
  useFrame((_, delta) => {
    if (playing && splineRef.current) {
      const baseSpeed = 1 / 60; // complete in 60 seconds at 1x
      const next = Math.min(1, progressRef.current + delta * baseSpeed * props.speed);
      progressRef.current = next;
      onProgressUpdate(next);
    }
  });

  const planets = bodies.filter((b) => b.type === 'planet');
  const moons = bodies.filter((b) => b.type === 'moon');
  const stars = bodies.filter((b) => b.type === 'star');

  return (
    <>
      <ambientLight intensity={0.15} />
      <pointLight position={[0, 0, 0]} intensity={2} color="#fff5e6" />
      <Stars radius={300} depth={100} count={50000} factor={4} fade speed={0.5} />
      <OrbitControls enablePan enableZoom enableRotate />

      {/* Sun */}
      <mesh position={[0, 0, 0]}>
        <sphereGeometry args={[0.05, 32, 32]} />
        <meshBasicMaterial color="#fff5e6" />
      </mesh>

      {/* Planets */}
      {planets.map((p) => <Planet key={p.name} body={p} />)}

      {/* Moons (smaller spheres) */}
      {moons.map((m) => (
        <mesh key={m.name} position={[m.x, m.z, m.y]}>
          <sphereGeometry args={[0.008, 16, 16]} />
          <meshStandardMaterial color="#cccccc" />
        </mesh>
      ))}

      {/* Nearby stars */}
      {stars.length > 0 && <StarField stars={stars} />}

      {/* Flight path */}
      {waypoints.length > 1 && <FlightPath waypoints={waypoints} />}

      {/* Spacecraft */}
      {waypoints.length > 1 && splineRef.current && (
        <>
          <Spacecraft splineRef={splineRef} progressRef={progressRef} playing={playing} />
          <CameraFollow splineRef={splineRef} progressRef={progressRef} following={playing} />
        </>
      )}
    </>
  );
}

export default function UniverseScene(props: UniverseSceneProps) {
  return (
    <Canvas
      camera={{ position: [0, 3, 5], fov: 50 }}
      style={{ background: '#010106', width: '100%', height: '100%' }}
      gl={{ logarithmicDepthBuffer: true }}
    >
      <SceneContent {...props} />
    </Canvas>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add quarkorbit/app/tools/space-navigator/components/UniverseScene.tsx
git commit -m "feat(navigator): add Three.js universe scene with planets, stars, spacecraft animation"
```

---

## Task 8: HUD, Timeline, and Porkchop Components

**Files:**
- Create: `quarkorbit/app/tools/space-navigator/components/FlightHUD.tsx`
- Create: `quarkorbit/app/tools/space-navigator/components/TimelineScrubber.tsx`
- Create: `quarkorbit/app/tools/space-navigator/components/PorkchopPlot.tsx`

- [ ] **Step 1: Create FlightHUD**

```tsx
// quarkorbit/app/tools/space-navigator/components/FlightHUD.tsx
'use client';

import { RouteOption, Waypoint } from '../types';

interface FlightHUDProps {
  route: RouteOption | null;
  progress: number;
}

export default function FlightHUD({ route, progress }: FlightHUDProps) {
  if (!route) return null;

  const currentWaypoint = route.waypoints.reduce<Waypoint | null>((best, wp) => {
    if (wp.t <= progress) return wp;
    return best;
  }, null);

  const distanceCovered = progress * 100;
  const fuelUsed = progress * route.total_dv_km_s;
  const timeElapsed = Math.round(progress * route.travel_time_days);

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', gap: '12px',
      padding: '16px', background: 'rgba(0,0,0,0.7)', borderRadius: '12px',
      border: '1px solid rgba(0,212,255,0.2)', fontSize: '13px', color: '#ccc',
    }}>
      <div style={{ fontSize: '14px', fontWeight: 600, color: 'white', marginBottom: '4px' }}>
        Flight Stats
      </div>
      <div>
        <div style={{ color: '#888', fontSize: '11px', textTransform: 'uppercase' }}>Route</div>
        <div style={{ color: 'white' }}>
          {route.departure_body} → {route.arrival_body}
        </div>
      </div>
      <div>
        <div style={{ color: '#888', fontSize: '11px', textTransform: 'uppercase' }}>Type</div>
        <div style={{ color: '#00d4ff' }}>{route.route_type.replace('_', ' ')}</div>
      </div>
      <div>
        <div style={{ color: '#888', fontSize: '11px', textTransform: 'uppercase' }}>Total ΔV</div>
        <div style={{ color: 'white' }}>{route.total_dv_km_s} km/s</div>
      </div>
      <div>
        <div style={{ color: '#888', fontSize: '11px', textTransform: 'uppercase' }}>ΔV Used</div>
        <div style={{ color: '#10b981' }}>{fuelUsed.toFixed(2)} km/s</div>
      </div>
      <div>
        <div style={{ color: '#888', fontSize: '11px', textTransform: 'uppercase' }}>Day</div>
        <div style={{ color: 'white' }}>{timeElapsed} / {route.travel_time_days}</div>
      </div>
      <div>
        <div style={{ color: '#888', fontSize: '11px', textTransform: 'uppercase' }}>Propulsion</div>
        <div style={{ color: 'white' }}>{route.propulsion}</div>
      </div>
      {currentWaypoint?.label && (
        <div>
          <div style={{ color: '#888', fontSize: '11px', textTransform: 'uppercase' }}>Phase</div>
          <div style={{ color: '#f59e0b' }}>{currentWaypoint.label}</div>
        </div>
      )}
      <div style={{
        marginTop: '8px', padding: '8px', background: 'rgba(0,212,255,0.1)',
        borderRadius: '8px', textAlign: 'center',
      }}>
        <div style={{ fontSize: '20px', fontWeight: 700, color: '#00d4ff' }}>
          {distanceCovered.toFixed(1)}%
        </div>
        <div style={{ fontSize: '11px', color: '#888' }}>Journey Complete</div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Create TimelineScrubber**

```tsx
// quarkorbit/app/tools/space-navigator/components/TimelineScrubber.tsx
'use client';

interface TimelineScrubberProps {
  progress: number;
  playing: boolean;
  speed: number;
  onTogglePlay: () => void;
  onSeek: (t: number) => void;
  onSpeedChange: (speed: number) => void;
}

export default function TimelineScrubber({
  progress, playing, speed, onTogglePlay, onSeek, onSpeedChange,
}: TimelineScrubberProps) {
  const elapsed = Math.floor(progress * 60);
  const minutes = Math.floor(elapsed / 60);
  const seconds = elapsed % 60;
  const timeStr = `${minutes}:${seconds.toString().padStart(2, '0')}`;

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px',
      background: 'var(--bg-card)', borderTop: '1px solid var(--border-color)',
    }}>
      <button
        onClick={onTogglePlay}
        style={{
          width: '36px', height: '36px', borderRadius: '50%',
          background: playing ? 'rgba(0,212,255,0.2)' : '#00d4ff',
          border: 'none', color: 'white', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: '14px',
        }}
      >
        {playing ? '⏸' : '▶'}
      </button>

      <input
        type="range"
        min={0}
        max={1}
        step={0.001}
        value={progress}
        onChange={(e) => onSeek(parseFloat(e.target.value))}
        style={{ flex: 1, accentColor: '#00d4ff' }}
      />

      <span style={{ color: '#888', fontSize: '13px', minWidth: '70px' }}>
        {timeStr} / 1:00
      </span>

      <div style={{ display: 'flex', gap: '4px' }}>
        {[1, 2, 5].map((s) => (
          <button
            key={s}
            onClick={() => onSpeedChange(s)}
            style={{
              padding: '4px 8px', borderRadius: '6px', fontSize: '12px',
              border: speed === s ? '1px solid #00d4ff' : '1px solid var(--border-color)',
              background: speed === s ? 'rgba(0,212,255,0.15)' : 'transparent',
              color: speed === s ? '#00d4ff' : '#888',
              cursor: 'pointer',
            }}
          >
            {s}x
          </button>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Create PorkchopPlot**

```tsx
// quarkorbit/app/tools/space-navigator/components/PorkchopPlot.tsx
'use client';

import { useRef, useEffect } from 'react';

interface PorkchopPlotProps {
  departureDates: string[];
  arrivalDates: string[];
  dvGrid: (number | null)[][];
  best: { departure_date: string; arrival_date: string; dv_km_s: number };
  onSelectWindow: (depDate: string, arrDate: string) => void;
}

export default function PorkchopPlot({
  departureDates, arrivalDates, dvGrid, best, onSelectWindow,
}: PorkchopPlotProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const SIZE = 300;
  const MARGIN = 40;
  const PLOT = SIZE - MARGIN * 2;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, SIZE, SIZE);

    // Find min/max ΔV for color scaling
    let minDV = Infinity, maxDV = 0;
    for (const row of dvGrid) {
      for (const v of row) {
        if (v !== null) {
          minDV = Math.min(minDV, v);
          maxDV = Math.max(maxDV, v);
        }
      }
    }

    const cellW = PLOT / dvGrid[0].length;
    const cellH = PLOT / dvGrid.length;

    // Draw heatmap
    for (let i = 0; i < dvGrid.length; i++) {
      for (let j = 0; j < dvGrid[i].length; j++) {
        const v = dvGrid[i][j];
        if (v === null) continue;
        const norm = (v - minDV) / (maxDV - minDV + 0.01);
        // Blue (low ΔV) to Red (high ΔV)
        const r = Math.round(norm * 255);
        const g = Math.round((1 - Math.abs(norm - 0.5) * 2) * 100);
        const b = Math.round((1 - norm) * 255);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(MARGIN + j * cellW, MARGIN + i * cellH, cellW, cellH);
      }
    }

    // Mark best window
    const bestI = departureDates.indexOf(best.departure_date);
    const bestJ = arrivalDates.indexOf(best.arrival_date);
    if (bestI >= 0 && bestJ >= 0) {
      ctx.strokeStyle = '#00d4ff';
      ctx.lineWidth = 2;
      ctx.strokeRect(MARGIN + bestJ * cellW, MARGIN + bestI * cellH, cellW, cellH);
    }

    // Labels
    ctx.fillStyle = '#888';
    ctx.font = '9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('Arrival Date →', SIZE / 2, SIZE - 5);
    ctx.save();
    ctx.translate(10, SIZE / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('Departure Date →', 0, 0);
    ctx.restore();

    // Min ΔV label
    ctx.fillStyle = '#00d4ff';
    ctx.font = '10px monospace';
    ctx.fillText(`Best: ${best.dv_km_s} km/s`, SIZE / 2, MARGIN - 8);
  }, [dvGrid, departureDates, arrivalDates, best, SIZE, MARGIN, PLOT]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left - MARGIN;
    const y = e.clientY - rect.top - MARGIN;
    const cellW = PLOT / arrivalDates.length;
    const cellH = PLOT / departureDates.length;
    const j = Math.floor(x / cellW);
    const i = Math.floor(y / cellH);
    if (i >= 0 && i < departureDates.length && j >= 0 && j < arrivalDates.length) {
      onSelectWindow(departureDates[i], arrivalDates[j]);
    }
  };

  return (
    <div style={{ textAlign: 'center' }}>
      <canvas
        ref={canvasRef}
        width={SIZE}
        height={SIZE}
        onClick={handleClick}
        style={{ cursor: 'crosshair', borderRadius: '8px', border: '1px solid var(--border-color)' }}
      />
    </div>
  );
}
```

- [ ] **Step 4: Commit**

```bash
git add quarkorbit/app/tools/space-navigator/components/
git commit -m "feat(navigator): add FlightHUD, TimelineScrubber, PorkchopPlot components"
```

---

## Task 9: Main Page Component

**Files:**
- Create: `quarkorbit/app/tools/space-navigator/page.tsx`

- [ ] **Step 1: Create the main page**

```tsx
// quarkorbit/app/tools/space-navigator/page.tsx
'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import dynamic from 'next/dynamic';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { Message, RouteOption, BodyInfo, NarrationBlock } from './types';
import FlightHUD from './components/FlightHUD';
import TimelineScrubber from './components/TimelineScrubber';
import PorkchopPlot from './components/PorkchopPlot';

const UniverseScene = dynamic(() => import('./components/UniverseScene'), { ssr: false });

// Body options for dropdowns
const BODIES = [
  // Planets
  'Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune',
  // Moons
  'Moon', 'Titan', 'Europa', 'Ganymede', 'Callisto', 'Io', 'Enceladus', 'Triton',
  // Stars
  'Proxima Centauri', 'Alpha Centauri A', 'Sirius A', 'Barnard\'s Star', 'Tau Ceti', 'Epsilon Eridani',
  // Galaxies
  'Andromeda (M31)', 'Triangulum (M33)', 'Large Magellanic Cloud',
];

export default function SpaceNavigatorPage() {
  const [src, setSrc] = useState('Earth');
  const [dest, setDest] = useState('Mars');
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [bodies, setBodies] = useState<BodyInfo[]>([]);
  const [activeRoute, setActiveRoute] = useState<RouteOption | null>(null);
  const [narration, setNarration] = useState<NarrationBlock[]>([]);
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [sessionId] = useState(() => `nav-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const [porkchop, setPorkchop] = useState<{
    departureDates: string[]; arrivalDates: string[];
    dvGrid: (number | null)[][]; best: { departure_date: string; arrival_date: string; dv_km_s: number };
  } | null>(null);
  const [showPorkchop, setShowPorkchop] = useState(false);
  const [currentNarration, setCurrentNarration] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Load bodies on mount
  useEffect(() => {
    fetch('/api/navigator/bodies?date=2026-06-15')
      .then((r) => r.json())
      .then((data) => setBodies(data.bodies || []))
      .catch(() => {});
  }, []);

  // Update narration based on progress
  useEffect(() => {
    if (!narration.length) return;
    const current = narration.reduce<NarrationBlock | null>((best, n) => {
      if (n.t <= progress) return n;
      return best;
    }, null);
    if (current) setCurrentNarration(current.text);
  }, [progress, narration]);

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const planRoute = async () => {
    setLoading(true);
    setMessages([{ role: 'user', content: `Plan a route from ${src} to ${dest}` }]);

    try {
      const res = await fetch('/api/navigator/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ src: src.toLowerCase(), dest: dest.toLowerCase() }),
      });
      const data = await res.json();

      setMessages((prev) => [...prev, { role: 'assistant', content: data.response }]);

      // Extract route from tool calls
      const routeCall = data.tool_calls?.find(
        (tc: { tool: string }) => tc.tool === 'compute_routes' || tc.tool === 'compute_route',
      );
      if (routeCall?.result) {
        const routes = routeCall.result.routes || [routeCall.result];
        const recommended = routeCall.result.recommended || 0;
        const route = routes[recommended];
        if (route?.waypoints) {
          setActiveRoute(route);
          setProgress(0);
        }
      }

      // Try to parse narration from AI response
      try {
        const narrationMatch = data.response.match(/\[[\s\S]*?\{[\s\S]*?"t"[\s\S]*?\}[\s\S]*?\]/);
        if (narrationMatch) {
          const parsed = JSON.parse(narrationMatch[0]);
          setNarration(parsed);
        }
      } catch {
        // AI didn't return parseable narration — that's fine
      }
    } catch {
      setMessages((prev) => [...prev, { role: 'assistant', content: 'Failed to plan route. Please try again.' }]);
    }
    setLoading(false);
  };

  const sendChat = async () => {
    if (!input.trim()) return;
    const newMessages = [...messages, { role: 'user' as const, content: input }];
    setMessages(newMessages);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/navigator/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: newMessages,
          session_id: sessionId,
          route_context: activeRoute ? {
            route_type: activeRoute.route_type,
            departure_body: activeRoute.departure_body,
            arrival_body: activeRoute.arrival_body,
            total_dv_km_s: activeRoute.total_dv_km_s,
            progress,
          } : undefined,
        }),
      });
      const data = await res.json();
      setMessages((prev) => [...prev, { role: 'assistant', content: data.response }]);
    } catch {
      setMessages((prev) => [...prev, { role: 'assistant', content: 'Connection error.' }]);
    }
    setLoading(false);
  };

  const loadPorkchop = async () => {
    setShowPorkchop(true);
    if (porkchop) return;
    try {
      const res = await fetch(
        `/api/navigator/porkchop?src=${src.toLowerCase()}&dest=${dest.toLowerCase()}&year=2026`,
      );
      const data = await res.json();
      setPorkchop({
        departureDates: data.departure_dates,
        arrivalDates: data.arrival_dates,
        dvGrid: data.dv_grid,
        best: data.best,
      });
    } catch {
      // Porkchop failed — non-critical
    }
  };

  const handleProgressUpdate = useCallback((t: number) => {
    setProgress(t);
    if (t >= 1) setPlaying(false);
  }, []);

  return (
    <div style={{ paddingTop: '72px', height: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* Top Bar: Source/Dest/Plan */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px',
        background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)',
        flexWrap: 'wrap',
      }}>
        <select
          value={src}
          onChange={(e) => setSrc(e.target.value)}
          style={{
            padding: '8px 12px', borderRadius: '8px', background: 'var(--bg-card)',
            border: '1px solid var(--border-color)', color: 'white', fontSize: '14px',
          }}
        >
          {BODIES.map((b) => <option key={b} value={b}>{b}</option>)}
        </select>

        <span style={{ color: '#888' }}>→</span>

        <select
          value={dest}
          onChange={(e) => setDest(e.target.value)}
          style={{
            padding: '8px 12px', borderRadius: '8px', background: 'var(--bg-card)',
            border: '1px solid var(--border-color)', color: 'white', fontSize: '14px',
          }}
        >
          {BODIES.map((b) => <option key={b} value={b}>{b}</option>)}
        </select>

        <button
          onClick={planRoute}
          disabled={loading || src === dest}
          style={{
            padding: '8px 20px', borderRadius: '8px', border: 'none',
            background: '#00d4ff', color: '#000', fontWeight: 600, fontSize: '14px',
            cursor: loading ? 'wait' : 'pointer', opacity: loading ? 0.6 : 1,
          }}
        >
          {loading ? 'Planning...' : 'Plan Route'}
        </button>

        <button
          onClick={loadPorkchop}
          style={{
            padding: '8px 14px', borderRadius: '8px',
            border: '1px solid var(--border-color)', background: 'transparent',
            color: '#888', fontSize: '13px', cursor: 'pointer', marginLeft: 'auto',
          }}
        >
          Porkchop Plot
        </button>
      </div>

      {/* Main Content: Chat | 3D Scene | HUD */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        {/* Chat Panel */}
        <div style={{
          width: '300px', display: 'flex', flexDirection: 'column',
          borderRight: '1px solid var(--border-color)', background: 'var(--bg-primary)',
        }}>
          <div style={{ flex: 1, overflowY: 'auto', padding: '12px' }}>
            {messages.map((m, i) => (
              <div
                key={i}
                style={{
                  marginBottom: '12px', padding: '10px',
                  borderRadius: '10px',
                  background: m.role === 'user' ? 'rgba(0,212,255,0.1)' : 'var(--bg-card)',
                  border: `1px solid ${m.role === 'user' ? 'rgba(0,212,255,0.2)' : 'var(--border-color)'}`,
                }}
              >
                <div style={{ fontSize: '11px', color: '#888', marginBottom: '4px' }}>
                  {m.role === 'user' ? 'You' : 'NavigatorAI'}
                </div>
                <div style={{ fontSize: '13px', lineHeight: 1.6 }}>
                  <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                    {m.content}
                  </ReactMarkdown>
                </div>
              </div>
            ))}
            {loading && (
              <div style={{ color: '#888', fontSize: '13px', padding: '8px' }}>
                Thinking...
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Narration display */}
          {currentNarration && (
            <div style={{
              padding: '10px 12px', background: 'rgba(0,212,255,0.05)',
              borderTop: '1px solid rgba(0,212,255,0.2)', fontSize: '12px',
              color: '#00d4ff', lineHeight: 1.5,
            }}>
              {currentNarration}
            </div>
          )}

          {/* Chat input */}
          <div style={{ padding: '12px', borderTop: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && sendChat()}
                placeholder="Ask about the route..."
                style={{
                  flex: 1, padding: '8px 12px', borderRadius: '8px',
                  background: 'var(--bg-card)', border: '1px solid var(--border-color)',
                  color: 'white', fontSize: '13px', outline: 'none',
                }}
              />
              <button
                onClick={sendChat}
                disabled={loading}
                style={{
                  padding: '8px 14px', borderRadius: '8px', border: 'none',
                  background: '#00d4ff', color: '#000', fontWeight: 600,
                  fontSize: '13px', cursor: 'pointer',
                }}
              >
                Send
              </button>
            </div>
          </div>
        </div>

        {/* 3D Viewport */}
        <div style={{ flex: 1, position: 'relative' }}>
          <UniverseScene
            bodies={bodies}
            waypoints={activeRoute?.waypoints || []}
            progress={progress}
            playing={playing}
            speed={speed}
            onProgressUpdate={handleProgressUpdate}
          />

          {/* Porkchop overlay */}
          {showPorkchop && porkchop && (
            <div style={{
              position: 'absolute', top: '16px', right: '16px',
              background: 'rgba(0,0,0,0.85)', borderRadius: '12px',
              border: '1px solid var(--border-color)', padding: '12px',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ color: 'white', fontSize: '13px', fontWeight: 600 }}>
                  Launch Windows
                </span>
                <button
                  onClick={() => setShowPorkchop(false)}
                  style={{
                    background: 'none', border: 'none', color: '#888',
                    cursor: 'pointer', fontSize: '16px',
                  }}
                >
                  ×
                </button>
              </div>
              <PorkchopPlot
                departureDates={porkchop.departureDates}
                arrivalDates={porkchop.arrivalDates}
                dvGrid={porkchop.dvGrid}
                best={porkchop.best}
                onSelectWindow={(dep, arr) => {
                  setMessages((prev) => [
                    ...prev,
                    { role: 'user', content: `Replan with departure ${dep} and arrival ${arr}` },
                  ]);
                  // Trigger chat with new dates
                }}
              />
            </div>
          )}
        </div>

        {/* Flight HUD */}
        <div style={{ width: '200px', padding: '12px', overflowY: 'auto' }}>
          <FlightHUD route={activeRoute} progress={progress} />
        </div>
      </div>

      {/* Timeline Scrubber */}
      <TimelineScrubber
        progress={progress}
        playing={playing}
        speed={speed}
        onTogglePlay={() => {
          if (progress >= 1) setProgress(0);
          setPlaying(!playing);
        }}
        onSeek={setProgress}
        onSpeedChange={setSpeed}
      />
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add quarkorbit/app/tools/space-navigator/page.tsx
git commit -m "feat(navigator): add main page with chat, 3D viewport, HUD, timeline"
```

---

## Task 10: Update Products Page & Final Wiring

**Files:**
- Modify: `quarkorbit/app/products/page.tsx`

- [ ] **Step 1: Update the Orbital AI Platform entry**

In `quarkorbit/app/products/page.tsx`, find the product with `id: 'space1'` and update:

```typescript
{
  id: 'space1',
  category: 'Space Tech',
  icon: <Satellite size={24} />,
  title: 'AI Space Navigator',
  description: 'AI-powered interplanetary flight planner with cinematic 3D animated space travel.',
  difficulty: 'Intermediate',
  color: '#10b981',
  href: '/tools/space-navigator',
},
```

- [ ] **Step 2: Commit**

```bash
git add quarkorbit/app/products/page.tsx
git commit -m "feat(navigator): update products page — Orbital AI Platform → AI Space Navigator"
```

---

## Task 11: Integration Test & Polish

**Files:**
- Modify: `quarkorbit-backend/tests/test_space_navigator.py`

- [ ] **Step 1: Add integration tests for endpoints**

```python
# Add to tests/test_space_navigator.py
from fastapi.testclient import TestClient
from main import app

client = TestClient(app)

def test_bodies_endpoint():
    response = client.get("/api/navigator/bodies?date=2026-06-15")
    assert response.status_code == 200
    data = response.json()
    assert "bodies" in data
    assert len(data["bodies"]) > 10

def test_porkchop_endpoint():
    response = client.get("/api/navigator/porkchop?src=earth&dest=mars&year=2026")
    assert response.status_code == 200
    data = response.json()
    assert "dv_grid" in data
    assert "best" in data

def test_plan_endpoint_invalid_body():
    response = client.post("/api/navigator/plan", json={"src": "narnia", "dest": "mars"})
    # Should return 200 with AI error explanation, or 503
    assert response.status_code in [200, 503]
```

- [ ] **Step 2: Run all tests**

Run: `cd quarkorbit-backend && python -m pytest tests/test_space_navigator.py -v`
Expected: ALL PASS

- [ ] **Step 3: Commit**

```bash
git add quarkorbit-backend/tests/test_space_navigator.py
git commit -m "test(navigator): add integration tests for navigator endpoints"
```

- [ ] **Step 4: Run frontend dev server to verify page loads**

Run: `cd quarkorbit && npm run dev`
Open: `http://localhost:3000/tools/space-navigator`
Verify: Page loads, dropdowns work, 3D scene renders with planets

- [ ] **Step 5: Final commit with any fixes**

```bash
git add -A
git commit -m "fix(navigator): polish and integration fixes"
```
