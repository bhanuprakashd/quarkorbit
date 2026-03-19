'use client';

import { RouteOption, Waypoint } from '../types';

interface FlightHUDProps {
  route: RouteOption | null;
  progress: number;
}

export default function FlightHUD({ route, progress }: FlightHUDProps) {
  if (!route) return null;

  const currentWaypoint = route.waypoints.reduce<Waypoint | null>((best, wp) => {
    if (wp.t <= progress) return wp;
    return best;
  }, null);

  const distanceCovered = progress * 100;
  const fuelUsed = progress * route.total_dv_km_s;
  const timeElapsed = Math.round(progress * route.travel_time_days);

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', gap: '12px',
      padding: '16px', background: 'rgba(0,0,0,0.7)', borderRadius: '12px',
      border: '1px solid rgba(0,212,255,0.2)', fontSize: '13px', color: '#ccc',
    }}>
      <div style={{ fontSize: '14px', fontWeight: 600, color: 'white', marginBottom: '4px' }}>
        Flight Stats
      </div>
      <div>
        <div style={{ color: '#888', fontSize: '11px', textTransform: 'uppercase' }}>Route</div>
        <div style={{ color: 'white' }}>
          {route.departure_body} → {route.arrival_body}
        </div>
      </div>
      <div>
        <div style={{ color: '#888', fontSize: '11px', textTransform: 'uppercase' }}>Type</div>
        <div style={{ color: '#00d4ff' }}>{route.route_type.replace('_', ' ')}</div>
      </div>
      <div>
        <div style={{ color: '#888', fontSize: '11px', textTransform: 'uppercase' }}>Total ΔV</div>
        <div style={{ color: 'white' }}>{route.total_dv_km_s} km/s</div>
      </div>
      <div>
        <div style={{ color: '#888', fontSize: '11px', textTransform: 'uppercase' }}>ΔV Used</div>
        <div style={{ color: '#10b981' }}>{fuelUsed.toFixed(2)} km/s</div>
      </div>
      <div>
        <div style={{ color: '#888', fontSize: '11px', textTransform: 'uppercase' }}>Day</div>
        <div style={{ color: 'white' }}>{timeElapsed} / {route.travel_time_days}</div>
      </div>
      <div>
        <div style={{ color: '#888', fontSize: '11px', textTransform: 'uppercase' }}>Propulsion</div>
        <div style={{ color: 'white' }}>{route.propulsion}</div>
      </div>
      {currentWaypoint?.label && (
        <div>
          <div style={{ color: '#888', fontSize: '11px', textTransform: 'uppercase' }}>Phase</div>
          <div style={{ color: '#f59e0b' }}>{currentWaypoint.label}</div>
        </div>
      )}
      <div style={{
        marginTop: '8px', padding: '8px', background: 'rgba(0,212,255,0.1)',
        borderRadius: '8px', textAlign: 'center',
      }}>
        <div style={{ fontSize: '20px', fontWeight: 700, color: '#00d4ff' }}>
          {distanceCovered.toFixed(1)}%
        </div>
        <div style={{ fontSize: '11px', color: '#888' }}>Journey Complete</div>
      </div>
    </div>
  );
}
