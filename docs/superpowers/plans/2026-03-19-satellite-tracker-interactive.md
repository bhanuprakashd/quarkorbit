# Satellite Tracker — Interactive Enhancement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add orbit path visualization, ground track, coverage footprint, slide-in AI detail panel, shareable URLs, and natural-language search to the existing satellite tracker globe.

**Architecture:** Four tasks in dependency order — pure math utilities first, then Three.js overlay component, then the AI API route, then the page-level UI wiring. Each task is independently committable and testable.

**Tech Stack:** React Three Fiber, Three.js, satellite.js, Next.js App Router, TypeScript, OpenRouter REST API (plain fetch).

**Spec:** `docs/superpowers/specs/2026-03-19-satellite-tracker-interactive-design.md`

---

## File Map

| File | Action | What changes |
|------|--------|-------------|
| `quarkorbit/app/tools/satellite-tracker/satelliteUtils.ts` | Modify | Add `computeOrbitPath`, `computeGroundTrack`, `computeFootprintRing` |
| `quarkorbit/app/tools/satellite-tracker/SatelliteGlobe.tsx` | Modify | Add `OrbitOverlay` component; pass `selectedRecord` prop |
| `quarkorbit/app/api/satellites/ai-info/route.ts` | Create | POST → OpenRouter → `{ description }` |
| `quarkorbit/app/tools/satellite-tracker/page.tsx` | Modify | Slide-in panel, URL state, NL search, share button |

---

## Task 1: Orbit Math Utilities

**Files:**
- Modify: `quarkorbit/app/tools/satellite-tracker/satelliteUtils.ts`

These are pure TypeScript functions with no React dependency — test them first.

### Context

The existing `propagateAll` in `satelliteUtils.ts` converts ECI → ECEF → Three.js Y-up coords using this mapping:
```
Three.js x = ecef.x / distKm * scale
Three.js y = ecef.z / distKm * scale   ← geographic Z becomes Three.js Y
Three.js z = -ecef.y / distKm * scale  ← geographic -Y becomes Three.js Z
```
Where `scale = distKm / R_EARTH_KM`. Use the same transform everywhere.

- [ ] **Step 1: Write a test file**

Create `quarkorbit/app/tools/satellite-tracker/__tests__/satelliteUtils.test.ts`:

```typescript
// __tests__/satelliteUtils.test.ts
import * as satellite from 'satellite.js';
import {
  computeOrbitPath,
  computeGroundTrack,
  computeFootprintRing,
} from '../satelliteUtils';

// Real ISS TLE (static — good enough for unit tests)
const ISS_LINE1 = '1 25544U 98067A   24001.50000000  .00006289  00000-0  11839-3 0  9992';
const ISS_LINE2 = '2 25544  51.6416 290.4299 0002520 332.4847  77.8874 15.49567716432482';
const satrec = satellite.twoline2satrec(ISS_LINE1, ISS_LINE2);
const now = new Date('2024-01-01T12:00:00Z');

describe('computeOrbitPath', () => {
  it('returns a Float32Array with 3 values per point', () => {
    const path = computeOrbitPath(satrec, now, 10, 60); // 10 min, 60s steps
    expect(path).toBeInstanceOf(Float32Array);
    expect(path.length % 3).toBe(0);
    expect(path.length / 3).toBeGreaterThan(0);
  });

  it('points are at altitude (magnitude > 1.0 in Three.js units)', () => {
    const path = computeOrbitPath(satrec, now, 10, 60);
    for (let i = 0; i < path.length / 3; i++) {
      const mag = Math.sqrt(path[i*3]**2 + path[i*3+1]**2 + path[i*3+2]**2);
      expect(mag).toBeGreaterThan(1.0); // above Earth surface
    }
  });
});

describe('computeGroundTrack', () => {
  it('all points have magnitude ~1.0 (on Earth surface)', () => {
    const track = computeGroundTrack(satrec, now, 10, 60);
    expect(track.length % 3).toBe(0);
    for (let i = 0; i < track.length / 3; i++) {
      const mag = Math.sqrt(track[i*3]**2 + track[i*3+1]**2 + track[i*3+2]**2);
      expect(mag).toBeCloseTo(1.0, 3);
    }
  });
});

describe('computeFootprintRing', () => {
  it('returns segments*3 floats', () => {
    const ring = computeFootprintRing({ lat: 51.6, lon: -0.1, altKm: 420 }, 64);
    expect(ring.length).toBe(64 * 3);
  });

  it('all ring points lie on unit sphere', () => {
    const ring = computeFootprintRing({ lat: 0, lon: 0, altKm: 420 }, 64);
    for (let i = 0; i < ring.length / 3; i++) {
      const mag = Math.sqrt(ring[i*3]**2 + ring[i*3+1]**2 + ring[i*3+2]**2);
      expect(mag).toBeCloseTo(1.0, 3);
    }
  });
});
```

- [ ] **Step 2: Run tests to confirm they fail (functions not yet exported)**

```bash
cd /Users/bhanu.prakash/Documents/kilo/quarkorbit
npx jest satelliteUtils --no-coverage 2>&1 | tail -20
```

Expected: `Cannot find module` or `is not a function` errors.

- [ ] **Step 3: Add the three functions to `satelliteUtils.ts`**

Append after the existing `satGeodetic` function (around line 110):

```typescript
// ── Orbit visualization helpers ───────────────────────────────────────

/**
 * Propagate satellite forward `minutes` minutes at `stepSec` intervals.
 * Returns Float32Array of 3D positions at ACTUAL altitude in Three.js Y-up coords
 * (radius > 1.0 means above Earth surface).
 */
export function computeOrbitPath(
  satrec: satellite.SatRec,
  date: Date,
  minutes = 100,
  stepSec = 30,
): Float32Array {
  const count = Math.ceil((minutes * 60) / stepSec);
  const out = new Float32Array(count * 3);
  let valid = 0;

  for (let i = 0; i < count; i++) {
    const t = new Date(date.getTime() + i * stepSec * 1000);
    const gmst = satellite.gstime(t);
    const result = satellite.propagate(satrec, t);
    if (!result?.position || typeof result.position === 'boolean') continue;

    const ecef = satellite.eciToEcf(result.position as satellite.EciVec3<number>, gmst);
    const d = Math.sqrt(ecef.x ** 2 + ecef.y ** 2 + ecef.z ** 2);
    const scale = d / R_EARTH_KM;

    out[valid * 3]     = (ecef.x / d) * scale;
    out[valid * 3 + 1] = (ecef.z / d) * scale;
    out[valid * 3 + 2] = -(ecef.y / d) * scale;
    valid++;
  }

  return out.slice(0, valid * 3);
}

/**
 * Same as computeOrbitPath but all points projected onto Earth's surface (radius = 1.0).
 * Used for the ground track line.
 */
export function computeGroundTrack(
  satrec: satellite.SatRec,
  date: Date,
  minutes = 100,
  stepSec = 30,
): Float32Array {
  const count = Math.ceil((minutes * 60) / stepSec);
  const out = new Float32Array(count * 3);
  let valid = 0;

  for (let i = 0; i < count; i++) {
    const t = new Date(date.getTime() + i * stepSec * 1000);
    const gmst = satellite.gstime(t);
    const result = satellite.propagate(satrec, t);
    if (!result?.position || typeof result.position === 'boolean') continue;

    const ecef = satellite.eciToEcf(result.position as satellite.EciVec3<number>, gmst);
    const d = Math.sqrt(ecef.x ** 2 + ecef.y ** 2 + ecef.z ** 2);

    // Normalize to unit sphere (radius = 1.0), same Y-up mapping
    out[valid * 3]     = ecef.x / d;
    out[valid * 3 + 1] = ecef.z / d;
    out[valid * 3 + 2] = -(ecef.y / d);
    valid++;
  }

  return out.slice(0, valid * 3);
}

/**
 * Compute a coverage footprint ring on Earth's surface.
 * geo: { lat (degrees), lon (degrees), altKm }
 * Returns Float32Array of `segments` 3D points on unit sphere, forming a closed ring.
 *
 * Math: half-angle θ = arccos(R_earth / (R_earth + altKm))
 * Ring points: p = cos(θ)*d + sin(θ)*(cos(φ)*u + sin(φ)*v)
 * where d = sub-satellite direction, u/v = perpendicular basis vectors.
 */
export function computeFootprintRing(
  geo: { lat: number; lon: number; altKm: number },
  segments = 64,
): Float32Array {
  const latRad = (geo.lat * Math.PI) / 180;
  const lonRad = (geo.lon * Math.PI) / 180;

  // Sub-satellite point as unit vector in ECEF
  const dx = Math.cos(latRad) * Math.cos(lonRad);
  const dy = Math.cos(latRad) * Math.sin(lonRad);
  const dz = Math.sin(latRad);

  // Perpendicular basis: u = d × Z_axis (or d × X_axis if near pole)
  let ux: number, uy: number, uz: number;
  if (Math.abs(dz) < 0.999) {
    // cross(d, Z) = (dy*1 - dz*0, dz*0 - dx*1, dx*0 - dy*0) = (dy, -dx, 0)
    const len = Math.sqrt(dy * dy + dx * dx);
    ux = dy / len; uy = -dx / len; uz = 0;
  } else {
    // Near pole — cross(d, X) = (0*dz - dz*0, dz*1 - dx*0, dx*0 - dy*1) = (0, dz, -dy)
    const len = Math.sqrt(dz * dz + dy * dy);
    ux = 0; uy = dz / len; uz = -dy / len;
  }
  // v = d × u
  const vx = dy * uz - dz * uy;
  const vy = dz * ux - dx * uz;
  const vz = dx * uy - dy * ux;

  const theta = Math.acos(R_EARTH_KM / (R_EARTH_KM + geo.altKm));
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  const out = new Float32Array(segments * 3);
  for (let i = 0; i < segments; i++) {
    const phi = (i / segments) * 2 * Math.PI;
    const cosP = Math.cos(phi);
    const sinP = Math.sin(phi);

    // Point in ECEF (unit sphere)
    const ex = cosT * dx + sinT * (cosP * ux + sinP * vx);
    const ey = cosT * dy + sinT * (cosP * uy + sinP * vy);
    const ez = cosT * dz + sinT * (cosP * uz + sinP * vz);

    // Convert ECEF → Three.js Y-up
    out[i * 3]     = ex;
    out[i * 3 + 1] = ez;
    out[i * 3 + 2] = -ey;
  }

  return out;
}
```

- [ ] **Step 4: Run tests to confirm they pass**

```bash
cd /Users/bhanu.prakash/Documents/kilo/quarkorbit
npx jest satelliteUtils --no-coverage 2>&1 | tail -20
```

Expected: `PASS` with 6 passing tests.

If Jest is not configured, verify manually by temporarily adding a console.log call in a test page — but configure Jest first if possible.

- [ ] **Step 5: Commit**

```bash
git add quarkorbit/app/tools/satellite-tracker/satelliteUtils.ts \
        quarkorbit/app/tools/satellite-tracker/__tests__/satelliteUtils.test.ts
git commit -m "feat: add computeOrbitPath, computeGroundTrack, computeFootprintRing"
```

---

## Task 2: OrbitOverlay Three.js Component

**Files:**
- Modify: `quarkorbit/app/tools/satellite-tracker/SatelliteGlobe.tsx`

### Context

`SatelliteGlobe.tsx` exports `SatelliteGlobe` (default) which renders a `<Canvas>`. Inside the Canvas, `SatPoints` renders all satellite dots. We add a new `OrbitOverlay` component that also lives inside the Canvas and renders the selected satellite's orbit path, ground track, and coverage ring.

The existing `recordsRef` in `SatelliteGlobe` already holds `SatelliteRecord[]`. On select, we look up the record by NORAD ID and pass it to `OrbitOverlay`.

Testing: visual — load the page in browser, click a satellite, verify three overlays appear.

- [ ] **Step 1: Add `OrbitOverlay` component**

Add this component near the top of `SatelliteGlobe.tsx`, before the `SatelliteGlobe` default export. Import the new utilities:

```typescript
import {
  TLESatellite, CATEGORY_COLORS, SatelliteRecord,
  initSatelliteRecords, satGeodetic,
  computeOrbitPath, computeGroundTrack, computeFootprintRing,
} from './satelliteUtils';
```

Then add the component:

```typescript
// ── OrbitOverlay ──────────────────────────────────────────────────────

interface OrbitOverlayProps {
  selectedRecord: SatelliteRecord | null;
}

function OrbitOverlay({ selectedRecord }: OrbitOverlayProps) {
  const orbitRef  = useRef<THREE.BufferGeometry>(null!);
  const trackRef  = useRef<THREE.BufferGeometry>(null!);
  const footRef   = useRef<THREE.BufferGeometry>(null!);

  const overlays = useMemo(() => {
    if (!selectedRecord) return null;

    const now = new Date();
    const orbitPositions = computeOrbitPath(selectedRecord.satrec, now, 100, 30);
    const trackPositions = computeGroundTrack(selectedRecord.satrec, now, 100, 30);

    const geo = satGeodetic(selectedRecord.satrec, now);
    const footPositions = geo
      ? computeFootprintRing(geo, 64)
      : new Float32Array(0);

    // Fading colors for orbit ribbon: bright → dim
    const n = orbitPositions.length / 3;
    const orbitColors = new Float32Array(n * 3);
    const hex = CATEGORY_COLORS[selectedRecord.category] ?? '#6b7280';
    const c = new THREE.Color(hex);
    for (let i = 0; i < n; i++) {
      const t = 1 - i / Math.max(n - 1, 1); // 1.0 at start, 0 at end
      const fade = 0.2 + t * 0.8;
      orbitColors[i * 3]     = c.r * fade;
      orbitColors[i * 3 + 1] = c.g * fade;
      orbitColors[i * 3 + 2] = c.b * fade;
    }

    // Close the footprint ring by appending first point at end
    let closedFoot = footPositions;
    let fillTriangles = new Float32Array(0);
    if (footPositions.length > 0 && geo) {
      closedFoot = new Float32Array(footPositions.length + 3);
      closedFoot.set(footPositions);
      closedFoot[footPositions.length]     = footPositions[0];
      closedFoot[footPositions.length + 1] = footPositions[1];
      closedFoot[footPositions.length + 2] = footPositions[2];

      // Filled disc: fan triangles from sub-satellite center to each ring segment.
      // Center in Three.js Y-up: convert (lat,lon) on unit sphere.
      const latRad = (geo.lat * Math.PI) / 180;
      const lonRad = (geo.lon * Math.PI) / 180;
      const cx = Math.cos(latRad) * Math.cos(lonRad); // ECEF x → Three.js x
      const cy = Math.sin(latRad);                      // ECEF z → Three.js y
      const cz = -(Math.cos(latRad) * Math.sin(lonRad)); // -ECEF y → Three.js z
      const segments = footPositions.length / 3;
      fillTriangles = new Float32Array(segments * 9);
      for (let i = 0; i < segments; i++) {
        const j = (i + 1) % segments;
        const base = i * 9;
        fillTriangles[base]     = cx; fillTriangles[base + 1] = cy; fillTriangles[base + 2] = cz;
        fillTriangles[base + 3] = footPositions[i * 3];
        fillTriangles[base + 4] = footPositions[i * 3 + 1];
        fillTriangles[base + 5] = footPositions[i * 3 + 2];
        fillTriangles[base + 6] = footPositions[j * 3];
        fillTriangles[base + 7] = footPositions[j * 3 + 1];
        fillTriangles[base + 8] = footPositions[j * 3 + 2];
      }
    }

    return { orbitPositions, orbitColors, trackPositions, closedFoot, fillTriangles, hex };
  }, [selectedRecord]);

  if (!overlays || !selectedRecord) return null;

  const { orbitPositions, orbitColors, trackPositions, closedFoot, fillTriangles, hex } = overlays;

  return (
    <>
      {/* Orbit ribbon at altitude */}
      <line>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[orbitPositions, 3]} />
          <bufferAttribute attach="attributes-color"    args={[orbitColors, 3]} />
        </bufferGeometry>
        <lineBasicMaterial vertexColors linewidth={1} />
      </line>

      {/* Ground track on Earth surface */}
      {trackPositions.length > 0 && (
        <line>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[trackPositions, 3]} />
          </bufferGeometry>
          <lineBasicMaterial color="#ffffff" transparent opacity={0.4} linewidth={1} />
        </line>
      )}

      {/* Coverage footprint ring (outline) */}
      {closedFoot.length > 0 && (
        <line>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[closedFoot, 3]} />
          </bufferGeometry>
          <lineBasicMaterial color={hex} transparent opacity={0.6} linewidth={1} />
        </line>
      )}

      {/* Coverage footprint fill (15% opacity disc) */}
      {fillTriangles.length > 0 && (
        <mesh>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[fillTriangles, 3]} />
          </bufferGeometry>
          <meshBasicMaterial color={hex} transparent opacity={0.15} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
    </>
  );
}
```

- [ ] **Step 2: Update `SatelliteGlobeProps` to accept `selectedRecord`**

Find the existing `SatelliteGlobeProps` interface (around line 207) and add one prop:

```typescript
interface SatelliteGlobeProps {
  tles: TLESatellite[];
  filterCategory: string;
  onSelectSat: (sat: TLESatellite | null, geodetic: ReturnType<typeof satGeodetic>) => void;
  onCountUpdate: (count: number) => void;
  onTickUpdate: (secondsAgo: number) => void;
  selectedRecord: SatelliteRecord | null;  // ← add this
}
```

- [ ] **Step 3: Use `selectedRecord` in `SatelliteGlobe` function**

In the `SatelliteGlobe` function signature, destructure the new prop:

```typescript
export default function SatelliteGlobe({
  tles, filterCategory, onSelectSat, onCountUpdate, onTickUpdate, selectedRecord,
}: SatelliteGlobeProps) {
```

Then add `<OrbitOverlay>` inside the `<Canvas>`, after `<SatPoints>`:

```typescript
  return (
    <Canvas camera={{ position: [0, 0, 3.5], fov: 45 }} style={{ background: '#050510' }}>
      <ambientLight intensity={0.3} />
      <directionalLight position={[5, 3, 5]} intensity={1.2} />
      <Stars radius={100} depth={50} count={2000} factor={4} />
      <OrbitControls enablePan={false} enableZoom={true} enableRotate={true} minDistance={1.2} maxDistance={10} />
      <Earth />
      {tles.length > 0 && (
        <SatPoints
          tles={tles}
          filterCategory={filterCategory}
          onSelectSat={handleSelect}
          onPositionsReady={onCountUpdate}
          onTick={onTickUpdate}
        />
      )}
      <OrbitOverlay selectedRecord={selectedRecord} />
    </Canvas>
  );
```

- [ ] **Step 4: Verify TypeScript compiles**

```bash
cd /Users/bhanu.prakash/Documents/kilo/quarkorbit
npx tsc --noEmit 2>&1 | grep -i error | head -20
```

Expected: no errors (or only pre-existing errors unrelated to our changes).

- [ ] **Step 5: Visual check — start dev server**

```bash
cd /Users/bhanu.prakash/Documents/kilo/quarkorbit
npm run dev
```

Open `http://localhost:3000/tools/satellite-tracker`. Click any dot. Verify:
- A colored line appears above Earth (orbit ribbon)
- A white dashed-looking line on Earth's surface (ground track)
- A colored ring on Earth surface (footprint)

Note: `page.tsx` doesn't yet pass `selectedRecord` to `SatelliteGlobe` — it will pass `null` for now, so overlays won't show yet. That's expected — wired in Task 4.

- [ ] **Step 6: Commit**

```bash
git add quarkorbit/app/tools/satellite-tracker/SatelliteGlobe.tsx
git commit -m "feat: add OrbitOverlay — orbit ribbon, ground track, coverage footprint"
```

---

## Task 3: AI Info API Route

**Files:**
- Create: `quarkorbit/app/api/satellites/ai-info/route.ts`

No SDK needed — uses plain `fetch` to OpenRouter's OpenAI-compatible endpoint.

- [ ] **Step 1: Create the route file**

```typescript
// quarkorbit/app/api/satellites/ai-info/route.ts
import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const { name, noradId } = await req.json() as {
      name: string;
      noradId: number;
    };

    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) return NextResponse.json({ error: true });

    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://quarkorbit.in',
      },
      body: JSON.stringify({
        model: process.env.OPENROUTER_MODEL ?? 'google/gemini-2.5-flash-lite-preview-09-2025',
        messages: [
          {
            role: 'user',
            content: `In 2-3 sentences, describe what the satellite "${name}" (NORAD ID ${noradId}) does, who operates it, and one interesting fact. Be specific and concise. Do not start with "The satellite".`,
          },
        ],
        max_tokens: 150,
        temperature: 0.3,
      }),
    });

    if (!res.ok) return NextResponse.json({ error: true });

    const data = await res.json() as {
      choices?: { message?: { content?: string } }[];
    };
    const description = data.choices?.[0]?.message?.content ?? '';
    return NextResponse.json({ description });
  } catch {
    return NextResponse.json({ error: true });
  }
}
```

- [ ] **Step 2: Add `OPENROUTER_API_KEY` to local `.env.local`**

```bash
# Check if .env.local exists already
ls /Users/bhanu.prakash/Documents/kilo/quarkorbit/.env.local 2>/dev/null || echo "not found"
```

If not found, create it:

```bash
echo "OPENROUTER_API_KEY=your_key_here" >> /Users/bhanu.prakash/Documents/kilo/quarkorbit/.env.local
```

Replace `your_key_here` with the actual OpenRouter API key.

- [ ] **Step 3: Test the route with curl**

Start dev server if not already running, then:

```bash
curl -s -X POST http://localhost:3000/api/satellites/ai-info \
  -H "Content-Type: application/json" \
  -d '{"name":"ISS (ZARYA)","noradId":25544}' | python3 -m json.tool
```

Expected:
```json
{
  "description": "The ISS is a modular space station..."
}
```

If `OPENROUTER_API_KEY` is missing: `{ "error": true }` — that's fine, will be silently hidden in UI.

- [ ] **Step 4: Add `OPENROUTER_API_KEY` to Vercel environment**

```bash
cd /Users/bhanu.prakash/Documents/kilo/quarkorbit
vercel env add OPENROUTER_API_KEY production
```

When prompted, paste the OpenRouter API key.

- [ ] **Step 5: Commit**

```bash
git add quarkorbit/app/api/satellites/ai-info/route.ts
git commit -m "feat: add /api/satellites/ai-info — OpenRouter Claude Haiku description endpoint"
```

---

## Task 4: Interactive Page — Panel, URL State, NL Search

**Files:**
- Modify: `quarkorbit/app/tools/satellite-tracker/page.tsx`

This is the largest change. Read the full current `page.tsx` before editing.

### What changes

1. `parseSearchQuery` function replaces plain name filter logic
2. Slide-in detail panel replaces the current "Selected satellite card" in sidebar
3. URL state: `?norad=ID` on select, auto-select on load
4. Share button in panel
5. `selectedRecord` computed from selection and passed to `SatelliteGlobe`
6. Globe area width transitions when panel opens

- [ ] **Step 1: Add `parseSearchQuery` function**

Add this pure function near the top of `page.tsx`, before the component:

```typescript
// Existing Category type (matches the CATEGORIES const):
// type Category = 'all' | 'stations' | 'starlink' | 'weather' | 'gps-ops' | 'active'

function parseSearchQuery(query: string): { categoryFilter: Category | null; nameFilter: string } {
  const q = query.toLowerCase().trim();
  if (!q) return { categoryFilter: null, nameFilter: '' };

  if (q.includes('weather') || q.includes('noaa') || q.includes('goes')) {
    return { categoryFilter: 'weather', nameFilter: '' };
  }
  if (q.includes('starlink')) {
    return { categoryFilter: 'starlink', nameFilter: '' };
  }
  if (q.includes('station') || q.includes('iss') || q.includes('tiangong')) {
    return { categoryFilter: 'stations', nameFilter: '' };
  }
  if (q.includes('gps') || q.includes('navigation') || q.includes('gnss') ||
      q.includes('glonass') || q.includes('galileo')) {
    return { categoryFilter: 'gps-ops', nameFilter: '' };
  }

  return { categoryFilter: null, nameFilter: query };
}
```

- [ ] **Step 2: Replace the full `page.tsx` with the updated version**

Replace the entire file content with the following. This preserves all existing logic and adds the new features:

```typescript
// app/tools/satellite-tracker/page.tsx
'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { Satellite, Globe, Filter, Share2, X, Sparkles } from 'lucide-react';
import {
  TLESatellite, CATEGORY_COLORS, SatelliteRecord,
  satGeodetic, orbitalPeriodMin, initSatelliteRecords,
} from './satelliteUtils';
import * as satellite from 'satellite.js';

const SatelliteGlobe = dynamic(() => import('./SatelliteGlobe'), { ssr: false });

const CATEGORIES = ['all', 'stations', 'starlink', 'weather', 'gps-ops', 'active'] as const;
type Category = typeof CATEGORIES[number];

// ── NL search parser ──────────────────────────────────────────────────

function parseSearchQuery(query: string): { categoryFilter: Category | null; nameFilter: string } {
  const q = query.toLowerCase().trim();
  if (!q) return { categoryFilter: null, nameFilter: '' };

  if (q.includes('weather') || q.includes('noaa') || q.includes('goes')) {
    return { categoryFilter: 'weather', nameFilter: '' };
  }
  if (q.includes('starlink')) {
    return { categoryFilter: 'starlink', nameFilter: '' };
  }
  if (q.includes('station') || q.includes('iss') || q.includes('tiangong')) {
    return { categoryFilter: 'stations', nameFilter: '' };
  }
  if (q.includes('gps') || q.includes('navigation') || q.includes('gnss') ||
      q.includes('glonass') || q.includes('galileo')) {
    return { categoryFilter: 'gps-ops', nameFilter: '' };
  }

  return { categoryFilter: null, nameFilter: query };
}

// ── Orbital elements parsed from TLE lines ───────────────────────────

function parseTleElements(line1: string, line2: string) {
  try {
    const inclination   = parseFloat(line2.substring(8, 16)).toFixed(2) + '°';
    const eccentricity  = ('0.' + line2.substring(26, 33)).slice(0, 7);
    return { inclination, eccentricity };
  } catch {
    return null;
  }
}

// ── Main page ─────────────────────────────────────────────────────────

interface SelectedSatInfo {
  sat: TLESatellite;
  geo: ReturnType<typeof satGeodetic>;
  record: SatelliteRecord;
}

export default function SatelliteTrackerPage() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [tles, setTles]               = useState<TLESatellite[]>([]);
  const [records, setRecords]         = useState<SatelliteRecord[]>([]);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState<string | null>(null);
  const [filterCategory, setFilterCategory] = useState<Category>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selected, setSelected]       = useState<SelectedSatInfo | null>(null);
  const [secondsAgo, setSecondsAgo]   = useState(0);
  const [aiDesc, setAiDesc]           = useState<string | null>(null);
  const [aiLoading, setAiLoading]     = useState(false);
  const [copied, setCopied]           = useState(false);
  const hasAutoSelected               = useRef(false);

  // Fetch TLEs
  useEffect(() => {
    fetch('/api/satellites')
      .then(r => r.json())
      .then(data => {
        if (data.error) { setError(data.error); return; }
        const sats: TLESatellite[] = data.satellites || [];
        setTles(sats);
        setRecords(initSatelliteRecords(sats));
      })
      .catch(e => setError(String(e)))
      .finally(() => setLoading(false));
  }, []);

  // Auto-select from ?norad= param (runs when tles load)
  useEffect(() => {
    if (tles.length === 0 || hasAutoSelected.current) return;
    const noradParam = searchParams.get('norad');
    if (!noradParam) return;
    hasAutoSelected.current = true;
    const noradId = parseInt(noradParam, 10);
    const sat = tles.find(t => t.id === noradId);
    const record = records.find(r => r.id === noradId);
    if (sat && record) {
      setSelected({ sat, geo: satGeodetic(record.satrec, new Date()), record });
    } else {
      // Satellite not found — clean the URL
      window.history.replaceState(null, '', '/tools/satellite-tracker');
    }
  }, [tles, records, searchParams]);

  // Fetch AI description when selection changes
  useEffect(() => {
    if (!selected) { setAiDesc(null); return; }
    setAiDesc(null);
    setAiLoading(true);
    fetch('/api/satellites/ai-info', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: selected.sat.name, noradId: selected.sat.id }),
    })
      .then(r => r.json())
      .then(d => { if (!d.error) setAiDesc(d.description); })
      .catch(() => {})
      .finally(() => setAiLoading(false));
  }, [selected?.sat.id]);

  // Refresh live stats every 10 seconds when panel is open
  useEffect(() => {
    if (!selected) return;
    const interval = setInterval(() => {
      const freshGeo = satGeodetic(selected.record.satrec, new Date());
      setSelected(prev => prev ? { ...prev, geo: freshGeo } : null);
    }, 10_000);
    return () => clearInterval(interval);
  }, [selected?.sat.id]);

  // ISS special case: exact "iss" query auto-selects ISS (NORAD 25544)
  useEffect(() => {
    if (searchQuery.trim().toLowerCase() !== 'iss') return;
    if (tles.length === 0) return;
    const sat = tles.find(t => t.id === 25544);
    const record = records.find(r => r.id === 25544);
    if (sat && record) {
      handleSelectSat(sat, satGeodetic(record.satrec, new Date()));
      setSearchQuery('');
    }
  }, [searchQuery, tles, records, handleSelectSat]);

  // NL search parsing
  const { categoryFilter: nlCategory, nameFilter } = useMemo(
    () => parseSearchQuery(searchQuery),
    [searchQuery],
  );

  const activeCategoryFilter = nlCategory ?? filterCategory;

  const filteredTles = useMemo(() => {
    let result = tles;
    if (activeCategoryFilter !== 'all') {
      result = result.filter(t => t.category === activeCategoryFilter);
    }
    if (nameFilter.trim()) {
      const q = nameFilter.toLowerCase();
      result = result.filter(t => t.name.toLowerCase().includes(q));
    }
    return result;
  }, [tles, activeCategoryFilter, nameFilter]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const t of tles) counts[t.category] = (counts[t.category] ?? 0) + 1;
    return counts;
  }, [tles]);

  const selectedPeriod = useMemo(() => {
    if (!selected) return null;
    try { return Math.round(orbitalPeriodMin(selected.record.satrec)); } catch { return null; }
  }, [selected]);

  const tleElements = useMemo(() => {
    if (!selected) return null;
    return parseTleElements(selected.sat.line1, selected.sat.line2);
  }, [selected]);

  const handleSelectSat = useCallback((sat: TLESatellite | null, geo: ReturnType<typeof satGeodetic>) => {
    if (!sat) {
      setSelected(null);
      window.history.replaceState(null, '', '/tools/satellite-tracker');
      return;
    }
    const record = records.find(r => r.id === sat.id);
    if (!record) return;
    setSelected({ sat, geo, record });
    window.history.replaceState(null, '', `/tools/satellite-tracker?norad=${sat.id}`);
  }, [records]);

  const handleShare = useCallback(() => {
    if (!selected) return;
    const url = `https://quarkorbit.in/tools/satellite-tracker?norad=${selected.sat.id}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, [selected]);

  const panelOpen = !!selected;
  const catColor = selected ? (CATEGORY_COLORS[selected.sat.category] ?? '#6b7280') : '#6b7280';

  return (
    <div style={{ paddingTop: '72px', height: '100vh', display: 'flex', background: 'var(--bg-primary)' }}>

      {/* ── Sidebar (300px) ── */}
      <div style={{
        width: '300px', minWidth: '300px', display: 'flex', flexDirection: 'column',
        borderRight: '1px solid var(--border-color)', background: 'var(--bg-secondary)',
        overflowY: 'auto',
      }}>
        {/* Header */}
        <div style={{ padding: '16px', borderBottom: '1px solid var(--border-color)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
            <Satellite size={18} color="#f97316" />
            <h1 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>Satellite Tracker</h1>
          </div>
          <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: 0 }}>
            {loading ? 'Loading TLE data...' : error ? 'Error loading data' :
              `${tles.length.toLocaleString()} satellites · updated ${secondsAgo}s ago`}
          </p>
        </div>

        {/* NL Search */}
        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-color)' }}>
          <div style={{ position: 'relative' }}>
            <span style={{
              position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)',
              fontSize: '12px', color: 'var(--text-muted)', pointerEvents: 'none',
            }}>✦</span>
            <input
              placeholder="Search satellites or ask... e.g. 'weather satellites'"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              style={{
                width: '100%', padding: '8px 12px 8px 26px', borderRadius: '8px',
                border: '1px solid var(--border-color)', background: 'var(--bg-card)',
                color: 'var(--text-primary)', fontSize: '13px', outline: 'none', boxSizing: 'border-box',
              }}
            />
          </div>
          {nlCategory && (
            <div style={{ fontSize: '11px', color: CATEGORY_COLORS[nlCategory] ?? '#888', marginTop: '6px' }}>
              {nlCategory} · {filteredTles.length.toLocaleString()} satellites
            </div>
          )}
        </div>

        {/* Category filters */}
        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-color)' }}>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Filter size={11} /> Categories
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {CATEGORIES.map(cat => {
              const active = filterCategory === cat && !nlCategory;
              const color = cat === 'all' ? '#888' : (CATEGORY_COLORS[cat] ?? '#888');
              const count = cat === 'all' ? tles.length : (categoryCounts[cat] ?? 0);
              return (
                <button
                  key={cat}
                  onClick={() => { setFilterCategory(cat); setSearchQuery(''); }}
                  style={{
                    padding: '4px 10px', borderRadius: '20px', fontSize: '11px',
                    border: `1px solid ${active ? color : 'var(--border-color)'}`,
                    background: active ? `${color}22` : 'transparent',
                    color: active ? color : 'var(--text-secondary)',
                    cursor: 'pointer',
                  }}
                >
                  {cat === 'all' ? 'All' : cat} {count > 0 ? `(${count.toLocaleString()})` : ''}
                </button>
              );
            })}
          </div>
        </div>

        {/* Search results list */}
        {searchQuery && (
          <div style={{ flex: 1, overflowY: 'auto', padding: '8px 0' }}>
            {filteredTles.slice(0, 50).map(t => (
              <div key={t.id} style={{
                padding: '8px 16px', fontSize: '12px',
                borderBottom: '1px solid var(--border-color)', cursor: 'pointer',
              }}
                onClick={() => {
                  const rec = records.find(r => r.id === t.id);
                  if (rec) handleSelectSat(t, satGeodetic(rec.satrec, new Date()));
                }}
              >
                <div style={{ fontWeight: 600 }}>{t.name}</div>
                <div style={{ color: 'var(--text-muted)', fontSize: '10px' }}>{t.category} · NORAD {t.id}</div>
              </div>
            ))}
            {filteredTles.length > 50 && (
              <div style={{ padding: '8px 16px', fontSize: '11px', color: 'var(--text-muted)' }}>
                +{filteredTles.length - 50} more
              </div>
            )}
          </div>
        )}

        {error && (
          <div style={{ padding: '16px', color: '#ef4444', fontSize: '13px' }}>{error}</div>
        )}
      </div>

      {/* ── Globe + Detail Panel ── */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden', position: 'relative' }}>

        {/* Globe */}
        <div style={{
          flex: 1,
          transition: 'width 250ms ease',
          position: 'relative',
          minWidth: 0,
        }}>
          {loading ? (
            <div style={{
              height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'var(--text-muted)', flexDirection: 'column', gap: '12px',
            }}>
              <Globe size={40} color="#f97316" style={{ opacity: 0.6 }} />
              <span>Loading satellite data...</span>
            </div>
          ) : error ? (
            <div style={{
              height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: '#ef4444', fontSize: '14px',
            }}>
              Failed to load satellite data. Check backend connection.
            </div>
          ) : (
            <SatelliteGlobe
              tles={tles}
              filterCategory={activeCategoryFilter}
              onSelectSat={handleSelectSat}
              onCountUpdate={() => {}}
              onTickUpdate={setSecondsAgo}
              selectedRecord={selected?.record ?? null}
            />
          )}
        </div>

        {/* Slide-in Detail Panel */}
        <div style={{
          width: panelOpen ? '380px' : '0',
          minWidth: panelOpen ? '380px' : '0',
          overflow: 'hidden',
          transition: 'min-width 250ms ease, width 250ms ease',
          borderLeft: panelOpen ? '1px solid var(--border-color)' : 'none',
          background: 'var(--bg-secondary)',
          display: 'flex',
          flexDirection: 'column',
        }}>
          {selected && (
            <div style={{ width: '380px', overflowY: 'auto', height: '100%' }}>
              {/* Panel header */}
              <div style={{
                padding: '16px', borderBottom: '1px solid var(--border-color)',
                display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
              }}>
                <div>
                  <div style={{ fontSize: '15px', fontWeight: 700, marginBottom: '4px' }}>
                    {selected.sat.name}
                  </div>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>NORAD {selected.sat.id}</span>
                    <span style={{
                      fontSize: '10px', padding: '2px 8px', borderRadius: '10px',
                      background: `${catColor}22`, color: catColor, border: `1px solid ${catColor}44`,
                    }}>
                      {selected.sat.category}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => handleSelectSat(null, null)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: '4px' }}
                >
                  <X size={16} />
                </button>
              </div>

              {/* AI description */}
              <div style={{ padding: '16px', borderBottom: '1px solid var(--border-color)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '10px', fontSize: '11px', color: 'var(--text-muted)' }}>
                  <Sparkles size={11} /> AI Summary
                </div>
                {aiLoading ? (
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Generating description...</div>
                ) : aiDesc ? (
                  <div style={{ fontSize: '13px', lineHeight: 1.6, color: 'var(--text-secondary)' }}>{aiDesc}</div>
                ) : null}
              </div>

              {/* Live stats */}
              {selected.geo && (
                <div style={{ padding: '16px', borderBottom: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '10px' }}>Live Position</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '12px' }}>
                    {[
                      { label: 'Altitude',  value: `${Math.round(selected.geo.altKm)} km` },
                      { label: 'Speed',     value: `${selected.geo.speedKmS.toFixed(1)} km/s` },
                      { label: 'Latitude',  value: `${selected.geo.lat.toFixed(2)}°` },
                      { label: 'Longitude', value: `${selected.geo.lon.toFixed(2)}°` },
                      ...(selectedPeriod ? [{ label: 'Period', value: `${selectedPeriod} min` }] : []),
                    ].map(({ label, value }) => (
                      <div key={label} style={{
                        padding: '8px', borderRadius: '8px',
                        background: 'var(--bg-card)', border: '1px solid var(--border-color)',
                      }}>
                        <div style={{ color: 'var(--text-muted)', fontSize: '10px' }}>{label}</div>
                        <div style={{ fontWeight: 600 }}>{value}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Orbital elements */}
              {tleElements && (
                <div style={{ padding: '16px', borderBottom: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '10px' }}>Orbital Elements</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '12px' }}>
                    {[
                      { label: 'Inclination',  value: tleElements.inclination },
                      { label: 'Eccentricity', value: tleElements.eccentricity },
                    ].map(({ label, value }) => (
                      <div key={label} style={{
                        padding: '8px', borderRadius: '8px',
                        background: 'var(--bg-card)', border: '1px solid var(--border-color)',
                      }}>
                        <div style={{ color: 'var(--text-muted)', fontSize: '10px' }}>{label}</div>
                        <div style={{ fontWeight: 600 }}>{value}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Share button */}
              <div style={{ padding: '16px' }}>
                <button
                  onClick={handleShare}
                  style={{
                    width: '100%', padding: '10px', borderRadius: '8px',
                    border: `1px solid ${catColor}44`, background: `${catColor}11`,
                    color: catColor, fontSize: '13px', fontWeight: 500,
                    cursor: 'pointer', display: 'flex', alignItems: 'center',
                    justifyContent: 'center', gap: '8px',
                  }}
                >
                  <Share2 size={14} />
                  {copied ? 'Copied!' : 'Share this satellite'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Verify TypeScript compiles**

```bash
cd /Users/bhanu.prakash/Documents/kilo/quarkorbit
npx tsc --noEmit 2>&1 | grep -i error | head -20
```

Expected: no new errors.

- [ ] **Step 4: Visual verification checklist**

Start dev server (`npm run dev`) and test:

1. Load `http://localhost:3000/tools/satellite-tracker` — globe loads with colored dots
2. Type "starlink" in search — orange tag appears, shows only Starlink satellites
3. Type "weather" — shows weather satellite count
4. Click a dot on the globe:
   - URL updates to `?norad=XXXXX`
   - Right panel slides in
   - AI description loads (if `OPENROUTER_API_KEY` set) or silently absent
   - Orbit ribbon visible above Earth
   - White ground track on Earth surface
   - Colored footprint ring on Earth surface
5. Click Share button — "Copied!" confirmation
6. Open `http://localhost:3000/tools/satellite-tracker?norad=25544` directly — ISS auto-selected, panel opens
7. Click × — panel closes, URL reverts

- [ ] **Step 5: Commit**

```bash
git add quarkorbit/app/tools/satellite-tracker/page.tsx
git commit -m "feat: slide-in detail panel, URL state, NL search, AI description, share button"
```

---

## Task 5: Deploy

- [ ] **Step 1: Deploy to Vercel**

```bash
cd /Users/bhanu.prakash/Documents/kilo/quarkorbit
vercel --prod
```

- [ ] **Step 2: Verify on production**

Open `https://quarkorbit.in/tools/satellite-tracker`. Click a satellite — verify panel slides in with AI description. Test the share URL in a new incognito tab.

- [ ] **Step 3: Final commit for submodule if needed**

```bash
cd /Users/bhanu.prakash/Documents/kilo
git add quarkorbit
git commit -m "feat: satellite tracker interactive — orbit path, AI panel, NL search, shareable URLs"
git push origin master
```
