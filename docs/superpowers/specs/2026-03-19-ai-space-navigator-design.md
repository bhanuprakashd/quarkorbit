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

## API Endpoints

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/navigator/plan` | `{src, dest, date?}` → AI returns 2-3 routes + explanation + narration |
| `POST` | `/api/navigator/chat` | `{messages, session_id, route_context?}` → mid-flight Q&A |
| `GET` | `/api/navigator/bodies` | Returns all renderable bodies with positions for given date |
| `GET` | `/api/navigator/porkchop` | `?src=earth&dest=mars&year=2026` → 30x30 ΔV grid |

### Caching

- Bodies/positions: 1-hour in-memory cache
- Porkchop grids: 24-hour cache (expensive, rarely changes)
- Routes: no cache (user-dependent)

## Error Handling

- Invalid body names → AI suggests closest match ("Did you mean Europa?")
- No Lambert solution → AI explains why and suggests better dates
- Interstellar routes → AI labels estimates as theoretical
- Intergalactic routes → AI labels as sci-fi with Alcubierre disclaimer

## Testing

- Unit tests for route computation against known Lambert solutions
- Test waypoint splines produce smooth paths (no position jumps)
- Test narration script covers all route phases
- Frontend visual regression on Three.js scene

## Visual Style

Realistic/NASA-like: dark space, real planet textures, catalog star fields, subtle glow/bloom effects. Matches existing SatelliteGlobe aesthetic.

## Dependencies

- **Backend:** existing `mission_planner.py` math, Google ADK, OpenRouter
- **Frontend:** Three.js (already in project), Spacekit.js (new — open-source Three.js orbital library), HYG star catalog
- **Assets:** NASA planet textures (public domain), Milky Way cubemap (ESA/public domain), spacecraft glTF model
