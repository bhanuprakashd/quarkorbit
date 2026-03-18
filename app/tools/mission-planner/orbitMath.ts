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
      arrival_body: string }
  | { mode: 'solar-positions';
      planets: { name: string; x_au: number; y_au: number; z_au: number }[] };

// Mean semi-major axes in AU (for orbit rings)
export const PLANET_SMA_AU: Record<string, number> = {
  mercury: 0.387, venus: 0.723, earth: 1.000, mars: 1.524,
  jupiter: 5.203, saturn: 9.537, uranus: 19.19, neptune: 30.07,
};

export const PLANET_COLORS: Record<string, string> = {
  mercury: '#b5b5b5', venus: '#e8cda0', earth: '#4b9cd3',
  mars: '#c1440e', jupiter: '#c88b3a', saturn: '#e8d5a3',
  uranus: '#7de8e8', neptune: '#4b70dd',
};

// ── Earth orbit geometry ─────────────────────────────────────────────

export function circularOrbitRing(radius_km: number, nPoints = 128): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= nPoints; i++) {
    const a = (i / nPoints) * Math.PI * 2;
    pts.push(new THREE.Vector3(
      (radius_km / 6371) * Math.cos(a),
      0,
      (radius_km / 6371) * Math.sin(a),
    ));
  }
  return pts;
}

export function hohmannArc(r1_km: number, r2_km: number, nPoints = 100): THREE.Vector3[] {
  // Transfer ellipse: semi-major axis a = (r1+r2)/2, from periapsis r1 to apoapsis r2
  const a = (r1_km + r2_km) / 2;
  const e = (r2_km - r1_km) / (r2_km + r1_km);
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= nPoints; i++) {
    const nu = (i / nPoints) * Math.PI; // 0 → π (half ellipse)
    const r = (a * (1 - e * e)) / (1 + e * Math.cos(nu));
    const scale = 1 / 6371;
    pts.push(new THREE.Vector3(r * scale * Math.cos(nu), 0, r * scale * Math.sin(nu)));
  }
  return pts;
}

// ── Solar system geometry ────────────────────────────────────────────

export function planetOrbitRing(sma_au: number, nPoints = 128): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= nPoints; i++) {
    const a = (i / nPoints) * Math.PI * 2;
    pts.push(new THREE.Vector3(sma_au * Math.cos(a), 0, sma_au * Math.sin(a)));
  }
  return pts;
}

export function solarArc(
  r1_au: [number, number, number],
  r2_au: [number, number, number],
  nPoints = 100,
): THREE.Vector3[] {
  // Interpolate along a great-circle arc in 3D through origin, curved outward
  const v1 = new THREE.Vector3(...r1_au);
  const v2 = new THREE.Vector3(...r2_au);
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= nPoints; i++) {
    const t = i / nPoints;
    const r1m = v1.length();
    const r2m = v2.length();
    const rMid = (r1m + r2m) / 2 * 1.15; // slight outward bulge for visibility
    const interp = new THREE.Vector3().lerpVectors(v1, v2, t).normalize();
    const rScale = r1m + (rMid - r1m) * Math.sin(t * Math.PI) + (r2m - r1m) * t;
    pts.push(interp.multiplyScalar(rScale));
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

  // Pick highest-priority tool call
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
      if (!bw?.r1_au || !bw?.r2_au) return { mode: 'idle' };
      return {
        mode: 'solar',
        r1_au: bw.r1_au as [number, number, number],
        r2_au: bw.r2_au as [number, number, number],
        tof_days: Number(bw.tof_days),
        departure_body: String(r.departure_body),
        arrival_body: String(r.arrival_body),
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
      if (mt === 'lunar') return { mode: 'earth', r1_km: 6771, r2_km: 384400 };
      if (mt === 'gto_to_geo') return { mode: 'earth', r1_km: 6571 + 200, r2_km: 42164 };
      // interplanetary: find destination planet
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
