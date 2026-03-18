# Orbit Viewer — Design Spec

**Date:** 2026-03-19
**Feature:** 3D orbital trajectory visualization embedded in the Mission Planner chat
**Status:** Approved

---

## Goal

Add a real-time 3D orbital viewer alongside the MissionAI chat. The viewer auto-switches between Earth-orbit and solar-system modes based on the most recent tool call result, with a timeline slider to animate the spacecraft along its transfer arc.

---

## Architecture

**Approach:** Frontend-only (Option A). All tool call results are already returned in `chat()` responses. Trajectory geometry is computed in the browser from tool result data — no backend changes required.

**Tech:** React Three Fiber (`@react-three/fiber` + `@react-three/drei`) + TypeScript. Chosen over raw Three.js (too verbose) and CesiumJS (20 MB, overkill).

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

## New Files

| File | Purpose |
|------|---------|
| `quarkorbit/app/tools/mission-planner/OrbitViewer.tsx` | `'use client'` R3F canvas + scene logic |
| `quarkorbit/app/tools/mission-planner/orbitMath.ts` | Pure math: ellipse points, arc sampling, planet rings |
| `quarkorbit/app/tools/mission-planner/page.tsx` | Updated: split layout, passes `sceneData` to viewer |

---

## Scene Modes

### Earth Orbit Mode
Triggered by: `hohmann_transfer`
Scale: 1 unit = 1000 km (Earth radius ≈ 6.37 units)

- Blue Earth sphere at origin
- Departure circular orbit ring (white wireframe)
- Arrival circular orbit ring (white wireframe)
- Transfer ellipse arc (green, 100 points)
- Animated spacecraft dot sliding along the arc (driven by timeline slider)
- Labels: orbit names, altitude values

### Solar System Mode
Triggered by: `lambert_trajectory`, `launch_windows`, `planetary_positions`, `delta_v_budget` (interplanetary)
Scale: 1 unit = 1 AU

- Yellow Sun sphere at origin with point light
- All 8 planet orbit rings (thin gray circles, scaled by semi-major axis)
- Departure planet highlighted (bright color)
- Arrival planet highlighted (bright color)
- Transfer arc between departure and arrival positions (green tube, 100 points)
- Planet position dots at departure/arrival dates
- Animated spacecraft dot (timeline slider)

### Always Present
- `OrbitControls` (rotate, zoom, pan)
- Starfield background (1000 random points)
- Ambient light
- Mode badge (top-right): "🌍 Earth Orbit" or "☀️ Solar System"
- Timeline slider (0–100%) below canvas

---

## Data Flow

```
page.tsx
  └── toolCallsPerMessage[]
        └── latest tool call result
              └── sceneData prop → OrbitViewer
                    └── orbitMath.ts functions
                          └── Three.js geometry
```

### Tool Call → Scene Mapping

| Tool | Mode | Math Function |
|------|------|---------------|
| `hohmann_transfer` | Earth | `hohmannGeometry(r1_km, r2_km)` |
| `lambert_trajectory` | Solar | `lambertArc(r1_vec, r2_vec, tof_days)` |
| `launch_windows` | Solar | `lambertArc(best_window)` |
| `planetary_positions` | Solar | `solarSystemPositions(result)` — no arc |
| `delta_v_budget` interplanetary | Solar | destination planet ring highlighted |
| `delta_v_budget` earth/lunar | Earth | approximate rings from budget phases |

---

## `orbitMath.ts` API

```typescript
hohmannGeometry(r1_km: number, r2_km: number)
  → { departureRing: Vector3[], arrivalRing: Vector3[], transferArc: Vector3[] }

lambertArc(r1: [number,number,number], r2: [number,number,number], tof_days: number)
  → { arc: Vector3[], departure: Vector3, arrival: Vector3 }

planetOrbitRing(semiMajorAxis_au: number)
  → Vector3[]   // 360 points in ecliptic plane

solarSystemPositions(planets: PlanetResult[])
  → { name: string, position: Vector3 }[]
```

All functions are pure (no side effects), work in Three.js coordinate space.

---

## Edge Cases

| Scenario | Behaviour |
|----------|-----------|
| No tool calls yet | Rotating starfield + placeholder text |
| WebGL not supported | Viewer hidden, chat goes full-width |
| Mobile | Viewer collapsed below chat, tap to expand |
| `planetary_positions` only | Planet dots, no transfer arc |
| `delta_v_budget` non-interplanetary | Earth mode with approximate orbit rings |

---

## Dependencies to Add

```
@react-three/fiber
@react-three/drei
three
@types/three
```

Estimated bundle addition: ~500 KB gzipped (loaded only on this page via dynamic import with `ssr: false`).

---

## Out of Scope

- Accurate planet textures (flat color spheres only)
- N-body simulation (Keplerian two-body only)
- Clickable planets triggering AI queries (deferred to future)
- Export/screenshot of the 3D view
