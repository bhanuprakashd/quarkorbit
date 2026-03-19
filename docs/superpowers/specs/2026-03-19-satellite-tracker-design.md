# Satellite Tracker — Design Spec

**Date:** 2026-03-19
**Feature:** Real-time 3D satellite tracker showing all active tracked satellites on an interactive globe
**Status:** Approved

---

## Goal

Add a satellite tracker tool to QuarkOrbit that renders all actively tracked satellites (~20k objects) as live moving points on an interactive 3D Earth globe, updated every 10 seconds, with click-to-inspect and category filtering.

---

## Architecture

**Approach:** Frontend-driven SGP4 propagation via Web Worker. Backend fetches TLEs from Celestrak once per hour and caches them. Frontend downloads TLEs on load, propagates all positions in a dedicated Web Worker using `satellite.js`, and renders via a single R3F `Points` draw call.

**Tech:** React Three Fiber v9 (already installed) + `@react-three/drei` + `satellite.js` (SGP4) + Web Worker. No new backend dependencies.

**Next.js version:** Same as mission planner — Next.js 16.1.7 / React 19.2.3. `SatelliteGlobe` dynamic imported `ssr: false`.

---

## Layout

Split-screen at ≥1024px:

```
┌─────────────────────┬──────────────────────────┐
│   Sidebar (300px)   │  3D Globe (remaining)     │
│  category filters   │  Earth sphere + texture   │
│  search by name     │  satellite points         │
│  live count         │  atmosphere glow          │
│  selected sat card  │  OrbitControls            │
└─────────────────────┴──────────────────────────┘
```

Mobile (<1024px): globe full-screen, sidebar as bottom sheet.

---

## Backend Changes

### New file: `quarkorbit-backend/tools/satellite_tracker.py`

Single endpoint: `GET /api/satellites/tle`

- Fetches TLEs from Celestrak for categories: stations, starlink, weather, gps-ops, active
- Merges into a single JSON response with category tags
- In-memory cache: if `cached_at` age < 3600s, return cached data; else re-fetch
- Returns:

```json
{
  "satellites": [
    { "id": 25544, "name": "ISS (ZARYA)", "category": "stations", "line1": "...", "line2": "..." }
  ],
  "cached_at": "2026-03-19T10:00:00Z",
  "count": 12847
}
```

- On Celestrak failure: serve stale cache if available, else return `{ "error": "..." }`

### Register in `quarkorbit-backend/main.py`

Add `satellite_tracker` router alongside existing routes.

---

## New Frontend Files

| File | Purpose |
|------|---------|
| `quarkorbit/app/api/satellites/route.ts` | Next.js proxy → Railway backend |
| `quarkorbit/app/tools/satellite-tracker/page.tsx` | Layout: sidebar + globe |
| `quarkorbit/app/tools/satellite-tracker/SatelliteGlobe.tsx` | `'use client'` R3F canvas, dynamic `ssr:false` |
| `quarkorbit/app/tools/satellite-tracker/satelliteUtils.ts` | SGP4 helpers, ECEF→Three.js conversion |
| `quarkorbit/app/tools/satellite-tracker/propagation.worker.ts` | Web Worker: runs SGP4 every 10s |

---

## Globe Rendering

### Earth
- Textured sphere, radius = 1 Three.js unit
- Texture: NASA Blue Marble (loaded via `useTexture`)
- Atmosphere: semi-transparent shell at radius 1.02, emissive blue glow
- Day/night: `MeshPhongMaterial` with directional light from Sun direction (computed from UTC)

### Satellites
- Single `Points` geometry — all satellites in one draw call
- `Float32BufferAttribute` for positions — coordinate pipeline:
  1. `satellite.propagate(satrec, date)` → ECI position (km)
  2. `satellite.eciToEcf(eciPos, satellite.gstime(date))` → ECEF (km)
  3. Scale by `(R_earth + alt_km) / R_earth`, then remap to Three.js Y-up:
     `{ x: ecef.x, y: ecef.z, z: -ecef.y }` (normalized to radius 1 = Earth surface)
- Color by category (encoded in a second `Float32BufferAttribute`):
  - Stations (ISS, CSS): `#ffffff` white, size 4px
  - Starlink: `#f97316` orange
  - Weather: `#22c55e` green
  - GPS/GNSS: `#a855f7` purple
  - Other active: `#6b7280` gray
- Selected satellite: highlighted with a separate small sphere mesh + halo ring

### Interaction
- `OrbitControls` (rotate, zoom, pan)
- Click → `Raycaster` against the `Points` object directly using `raycaster.params.Points.threshold` (avoids 20k invisible meshes which would kill draw call count). On click, find closest point in the `Float32Array` to the ray, look up satellite by index.
- Selected satellite info shown in sidebar card

---

## Web Worker: `propagation.worker.ts`

```
Main thread → worker: { type: 'INIT', satellites: TLE[] }
Worker → main thread every 10s: { type: 'POSITIONS', positions: Float32Array, ids: Int32Array }
```

- Instantiated via `new Worker(new URL('./propagation.worker.ts', import.meta.url))` — required by Webpack 5 in Next.js for correct bundling
- `next.config.js` must keep Webpack (not Turbopack) for dev: run `next dev` not `next dev --turbopack`
- Imports `satellite.js` inside worker scope
- Pre-computes `satrec` for all TLEs on `INIT` (only once)
- On each tick: `propagate(satrec, date)` → ECI → `eciToEcf(pos, gstime(date))` → ECEF → scale by `(R_earth + alt_km) / R_earth` → Three.js `{x: ecef.x, y: ecef.z, z: -ecef.y}`
- If `propagate()` returns `false` or `position === false` (decayed TLE): write `(0,0,0)` for that index — the point collapses to Earth's core and is invisible
- Posts `Float32Array` (x,y,z × N) — no object allocation per satellite per tick
- Main thread swaps `geometry.attributes.position.array` in place and sets `needsUpdate = true`

---

## Sidebar

- **Category filter**: pill buttons — All / Stations / Starlink / Weather / GPS / Other
- **Search**: text input filters by satellite name (client-side filter on TLE names)
- **Live count**: "12,847 satellites · updated 3s ago"
- **Selected satellite card**:
  - Name, NORAD ID, category
  - Altitude (km), speed (km/s), latitude, longitude
  - Orbital period (min)

---

## Data Flow

```
page.tsx
  └── fetch /api/satellites/tle (on mount, ~4MB gzipped ~800KB)
        └── pass TLE array to propagation.worker
              └── worker: satellite.js SGP4 every 10s
                    └── Float32Array positions → main thread
                          └── SatelliteGlobe: swap buffer, needsUpdate=true
                                └── R3F re-renders Points
```

---

## Dependencies to Add

```
satellite.js   (SGP4 propagation, ~50KB)
```

`@react-three/fiber`, `@react-three/drei`, `three` already installed.

---

## Celestrak TLE Endpoints

```
https://celestrak.org/SATCAT/elements.php?GROUP=stations&FORMAT=TLE
https://celestrak.org/SATCAT/elements.php?GROUP=starlink&FORMAT=TLE
https://celestrak.org/SATCAT/elements.php?GROUP=weather&FORMAT=TLE
https://celestrak.org/SATCAT/elements.php?GROUP=gps-ops&FORMAT=TLE
https://celestrak.org/SATCAT/elements.php?GROUP=active&FORMAT=TLE
```

The `active` group is a superset of all others. Backend deduplicates by NORAD ID after merging, keeping the most specific category tag (e.g. `stations` beats `active` for ISS).

---

## Edge Cases

| Scenario | Behaviour |
|----------|-----------|
| Celestrak unreachable | Serve stale cache; if none, return error with message |
| TLE age >14 days | SGP4 degrades gracefully; satellite.js returns null position → skip dot |
| WebGL not supported | Globe hidden, show "WebGL required" message |
| Worker not supported | Fall back to main-thread propagation (slower but functional) |
| No satellites selected | Sidebar shows only filters and count |
| Category filter active | Points color array updated; non-matching sats dimmed (not hidden, for perf) |

---

## Out of Scope

- Pass predictions (when will ISS fly over my location)
- Orbital debris / inactive satellites
- Clickable orbit path rendering for all satellites (only selected sat shows orbit)
- 3D orbit path for selected satellite (future)
- User accounts / saved views
