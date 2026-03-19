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
