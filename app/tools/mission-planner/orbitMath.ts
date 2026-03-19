import * as THREE from 'three';

// ── Types ────────────────────────────────────────────────────────────

export type SceneData =
  | { mode: 'idle' }
  | { mode: 'earth'; r1_km: number; r2_km: number }
  | { mode: 'solar';
      r1_au: [number, number, number];
      r2_au: [number, number, number];
      tof_days: number;
      departure_body: string;
      arrival_body: string;
      windows?: { r1_au: [number, number, number]; r2_au: [number, number, number]; tof_days: number; total_dv_km_s: number }[] }
  | { mode: 'solar-positions';
      planets: { name: string; x_au: number; y_au: number; z_au: number }[] };

// ── Planet orbit elements (J2000, ecliptic frame) ────────────────────
// Source: JPL "Approximate Positions of the Planets", Table 1
// [a(AU), e, i(°), Ω(°), ω(°)]  — ω = ω̄ - Ω (argument of periapsis)

interface OrbElems { a: number; e: number; i: number; O: number; w: number }

export const PLANET_ELEMS: Record<string, OrbElems> = {
  mercury: { a: 0.38709927, e: 0.20563593, i:  7.00497902, O:  48.33076593, w:  29.12703 },
  venus:   { a: 0.72333566, e: 0.00677672, i:  3.39467605, O:  76.67984255, w:  54.92263 },
  earth:   { a: 1.00000261, e: 0.01671123, i: -0.00001531, O:   0.00000000, w: 102.93768 },
  mars:    { a: 1.52371034, e: 0.09339410, i:  1.84969142, O:  49.55953891, w: -73.50317 },
  jupiter: { a: 5.20288700, e: 0.04838624, i:  1.30439695, O: 100.47390909, w: -85.74543 },
  saturn:  { a: 9.53667594, e: 0.05386179, i:  2.48599187, O: 113.66242448, w: -21.06355 },
  uranus:  { a: 19.18916464,e: 0.04725744, i:  0.77263783, O:  74.01692503, w:  96.93735 },
  neptune: { a: 30.06992276,e: 0.00859048, i:  1.77004347, O: 131.78422574, w: -86.81946 },
};

// Backward-compat SMA map for highlight logic
export const PLANET_SMA_AU: Record<string, number> = Object.fromEntries(
  Object.entries(PLANET_ELEMS).map(([k, v]) => [k, v.a])
);

export const PLANET_COLORS: Record<string, string> = {
  mercury: '#b5b5b5', venus: '#e8cda0', earth: '#4b9cd3',
  mars: '#c1440e', jupiter: '#c88b3a', saturn: '#e8d5a3',
  uranus: '#7de8e8', neptune: '#4b70dd',
};

// ── Earth orbit geometry ─────────────────────────────────────────────
// Scale: 1 unit = Earth radius (6371 km). All rings in the equatorial XZ plane.

export function circularOrbitRing(radius_km: number, nPoints = 128): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= nPoints; i++) {
    const a = (i / nPoints) * Math.PI * 2;
    const s = radius_km / 6371;
    pts.push(new THREE.Vector3(s * Math.cos(a), 0, s * Math.sin(a)));
  }
  return pts;
}

export function hohmannArc(r1_km: number, r2_km: number, nPoints = 100): THREE.Vector3[] {
  const a = (r1_km + r2_km) / 2;
  const e = (r2_km - r1_km) / (r2_km + r1_km);
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= nPoints; i++) {
    const nu = (i / nPoints) * Math.PI;
    const r = (a * (1 - e * e)) / (1 + e * Math.cos(nu));
    const s = 1 / 6371;
    pts.push(new THREE.Vector3(r * s * Math.cos(nu), 0, r * s * Math.sin(nu)));
  }
  return pts;
}

// ── Solar system orbit ring (Keplerian, ecliptic → Three.js) ─────────
// Ecliptic frame: X=vernal equinox, Y=in ecliptic, Z=ecliptic north
// Three.js mapping: [x_ecl, z_ecl, y_ecl]  (ecliptic plane → XZ horizontal)

export function planetOrbitRing(planetName: string, nPoints = 256): THREE.Vector3[] {
  const el = PLANET_ELEMS[planetName];
  if (!el) return [];

  const { a, e, i, O, w } = el;
  const iR = i * Math.PI / 180;
  const OR = O * Math.PI / 180;
  const wR = w * Math.PI / 180;
  const p = a * (1 - e * e);

  // Rotation matrix: perifocal → ecliptic  (R_z(-Ω) · R_x(-i) · R_z(-ω))
  const cO = Math.cos(OR), sO = Math.sin(OR);
  const ci = Math.cos(iR), si = Math.sin(iR);
  const cw = Math.cos(wR), sw = Math.sin(wR);

  const Q11 =  cO * cw - sO * sw * ci;
  const Q12 = -cO * sw - sO * cw * ci;
  const Q21 =  sO * cw + cO * sw * ci;
  const Q22 = -sO * sw + cO * cw * ci;
  const Q31 =  si * sw;
  const Q32 =  si * cw;

  const pts: THREE.Vector3[] = [];
  for (let j = 0; j <= nPoints; j++) {
    const nu = (j / nPoints) * 2 * Math.PI;
    const r  = p / (1 + e * Math.cos(nu));
    const xp = r * Math.cos(nu);
    const yp = r * Math.sin(nu);
    const xe = Q11 * xp + Q12 * yp;
    const ye = Q21 * xp + Q22 * yp;
    const ze = Q31 * xp + Q32 * yp;
    // Ecliptic → Three.js: [x_ecl, z_ecl, y_ecl]
    pts.push(new THREE.Vector3(xe, ze, ye));
  }
  return pts;
}

// ── Solar transfer arc (Keplerian ellipse, input in Three.js coords) ─
// Inputs are already in Three.js space (ecliptic remapped: [x_ecl, z_ecl, y_ecl]).
// The arc passes EXACTLY through r1 and r2 with Sun at origin.

export function solarArc(
  r1_au: [number, number, number],
  r2_au: [number, number, number],
  nPoints = 120,
): THREE.Vector3[] {
  const r1 = new THREE.Vector3(...r1_au);
  const r2 = new THREE.Vector3(...r2_au);
  const r1m = r1.length();
  const r2m = r2.length();

  if (r1m < 1e-6 || r2m < 1e-6) return [r1, r2];

  // Orbital plane normal h = r1 × r2
  const h = new THREE.Vector3().crossVectors(r1, r2);
  if (h.length() < 1e-10) {
    // Collinear — straight-line fallback
    return Array.from({ length: nPoints + 1 }, (_, idx) =>
      r1.clone().lerp(r2, idx / nPoints));
  }
  h.normalize();

  // Place r1 at ν = 0 (periapsis direction)
  const periDir = r1.clone().normalize();
  // tangDir is perpendicular to periDir in the orbital plane (completes right-hand frame)
  const tangDir = new THREE.Vector3().crossVectors(h, periDir).normalize();

  // True anomaly of r2: ν₂ = atan2(r2·tangDir, r2·periDir)
  // atan2 result ∈ (−π, π] — gives the shorter arc automatically
  const nu2 = Math.atan2(r2.dot(tangDir), r2.dot(periDir));

  // Solve for orbit that passes exactly through r1 (ν=0) and r2 (ν=nu2):
  //   r1m = p/(1+e)          →  p = r1m*(1+e)
  //   r2m = p/(1+e*cos(nu2)) →  r1m*(1+e) = r2m*(1+e*cos(nu2))
  //   e = (r2m − r1m) / (r1m − r2m*cos(nu2))
  const denom = r1m - r2m * Math.cos(nu2);
  let e = Math.abs(denom) > 1e-9 ? (r2m - r1m) / denom : 0;
  let p: number;

  if (e < 0 || e >= 1) {
    // Outside elliptic range — fall back to Hohmann approximation
    const rp = Math.min(r1m, r2m);
    const ra = Math.max(r1m, r2m);
    e = (ra - rp) / (ra + rp);
    p = (rp + ra) / 2 * (1 - e * e);
  } else {
    p = r1m * (1 + e);
  }

  const pts: THREE.Vector3[] = [];
  for (let idx = 0; idx <= nPoints; idx++) {
    const nu = (nu2 * idx) / nPoints;
    const r  = p / (1 + e * Math.cos(nu));
    pts.push(
      periDir.clone()
        .multiplyScalar(r * Math.cos(nu))
        .addScaledVector(tangDir, r * Math.sin(nu))
    );
  }
  return pts;
}

// ── SceneData derivation ─────────────────────────────────────────────

export type ToolCall = {
  tool: string;
  input: Record<string, unknown>;
  result: Record<string, unknown>;
};

const TOOL_PRIORITY = [
  'lambert_trajectory', 'launch_windows',
  'hohmann_transfer', 'planetary_positions', 'delta_v_budget',
];

export function deriveSceneData(toolCalls: ToolCall[]): SceneData {
  if (!toolCalls || toolCalls.length === 0) return { mode: 'idle' };

  let chosen: ToolCall | null = null;
  for (const name of TOOL_PRIORITY) {
    const found = [...toolCalls].reverse().find(tc => tc.tool === name);
    if (found) { chosen = found; break; }
  }
  if (!chosen) return { mode: 'idle' };

  const r = chosen.result;

  switch (chosen.tool) {
    case 'hohmann_transfer': {
      if ('error' in r) return { mode: 'idle' };
      return { mode: 'earth', r1_km: Number(r.r1_km), r2_km: Number(r.r2_km) };
    }
    case 'lambert_trajectory': {
      if ('error' in r || !r.r1_au || !r.r2_au) return { mode: 'idle' };
      return {
        mode: 'solar',
        r1_au: r.r1_au as [number, number, number],
        r2_au: r.r2_au as [number, number, number],
        tof_days: Number(r.tof_days),
        departure_body: String(r.departure_body),
        arrival_body: String(r.arrival_body),
      };
    }
    case 'launch_windows': {
      if ('error' in r) return { mode: 'idle' };
      const bw = r.best_window as Record<string, unknown>;
      const windows = r.windows as Array<Record<string, unknown>> | undefined;
      if (!bw?.r1_au || !bw?.r2_au) return { mode: 'idle' };
      return {
        mode: 'solar',
        r1_au: bw.r1_au as [number, number, number],
        r2_au: bw.r2_au as [number, number, number],
        tof_days: Number(bw.tof_days),
        departure_body: String(r.departure_body),
        arrival_body: String(r.arrival_body),
        windows: windows?.map(w => ({
          r1_au: (w.r1_au || bw.r1_au) as [number, number, number],
          r2_au: (w.r2_au || bw.r2_au) as [number, number, number],
          tof_days: Number(w.tof_days || 0),
          total_dv_km_s: Number(w.total_dv_km_s || 0),
        })),
      };
    }
    case 'planetary_positions': {
      if ('error' in r) return { mode: 'idle' };
      const positions = r.positions as Array<Record<string, unknown>>;
      const planets = positions
        .filter(p => !('error' in p) && 'x_au' in p)
        .map(p => ({
          name: String(p.body),
          x_au: Number(p.x_au),
          y_au: Number(p.y_au),
          z_au: Number(p.z_au),
        }));
      return { mode: 'solar-positions', planets };
    }
    case 'delta_v_budget': {
      if ('error' in r) return { mode: 'idle' };
      const mt = String(r.mission_type);
      const dest = String(r.destination).toLowerCase();
      if (mt === 'earth_orbit') return { mode: 'earth', r1_km: 6771, r2_km: 6771 + 400 };
      if (mt === 'lunar')       return { mode: 'earth', r1_km: 6771, r2_km: 384400 };
      if (mt === 'gto_to_geo')  return { mode: 'earth', r1_km: 6771, r2_km: 42164 };
      const destPlanet = Object.keys(PLANET_SMA_AU).find(p => dest.includes(p));
      if (destPlanet) {
        const sma = PLANET_SMA_AU[destPlanet];
        return {
          mode: 'solar',
          r1_au: [1, 0, 0],
          r2_au: [sma, 0, 0],
          tof_days: 200,
          departure_body: 'earth',
          arrival_body: destPlanet,
        };
      }
      return { mode: 'idle' };
    }
    default:
      return { mode: 'idle' };
  }
}
