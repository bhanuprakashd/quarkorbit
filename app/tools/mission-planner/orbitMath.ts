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
      departure_date?: string;
      arrival_date?: string;
      windows?: { r1_au: [number, number, number]; r2_au: [number, number, number]; tof_days: number; total_dv_km_s: number }[] }
  | { mode: 'solar-positions';
      planets: { name: string; x_au: number; y_au: number; z_au: number }[] };

// ── Planet orbit elements (J2000, ecliptic frame) ────────────────────
// Source: JPL "Approximate Positions of the Planets", Table 1
// [a(AU), e, i(°), Ω(°), ω(°)]  — ω = ω̄ - Ω (argument of periapsis)

interface OrbElems { a: number; e: number; i: number; O: number; w: number; period: number }

export const PLANET_ELEMS: Record<string, OrbElems> = {
  mercury: { a: 0.38709927, e: 0.20563593, i:  7.00497902, O:  48.33076593, w:  29.12703, period: 87.969 },
  venus:   { a: 0.72333566, e: 0.00677672, i:  3.39467605, O:  76.67984255, w:  54.92263, period: 224.701 },
  earth:   { a: 1.00000261, e: 0.01671123, i: -0.00001531, O:   0.00000000, w: 102.93768, period: 365.256 },
  mars:    { a: 1.52371034, e: 0.09339410, i:  1.84969142, O:  49.55953891, w: -73.50317, period: 686.980 },
  jupiter: { a: 5.20288700, e: 0.04838624, i:  1.30439695, O: 100.47390909, w: -85.74543, period: 4332.589 },
  saturn:  { a: 9.53667594, e: 0.05386179, i:  2.48599187, O: 113.66242448, w: -21.06355, period: 10759.22 },
  uranus:  { a: 19.18916464,e: 0.04725744, i:  0.77263783, O:  74.01692503, w:  96.93735, period: 30685.4 },
  neptune: { a: 30.06992276,e: 0.00859048, i:  1.77004347, O: 131.78422574, w: -86.81946, period: 60189 },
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

export interface MoonEntry {
  name: string;
  parent: string;        // matches PLANET_ELEMS key
  periodDays: number;    // real orbital period; negative = retrograde
  displayRadius: number; // scaled orbit radius in scene AU units (artificially scaled for visibility)
  color: string;
}

export const MOON_DATA: MoonEntry[] = [
  // Earth
  { name: 'Moon',      parent: 'earth',   periodDays:  27.320, displayRadius: 0.25, color: '#aaaaaa' },
  // Mars
  { name: 'Phobos',    parent: 'mars',    periodDays:   0.319, displayRadius: 0.10, color: '#a09080' },
  { name: 'Deimos',    parent: 'mars',    periodDays:   1.263, displayRadius: 0.16, color: '#908070' },
  // Jupiter — Galilean moons
  { name: 'Io',        parent: 'jupiter', periodDays:   1.769, displayRadius: 0.55, color: '#e8c870' },
  { name: 'Europa',    parent: 'jupiter', periodDays:   3.551, displayRadius: 0.68, color: '#c8b8a0' },
  { name: 'Ganymede',  parent: 'jupiter', periodDays:   7.155, displayRadius: 0.84, color: '#a09888' },
  { name: 'Callisto',  parent: 'jupiter', periodDays:  16.690, displayRadius: 1.02, color: '#887868' },
  // Saturn
  { name: 'Enceladus', parent: 'saturn',  periodDays:   1.370, displayRadius: 0.55, color: '#e8e8e8' },
  { name: 'Titan',     parent: 'saturn',  periodDays:  15.945, displayRadius: 0.85, color: '#d4a860' },
  // Uranus
  { name: 'Titania',   parent: 'uranus',  periodDays:   8.706, displayRadius: 0.45, color: '#90c8c8' },
  { name: 'Oberon',    parent: 'uranus',  periodDays:  13.463, displayRadius: 0.55, color: '#7ab0b0' },
  // Neptune
  { name: 'Triton',    parent: 'neptune', periodDays:  -5.877, displayRadius: 0.35, color: '#a0b8d0' },
];

export function moonOrbitRing(center: THREE.Vector3, radius: number, nPoints = 64): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= nPoints; i++) {
    const a = (i / nPoints) * Math.PI * 2;
    pts.push(new THREE.Vector3(center.x + radius * Math.cos(a), center.y, center.z + radius * Math.sin(a)));
  }
  return pts;
}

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

// ── Calculate planet position at a specific date ───────────────────────
// Uses Kepler's equation: M = E - e*sin(E)
// J2000 epoch: January 1, 2000, 12:00 TT

const J2000_JD = 2451545.0;

function dateToJD(dateStr: string): number {
  const d = new Date(dateStr);
  return d.valueOf() / 86400000 + 2440587.5;
}

export function planetPositionAtDate(planetName: string, dateStr: string): THREE.Vector3 | null {
  const el = PLANET_ELEMS[planetName];
  if (!el) return null;

  const jd = dateToJD(dateStr);
  const daysSinceJ2000 = jd - J2000_JD;
  
  const { a, e, i, O, w, period } = el;
  
  // Mean longitude at J2000 (approximate)
  const L0 = (O + w) * Math.PI / 180;
  const n = (2 * Math.PI) / period;
  const M = (L0 + n * daysSinceJ2000) % (2 * Math.PI);
  
  // Solve Kepler's equation iteratively
  let E = M;
  for (let iter = 0; iter < 10; iter++) {
    E = M + e * Math.sin(E);
  }
  
  // True anomaly
  const nu = 2 * Math.atan2(
    Math.sqrt(1 + e) * Math.sin(E / 2),
    Math.sqrt(1 - e) * Math.cos(E / 2)
  );
  
  // Distance from Sun
  const r = a * (1 - e * Math.cos(E));
  
  // Position in orbital plane
  const xp = r * Math.cos(nu);
  const yp = r * Math.sin(nu);
  
  // Rotation to ecliptic frame
  const iR = i * Math.PI / 180;
  const OR = O * Math.PI / 180;
  const wR = w * Math.PI / 180;
  
  const cO = Math.cos(OR), sO = Math.sin(OR);
  const ci = Math.cos(iR), si = Math.sin(iR);
  const cw = Math.cos(wR), sw = Math.sin(wR);
  
  const Q11 = cO * cw - sO * sw * ci;
  const Q12 = -cO * sw - sO * cw * ci;
  const Q21 = sO * cw + cO * sw * ci;
  const Q22 = -sO * sw + cO * cw * ci;
  const Q31 = si * sw;
  const Q32 = si * cw;
  
  const xe = Q11 * xp + Q12 * yp;
  const ye = Q21 * xp + Q22 * yp;
  const ze = Q31 * xp + Q32 * yp;
  
  // Ecliptic → Three.js: [x_ecl, z_ecl, y_ecl]
  return new THREE.Vector3(xe, ze, ye);
}

// Export function to get all planet positions at a date
export interface PlanetPosition {
  name: string;
  position: THREE.Vector3;
}

export function getAllPlanetPositionsAtDate(dateStr: string): PlanetPosition[] {
  return Object.keys(PLANET_ELEMS).map(name => ({
    name,
    position: planetPositionAtDate(name, dateStr) || new THREE.Vector3(),
  })).filter(p => p.position.length() > 0);
}

// ── Solar transfer arc — proper Keplerian ellipse ─────────────────────────
// Computes the Hohmann-approximated transfer arc between two positions.
// Arc lies in the orbital plane (r1 × r2), curves around the Sun (origin).
// Inputs are in Three.js coordinate space (already converted via ecTuple).
export function solarArc(
  r1_au: [number, number, number],
  r2_au: [number, number, number],
  nPoints = 180,
): THREE.Vector3[] {
  const r1 = new THREE.Vector3(...r1_au);
  const r2 = new THREE.Vector3(...r2_au);
  const r1m = r1.length();
  const r2m = r2.length();

  if (r1m < 1e-6 || r2m < 1e-6 || r1m > 100 || r2m > 100) {
    return [r1.clone(), r2.clone()];
  }

  // Orbital plane normal
  const normal = new THREE.Vector3().crossVectors(r1, r2);
  if (normal.length() < 1e-8) {
    // Degenerate (opposition/conjunction): perturb with a small Y offset
    const aux = Math.abs(r1.y / r1m) < 0.9
      ? new THREE.Vector3(0, 1, 0)
      : new THREE.Vector3(1, 0, 0);
    normal.crossVectors(r1, aux);
  }
  normal.normalize();

  const isOutbound = r1m <= r2m;

  // Periapsis direction = direction of the inner planet
  const xAxis = isOutbound ? r1.clone().normalize() : r2.clone().normalize();
  const yAxis = new THREE.Vector3().crossVectors(normal, xAxis).normalize();

  // Transfer ellipse (Hohmann): a = (r1m+r2m)/2, e = |r2m-r1m|/(r1m+r2m)
  const a = (r1m + r2m) / 2;
  const e = Math.abs(r2m - r1m) / (r1m + r2m);
  const p = a * (1 - e * e);

  // True anomalies
  // outbound: depart from periapsis (nu1=0), arrive near apoapsis
  // inbound:  depart from apoapsis (nu1=π), arrive near periapsis
  const nu1 = isOutbound ? 0 : Math.PI;

  // nu2 from r2m: r = p/(1 + e*cos(nu))
  const cosNu2 = e < 1e-6 ? 1.0 : Math.max(-1, Math.min(1, (p / r2m - 1) / e));
  let nu2 = Math.acos(cosNu2); // [0, π]

  if (isOutbound) {
    // Check which half-plane r2 is in
    const r2_y = r2.dot(yAxis);
    if (r2_y < 0) nu2 = 2 * Math.PI - nu2; // long-way transfer
  }
  // For inbound: nu decreases from π to nu2 (nu2 < π), which is correct as-is

  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= nPoints; i++) {
    const nu = nu1 + (i / nPoints) * (nu2 - nu1);
    const r = p / (1 + e * Math.cos(nu));
    const x = r * Math.cos(nu);
    const y = r * Math.sin(nu);
    pts.push(new THREE.Vector3(
      xAxis.x * x + yAxis.x * y,
      xAxis.y * x + yAxis.y * y,
      xAxis.z * x + yAxis.z * y,
    ));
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
        departure_date: r.departure_date ? String(r.departure_date) : undefined,
        arrival_date: r.arrival_date ? String(r.arrival_date) : undefined,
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
        departure_date: String(bw.departure_date),
        arrival_date: String(bw.arrival_date),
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
