# Orbit Viewer — Design Spec

**Date:** 2026-03-19
**Feature:** 3D orbital trajectory visualization embedded in the Mission Planner chat
**Status:** Approved

---

## Goal

Add a real-time 3D orbital viewer alongside the MissionAI chat. The viewer auto-switches between Earth-orbit and solar-system modes based on the most recent tool call result, with a timeline slider to animate the spacecraft along its transfer arc.

---

## Architecture

**Approach:** Frontend-driven with minimal backend additions. The backend adds heliocentric Cartesian coordinates (AU) to two existing tool responses so the frontend has the geometry data it needs. All arc/ring/ellipse math runs in the browser.

**Tech:** React Three Fiber v9 (targets React 19) + `@react-three/drei` + TypeScript. Chosen over raw Three.js (too verbose) and CesiumJS (20 MB, overkill).

**Next.js version:** The project is on Next.js 16.1.7 / React 19.2.3. `@react-three/fiber` v9 (targets React 19) is required; install with `--legacy-peer-deps` if needed.

---

## Layout

Split-screen at ≥1024px, stacked on mobile:

```
┌─────────────────────┬──────────────────────┐
│   Chat Panel (45%)  │  3D Viewer (55%)      │
│  header             │  Three.js canvas      │
│  messages + cards   │  planet/orbit labels  │
│  input bar          │  timeline slider      │
│                     │  mode badge           │
└─────────────────────┴──────────────────────┘
```

Mobile (<1024px): chat on top, viewer collapsed below (tap to expand).

---

## Backend Changes (minimal)

### 1. `lambert_trajectory` — add departure/arrival position vectors

Add `r1_au` and `r2_au` to the return dict (heliocentric ecliptic Cartesian, AU):

```python
return {
  ...,
  "r1_au": [r1[0]/_AU_KM, r1[1]/_AU_KM, r1[2]/_AU_KM],
  "r2_au": [r2[0]/_AU_KM, r2[1]/_AU_KM, r2[2]/_AU_KM],
}
```

Same addition for `launch_windows` → each window in `windows[]` and `best_window` includes `r1_au` and `r2_au`.

### 2. `planetary_positions` — add heliocentric Cartesian coordinates

Each position entry gains `x_au`, `y_au`, `z_au` (heliocentric ecliptic, AU) derived from the existing `_planet_state()` call:

```python
r, v = _planet_state(name, jd)
positions.append({
  ...,
  "x_au": round(r[0] / _AU_KM, 6),
  "y_au": round(r[1] / _AU_KM, 6),
  "z_au": round(r[2] / _AU_KM, 6),
})
```

---

## New Frontend Files

| File | Purpose |
|------|---------|
| `quarkorbit/app/tools/mission-planner/OrbitViewer.tsx` | `'use client'` R3F canvas, dynamic imported `ssr:false` |
| `quarkorbit/app/tools/mission-planner/orbitMath.ts` | Pure math: ellipse points, arc sampling, planet rings |
| `quarkorbit/app/tools/mission-planner/page.tsx` | Updated: split layout, `sceneData` prop to viewer |

---

## Scene Modes

### Earth Orbit Mode
Triggered by: `hohmann_transfer`
Scale: 1 unit = Earth radius (6371 km)

- Blue Earth sphere at origin
- Departure circular orbit ring (white wireframe)
- Arrival circular orbit ring (white wireframe)
- Transfer ellipse arc (green, 100 points) computed from r1_km, r2_km
- Animated spacecraft dot (driven by timeline slider)
- Labels: orbit names, altitude values

### Solar System Mode
Triggered by: `lambert_trajectory`, `launch_windows`, `planetary_positions`, `delta_v_budget` (interplanetary)
Scale: 1 unit = 1 AU

- Yellow Sun sphere at origin with point light
- All 8 planet orbit rings (thin gray circles, mean semi-major axis from `_JPL_EL`)
- Departure planet dot at `r1_au` position (bright)
- Arrival planet dot at `r2_au` position (bright)
- Transfer arc interpolated along the chord `r1_au → r2_au` on a Keplerian ellipse (100 points)
- Animated spacecraft dot (timeline slider)

### Always Present
- `OrbitControls` (rotate, zoom, pan)
- Starfield background (1000 random points)
- Ambient + point light from Sun
- Mode badge top-right
- Timeline slider 0–100% below canvas

---

## `SceneData` TypeScript Type

```typescript
type SceneData =
  | { mode: 'earth'; r1_km: number; r2_km: number }
  | { mode: 'solar';
      r1_au: [number, number, number];
      r2_au: [number, number, number];
      tof_days: number;
      departure_body: string;
      arrival_body: string; }
  | { mode: 'solar-positions';
      planets: { name: string; x_au: number; y_au: number; z_au: number }[] }
  | { mode: 'idle' }
```

---

## Data Flow

```
page.tsx
  └── toolCallsPerMessage[]
        └── deriveSceneData(latestToolCall) → SceneData
              └── sceneData prop → OrbitViewer (dynamic, ssr:false)
                    └── orbitMath.ts functions → Three.js geometry
```

### Tool Call → Scene Mapping

| Tool | Mode | SceneData variant |
|------|------|-------------------|
| `hohmann_transfer` | Earth | `{ mode:'earth', r1_km, r2_km }` |
| `lambert_trajectory` | Solar | `{ mode:'solar', r1_au, r2_au, tof_days, ... }` |
| `launch_windows` | Solar | `{ mode:'solar', ...best_window.r1_au, r2_au }` |
| `planetary_positions` | Solar | `{ mode:'solar-positions', planets }` |
| `delta_v_budget` interplanetary | Solar | `{ mode:'solar', r1_au:[0,1,0], r2_au: dest AU from JPL_EL }` |
| `delta_v_budget` earth/lunar | Earth | `{ mode:'earth', r1_km:6771, r2_km:384400 }` |

**Multiple tool calls in one turn:** priority order — `lambert_trajectory` > `launch_windows` > `hohmann_transfer` > `planetary_positions` > `delta_v_budget`.

---

## `orbitMath.ts` API

```typescript
hohmannGeometry(r1_km: number, r2_km: number)
  → { departureRing: Vector3[]; arrivalRing: Vector3[]; transferArc: Vector3[] }

solarArc(r1_au: [n,n,n], r2_au: [n,n,n], nPoints?: number)
  → { arc: Vector3[]; departure: Vector3; arrival: Vector3 }
  // Interpolates along a Keplerian ellipse fitting r1, r2 (great-circle arc in ecliptic)

planetOrbitRing(semiMajorAxis_au: number, nPoints?: number)
  → Vector3[]

parseDeltaVDestination(destination: string)
  → { mode: 'earth'; r1_km: number; r2_km: number }
  | { mode: 'solar'; body: string }
  // Parses "Mars", "Moon", "LEO 400km", "GEO" etc.
```

---

## Edge Cases

| Scenario | Behaviour |
|----------|-----------|
| No tool calls yet | Rotating starfield + "Ask a mission question to visualize" |
| WebGL not supported | Viewer hidden, chat full-width |
| Mobile | Viewer collapsed below chat, tap to expand |
| `planetary_positions` only | Planet dots at Cartesian positions, no arc |
| `delta_v_budget` Earth/lunar | Earth mode: LEO ring + Moon/GEO ring |
| `delta_v_budget` interplanetary | Solar mode: Earth at [0,1,0] AU, dest from JPL elements |

---

## Dependencies to Add

```
@react-three/fiber   (v9, React 19 compatible)
@react-three/drei
three
@types/three
```

Estimated bundle: ~800 KB gzipped, loaded only on this page via `dynamic(() => import('./OrbitViewer'), { ssr: false })`.

---

## Out of Scope

- Accurate planet textures (flat color spheres only)
- N-body simulation (Keplerian two-body only)
- Clickable planets triggering AI queries (future)
- Export/screenshot of 3D view
