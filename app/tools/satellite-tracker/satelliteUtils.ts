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
    altKm: geo.height,
    speedKmS: Math.round(speedKmS * 10) / 10,
  };
}

// ── Orbit visualization helpers ───────────────────────────────────────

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

    out[valid * 3]     = ecef.x / d;
    out[valid * 3 + 1] = ecef.z / d;
    out[valid * 3 + 2] = -(ecef.y / d);
    valid++;
  }

  return out.slice(0, valid * 3);
}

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
  fromTime: number,     // ms epoch
  hoursAhead = 24,
  stepSec = 60,
  minElevationDeg = 5,
): PassEvent[] {
  const observerGd = {
    latitude: satellite.degreesToRadians(observerLat),
    longitude: satellite.degreesToRadians(observerLon),
    height: observerAltKm,
  };

  const endTime = fromTime + hoursAhead * 3_600_000;
  const stepMs = stepSec * 1000;
  const passes: PassEvent[] = [];
  let wasAbove = false;
  let riseUtc = fromTime;
  let currentMaxEl = 0;

  for (let t = fromTime; t <= endTime && passes.length < 3; t += stepMs) {
    const stepDate = new Date(t);
    const result = satellite.propagate(satrec, stepDate);
    if (!result || !result.position || typeof result.position === 'boolean') continue;
    const posEcf = satellite.eciToEcf(result.position as satellite.EciVec3<number>, satellite.gstime(stepDate));
    const { elevation } = satellite.ecfToLookAngles(observerGd, posEcf);
    const elDeg = elevation * (180 / Math.PI);

    if (!wasAbove && elDeg >= minElevationDeg) {
      wasAbove = true;
      riseUtc = t;
      currentMaxEl = elDeg;
    } else if (wasAbove && elDeg >= minElevationDeg) {
      currentMaxEl = Math.max(currentMaxEl, elDeg);
    } else if (wasAbove && elDeg < minElevationDeg) {
      wasAbove = false;
      passes.push({
        riseUtc,
        setUtc: t,
        maxElDeg: currentMaxEl,
        durationMin: (t - riseUtc) / 60_000,
      });
    }
  }

  // Emit pass that was still ongoing at the end of the window
  if (wasAbove) {
    passes.push({
      riseUtc,
      setUtc: endTime,
      maxElDeg: currentMaxEl,
      durationMin: (endTime - riseUtc) / 60_000,
    });
  }

  return passes;
}

export function computeFootprintRing(
  geo: { lat: number; lon: number; altKm: number },
  segments = 64,
): Float32Array {
  const latRad = (geo.lat * Math.PI) / 180;
  const lonRad = (geo.lon * Math.PI) / 180;

  const dx = Math.cos(latRad) * Math.cos(lonRad);
  const dy = Math.cos(latRad) * Math.sin(lonRad);
  const dz = Math.sin(latRad);

  let ux: number, uy: number, uz: number;
  if (Math.abs(dz) < 0.999) {
    const len = Math.sqrt(dy * dy + dx * dx);
    ux = dy / len; uy = -dx / len; uz = 0;
  } else {
    // Near pole — use X-axis (1,0,0) as reference, perpendicular to (0,0,±1)
    ux = 1; uy = 0; uz = 0;
  }
  const vx = dy * uz - dz * uy;
  const vy = dz * ux - dx * uz;
  const vz = dx * uy - dy * ux;

  const safeAlt = Math.max(geo.altKm, 0);
  const theta = Math.acos(R_EARTH_KM / (R_EARTH_KM + safeAlt));
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  const out = new Float32Array(segments * 3);
  for (let i = 0; i < segments; i++) {
    const phi = (i / segments) * 2 * Math.PI;
    const cosP = Math.cos(phi);
    const sinP = Math.sin(phi);

    const ex = cosT * dx + sinT * (cosP * ux + sinP * vx);
    const ey = cosT * dy + sinT * (cosP * uy + sinP * vy);
    const ez = cosT * dz + sinT * (cosP * uz + sinP * vz);

    out[i * 3]     = ex;
    out[i * 3 + 1] = ez;
    out[i * 3 + 2] = -ey;
  }

  return out;
}
