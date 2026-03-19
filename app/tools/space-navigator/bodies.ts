// Planet texture URLs (NASA public domain via unpkg/three-globe)
const BASE = 'https://unpkg.com/three-globe/example/img';

export const PLANET_TEXTURES: Record<string, string> = {
  earth: `${BASE}/earth-blue-marble.jpg`,
  mars: `${BASE}/mars.jpg`,
};

// Fallback colors when textures aren't loaded
export const PLANET_COLORS: Record<string, string> = {
  mercury: '#a0a0a0',
  venus: '#e6c87a',
  earth: '#4a90d9',
  mars: '#c1440e',
  jupiter: '#c99039',
  saturn: '#e8d191',
  uranus: '#7ec8e3',
  neptune: '#5b5ddf',
};

// Display radii in scene units (exaggerated for visibility — not real scale)
export const PLANET_DISPLAY_RADIUS: Record<string, number> = {
  mercury: 0.04,
  venus: 0.06,
  earth: 0.07,
  mars: 0.055,
  jupiter: 0.15,
  saturn: 0.13,
  uranus: 0.09,
  neptune: 0.09,
};

// Star colors by spectral type
export const SPECTRAL_COLORS: Record<string, string> = {
  O: '#9bb0ff',
  B: '#aabfff',
  A: '#cad7ff',
  F: '#f8f7ff',
  G: '#fff4ea',
  K: '#ffd2a1',
  M: '#ffcc6f',
  D: '#ffffff',  // white dwarf
};

export function getStarColor(spect?: string): string {
  if (!spect) return '#ffffff';
  return SPECTRAL_COLORS[spect[0]] || '#ffffff';
}

// Saturn ring display parameters
export const SATURN_RING = {
  innerRadius: 0.08,
  outerRadius: 0.22,
  color: '#c8b07a',
  opacity: 0.4,
};

// Generate point positions in a torus belt
export function generateBeltPositions(
  count: number,
  minRadius: number,
  maxRadius: number,
  verticalSpread: number,
): Float32Array {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = minRadius + Math.random() * (maxRadius - minRadius);
    const theta = Math.random() * Math.PI * 2;
    const y = (Math.random() - 0.5) * verticalSpread;
    positions[i * 3] = Math.cos(theta) * r;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = Math.sin(theta) * r;
  }
  return positions;
}

export const ASTEROID_BELT = {
  count: 3000,
  minRadius: 2.2,
  maxRadius: 3.2,
  verticalSpread: 0.4,
  color: '#8b7355',
  pointSize: 0.02,
};

export const KUIPER_BELT = {
  count: 3000,
  minRadius: 30,
  maxRadius: 50,
  verticalSpread: 2.0,
  color: '#7788aa',
  pointSize: 0.05,
};

export const NEARBY_STARS = [
  { name: 'Proxima Centauri', x: 150, y: 20, z: -80, spect: 'M', mag: 11.1 },
  { name: 'Alpha Centauri A', x: 155, y: 22, z: -78, spect: 'G', mag: 0.0 },
  { name: 'Alpha Centauri B', x: 155, y: 21, z: -79, spect: 'K', mag: 1.3 },
  { name: "Barnard's Star", x: -100, y: 180, z: 50, spect: 'M', mag: 9.5 },
  { name: 'Wolf 359', x: -50, y: -120, z: 200, spect: 'M', mag: 13.5 },
  { name: 'Lalande 21185', x: 180, y: -40, z: -150, spect: 'M', mag: 7.5 },
  { name: 'Sirius A', x: -250, y: -100, z: 80, spect: 'A', mag: -1.5 },
  { name: 'Sirius B', x: -250, y: -100, z: 82, spect: 'D', mag: 8.4 },
  { name: 'Luyten 726-8', x: 100, y: -200, z: -100, spect: 'M', mag: 12.5 },
  { name: 'Ross 154', x: -80, y: 250, z: -30, spect: 'M', mag: 10.4 },
  { name: 'Ross 248', x: 200, y: 150, z: 100, spect: 'M', mag: 12.3 },
  { name: 'Epsilon Eridani', x: -180, y: -50, z: -250, spect: 'K', mag: 3.7 },
  { name: 'Lacaille 9352', x: -150, y: -250, z: 50, spect: 'M', mag: 7.3 },
  { name: 'Ross 128', x: -250, y: 80, z: 180, spect: 'M', mag: 11.1 },
  { name: 'Tau Ceti', x: -300, y: -150, z: -100, spect: 'G', mag: 3.5 },
  { name: 'Procyon A', x: -200, y: 100, z: -280, spect: 'F', mag: 0.4 },
  { name: 'Luyten Star', x: 220, y: -120, z: -200, spect: 'M', mag: 9.9 },
  { name: '61 Cygni A', x: 300, y: 200, z: -50, spect: 'K', mag: 5.2 },
  { name: 'Struve 2398 A', x: -100, y: 300, z: 100, spect: 'M', mag: 8.9 },
  { name: 'Groombridge 34 A', x: 250, y: -150, z: 200, spect: 'M', mag: 8.1 },
];
