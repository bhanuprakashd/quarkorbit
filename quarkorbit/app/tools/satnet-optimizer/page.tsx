'use client';

import { useState, useEffect, useCallback } from 'react';
import { Satellite, MapPin, Signal, BarChart3, AlertTriangle, Search, Crosshair, Clock, Zap } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

// ── Types ────────────────────────────────────────────────────────────────

interface VisibleSat {
  name: string;
  elevation_deg: number;
  distance_km: number;
  slant_range_km: number;
  path_loss_db: number;
}

interface TimelineEntry {
  t_minutes: number;
  visible_count: number;
}

interface ConstellationResult {
  name: string;
  operator: string;
  color: string;
  altitude_km: number;
  frequency_ghz: number;
  total_in_constellation: number;
  visible_now: number;
  best_elevation_deg: number | null;
  signal_quality_score: number;
  visible_satellites: VisibleSat[];
  timeline_24h: TimelineEntry[];
  error?: string;
}

interface LocationResponse {
  location: { lat: number; lon: number };
  constellations: Record<string, ConstellationResult>;
  timestamp: string;
}

// ── Preset Locations ──────────────────────────────────────────────────────

const PRESETS = [
  { label: 'New York', lat: 40.71, lon: -74.01 },
  { label: 'London', lat: 51.51, lon: -0.13 },
  { label: 'Tokyo', lat: 35.68, lon: 139.69 },
  { label: 'Sydney', lat: -33.87, lon: 151.21 },
  { label: 'Mumbai', lat: 19.08, lon: 72.88 },
  { label: 'São Paulo', lat: -23.55, lon: -46.63 },
  { label: 'Nairobi', lat: -1.29, lon: 36.82 },
  { label: 'Svalbard', lat: 78.23, lon: 15.63 },
  { label: 'McMurdo Station', lat: -77.85, lon: 166.67 },
];

const CONSTELLATION_ORDER = ['starlink', 'oneweb', 'gps', 'galileo', 'glonass', 'iridium', 'beidou'] as const;

// ── Helpers ──────────────────────────────────────────────────────────────

function scoreColor(score: number): string {
  if (score >= 80) return '#22c55e';
  if (score >= 60) return '#84cc16';
  if (score >= 40) return '#eab308';
  if (score >= 20) return '#f97316';
  return '#ef4444';
}

function scoreLabel(score: number): string {
  if (score >= 80) return 'Excellent';
  if (score >= 60) return 'Good';
  if (score >= 40) return 'Fair';
  if (score >= 20) return 'Weak';
  return 'No Signal';
}

function formatTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}

// ── Main Component ───────────────────────────────────────────────────────

export default function SatCoverageAnalyzerPage() {
  const isMobile = useIsMobile();

  const [latInput, setLatInput] = useState('');
  const [lonInput, setLonInput] = useState('');
  const [data, setData] = useState<LocationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedConstellation, setSelectedConstellation] = useState<string | null>(null);
  const [geoLoading, setGeoLoading] = useState(false);

  const analyze = useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setError(null);
    setSelectedConstellation(null);
    try {
      const res = await fetch(`/api/satnet?lat=${lat}&lon=${lon}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json: LocationResponse = await res.json();
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis failed');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleAnalyze = useCallback(() => {
    const lat = parseFloat(latInput);
    const lon = parseFloat(lonInput);
    if (isNaN(lat) || isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      setError('Enter valid coordinates (lat: -90 to 90, lon: -180 to 180)');
      return;
    }
    analyze(lat, lon);
  }, [latInput, lonInput, analyze]);

  const handlePreset = useCallback((p: typeof PRESETS[number]) => {
    setLatInput(p.lat.toString());
    setLonInput(p.lon.toString());
    analyze(p.lat, p.lon);
  }, [analyze]);

  const handleUseMyLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setError('Geolocation not supported');
      return;
    }
    setGeoLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Math.round(pos.coords.latitude * 100) / 100;
        const lon = Math.round(pos.coords.longitude * 100) / 100;
        setLatInput(lat.toString());
        setLonInput(lon.toString());
        setGeoLoading(false);
        analyze(lat, lon);
      },
      () => {
        setError('Location access denied');
        setGeoLoading(false);
      },
      { timeout: 10000 }
    );
  }, [analyze]);

  const selected = selectedConstellation && data?.constellations?.[selectedConstellation]
    ? data.constellations[selectedConstellation] : null;

  // ── Render ─────────────────────────────────────────────────────────────

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)', paddingTop: '100px' }}>
      <div style={{ maxWidth: 1200, margin: '0 auto', padding: isMobile ? '16px' : '32px 24px' }}>
        {/* Header */}
        <header style={{ marginBottom: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
            <div style={{
              width: 44, height: 44, borderRadius: 12,
              background: 'linear-gradient(135deg, #7c3aed, #06b6d4)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Satellite size={24} color="#fff" />
            </div>
            <div>
              <h1 style={{ fontSize: isMobile ? 22 : 28, fontWeight: 700, margin: 0 }}>
                Satellite Coverage Analyzer
              </h1>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
                See what&apos;s overhead — real-time visibility from any location on Earth
              </p>
            </div>
          </div>
        </header>

        {/* Location Input */}
        <div style={{
          background: 'var(--bg-card)', border: '1px solid var(--border-color)',
          borderRadius: 16, padding: 20, marginBottom: 24,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <MapPin size={16} color="#7c3aed" />
            <span style={{ fontSize: 14, fontWeight: 600 }}>Your Location</span>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
            <input
              type="number"
              placeholder="Latitude (-90 to 90)"
              value={latInput}
              onChange={e => setLatInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleAnalyze()}
              style={{
                flex: '1 1 140px', padding: '10px 14px', borderRadius: 10,
                border: '1px solid var(--border-color)', background: 'var(--bg-secondary)',
                color: 'var(--text-primary)', fontSize: 14, outline: 'none',
                minWidth: 0,
              }}
            />
            <input
              type="number"
              placeholder="Longitude (-180 to 180)"
              value={lonInput}
              onChange={e => setLonInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleAnalyze()}
              style={{
                flex: '1 1 140px', padding: '10px 14px', borderRadius: 10,
                border: '1px solid var(--border-color)', background: 'var(--bg-secondary)',
                color: 'var(--text-primary)', fontSize: 14, outline: 'none',
                minWidth: 0,
              }}
            />
            <button
              onClick={handleAnalyze}
              disabled={loading}
              style={{
                padding: '10px 20px', borderRadius: 10, border: 'none',
                background: 'linear-gradient(135deg, #7c3aed, #06b6d4)',
                color: '#fff', fontSize: 14, fontWeight: 600, cursor: 'pointer',
                display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap',
                opacity: loading ? 0.7 : 1,
              }}
            >
              <Search size={15} />
              Analyze
            </button>
            <button
              onClick={handleUseMyLocation}
              disabled={geoLoading}
              style={{
                padding: '10px 14px', borderRadius: 10,
                border: '1px solid var(--border-color)', background: 'var(--bg-secondary)',
                color: 'var(--text-primary)', fontSize: 13, cursor: 'pointer',
                display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap',
              }}
            >
              <Crosshair size={14} />
              {geoLoading ? 'Locating...' : 'Use My Location'}
            </button>
          </div>

          {/* Presets */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: '28px' }}>Quick:</span>
            {PRESETS.map(p => (
              <button
                key={p.label}
                onClick={() => handlePreset(p)}
                style={{
                  padding: '4px 10px', borderRadius: 6, border: '1px solid var(--border-color)',
                  background: data?.location?.lat === p.lat && data?.location?.lon === p.lon
                    ? 'rgba(124,58,237,0.15)' : 'transparent',
                  color: data?.location?.lat === p.lat && data?.location?.lon === p.lon
                    ? '#7c3aed' : 'var(--text-muted)',
                  fontSize: 11, cursor: 'pointer',
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Error */}
        {error && (
          <div style={{
            background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)',
            borderRadius: 12, padding: '12px 16px', marginBottom: 20,
            display: 'flex', alignItems: 'center', gap: 8, color: '#f87171', fontSize: 13,
          }}>
            <AlertTriangle size={15} />
            {error}
          </div>
        )}

        {/* Loading */}
        {loading && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: 60, gap: 12 }}>
            <div style={{
              width: 36, height: 36, borderRadius: '50%',
              border: '3px solid var(--border-color)', borderTopColor: '#7c3aed',
              animation: 'spin 1s linear infinite',
            }} />
            <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              Analyzing satellite visibility... this may take a moment
            </span>
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
          </div>
        )}

        {/* Results */}
        {!loading && data && (
          <>
            {/* Location badge */}
            <div style={{
              display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20,
              fontSize: 13, color: 'var(--text-muted)',
            }}>
              <MapPin size={14} />
              Showing coverage for <strong style={{ color: 'var(--text-primary)' }}>{data.location.lat}°, {data.location.lon}°</strong>
              <span style={{ fontSize: 11 }}>· analyzed at {new Date(data.timestamp).toLocaleTimeString()}</span>
            </div>

            {/* Summary Scorecards */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(260px, 1fr))',
              gap: 12, marginBottom: 24,
            }}>
              {CONSTELLATION_ORDER.map(cid => {
                const c = data.constellations[cid];
                if (!c) return null;
                const isSelected = selectedConstellation === cid;
                return (
                  <div
                    key={cid}
                    onClick={() => setSelectedConstellation(isSelected ? null : cid)}
                    style={{
                      background: 'var(--bg-card)',
                      border: isSelected ? `2px solid ${c.color}` : '1px solid var(--border-color)',
                      borderRadius: 14, padding: 18, cursor: 'pointer',
                      transition: 'all 0.15s',
                    }}
                  >
                    {/* Header */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{
                          width: 10, height: 10, borderRadius: '50%', background: c.color, flexShrink: 0,
                        }} />
                        <div>
                          <div style={{ fontSize: 15, fontWeight: 600 }}>{c.name}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{c.operator}</div>
                        </div>
                      </div>
                      {/* Signal score badge */}
                      <div style={{
                        padding: '4px 10px', borderRadius: 8,
                        background: `${scoreColor(c.signal_quality_score)}18`,
                        color: scoreColor(c.signal_quality_score),
                        fontSize: 13, fontWeight: 700,
                      }}>
                        {c.signal_quality_score}
                      </div>
                    </div>

                    {/* Stats */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      <div>
                        <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Visible Now</div>
                        <div style={{ fontSize: 18, fontWeight: 700, color: c.visible_now > 0 ? '#22c55e' : '#ef4444' }}>
                          {c.visible_now}
                          <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--text-muted)' }}> / {c.total_in_constellation}</span>
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Best Elevation</div>
                        <div style={{ fontSize: 18, fontWeight: 700 }}>
                          {c.best_elevation_deg !== null ? `${c.best_elevation_deg}°` : '—'}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Signal Quality</div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: scoreColor(c.signal_quality_score) }}>
                          {scoreLabel(c.signal_quality_score)}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Altitude</div>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>{c.altitude_km.toLocaleString()} km</div>
                      </div>
                    </div>

                    {/* Mini timeline sparkline */}
                    {c.timeline_24h.length > 0 && (
                      <div style={{ marginTop: 12 }}>
                        <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 4 }}>24h Coverage</div>
                        <div style={{ display: 'flex', gap: 1, height: 20, alignItems: 'flex-end' }}>
                          {c.timeline_24h.map((t, i) => {
                            const maxV = Math.max(1, ...c.timeline_24h.map(x => x.visible_count));
                            const h = Math.max(2, (t.visible_count / maxV) * 20);
                            return (
                              <div key={i} style={{
                                flex: 1, height: h, borderRadius: 1,
                                background: t.visible_count > 0 ? c.color : 'rgba(239,68,68,0.4)',
                                opacity: t.visible_count > 0 ? 0.7 : 0.5,
                              }} />
                            );
                          })}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 8, color: 'var(--text-muted)', marginTop: 2 }}>
                          <span>00:00</span>
                          <span>12:00</span>
                          <span>24:00</span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Expanded Constellation Detail */}
            {selected && selectedConstellation && (
              <ConstellationDetail
                cid={selectedConstellation}
                data={selected}
                isMobile={isMobile}
              />
            )}
          </>
        )}

        {/* Empty state */}
        {!loading && !data && !error && (
          <div style={{
            background: 'var(--bg-card)', border: '1px solid var(--border-color)',
            borderRadius: 16, padding: isMobile ? '40px 20px' : '60px 40px',
            textAlign: 'center',
          }}>
            <Satellite size={48} style={{ opacity: 0.2, marginBottom: 16 }} />
            <h2 style={{ fontSize: 18, fontWeight: 600, margin: '0 0 8px 0' }}>
              Enter a location to begin
            </h2>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0, maxWidth: 400, marginInline: 'auto' }}>
              Pick a city from the presets, use your current location, or enter coordinates to see which satellite constellations cover that area.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Constellation Detail Panel ───────────────────────────────────────────

function ConstellationDetail({ cid, data, isMobile }: {
  cid: string;
  data: ConstellationResult;
  isMobile: boolean;
}) {
  return (
    <div style={{
      background: 'var(--bg-card)', border: `1px solid ${data.color}40`,
      borderRadius: 16, padding: 24, marginBottom: 24,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
        <div style={{ width: 12, height: 12, borderRadius: '50%', background: data.color }} />
        <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>{data.name}</h2>
        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>— {data.operator}</span>
      </div>

      {/* Visible Satellites Table */}
      {data.visible_satellites.length > 0 ? (
        <div style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
            <Zap size={14} color={data.color} />
            <span style={{ fontSize: 14, fontWeight: 600 }}>
              Visible Satellites ({data.visible_now})
            </span>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <th style={thStyle}>Satellite</th>
                  <th style={thStyle}>Elevation</th>
                  <th style={thStyle}>Distance</th>
                  <th style={thStyle}>Slant Range</th>
                  <th style={thStyle}>Path Loss</th>
                </tr>
              </thead>
              <tbody>
                {data.visible_satellites.map((sat, i) => (
                  <tr key={i} style={{
                    borderBottom: '1px solid var(--border-color)',
                    background: i % 2 === 0 ? 'transparent' : 'var(--bg-secondary)',
                  }}>
                    <td style={tdStyle}>
                      <span style={{ fontWeight: 500 }}>{sat.name.length > 30 ? sat.name.slice(0, 30) + '...' : sat.name}</span>
                    </td>
                    <td style={tdStyle}>
                      <span style={{
                        color: sat.elevation_deg > 45 ? '#22c55e' : sat.elevation_deg > 20 ? '#eab308' : '#f97316',
                        fontWeight: 600,
                      }}>
                        {sat.elevation_deg}°
                      </span>
                    </td>
                    <td style={tdStyle}>{sat.distance_km.toLocaleString()} km</td>
                    <td style={tdStyle}>{sat.slant_range_km.toLocaleString()} km</td>
                    <td style={tdStyle}>{sat.path_loss_db} dB</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div style={{
          padding: '20px', textAlign: 'center', color: 'var(--text-muted)',
          fontSize: 13, marginBottom: 24,
          background: 'rgba(239,68,68,0.05)', borderRadius: 10,
        }}>
          No satellites currently visible from this location for {data.name}.
        </div>
      )}

      {/* 24h Timeline */}
      {data.timeline_24h.length > 0 && (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
            <Clock size={14} color={data.color} />
            <span style={{ fontSize: 14, fontWeight: 600 }}>24-Hour Visibility Timeline</span>
          </div>
          <div style={{
            background: 'var(--bg-secondary)', borderRadius: 12, padding: 16,
          }}>
            <div style={{ display: 'flex', gap: 2, height: 80, alignItems: 'flex-end' }}>
              {data.timeline_24h.map((t, i) => {
                const maxV = Math.max(1, ...data.timeline_24h.map(x => x.visible_count));
                const h = Math.max(3, (t.visible_count / maxV) * 80);
                return (
                  <div
                    key={i}
                    title={`${formatTime(t.t_minutes)}: ${t.visible_count} satellites visible`}
                    style={{
                      flex: 1, height: h, borderRadius: '2px 2px 0 0',
                      background: t.visible_count > 0
                        ? `linear-gradient(180deg, ${data.color}, ${data.color}88)`
                        : 'rgba(239,68,68,0.3)',
                      cursor: 'pointer',
                      transition: 'height 0.2s',
                    }}
                  />
                );
              })}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>
              <span>00:00 UTC</span>
              <span>06:00</span>
              <span>12:00</span>
              <span>18:00</span>
              <span>24:00</span>
            </div>
            {/* Stats row */}
            <div style={{ display: 'flex', gap: 20, marginTop: 12, fontSize: 12, color: 'var(--text-muted)', flexWrap: 'wrap' }}>
              <span>Min visible: <strong style={{ color: 'var(--text-primary)' }}>{Math.min(...data.timeline_24h.map(t => t.visible_count))}</strong></span>
              <span>Max visible: <strong style={{ color: 'var(--text-primary)' }}>{Math.max(...data.timeline_24h.map(t => t.visible_count))}</strong></span>
              <span>Avg visible: <strong style={{ color: 'var(--text-primary)' }}>{Math.round(data.timeline_24h.reduce((s, t) => s + t.visible_count, 0) / data.timeline_24h.length)}</strong></span>
              {data.timeline_24h.some(t => t.visible_count === 0) && (
                <span style={{ color: '#ef4444' }}>
                  Coverage gaps: {data.timeline_24h.filter(t => t.visible_count === 0).length} intervals
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const thStyle: React.CSSProperties = {
  padding: '10px 14px', textAlign: 'left', fontWeight: 600,
  fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px',
};

const tdStyle: React.CSSProperties = {
  padding: '9px 14px',
};
