// app/tools/satellite-tracker/satelliteUtils.ts
import * as satellite from 'satellite.js';

export const R_EARTH_KM = 6371;

export interface TLESatellite {
  id: number;
  name: string;
  category: string;
  line1: string;
  line2: string;
}

export interface SatelliteRecord {
  id: number;
  name: string;
  category: string;
  satrec: satellite.SatRec;
}

/** Parse TLEs into satellite records (satrec pre-computed). */
export function initSatelliteRecords(tles: TLESatellite[]): SatelliteRecord[] {
  const records: SatelliteRecord[] = [];
  for (const tle of tles) {
    try {
      const satrec = satellite.twoline2satrec(tle.line1, tle.line2);
      records.push({ id: tle.id, name: tle.name, category: tle.category, satrec });
    } catch {
      // Skip malformed TLEs
    }
  }
  return records;
}

/**
 * Propagate all satellites to the given date.
 * Returns a Float32Array of [x, y, z, ...] in Three.js units (radius=1 = Earth surface).
 * Dead/decayed satellites get position (0, 0, 0) — collapsed to Earth's core, invisible.
 */
export function propagateAll(records: SatelliteRecord[], date: Date): Float32Array {
  const positions = new Float32Array(records.length * 3);
  const gmst = satellite.gstime(date);

  for (let i = 0; i < records.length; i++) {
    const { satrec } = records[i];
    const result = satellite.propagate(satrec, date);

    if (!result || !result.position || typeof result.position === 'boolean') {
      positions[i * 3]     = 0;
      positions[i * 3 + 1] = 0;
      positions[i * 3 + 2] = 0;
      continue;
    }

    const eciPos = result.position as satellite.EciVec3<number>;
    const ecef = satellite.eciToEcf(eciPos, gmst);

    const distKm = Math.sqrt(ecef.x ** 2 + ecef.y ** 2 + ecef.z ** 2);
    const scale = distKm / R_EARTH_KM;

    // ECEF → Three.js Y-up: {x: ecef.x, y: ecef.z, z: -ecef.y}, normalized
    const nx = ecef.x / distKm;
    const ny = ecef.z / distKm;
    const nz = -ecef.y / distKm;

    positions[i * 3]     = nx * scale;
    positions[i * 3 + 1] = ny * scale;
    positions[i * 3 + 2] = nz * scale;
  }
  return positions;
}

/** Category → hex color */
export const CATEGORY_COLORS: Record<string, string> = {
  stations: '#ffffff',
  starlink:  '#f97316',
  weather:   '#22c55e',
  'gps-ops': '#a855f7',
  active:    '#6b7280',
};

export function categoryColor(category: string): string {
  return CATEGORY_COLORS[category] ?? '#6b7280';
}

/** Orbital period in minutes from satrec.no (rad/min) */
export function orbitalPeriodMin(satrec: satellite.SatRec): number {
  return (2 * Math.PI) / satrec.no;
}

/** Compute lat/lon/altitude for selected satellite at a given date */
export function satGeodetic(satrec: satellite.SatRec, date: Date) {
  const result = satellite.propagate(satrec, date);
  if (!result || !result.position || typeof result.position === 'boolean') return null;
  const eciPos = result.position as satellite.EciVec3<number>;
  const eciVel = result.velocity as satellite.EciVec3<number>;
  const gmst = satellite.gstime(date);
  const ecef = satellite.eciToEcf(eciPos, gmst);
  const geo = satellite.eciToGeodetic(eciPos, gmst);
  const distKm = Math.sqrt(ecef.x ** 2 + ecef.y ** 2 + ecef.z ** 2);
  const speedKmS = eciVel
    ? Math.sqrt(eciVel.x ** 2 + eciVel.y ** 2 + eciVel.z ** 2)
    : 0;
  return {
    lat: satellite.degreesLat(geo.latitude),
    lon: satellite.degreesLong(geo.longitude),
    altKm: distKm - R_EARTH_KM,
    speedKmS: Math.round(speedKmS * 10) / 10,
  };
}
