'use client';

import { useState, useEffect, useCallback } from 'react';
import { Loader2, RefreshCw, Satellite, MapPin, Clock, ArrowUpRight, Search } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

interface Pass {
  start_utc: string;
  end_utc: string;
  duration_min: number;
  max_elevation_deg: number;
  az_start_deg: number;
  az_end_deg: number;
  type: string;
}

interface SatInfo {
  norad_id: number;
  name: string;
  altitude_km: number;
  inclination_deg: number;
  period_min?: number;
}

interface GroundStation {
  id: string;
  name: string;
  lat: number;
  lon: number;
  country: string;
  network: string;
}

interface CatalogSat {
  norad_id: number;
  name: string;
  alt_km: number;
}

interface CommData {
  satellite: SatInfo;
  ground_station: { lat: number; lon: number };
  passes: Pass[];
  total_passes: number;
  total_contact_min: number;
  prediction_hours: number;
  ground_stations_preset?: GroundStation[];
  catalog?: CatalogSat[];
  error?: string;
}

const ACCENT = '#22c55e';

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
  } catch { return iso; }
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  } catch { return ''; }
}

function elevationColor(el: number): string {
  if (el >= 60) return '#22c55e';
  if (el >= 30) return '#f59e0b';
  return '#6b7280';
}

export default function CommWindowPage() {
  const isMobile = useIsMobile();
  const [data, setData] = useState<CommData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [noradId, setNoradId] = useState(25544);
  const [lat, setLat] = useState(28.5);
  const [lon, setLon] = useState(-80.6);
  const [hours, setHours] = useState(48);
  const [stations, setStations] = useState<GroundStation[]>([]);
  const [catalog, setCatalog] = useState<CatalogSat[]>([]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch(`/api/comm-window?norad_id=${noradId}&lat=${lat}&lon=${lon}&hours=${hours}`);
      if (!r.ok) throw new Error(`Server error (${r.status})`);
      const json = await r.json();
      if (json.error) setError(json.error);
      else {
        setData(json);
        if (json.ground_stations_preset) setStations(json.ground_stations_preset);
        if (json.catalog) setCatalog(json.catalog);
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [noradId, lat, lon, hours]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const selectStation = (gs: GroundStation) => {
    setLat(gs.lat);
    setLon(gs.lon);
  };

  const selectSatellite = (sat: CatalogSat) => {
    setNoradId(sat.norad_id);
  };

  if (loading && !data) {
    return (
      <div style={{ paddingTop: 100, height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', gap: 12 }}>
        <Loader2 size={32} style={{ animation: 'spin 1s linear infinite', color: ACCENT }} />
        <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>Computing visibility passes...</p>
        <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div style={{ paddingTop: 100, height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', color: '#ef4444' }}>
        Error: {error}
      </div>
    );
  }

  return (
    <div style={{ paddingTop: 100, minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>

      {/* Header */}
      <div style={{ padding: isMobile ? '20px 16px' : '28px 32px', borderBottom: '1px solid var(--border-color)', background: 'var(--bg-secondary)' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 12 }}>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: `${ACCENT}20`, border: `1px solid ${ACCENT}40`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Satellite size={22} color={ACCENT} />
            </div>
            <div style={{ flex: 1 }}>
              <h1 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>Communication Window Planner</h1>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>
                Satellite visibility passes for ground stations
              </p>
            </div>
            <button onClick={fetchData} style={{
              background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 8,
              padding: '6px 10px', cursor: 'pointer', color: 'var(--text-primary)', display: 'flex', alignItems: 'center',
            }}>
              <RefreshCw size={14} />
            </button>
          </div>

          {/* Stats */}
          {data && (
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'var(--bg-card)', borderRadius: 8, padding: '6px 12px', border: '1px solid var(--border-color)' }}>
                <Satellite size={14} color={ACCENT} />
                <span style={{ fontSize: 13, fontWeight: 700 }}>{data.satellite.name}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'var(--bg-card)', borderRadius: 8, padding: '6px 12px', border: '1px solid var(--border-color)' }}>
                <span style={{ fontSize: 16, fontWeight: 700 }}>{data.total_passes}</span>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Passes</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'var(--bg-card)', borderRadius: 8, padding: '6px 12px', border: '1px solid var(--border-color)' }}>
                <Clock size={14} color="#8b5cf6" />
                <span style={{ fontSize: 16, fontWeight: 700 }}>{data.total_contact_min}</span>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>min contact</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'var(--bg-card)', borderRadius: 8, padding: '6px 12px', border: '1px solid var(--border-color)' }}>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Alt</span>
                <span style={{ fontSize: 14, fontWeight: 700 }}>{data.satellite.altitude_km} km</span>
              </div>
            </div>
          )}
        </div>
      </div>

      <div style={{ maxWidth: 1200, margin: '0 auto', padding: isMobile ? '16px' : '24px 32px' }}>
        {/* Controls */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16, marginBottom: 20 }}>
          {/* Ground Station Selector */}
          <div style={{ background: 'var(--bg-card)', borderRadius: 14, border: '1px solid var(--border-color)', padding: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <MapPin size={16} color="#f59e0b" />
              <h3 style={{ fontSize: 13, fontWeight: 700, margin: 0 }}>Ground Station</h3>
            </div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
              {stations.map(gs => (
                <button key={gs.id} onClick={() => selectStation(gs)} style={{
                  fontSize: 10, padding: '4px 8px', borderRadius: 6, cursor: 'pointer',
                  background: lat === gs.lat && lon === gs.lon ? `${ACCENT}20` : 'var(--bg-secondary)',
                  color: lat === gs.lat && lon === gs.lon ? ACCENT : 'var(--text-muted)',
                  border: lat === gs.lat && lon === gs.lon ? `1px solid ${ACCENT}40` : '1px solid var(--border-color)',
                }}>
                  {gs.name}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <div>
                <label style={{ fontSize: 10, color: 'var(--text-muted)' }}>Lat</label>
                <input type="number" value={lat} onChange={e => setLat(Number(e.target.value))} step={0.1}
                  style={{ display: 'block', width: 80, padding: '4px 6px', fontSize: 12, background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 6, color: 'var(--text-primary)' }} />
              </div>
              <div>
                <label style={{ fontSize: 10, color: 'var(--text-muted)' }}>Lon</label>
                <input type="number" value={lon} onChange={e => setLon(Number(e.target.value))} step={0.1}
                  style={{ display: 'block', width: 80, padding: '4px 6px', fontSize: 12, background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 6, color: 'var(--text-primary)' }} />
              </div>
              <div>
                <label style={{ fontSize: 10, color: 'var(--text-muted)' }}>Hours</label>
                <input type="number" value={hours} onChange={e => setHours(Number(e.target.value))} min={1} max={96}
                  style={{ display: 'block', width: 60, padding: '4px 6px', fontSize: 12, background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 6, color: 'var(--text-primary)' }} />
              </div>
            </div>
          </div>

          {/* Satellite Selector */}
          <div style={{ background: 'var(--bg-card)', borderRadius: 14, border: '1px solid var(--border-color)', padding: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <Search size={16} color={ACCENT} />
              <h3 style={{ fontSize: 13, fontWeight: 700, margin: 0 }}>Satellite</h3>
            </div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap', maxHeight: 120, overflowY: 'auto' }}>
              {catalog.map(sat => (
                <button key={sat.norad_id} onClick={() => selectSatellite(sat)} style={{
                  fontSize: 10, padding: '4px 8px', borderRadius: 6, cursor: 'pointer',
                  background: noradId === sat.norad_id ? `${ACCENT}20` : 'var(--bg-secondary)',
                  color: noradId === sat.norad_id ? ACCENT : 'var(--text-muted)',
                  border: noradId === sat.norad_id ? `1px solid ${ACCENT}40` : '1px solid var(--border-color)',
                }}>
                  {sat.name}
                </button>
              ))}
            </div>
            <div>
              <label style={{ fontSize: 10, color: 'var(--text-muted)' }}>NORAD ID</label>
              <input type="number" value={noradId} onChange={e => setNoradId(Number(e.target.value))}
                style={{ display: 'block', width: 100, padding: '4px 6px', fontSize: 12, background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 6, color: 'var(--text-primary)' }} />
            </div>
          </div>
        </div>

        {loading && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, color: 'var(--text-muted)', fontSize: 12 }}>
            <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> Recalculating...
          </div>
        )}

        {/* Pass Timeline */}
        {data?.passes && data.passes.length > 0 ? (
          <div style={{ background: 'var(--bg-card)', borderRadius: 14, border: '1px solid var(--border-color)', overflow: 'hidden' }}>
            <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border-color)' }}>
              <h3 style={{ fontSize: 14, fontWeight: 700, margin: 0 }}>Visibility Passes ({data.prediction_hours}h window)</h3>
            </div>

            {/* Timeline bars */}
            <div style={{ padding: '16px' }}>
              {data.passes.map((pass, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: i < data.passes.length - 1 ? '1px solid var(--border-color)' : 'none' }}>
                  <div style={{ width: 70, flexShrink: 0, textAlign: 'center' }}>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{formatDate(pass.start_utc)}</div>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>{formatTime(pass.start_utc)}</div>
                  </div>
                  <div style={{ flex: 1, position: 'relative' }}>
                    <div style={{ height: 28, background: 'var(--bg-secondary)', borderRadius: 8, overflow: 'hidden', position: 'relative' }}>
                      <div style={{
                        height: '100%',
                        width: `${Math.min(100, Math.max(8, (pass.max_elevation_deg / 90) * 100))}%`,
                        background: `linear-gradient(90deg, ${elevationColor(pass.max_elevation_deg)}40, ${elevationColor(pass.max_elevation_deg)})`,
                        borderRadius: 8,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                        <span style={{ fontSize: 10, fontWeight: 700, color: '#fff' }}>{pass.max_elevation_deg}</span>
                      </div>
                    </div>
                  </div>
                  <div style={{ width: 60, textAlign: 'center', flexShrink: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>{formatTime(pass.end_utc)}</div>
                  </div>
                  <div style={{ width: 60, textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 600 }}>{pass.duration_min}m</div>
                    <div style={{ fontSize: 9, color: 'var(--text-muted)' }}>{pass.az_start_deg} - {pass.az_end_deg}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          !loading && (
            <div style={{ background: 'var(--bg-card)', borderRadius: 14, border: '1px solid var(--border-color)', padding: 32, textAlign: 'center' }}>
              <p style={{ fontSize: 14, color: '#666' }}>No visible passes found in the {hours}-hour window.</p>
            </div>
          )
        )}
      </div>
    </div>
  );
}
