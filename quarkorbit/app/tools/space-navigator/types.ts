export interface Waypoint {
  t: number;      // 0-1 normalized
  x_au: number;
  y_au: number;
  z_au: number;
  phase: 'departure' | 'cruise' | 'flyby' | 'arrival';
  label: string;
}

export interface NarrationBlock {
  t: number;
  text: string;
}

export interface RouteOption {
  waypoints: Waypoint[];
  total_dv_km_s: number;
  travel_time_days: number;
  route_type: 'direct' | 'gravity_assist' | 'fuel_optimal';
  propulsion: string;
  via?: string[];
  departure_body: string;
  arrival_body: string;
  departure_date: string;
  arrival_date: string;
  narration?: NarrationBlock[];
}

export interface BodyInfo {
  name: string;
  type: 'planet' | 'moon' | 'star' | 'galaxy';
  x: number;
  y: number;
  z: number;
  unit: 'au' | 'pc' | 'mpc';
  parent?: string;
  radius_km?: number;
  texture?: string;
  spect?: string;
  mag?: number;
  diameter_kly?: number;
}

export interface PlanResponse {
  response: string;
  tool_calls: { tool: string; input: Record<string, unknown>; result: Record<string, unknown> }[];
}

export interface Message {
  role: 'user' | 'assistant';
  content: string;
}

export type ScaleLayer = 'launch' | 'orbital' | 'inner' | 'outer' | 'interstellar' | 'galactic';

export interface ScaleConfig {
  layer: ScaleLayer;
  planetScale: number;
  showAsteroids: boolean;
  showKuiper: boolean;
  showNearbyStars: boolean;
  showGalaxy: boolean;
  sunScale: number;
}
