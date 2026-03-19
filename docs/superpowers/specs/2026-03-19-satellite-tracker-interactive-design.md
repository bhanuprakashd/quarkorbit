# Satellite Tracker — Interactive Enhancement Design

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Transform the existing satellite tracker globe into an interactive, AI-powered experience with orbit path visualization, coverage footprint, a slide-in detail panel with AI-generated satellite descriptions, and natural language search.

**Architecture:** Four self-contained areas of change — globe rendering overlays, a slide-in detail panel, a new Vercel API route calling Claude Haiku, and a client-side NL search parser. No new backend required.

**Tech Stack:** React Three Fiber, Three.js, satellite.js, Claude Haiku (via OpenRouter, plain fetch), Next.js App Router API routes.

---

## 1. Globe Enhancements

When a satellite is selected, three overlays render on the live globe simultaneously:

### Orbit Path Ribbon
- Propagate selected satellite forward 100 minutes using `satellite.js`, sampling every 30 seconds (~200 points)
- Render as `THREE.Line` with `BufferGeometry` in the satellite's category color
- Opacity fades from 1.0 (current position) to 0.2 (end of path) using `vertexColors`
- Removed/unmounted when satellite is deselected

### Ground Track
- Same 200 propagated positions projected to Earth's surface (radius = 1.0)
- Rendered as a separate `THREE.Line` in white at 40% opacity
- Shows sub-satellite path for the next full orbit

### Coverage Footprint
- Circle on Earth's surface centered at current sub-satellite point
- Half-angle of coverage cone: `θ = arccos(R_earth / (R_earth + altKm))` in radians. This is the angular radius on the unit sphere. At globe radius=1.0, the footprint ring has radius `sin(θ)` in 3D space.
- Approximated as 64-point ring of vertices on Earth's surface (radius=1.0) centered on the sub-satellite point's surface projection
- Rendered as `THREE.Line` (closed loop) + a semi-transparent filled mesh (15% opacity, category color)
- Recomputed every 10 seconds on the propagation tick

### Implementation Notes
- All three computed on main thread at selection time (one-time 200-point calc, <5ms)
- Separate `OrbitOverlay` component inside `<Canvas>` that receives `selectedRecord: SatelliteRecord | null` (the full record including pre-computed `satrec`). `SatelliteRecord` is already defined in `satelliteUtils.ts` and contains `{ id, name, category, satrec }`. `SatelliteGlobe` maintains a `recordsRef` of all `SatelliteRecord[]`; on select it looks up the record by `noradId` and passes it to `OrbitOverlay`.
- Null renders nothing; non-null renders all three overlays
- **Orbit ribbon points** must be rendered at their actual altitude (the full `scale = distKm / R_EARTH_KM` factor from `propagateAll`) — do NOT normalize to radius=1.0. Use the same coordinate transform as `propagateAll` in `satelliteUtils.ts`.
- **Ground track points** are the same ECI positions projected to Earth's surface: normalize each point to `radius = 1.0` (divide by its own magnitude). This is distinct from the orbit ribbon.

---

## 2. Slide-In Detail Panel

### Layout
- 380px panel fixed to right edge, slides in via CSS `transform: translateX(380px) → translateX(0)` with 250ms ease transition
- Globe area shrinks: `width: calc(100% - 380px)` when panel open, restores to 100% on close
- Panel sits outside `<Canvas>`, as a sibling DOM element

### URL State
- On satellite select: `window.history.replaceState` updates URL to `?norad=25544`
- On page load with `?norad` param: read the param in a `useEffect` that depends on `[tles]`. Only runs auto-select once `tles.length > 0` (TLEs are fetched async — guard with `if (tles.length === 0) return`). Find the matching TLE by NORAD ID, then call the same select handler. Use a `hasAutoSelected` ref to ensure it only fires once even if `tles` re-renders.
- On deselect: URL reverts to base path

### Panel Contents (top to bottom)
1. **Header row** — satellite name (bold, 16px), NORAD ID + category badge (category color), close (×) button
2. **AI description card** — spinner while loading; 2-3 sentence Claude Haiku response; silent on error
3. **Live stats grid** — Altitude (km), Speed (km/s), Latitude, Longitude, Orbital Period (min) — updates every 10s
4. **Orbital elements row** — Inclination, Eccentricity parsed from TLE lines (static, shown immediately)
5. **Share button** — copies `quarkorbit.in/tools/satellite-tracker?norad={id}` to clipboard; shows "Copied!" confirmation for 2s

---

## 3. AI Description API Route

**File:** `quarkorbit/app/api/satellites/ai-info/route.ts`

**Method:** `POST`

**Request body:**
```json
{
  "name": "ISS (ZARYA)",
  "noradId": 25544,
  "category": "stations",
  "altKm": 421,
  "periodMin": 92
}
```

**Implementation:**
- Uses OpenRouter via standard `fetch` to `https://openrouter.ai/api/v1/chat/completions` (OpenAI-compatible endpoint — no extra SDK needed)
- Model: read from `OPENROUTER_MODEL` env var (default: `google/gemini-2.5-flash-lite-preview-09-2025`) — same pattern as mission planner
- Auth header: `Authorization: Bearer ${process.env.OPENROUTER_API_KEY}`
- Prompt: `"In 2-3 sentences, describe what the satellite {name} (NORAD {noradId}) does, who operates it, and one interesting fact. Be specific and concise. Do not start with 'The satellite'."`
- Non-streaming for simplicity: fetch full response, return `{ description: string }` JSON
- `OPENROUTER_API_KEY` env var required (add to Vercel environment variables)
- Max tokens: 150; temperature: 0.3
- On any error: return `{ error: true }` with status 200 (client silently hides card)

---

## 4. Natural Language Search

**File:** `quarkorbit/app/tools/satellite-tracker/page.tsx`

Replace current search logic with `parseSearchQuery(query: string)`:

```
Returns: { categoryFilter: string | null, nameFilter: string }
```

**Pattern matching (case-insensitive, checked in order):**

| Input contains | categoryFilter | nameFilter |
|----------------|---------------|------------|
| "weather" | "weather" | "" |
| "starlink" | "starlink" | "" |
| "station" / "iss" / "tiangong" | "stations" | "" |
| "gps" / "navigation" / "gnss" / "glonass" / "galileo" | "gps-ops" | "" |
| anything else | null | original query |

`parseSearchQuery` returns `{ categoryFilter: Category | null, nameFilter: string }` where `Category` is the existing union type `'all' | 'stations' | 'starlink' | 'weather' | 'gps-ops' | 'active'`. The returned `categoryFilter` must be narrowed to this type (the pattern table above only maps to valid `Category` values, so a direct cast is safe).

**Special case:** If query exactly matches "ISS" (case-insensitive), auto-select the ISS satellite and open the detail panel.

**UI changes:**
- Placeholder: `"Search satellites or ask... e.g. 'weather satellites'"`
- Small `✦` icon on left of input (using existing lucide or Unicode)
- When category filter active, results header shows: `"weather · 847 satellites"` instead of plain count

---

## 5. File Map

| File | Action | Responsibility |
|------|--------|---------------|
| `app/tools/satellite-tracker/SatelliteGlobe.tsx` | Modify | Add `OrbitOverlay` component for path/track/footprint |
| `app/tools/satellite-tracker/satelliteUtils.ts` | Modify | Add `computeOrbitPath()`, `computeGroundTrack()`, `computeFootprintRing()` |
| `app/tools/satellite-tracker/page.tsx` | Modify | Slide-in panel, URL state, NL search parser, share button |
| `app/api/satellites/ai-info/route.ts` | Create | OpenRouter → Claude Haiku description endpoint (plain fetch, no SDK) |

---

## 6. Error Handling & Edge Cases

- **AI fetch fails:** Card silently hidden, rest of panel still shows
- **Satellite not found by `?norad` param:** Panel does not open, URL cleaned
- **Orbit propagation returns NaN:** OrbitOverlay renders nothing (satrec error guard)
- **Panel open on mobile:** Panel takes full width, globe hidden behind (acceptable for MVP)
- **OPENROUTER_API_KEY missing:** API route returns `{ error: true }`, client hides AI card

---

## 7. Out of Scope

- Pass predictions for a specific location
- Historical satellite positions / time scrubber
- Constellation coverage heat maps
- Satellite-to-satellite link visualization
