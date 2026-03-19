# Universe Multi-Scale Visualization — Design Spec

**Date:** 2026-03-19
**Status:** Ready for implementation
**Context:** Enhancement to AI Space Navigator (`/tools/space-navigator`)

## Overview

Rewrite the Three.js 3D scene to support seamless zoom from planet surface to Milky Way galaxy — a "Powers of Ten" experience. Camera distance controls which scale layer is visible, with smooth transitions between layers.

## Scale Layers

| Layer | Camera Distance | What's Visible | Technique |
|---|---|---|---|
| **Launch** | < 0.001 AU | Planet surface, launch pad, rocket with thruster flames, ascent | Textured sphere close-up, particle exhaust |
| **Orbital** | 0.001–0.1 AU | Planet + nearby moons, rocket in orbit | Planet fills view, orbit path visible |
| **Inner Solar** | 0.1–5 AU | Sun, Mercury→Mars, asteroid belt | Planets with orbit rings, asteroid particle cloud |
| **Outer Solar** | 5–50 AU | Full solar system, Jupiter→Neptune, Kuiper belt | All orbits visible, Kuiper belt particle ring |
| **Interstellar** | 50–500 AU | Solar system shrinks to dot, nearby stars appear | Point sprites from HYG catalog, star labels |
| **Galactic** | > 500 AU | Milky Way disc with spiral arms, Sun's position | Shader-based galaxy disc, Local Group |

## Layer Details

### 1. Launch Layer (< 0.001 AU)

- Source planet rendered as large textured sphere (NASA Blue Marble for Earth)
- Flat launch pad on surface (simple geometry)
- Rocket model (existing: nosecone, body, fins, engine)
- **Thruster animation:** particle system for exhaust — orange/yellow cone of particles that expand and fade
- Rocket lifts off vertically, tilts into gravity turn
- Transition: as rocket accelerates, camera pulls back into Orbital layer

### 2. Orbital Layer (0.001–0.1 AU)

- Source planet visible as sphere with atmosphere glow
- Rocket visible in orbit, then performing departure burn
- Destination planet visible as distant dot
- Smooth transition into Inner Solar as camera pulls back

### 3. Inner Solar System (0.1–5 AU)

- **Sun:** multi-layer glow (existing, enhanced with corona shader)
- **Planets:** Mercury, Venus, Earth, Mars with orbit rings (existing)
- **Asteroid belt:** 2,000-5,000 point sprites scattered between 2.2–3.2 AU, slight vertical spread (±0.2 AU), brownish color
- Planet sizes exaggerated for visibility (existing)
- Orbit rings as thin circles (existing)

### 4. Outer Solar System (5–50 AU)

- Jupiter, Saturn (with rings), Uranus, Neptune
- **Saturn's rings:** flat disc geometry with ring texture or procedural bands
- **Kuiper belt:** 3,000-5,000 point sprites scattered between 30–50 AU, blue-grey tint
- Pluto marked as small dot at ~39 AU
- Inner planets collapse to dots near Sun

### 5. Interstellar Space (50–500 AU)

- Solar system becomes a single bright point
- **Nearby stars:** ~50 from HYG catalog rendered as point sprites with spectral colors
- Star labels appear on hover/proximity
- Oort Cloud hinted as faint spherical shell at ~1000 AU (subtle particle fog)

### 6. Galactic Scale (> 500 AU)

- **Milky Way disc:** procedural shader — spiral arm pattern, soft glow
- Rendered as a flat disc with transparency, viewed at angle
- Sun's position marked with a pulsing dot
- Andromeda visible as distant smudge
- Background: deep field stars as tiny points

## Scale Transition System

```typescript
// Camera distance determines active layers and object scales
function getScaleConfig(cameraDistance: number) {
  if (cameraDistance < 0.001) return { layer: 'launch', planetScale: 1000, showAsteroids: false };
  if (cameraDistance < 0.1)   return { layer: 'orbital', planetScale: 100, showAsteroids: false };
  if (cameraDistance < 5)     return { layer: 'inner', planetScale: 1, showAsteroids: true };
  if (cameraDistance < 50)    return { layer: 'outer', planetScale: 1, showAsteroids: true };
  if (cameraDistance < 500)   return { layer: 'interstellar', planetScale: 0.1, showAsteroids: false };
  return { layer: 'galactic', planetScale: 0, showAsteroids: false };
}
```

Objects fade in/out as layers transition. No hard cuts.

## Asteroid Belt Implementation

```typescript
// Generate random positions in a torus between 2.2-3.2 AU
function generateAsteroidBelt(count: number): Float32Array {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = 2.2 + Math.random() * 1.0; // 2.2-3.2 AU
    const theta = Math.random() * Math.PI * 2;
    const y = (Math.random() - 0.5) * 0.4; // vertical spread
    positions[i * 3] = Math.cos(theta) * r;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = Math.sin(theta) * r;
  }
  return positions;
}
```

## Kuiper Belt Implementation

Same as asteroid belt but at 30-50 AU with more vertical spread (±1 AU).

## Milky Way Implementation

- Flat circular disc mesh at galactic scale
- Procedural texture or pre-baked image of spiral arms
- NASA/ESA Milky Way artist impression as texture (public domain)
- Viewed at ~60° angle (we're inside the disc)
- Alpha falls off at edges

## Rocket Launch Sequence

When animation starts (t=0 to t=0.02):
1. Camera positioned near planet surface looking at rocket
2. Thruster particles ignite (orange particle system)
3. Rocket rises vertically, tilts 45°
4. Camera smoothly pulls back as rocket accelerates
5. By t=0.05, camera is at Orbital layer, planet visible below
6. By t=0.1, camera is at Inner Solar layer, showing the transfer arc

## Flight Animation Enhanced

- t=0.00-0.02: Launch from source planet surface
- t=0.02-0.05: Orbital ascent, departure burn visible
- t=0.05-0.90: Cruise along Lambert trajectory (existing)
- t=0.90-0.95: Approach destination, deceleration burn
- t=0.95-1.00: Orbital insertion, descent toward surface

## Performance Budget

- Asteroid belt: 3,000 points (BufferGeometry, single draw call)
- Kuiper belt: 3,000 points (BufferGeometry, single draw call)
- Background stars: 50,000 (existing drei Stars component)
- HYG nearby stars: 50 point sprites
- Milky Way: single textured plane
- Total draw calls: ~20-30 (well within budget)

## Assets Needed

- Earth Blue Marble texture (already using via three-globe)
- Mars texture (already using via three-globe)
- Saturn ring texture (procedural or NASA PDS)
- Milky Way top-down image (NASA/ESA artist impression, public domain)
- No new npm dependencies needed

## Files to Modify

| File | Changes |
|---|---|
| `components/UniverseScene.tsx` | Complete rewrite — add scale layers, asteroid/Kuiper belts, Milky Way, launch sequence |
| `bodies.ts` | Add Saturn ring data, asteroid belt params, Kuiper belt params |
| `types.ts` | Add ScaleLayer type |

## Testing

- Visual: verify each zoom level shows correct layer
- Performance: maintain 60fps with all particle systems
- Animation: verify rocket launch → cruise → arrival sequence is smooth
- Scale: verify no Z-fighting at any zoom level (logarithmic depth buffer)
