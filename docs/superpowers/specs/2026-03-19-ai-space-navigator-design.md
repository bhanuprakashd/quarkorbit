# AI Space Navigator — Design Spec

**Date:** 2026-03-19
**Status:** Approved
**Replaces:** "Orbital AI Platform" on products page

## Overview

An AI-powered interplanetary and interstellar flight planner with cinematic 3D playback. Users pick a source and destination anywhere in the universe, and the AI computes optimal trajectories using real orbital mechanics, explains its reasoning, then plays a 60-second animated flight along the computed path with live narration.

## Architecture

Three layers:

| Layer | Responsibility |
|---|---|
| **Route Engine** (backend) | Extends `mission_planner.py` — computes trajectory waypoints, gravity assists, fuel budgets, interstellar estimates. Returns JSON path with timestamps + positions. |
| **AI Narrator** (backend) | ADK agent with route engine tools — explains path selection, narrates landmarks, answers mid-flight questions. OpenRouter pattern. |
| **Flight Renderer** (frontend) | Three.js + Spacekit.js logarithmic scene — renders universe, animates spacecraft along computed spline over 60 seconds, syncs with AI narration. |

### Data Flow

```
User picks src/dest → POST /api/navigator/plan
  → AI calls route tools → returns routes[] + explanation + narration script
  → User picks a route → Frontend builds CatmullRomCurve3 spline
  → 60s animation plays → narration blocks trigger at timestamps
  → User can ask questions via /api/navigator/chat during flight
```

## Route Engine (Backend)

**New file: `quarkorbit-backend/tools/space_navigator.py`**

Builds on existing `mission_planner.py` math (Lambert solver, Hohmann transfers, JPL ephemeris, launch windows).

### New Functions

| Function | Purpose |
|---|---|
| `compute_route(src, dest, departure_date)` | Returns 50-100 waypoints along trajectory spline (position + velocity + timestamp) |
| `compute_routes(src, dest)` | Returns 2-3 route options: direct, gravity-assist, fuel-optimal. Each with total ΔV, travel time, waypoints |
| `gravity_assist_route(src, dest, via)` | Multi-leg Lambert solutions chained through intermediate bodies |
| `porkchop_grid(src, dest, year)` | 30x30 grid of Lambert ΔV values (departure × arrival dates) for heatmap |
| `interstellar_estimate(src_star, dest_star, propulsion)` | Theoretical travel times for chemical/ion/fusion/light-sail propulsion |
| `get_universe_bodies(date)` | Returns all renderable bodies with positions and metadata |

### Waypoint Format

```json
{
  "waypoints": [
    { "t": 0.0, "x_au": 1.0, "y_au": 0, "z_au": 0, "phase": "departure", "label": "Earth orbit" },
    { "t": 0.15, "x_au": 0.8, "y_au": 0.5, "z_au": 0, "phase": "cruise", "label": "Crossing asteroid belt" },
    { "t": 0.85, "x_au": 1.5, "y_au": 0.1, "z_au": 0, "phase": "arrival", "label": "Mars orbit insertion" }
  ],
  "total_dv_km_s": 5.6,
  "travel_time_days": 210,
  "route_type": "direct",
  "propulsion": "chemical"
}
```

The `t` field is normalized 0→1 mapping to the 60-second animation.

## AI Narrator (Backend)

### Endpoints

| Endpoint | Purpose |
|---|---|
| `POST /api/navigator/plan` | Takes `{src, dest, departure_date?}`. AI calls route tools, returns 2-3 options + explanation + narration script |
| `POST /api/navigator/chat` | Mid-flight questions + narration. AI has context of the active route |

### AI Responsibilities

1. **Route selection reasoning** — explains WHY each route works. Example: "I recommend the Jupiter gravity assist because it saves 2.1 km/s ΔV at the cost of 7 extra months. Jupiter's gravity bends your trajectory, giving free velocity."

2. **Pre-generated narration script** — when a route is chosen, AI generates ~10 narration blocks tied to waypoint timestamps:
   ```json
   [
     { "t": 0.0, "text": "Departing Earth orbit. Trans-Mars injection burn: 3.6 km/s..." },
     { "t": 0.15, "text": "Crossing the asteroid belt. Most debris is widely spaced..." },
     { "t": 0.85, "text": "Mars orbit insertion burn. Aerobraking reduces fuel needs by..." }
   ]
   ```

3. **Live Q&A** — user can ask questions during flight, AI responds with route context.

### Agent Tools

All existing mission planner tools plus: `compute_routes`, `gravity_assist_route`, `porkchop_grid`, `interstellar_estimate`.

## Flight Renderer (Frontend)

**Page:** `/tools/space-navigator`

### Layout

```
┌──────────────────────────────────────────────────────┐
│  [Source ▼]  [Destination ▼]  [Date]  [Plan Route]   │
├────────────┬─────────────────────────┬───────────────┤
│            │                         │  Flight Stats │
│   AI Chat  │     Three.js Viewport   │  ΔV: 5.6km/s │
│   Panel    │     (Spacekit.js)       │  Fuel: 73%    │
│            │                         │  Speed: ...   │
│            │                         │  Phase: ...   │
├────────────┴─────────────────────────┴───────────────┤
│  ◄──●─────────────────────────────────► 0:00 / 1:00  │
│  [▶ Play]  [1x] [10x] [100x]    Porkchop Plot [📊]  │
└──────────────────────────────────────────────────────┘
```

### Three.js Scene Layers

| Layer | What | Technique |
|---|---|---|
| **Skybox** | Milky Way panorama | Cubemap texture (NASA/ESA public domain) |
| **Stars** | ~100k background stars | Point sprites with size attenuation + bloom shader |
| **Planets** | 8 planets + major moons | Textured spheres, real positions from ephemeris, Keplerian orbit lines |
| **Spacecraft** | User's ship | Small glTF model with engine glow particle emitter |
| **Trail** | Flight path | Glowing line (gradient blue → white) along spline |
| **Labels** | Body names, distances | CSS2D labels that fade based on zoom |

### Animation System

- Waypoints from backend → Three.js `CatmullRomCurve3` spline
- 60-second playback: `t` goes 0→1, spacecraft position = `spline.getPointAt(t)`
- Camera: smooth follow behind spacecraft with slight lag (cinematic chase cam)
- Scale transitions: `logarithmicDepthBuffer: true` + dynamic near/far plane adjustment
- Narration blocks trigger as `t` passes their timestamps
- Timeline scrubber allows pause, seek, and speed control (1x, 10x, 100x)

### Porkchop Plot

- Canvas 2D heatmap overlay (departure date x-axis, arrival date y-axis, color = ΔV)
- Clicking a cell updates the route with those dates
- Data from `GET /api/navigator/porkchop`

### Interstellar/Intergalactic Rendering

- Scene zooms out smoothly as ship exits solar system
- Stars become visible points; galaxy disc appears at extreme zoom-out
- Warp-speed star streak effect (elongated point sprites) for interstellar cruise
- Theoretical segments clearly labeled by AI

## Scale System & Body Database

### Three Scale Zones

| Zone | Range | Bodies | Physics |
|---|---|---|---|
| **Planetary** | 0–100 AU | Planets, moons, asteroids, comets | Real orbital mechanics (Lambert/Hohmann) |
| **Interstellar** | 100 AU–100 ly | ~50 nearby stars from HYG catalog | Theoretical propulsion estimates |
| **Intergalactic** | 100 ly+ | Milky Way, Andromeda, Local Group | Sci-fi estimates with AI disclaimers |

### Propulsion Types (for interstellar/intergalactic routes)

| Propulsion | Isp (s) | Max Speed | Source |
|---|---|---|---|
| Chemical | 450 | 15 km/s | Real — current tech |
| Ion drive | 3,000 | 90 km/s | Real — Dawn mission |
| Nuclear thermal | 900 | 40 km/s | Real — NERVA tested |
| Fusion | 100,000 | 0.05c | Theoretical — Project Daedalus |
| Solar sail | N/A | 0.01c | Theoretical — Breakthrough Starshot |
| Warp (sci-fi) | N/A | FTL | Fictional — AI explains Alcubierre theory |

AI selects propulsion automatically based on distance and explains the choice.

### Body Database

- **Planets:** 8 + Pluto — real NASA textures, ephemeris positions from JPL elements
- **Moons:** ~20 major (Titan, Europa, Ganymede, Moon, Phobos, etc.) — orbital elements relative to parent
- **Nearby stars:** ~50 within 20 ly — HYG catalog (public domain, x/y/z in parsecs)
- **Galaxies:** Milky Way + ~10 Local Group members — hardcoded positions

## API Endpoints & Schemas

### Request/Response Models (Pydantic)

```python
# POST /api/navigator/plan
class NavigatorPlanRequest(BaseModel):
    src: str          # e.g. "earth", "titan", "alpha_centauri", "andromeda"
    dest: str         # same format
    departure_date: str | None = None  # YYYY-MM-DD, optional

class NarrationBlock(BaseModel):
    t: float          # normalized 0-1
    text: str

class RouteOption(BaseModel):
    route_type: str   # "direct", "gravity_assist", "fuel_optimal"
    waypoints: list[dict]  # [{t, x_au, y_au, z_au, phase, label}]
    total_dv_km_s: float
    travel_time_days: float
    propulsion: str
    via: list[str] | None = None  # gravity assist bodies
    narration: list[NarrationBlock]

class NavigatorPlanResponse(BaseModel):
    routes: list[RouteOption]
    explanation: str   # AI reasoning for route recommendations
    recommended: int   # index into routes[]

# POST /api/navigator/chat
class NavigatorChatRequest(BaseModel):
    messages: list[dict]    # [{role, content}]
    session_id: str
    route_context: dict | None = None  # active route summary injected into system prompt

class NavigatorChatResponse(BaseModel):
    response: str
    tool_calls: list[dict]

# GET /api/navigator/bodies?date=2026-06-15
# Returns NavigatorBodiesResponse

class BodyInfo(BaseModel):
    name: str
    type: str         # "planet", "moon", "star", "galaxy"
    x: float          # AU for planetary, parsecs for stars, Mpc for galaxies
    y: float
    z: float
    unit: str         # "au", "pc", "mpc"
    parent: str | None = None  # e.g. "jupiter" for moons
    radius_km: float | None = None
    texture: str | None = None  # asset filename

class NavigatorBodiesResponse(BaseModel):
    date: str
    bodies: list[BodyInfo]

# GET /api/navigator/porkchop?src=earth&dest=mars&year=2026
class PorkchopResponse(BaseModel):
    src: str
    dest: str
    departure_dates: list[str]  # 30 dates
    arrival_dates: list[str]    # 30 dates
    dv_grid: list[list[float]]  # 30x30 ΔV values, null for invalid
    best: dict                  # {departure_date, arrival_date, dv_km_s}
```

### Endpoint Summary

| Method | Path | Request | Response |
|---|---|---|---|
| `POST` | `/api/navigator/plan` | `NavigatorPlanRequest` | `NavigatorPlanResponse` |
| `POST` | `/api/navigator/chat` | `NavigatorChatRequest` | `NavigatorChatResponse` |
| `GET` | `/api/navigator/bodies` | `?date=YYYY-MM-DD` | `NavigatorBodiesResponse` |
| `GET` | `/api/navigator/porkchop` | `?src=earth&dest=mars&year=2026` | `PorkchopResponse` |

### Session & Route Context Management

The navigator uses a **separate `InMemorySessionService`** from the mission planner (different `app_name = "navigator"`). When a user selects a route from `/plan`, the frontend stores the chosen `RouteOption` and passes a summary as `route_context` in subsequent `/chat` calls. This context is injected into the ADK agent's system prompt so the AI knows the active route, current phase, and waypoints.

Both `/plan` and `/chat` use the **ADK agent pattern** (same as mission planner). The `/plan` endpoint triggers tool calls to compute routes; `/chat` has the same tools available for follow-up calculations but primarily answers questions using the injected route context.

### Caching

- Bodies/positions: 1-hour in-memory cache (same pattern as `_debris_cache`)
- Porkchop grids: 24-hour cache keyed by `(src, dest, year)`. First cold call may take 5-10 seconds (900 Lambert solves); frontend shows a loading skeleton. Uses `asyncio.Lock` to prevent duplicate computation (same pattern as `satellite_tracker.py`).
- Routes: no cache (user-dependent)

## Gravity Assist Route Details

The `gravity_assist_route(src, dest, via)` function:

- `via` is an **ordered list** of flyby bodies, e.g. `["venus", "earth", "jupiter"]` for a VEJGA trajectory
- Computation: chain Lambert solutions leg-by-leg. For each leg `(body_i → body_i+1)`, solve Lambert with estimated flyby dates
- Flyby dates are optimized by scanning ±30 days around synodic period estimates, picking the combination with lowest total ΔV
- **Patched conic simplification**: each flyby is modeled as an instantaneous velocity change at the planet's sphere of influence. No hyperbolic trajectory inside the SOI is computed — this is standard for preliminary mission design (same approach as NASA's trajectory browser)
- If no valid flyby geometry exists, the function returns `{"error": "No valid flyby at [body] for these dates. Try different departure date or flyby sequence."}`

## Interstellar Travel Time Formula

For interstellar and intergalactic routes, travel time is computed with a **constant-acceleration/deceleration model**:

```
Given: distance d, max_speed v_max, acceleration a = thrust / mass

Phase 1 — Accelerate: t_accel = v_max / a, d_accel = 0.5 * a * t_accel²
Phase 2 — Cruise: d_cruise = d - 2 * d_accel, t_cruise = d_cruise / v_max
Phase 3 — Decelerate: same as Phase 1

Total time = 2 * t_accel + t_cruise
If d < 2 * d_accel: no cruise phase, t = 2 * sqrt(d / a)
```

Acceleration values per propulsion type:
- Chemical: 10 m/s² (high thrust, short burn — effectively impulsive)
- Ion: 0.001 m/s² (continuous low thrust)
- Nuclear thermal: 5 m/s²
- Fusion: 0.05 m/s² (continuous)
- Solar sail: 0.006 m/s² (at 1 AU, decreases with distance)
- Warp: AI returns a fictional estimate with Alcubierre disclaimer

## Star & Galaxy Data Sources

### HYG Star Catalog

- **Source:** `hygdata_v41.csv` from the HYG Database (public domain, astronexus.com)
- **Shipped as:** `quarkorbit-backend/data/hyg_nearby_50.json` — pre-filtered to ~50 stars within 20 ly
- **Fields used:** `proper` (name), `x`/`y`/`z` (parsecs, heliocentric Cartesian), `mag` (apparent magnitude), `spect` (spectral type for color)
- **Loaded at startup** into `_bodies_cache`, converted to `BodyInfo` with `unit="pc"`

### Galaxy Data

- **Hardcoded** in `space_navigator.py` as a `_GALAXIES` list (~10 entries)
- Milky Way center: (0, 0, 0) at origin in Mpc coordinates
- Andromeda: (0.77, 0, 0) Mpc (simplified)
- Local Group members from NASA/IPAC Extragalactic Database (NED) public data
- `unit="mpc"` (megaparsecs)

### Coordinate System

- Planetary zone: heliocentric ecliptic, AU
- Interstellar zone: heliocentric Cartesian, parsecs (from HYG)
- Intergalactic zone: galactocentric, Mpc
- Frontend handles scale transitions by multiplying coordinates into a unified Three.js scene unit

## Error Handling

- Invalid body names → AI suggests closest match ("Did you mean Europa?")
- No Lambert solution → AI explains why and suggests better dates near the next launch window
- Interstellar routes → AI labels estimates as theoretical with propulsion type disclaimer
- Intergalactic routes → AI labels as sci-fi: "No known physics allows practical travel at this scale..."
- Porkchop cold cache → frontend shows loading skeleton, endpoint returns within 10s

## Testing

**Test file:** `quarkorbit-backend/tests/test_space_navigator.py` (pytest)

- `test_compute_route_earth_mars` — verify waypoint count (50-100), monotonic `t` values, known ΔV within 10% of published Earth-Mars values
- `test_gravity_assist_route` — Earth→Saturn via Jupiter, verify total ΔV < direct route ΔV
- `test_porkchop_grid` — verify 30x30 grid returned, best window matches `launch_windows` output
- `test_interstellar_estimate` — Alpha Centauri at fusion speed, verify travel time ~85 years
- `test_get_universe_bodies` — verify all 8 planets + Pluto + ~20 moons + ~50 stars returned
- `test_invalid_body` — verify error dict returned (not exception)
- `test_waypoint_smoothness` — verify no position jumps > 0.5 AU between consecutive waypoints

**Frontend:** manual visual regression (Three.js scene rendering). Consider Playwright screenshot tests if time permits.

## Visual Style

Realistic/NASA-like: dark space, real planet textures, catalog star fields, subtle glow/bloom effects. Matches existing SatelliteGlobe aesthetic.

## Dependencies

- **Backend:** existing `mission_planner.py` math, Google ADK, OpenRouter
- **Frontend:** Three.js (already in project), Spacekit.js (new — open-source Three.js orbital library), HYG star catalog
- **Assets:** NASA planet textures (public domain), Milky Way cubemap (ESA/public domain), spacecraft glTF model
