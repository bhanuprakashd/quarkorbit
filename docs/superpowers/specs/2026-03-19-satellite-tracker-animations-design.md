# Satellite Tracker — Animations & Interactivity Design

**Goal:** Add smooth real-time animation, time warp controls, camera follow mode, and pass predictions to the existing satellite tracker.

**Architecture:** Four self-contained changes across four existing files. No new files, no backend changes. Simulation clock state lives in `page.tsx` and flows down to the worker and globe.

**Tech Stack:** React Three Fiber (`useFrame`), Three.js `OrbitControls`, `satellite.js` (`ecfToLookAngles`), browser Geolocation API, existing web worker + propagation infrastructure.

---

## 1. Simulation Clock

### State (in `page.tsx`)

```ts
interface SimClock {
  paused: boolean;
  rate: number;     // 0=paused, 1=realtime, 10, 60, 600, 3600
  simTime: number;  // ms since epoch (like Date.now())
  lastReal: number; // real Date.now() when simTime was last set
}
```

Initial state: `{ paused: false, rate: 1, simTime: Date.now(), lastReal: Date.now() }`.

`currentSimTime()` helper: `simClock.simTime + (Date.now() - simClock.lastReal) * simClock.rate`

### Propagation worker integration

The worker currently has `INIT` and `STOP` message types with a hardcoded `TICK_MS = 10_000`. Two new message types are added:

```ts
// Immediately propagate at the given simTime (or Date.now() if omitted),
// then reset the internal interval to intervalMs
{ type: 'SET_RATE', intervalMs: number, simTime?: number }

// Immediately propagate at the given simTime without changing the interval
{ type: 'TICK', simTime?: number }
```

Worker `tick()` gains an optional `simTime?: number` parameter:
```ts
function tick(simTime?: number) {
  if (records.length === 0) return;
  const date = simTime ? new Date(simTime) : new Date();
  const positions = propagateAll(records, date);
  ...
}
```

`SET_RATE` handler resets `tickTimer` to the new `intervalMs` and calls `tick(simTime)` immediately.

Re-propagation interval by rate (main thread sends `SET_RATE` on rate change):
- rate 0 (paused): send `SET_RATE { intervalMs: 999_999_999 }` — effectively stops ticking
- rate ≤ 10: 2 000 ms
- rate = 60: 500 ms
- rate = 600: 200 ms
- rate = 3 600: 100 ms

On pause/resume: send `SET_RATE` with appropriate intervalMs + current `simTime`. On rate change: same. This gives the immediate snap behavior.

---

## 2. Time Warp Controls UI

A fixed overlay bar at the bottom of the globe (inside the globe container div, `position: absolute; bottom: 16px`).

### Layout

```
[⏮]  [⏸/▶]  [1×]  [10×]  [1min/s]  [10min/s]  [1hr/s]     2026-03-19 14:32:07 UTC
```

- ⏮ resets simTime to `Date.now()` and sets rate = 1, paused = false
- ⏸/▶ toggles `paused`
- Rate buttons: 1×, 10×, 60× (shown as "1min/s"), 600× ("10min/s"), 3600× ("1hr/s")
- Active rate button highlighted with accent color
- When rate > 1: "TIME WARP" badge shown in amber above the controls
- Sim date/time rendered from `currentSimTime()` updated every 500ms via `setInterval`

### Styling

Small, semi-transparent dark pill (`background: rgba(0,0,0,0.7)`, `border-radius: 24px`, `padding: 8px 16px`). Does not obstruct the globe meaningfully. Font size 12px.

---

## 3. Camera Follow Mode

### Activation

When `selectedId` is non-null and `followMode` is true (default true on selection), `SatelliteGlobe` uses `useFrame` to lerp `OrbitControls.target` toward the selected satellite's current 3D position each frame.

```ts
// in useFrame callback:
if (followMode && selectedPos) {
  orbitControlsRef.current.target.lerp(selectedPos, 0.05); // smooth ~20 frame lag
}
```

`selectedPos` is derived each frame from the satellite's current position in the positions array (already computed by the worker).

### Structural change: lift `positionsRef` and `idsRef` to `SatelliteGlobe`

Currently `positionsRef` and `idsRef` are scoped inside the `SatPoints` sub-component. For `useFrame` in `SatelliteGlobe` to access the selected satellite's current position, these refs must be lifted to `SatelliteGlobe` scope and passed down as props to `SatPoints`. `SatelliteGlobe` then holds:
- `positionsRef: React.MutableRefObject<Float32Array>`
- `idsRef: React.MutableRefObject<Int32Array>`

`SatelliteGlobe` gains two new props: `selectedId: number | null` and `followMode: boolean`.

### Controls

- `followMode: boolean` state in `page.tsx`, passed to `SatelliteGlobe` as a prop
- "Following ✕" badge in the detail panel header (right of close button). Clicking ✕ sets `followMode = false` in `page.tsx`
- Re-selecting a satellite re-enables follow mode
- If satellite not in `idsRef` (no TLE data), follow mode silently no-ops

### OrbitControls ref

`SatelliteGlobe` already uses `<OrbitControls>` from `@react-three/drei`. Add a `ref` (`orbitControlsRef`) to it and access `ref.current.target` in `useFrame`. The user can still orbit manually — the lerp factor 0.05 is gentle enough that manual drag overrides it visually.

---

## 4. Pass Predictions

### `predictPasses` function (`satelliteUtils.ts`)

```ts
export interface PassEvent {
  riseUtc: number;     // ms epoch
  setUtc: number;      // ms epoch
  maxElDeg: number;    // max elevation in degrees
  durationMin: number; // duration in minutes
}

export function predictPasses(
  satrec: satellite.SatRec,
  observerLat: number,  // degrees
  observerLon: number,  // degrees
  observerAltKm: number,
  fromTime: number,     // ms epoch (Date.now())
  hoursAhead = 24,
  stepSec = 60,
  minElevationDeg = 5,
): PassEvent[]
```

Algorithm:
1. Build `observerGd = { latitude: satellite.degreesToRadians(observerLat), longitude: satellite.degreesToRadians(observerLon), height: observerAltKm }` — `ecfToLookAngles` requires radians
2. Step through `fromTime` to `fromTime + hoursAhead * 3600_000` in `stepSec * 1000` ms increments
3. At each step:
   - `const stepDate = new Date(t)`
   - Propagate: `const { position: posEci } = satellite.propagate(satrec, stepDate)` — skip if falsy
   - Convert ECI→ECF: `const posEcf = satellite.eciToEcf(posEci, satellite.gstime(stepDate))`
   - Get look angles: `const { elevation } = satellite.ecfToLookAngles(observerGd, posEcf)`
   - `const elDeg = elevation * (180 / Math.PI)`
4. Track elevation transitions with `wasAbove` flag and `currentMaxEl` accumulator:
   - Rising edge (below→above `minElevationDeg`): record `riseUtc = t`, reset `currentMaxEl = 0`
   - Each step above: `currentMaxEl = Math.max(currentMaxEl, elDeg)`
   - Falling edge (above→below): push `{ riseUtc, setUtc: t, maxElDeg: currentMaxEl, durationMin: (t - riseUtc) / 60_000 }`
5. Return first 3 complete pass events

### Detail panel integration (`page.tsx`)

New section in detail panel below orbital elements, above share button: **"Next Passes"**.

States:
- `locationState: 'idle' | 'requesting' | 'granted' | 'denied'`
- `passes: PassEvent[]`
- `passesLoading: boolean`

On panel open (when `selectedSat` changes to non-null):
1. If `locationState === 'idle'`: show "📍 Enable location for pass predictions" button
2. If `locationState === 'granted'`: auto-compute passes in a `useEffect` (runs once per satellite selection)
3. If `locationState === 'denied'`: show "Location access denied" in muted text, no section header

Clicking the location button: call `navigator.geolocation.getCurrentPosition()`. On success: set `locationState = 'granted'`, cache `{ lat, lon }` in component state (persists across satellite switches within the session). On failure: set `locationState = 'denied'`.

Pass display: up to 3 rows:
```
🛰  14:32 UTC  ·  max 47°  ·  6 min
🛰  19:11 UTC  ·  max 12°  ·  3 min
🛰  20:47 UTC  ·  max 68°  ·  8 min
```
"No passes in next 24h" if empty.

---

## 5. File Map

| File | Action |
|------|--------|
| `app/tools/satellite-tracker/satelliteUtils.ts` | Add `PassEvent` interface + `predictPasses()` function |
| `app/tools/satellite-tracker/propagation.worker.ts` | Accept `simTime?: number` in message payload |
| `app/tools/satellite-tracker/SatelliteGlobe.tsx` | Lift `positionsRef`/`idsRef` to `SatelliteGlobe` scope; add `positionsRef: React.MutableRefObject<Float32Array>` and `idsRef: React.MutableRefObject<Int32Array>` to `SatPointsProps`; add `selectedId: number \| null` and `followMode: boolean` props to `SatelliteGlobe`; add `OrbitControls` ref + `useFrame` camera lerp |
| `app/tools/satellite-tracker/page.tsx` | Add `SimClock` state, time warp controls UI, pass predictions panel section |

---

## 6. Error Handling & Edge Cases

- **Satellite decayed / no position**: `followMode` no-ops silently if position not found in array
- **Geolocation denied**: pass section hidden, no error shown beyond muted "denied" text
- **Pass prediction over 24h finds nothing**: show "No visible passes in the next 24 hours"
- **Worker slow at high rate**: UI still updates simTime display every 500ms even if worker hasn't responded
- **simTime rewind** (rate < 0): not supported — minimum rate is 0 (paused)
- **Satellite changes while passes loading**: cancel stale pass computation (track `selectedId` in effect dep array, new effect run cancels old one)

---

## 7. Out of Scope

- Historical playback (scrubbing backward in time)
- Pass notifications / alerts
- Multi-location pass comparison
- Satellite-to-satellite visibility windows
- Persisting sim clock state across page reloads
