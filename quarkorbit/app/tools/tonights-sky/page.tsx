'use client';

import { useState, useCallback } from 'react';
import { Loader2, Star, MapPin, Moon, Eye, EyeOff, CloudLightning, AlertTriangle } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

interface MoonData {
  phase_name: string;
  illumination_pct: number;
  rise: string;
  set: string;
}

interface Planet {
  name: string;
  altitude_deg: number;
  azimuth_deg: number;
  magnitude: number;
  constellation: string;
  visible: boolean;
}

interface MeteorShower {
  name: string;
  peak_date: string;
  rate_per_hour: number;
  status: string;
}

interface SkyResponse {
  location: string;
  date: string;
  sunset: string;
  sunrise: string;
  darkness_start: string;
  moon: MoonData;
  planets: Planet[];
  meteor_showers: MeteorShower[];
  aurora_probability: number;
  highlights: string[];
}

const PRESET_CITIES = [
  { label: 'New York', lat: 40.7128, lon: -74.006 },
  { label: 'London', lat: 51.5074, lon: -0.1278 },
  { label: 'Tokyo', lat: 35.6762, lon: 139.6503 },
  { label: 'Mumbai', lat: 19.076, lon: 72.8777 },
  { label: 'Sydney', lat: -33.8688, lon: 151.2093 },
];

export default function TonightsSkyPage() {
  const isMobile = useIsMobile();
  const [lat, setLat] = useState('');
  const [lon, setLon] = useState('');
  const [data, setData] = useState<SkyResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [geoLoading, setGeoLoading] = useState(false);

  const fetchSky = useCallback(async (latitude: string, longitude: string) => {
    if (!latitude || !longitude) return;
    setLoading(true);
    setError(null);
    setData(null);
    try {
      const res = await fetch(`/api/tonights-sky?lat=${latitude}&lon=${longitude}`);
      if (!res.ok) throw new Error(`Server error (${res.status})`);
      const json = await res.json();
      if (json.error) {
        setError(json.error);
      } else {
        setData(json);
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation not supported by your browser');
      return;
    }
    setGeoLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const la = pos.coords.latitude.toFixed(4);
        const lo = pos.coords.longitude.toFixed(4);
        setLat(la);
        setLon(lo);
        setGeoLoading(false);
        fetchSky(la, lo);
      },
      (err) => {
        setError(`Location error: ${err.message}`);
        setGeoLoading(false);
      }
    );
  };

  const selectCity = (city: typeof PRESET_CITIES[0]) => {
    const la = String(city.lat);
    const lo = String(city.lon);
    setLat(la);
    setLon(lo);
    fetchSky(la, lo);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchSky(lat, lon);
  };

  return (
    <div style={{ paddingTop: '100px', minHeight: '100vh', background: 'var(--bg-primary)' }}>
      <div style={{ maxWidth: '960px', margin: '0 auto', padding: isMobile ? '16px 12px' : '24px 24px' }}>

        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px',
        }}>
          <div style={{
            width: '48px', height: '48px', borderRadius: '14px',
            background: 'linear-gradient(135deg, rgba(99,102,241,0.2), rgba(168,85,247,0.2))',
            border: '1px solid rgba(99,102,241,0.3)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}>
            <Star size={24} color="#818cf8" />
          </div>
          <div>
            <h1 style={{ fontSize: isMobile ? '18px' : '22px', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
              Tonight&apos;s Sky
            </h1>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
              Personalized nightly sky briefing for your location
            </p>
          </div>
        </div>

        {/* Location Input */}
        <div style={{
          background: 'var(--bg-card)', borderRadius: '14px', padding: isMobile ? '16px' : '20px',
          border: '1px solid var(--border-color)', marginBottom: '20px',
        }}>
          <form onSubmit={handleSubmit} style={{
            display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'flex-end',
          }}>
            <div style={{ flex: '1 1 120px', minWidth: '100px' }}>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Latitude</label>
              <input
                type="number" step="any" value={lat} onChange={e => setLat(e.target.value)}
                placeholder="40.7128"
                style={{
                  width: '100%', padding: '10px 12px', borderRadius: '8px',
                  border: '1px solid var(--border-color)', background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)', fontSize: '13px', outline: 'none',
                }}
              />
            </div>
            <div style={{ flex: '1 1 120px', minWidth: '100px' }}>
              <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Longitude</label>
              <input
                type="number" step="any" value={lon} onChange={e => setLon(e.target.value)}
                placeholder="-74.006"
                style={{
                  width: '100%', padding: '10px 12px', borderRadius: '8px',
                  border: '1px solid var(--border-color)', background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)', fontSize: '13px', outline: 'none',
                }}
              />
            </div>
            <button type="submit" disabled={loading || !lat || !lon} style={{
              padding: '10px 20px', borderRadius: '8px', border: 'none',
              background: (!lat || !lon) ? 'var(--bg-tertiary)' : 'linear-gradient(135deg, #6366f1, #a855f7)',
              color: '#fff', fontSize: '13px', fontWeight: 600, cursor: (!lat || !lon) ? 'not-allowed' : 'pointer',
              whiteSpace: 'nowrap',
            }}>
              {loading ? 'Loading...' : 'View Sky'}
            </button>
            <button type="button" onClick={useMyLocation} disabled={geoLoading} style={{
              padding: '10px 16px', borderRadius: '8px',
              border: '1px solid var(--border-color)', background: 'var(--bg-secondary)',
              color: 'var(--text-primary)', fontSize: '13px', cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap',
            }}>
              <MapPin size={14} />
              {geoLoading ? 'Locating...' : 'Use My Location'}
            </button>
          </form>

          {/* Preset Cities */}
          <div style={{ display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' }}>
            {PRESET_CITIES.map(city => (
              <button key={city.label} onClick={() => selectCity(city)} style={{
                padding: '6px 14px', borderRadius: '20px', border: 'none',
                background: 'var(--bg-secondary)', color: 'var(--text-muted)',
                fontSize: '12px', cursor: 'pointer', transition: 'all 0.2s',
              }}>
                {city.label}
              </button>
            ))}
          </div>
        </div>

        {/* Loading */}
        {loading && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '64px 0', gap: '12px' }}>
            <Loader2 size={24} style={{ animation: 'spin 1s linear infinite', color: '#818cf8' }} />
            <span style={{ color: 'var(--text-muted)', fontSize: '14px' }}>Scanning the sky...</span>
          </div>
        )}

        {/* Error */}
        {error && !loading && (
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            padding: '48px 16px', gap: '12px', color: '#ef4444',
          }}>
            <AlertTriangle size={28} />
            <div style={{ fontSize: '14px' }}>{error}</div>
            <button onClick={() => fetchSky(lat, lon)} style={{
              padding: '8px 20px', borderRadius: '8px', border: '1px solid #ef4444',
              background: 'transparent', color: '#ef4444', cursor: 'pointer', fontSize: '13px',
            }}>
              Retry
            </button>
          </div>
        )}

        {/* Results */}
        {data && !loading && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

            {/* Location & Times Badge */}
            <div style={{
              display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center',
              padding: '14px 18px', borderRadius: '12px',
              background: 'linear-gradient(135deg, rgba(99,102,241,0.08), rgba(168,85,247,0.08))',
              border: '1px solid rgba(99,102,241,0.2)',
            }}>
              <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '14px' }}>
                {data.location || `${lat}, ${lon}`}
              </span>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{data.date}</span>
              <span style={{ fontSize: '12px', color: '#f59e0b' }}>Sunset: {data.sunset}</span>
              <span style={{ fontSize: '12px', color: '#60a5fa' }}>Sunrise: {data.sunrise}</span>
              {data.darkness_start && (
                <span style={{ fontSize: '12px', color: '#a78bfa' }}>Dark: {data.darkness_start}</span>
              )}
            </div>

            {/* Moon Card */}
            {data.moon && (
              <div style={{
                background: 'var(--bg-card)', borderRadius: '14px', padding: '18px 20px',
                border: '1px solid var(--border-color)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
                  <Moon size={18} color="#fbbf24" />
                  <span style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-primary)' }}>Moon</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : '1fr 1fr 1fr 1fr', gap: '12px' }}>
                  <div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Phase</div>
                    <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>{data.moon.phase_name}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Illumination</div>
                    <div style={{ fontSize: '14px', fontWeight: 600, color: '#fbbf24' }}>
                      {data.moon.illumination_pct != null ? `${data.moon.illumination_pct.toFixed(0)}%` : 'N/A'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Moonrise</div>
                    <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>{data.moon.rise || 'N/A'}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Moonset</div>
                    <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>{data.moon.set || 'N/A'}</div>
                  </div>
                </div>
              </div>
            )}

            {/* Planets Grid */}
            {data.planets && data.planets.length > 0 && (
              <div>
                <h2 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '12px' }}>
                  Planets
                </h2>
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(200px, 1fr))',
                  gap: '10px',
                }}>
                  {data.planets.map(planet => (
                    <div key={planet.name} style={{
                      background: 'var(--bg-card)', borderRadius: '12px', padding: '14px 16px',
                      border: `1px solid ${planet.visible ? 'rgba(34,197,94,0.3)' : 'var(--border-color)'}`,
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                        <span style={{ fontWeight: 700, fontSize: '14px', color: 'var(--text-primary)' }}>{planet.name}</span>
                        <span style={{
                          display: 'flex', alignItems: 'center', gap: '4px',
                          fontSize: '11px', fontWeight: 600,
                          color: planet.visible ? '#22c55e' : '#ef4444',
                        }}>
                          {planet.visible ? <Eye size={12} /> : <EyeOff size={12} />}
                          {planet.visible ? 'Visible' : 'Below Horizon'}
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        <div style={{ background: 'var(--bg-secondary)', borderRadius: '6px', padding: '4px 10px', fontSize: '11px' }}>
                          <span style={{ color: 'var(--text-muted)' }}>Alt: </span>
                          <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                            {planet.altitude_deg != null ? `${planet.altitude_deg.toFixed(1)}°` : 'N/A'}
                          </span>
                        </div>
                        <div style={{ background: 'var(--bg-secondary)', borderRadius: '6px', padding: '4px 10px', fontSize: '11px' }}>
                          <span style={{ color: 'var(--text-muted)' }}>Mag: </span>
                          <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                            {planet.magnitude != null ? planet.magnitude.toFixed(1) : 'N/A'}
                          </span>
                        </div>
                        <div style={{ background: 'var(--bg-secondary)', borderRadius: '6px', padding: '4px 10px', fontSize: '11px' }}>
                          <span style={{ color: 'var(--text-muted)' }}>In: </span>
                          <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{planet.constellation || 'N/A'}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Meteor Showers */}
            {data.meteor_showers && data.meteor_showers.length > 0 && (
              <div>
                <h2 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '12px' }}>
                  Meteor Showers
                </h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {data.meteor_showers.map(shower => (
                    <div key={shower.name} style={{
                      background: 'var(--bg-card)', borderRadius: '12px', padding: '14px 16px',
                      border: '1px solid var(--border-color)',
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      flexWrap: 'wrap', gap: '8px',
                    }}>
                      <div>
                        <span style={{ fontWeight: 600, fontSize: '14px', color: 'var(--text-primary)' }}>{shower.name}</span>
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)', marginLeft: '12px' }}>
                          Peak: {shower.peak_date}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                        <span style={{ fontSize: '12px', color: '#fbbf24', fontWeight: 600 }}>
                          {shower.rate_per_hour != null ? `~${shower.rate_per_hour}/hr` : 'N/A'}
                        </span>
                        <span style={{
                          fontSize: '11px', fontWeight: 600, padding: '3px 10px', borderRadius: '10px',
                          background: shower.status === 'active' ? 'rgba(34,197,94,0.15)' : 'var(--bg-secondary)',
                          color: shower.status === 'active' ? '#22c55e' : 'var(--text-muted)',
                        }}>
                          {shower.status || 'Unknown'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Aurora Probability */}
            {data.aurora_probability != null && data.aurora_probability > 0 && (
              <div style={{
                background: 'var(--bg-card)', borderRadius: '14px', padding: '18px 20px',
                border: '1px solid rgba(34,197,94,0.2)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
                  <CloudLightning size={18} color="#22c55e" />
                  <span style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-primary)' }}>Aurora Probability</span>
                </div>
                <div style={{ position: 'relative', height: '10px', borderRadius: '5px', background: 'var(--bg-secondary)' }}>
                  <div style={{
                    position: 'absolute', top: 0, left: 0, height: '100%',
                    width: `${Math.min(data.aurora_probability * 100, 100)}%`,
                    borderRadius: '5px',
                    background: 'linear-gradient(90deg, #22c55e, #10b981)',
                    transition: 'width 0.5s',
                  }} />
                </div>
                <div style={{ fontSize: '13px', fontWeight: 600, color: '#22c55e', marginTop: '8px' }}>
                  {(data.aurora_probability * 100).toFixed(0)}%
                </div>
              </div>
            )}

            {/* AI Highlights */}
            {data.highlights && data.highlights.length > 0 && (
              <div style={{
                background: 'var(--bg-card)', borderRadius: '14px', padding: '18px 20px',
                border: '1px solid rgba(168,85,247,0.2)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
                  <Star size={18} color="#a855f7" />
                  <span style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-primary)' }}>AI Highlights</span>
                </div>
                <ul style={{ margin: 0, paddingLeft: '20px' }}>
                  {data.highlights.map((h, i) => (
                    <li key={i} style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '6px', lineHeight: 1.6 }}>
                      {h}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
