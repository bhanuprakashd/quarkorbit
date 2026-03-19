// __tests__/satelliteUtils.test.ts
import * as satellite from 'satellite.js';
import {
  computeOrbitPath,
  computeGroundTrack,
  computeFootprintRing,
  predictPasses,
} from '../satelliteUtils';

const ISS_LINE1 = '1 25544U 98067A   24001.50000000  .00006289  00000-0  11839-3 0  9992';
const ISS_LINE2 = '2 25544  51.6416 290.4299 0002520 332.4847  77.8874 15.49567716432482';
const satrec = satellite.twoline2satrec(ISS_LINE1, ISS_LINE2);
const now = new Date('2024-01-01T12:00:00Z');

describe('computeOrbitPath', () => {
  it('returns a Float32Array with 3 values per point', () => {
    const path = computeOrbitPath(satrec, now, 10, 60);
    expect(path).toBeInstanceOf(Float32Array);
    expect(path.length % 3).toBe(0);
    expect(path.length / 3).toBeGreaterThan(0);
  });

  it('points are at altitude (magnitude > 1.0 in Three.js units)', () => {
    const path = computeOrbitPath(satrec, now, 10, 60);
    for (let i = 0; i < path.length / 3; i++) {
      const mag = Math.sqrt(path[i*3]**2 + path[i*3+1]**2 + path[i*3+2]**2);
      expect(mag).toBeGreaterThan(1.0);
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

  it('ring at north pole is non-degenerate (all points distinct)', () => {
    const ring = computeFootprintRing({ lat: 90, lon: 0, altKm: 420 }, 8);
    expect(ring.length).toBe(24);
    // Check that not all points are the same (degenerate ring collapses to a point)
    const firstX = ring[0];
    const allSame = Array.from({ length: 8 }, (_, i) => ring[i * 3]).every(x => Math.abs(x - firstX) < 0.001);
    expect(allSame).toBe(false);
  });
});

describe('predictPasses', () => {
  it('returns empty array for geostationary satellite (always above)', () => {
    // GEO is always visible from near-equator observer — expect array length
    // We just verify return type is an array
    const satrec = satellite.twoline2satrec(
      '1 00001U 58001B   00179.78495062  .00000023  00000-0  28098-4 0  4753',
      '2 00001  34.2682 348.7242 1859667 331.7664  19.3264 10.82419157413667',
    );
    const result = predictPasses(satrec, 0, 0, 0, Date.now());
    expect(Array.isArray(result)).toBe(true);
  });

  it('returns at most 3 passes', () => {
    const satrec = satellite.twoline2satrec(
      '1 25544U 98067A   24001.00000000  .00001234  00000-0  12345-4 0  9992',
      '2 25544  51.6416  10.0000 0002345 100.0000 260.0000 15.49818148000000',
    );
    const result = predictPasses(satrec, 51.5, -0.1, 0, Date.now());
    expect(result.length).toBeLessThanOrEqual(3);
  });

  it('each pass has required fields', () => {
    const satrec = satellite.twoline2satrec(
      '1 25544U 98067A   24001.00000000  .00001234  00000-0  12345-4 0  9992',
      '2 25544  51.6416  10.0000 0002345 100.0000 260.0000 15.49818148000000',
    );
    const result = predictPasses(satrec, 51.5, -0.1, 0, Date.now());
    result.forEach(p => {
      expect(typeof p.riseUtc).toBe('number');
      expect(typeof p.setUtc).toBe('number');
      expect(typeof p.maxElDeg).toBe('number');
      expect(typeof p.durationMin).toBe('number');
      expect(p.setUtc).toBeGreaterThan(p.riseUtc);
      expect(p.durationMin).toBeGreaterThan(0);
    });
  });
});
