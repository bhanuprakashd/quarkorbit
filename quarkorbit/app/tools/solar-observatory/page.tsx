'use client';

import { useState, useEffect, useCallback } from 'react';
import { Sun, Wind, Zap, Activity, RefreshCw, Loader2, AlertTriangle, MapPin } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

interface SolarData {
  images: { id: string; name: string; description: string; url: string; wavelength: string; instrument: string }[];
  weather: { solar_wind_speed: number; solar_wind_unit: string; solar_flux: number; kp_index: number; xray_class: string; sunspot_number: number };
  active_regions: { region_number: number; latitude: number; longitude: number; area: number; num_spots: number; mag_class: string }[];
  cached_at: string;
}

const ACCENT = '#f59e0b';

function windColor(speed: number): string {
  if (speed < 400) return '#22c55e';
  if (speed <= 600) return '#f59e0b';
  return '#ef4444';
}

function kpColor(kp: number): string {
  if (kp <= 3) return '#22c55e';
  if (kp <= 5) return '#f59e0b';
  if (kp <= 7) return '#f97316';
  return '#ef4444';
}

function xrayColor(cls: string): string {
  const c = cls?.charAt(0).toUpperCase();
  if (c === 'X') return '#ef4444';
  if (c === 'M') return '#f97316';
  if (c === 'C') return '#f59e0b';
  if (c === 'B') return '#22c55e';
  return '#6b7280';
}

function formatDate(dateStr: string): string {
  try {
    return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch { return dateStr; }
}

export default function SolarObservatoryPage() {
  const isMobile = useIsMobile();
  const [data, setData] = useState<SolarData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const fetchData = useCallback(async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const r = await fetch('/api/solar-observatory');
      if (!r.ok) throw new Error(`Server error (${r.status})`);
      const json = await r.json();
      if (json.error) setError(json.error);
      else setData(json);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(() => fetchData(true), 10 * 60 * 1000);
    return () => clearInterval(interval);
  }, [fetchData]);

  if (loading) {
    return (
      <div style={{ paddingTop: '100px', height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
        <Loader2 size={32} style={{ animation: 'spin 1s linear infinite', color: ACCENT }} />
        <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ paddingTop: '100px', height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', color: '#ef4444', gap: '16px' }}>
        <AlertTriangle size={32} />
        <div style={{ fontSize: '14px' }}>Error: {error}</div>
        <button onClick={() => fetchData()} style={{ padding: '8px 20px', borderRadius: '8px', border: '1px solid #ef4444', background: 'transparent', color: '#ef4444', cursor: 'pointer', fontSize: '13px' }}>Retry</button>
      </div>
    );
  }

  if (!data) return null;
  const { images, weather, active_regions } = data;

  const cardStyle: React.CSSProperties = {
    background: 'var(--bg-card)', borderRadius: '12px', border: '1px solid var(--border-color)', padding: '14px 16px',
  };

  return (
    <div style={{ paddingTop: '100px', minHeight: '100vh', background: 'var(--bg-primary)' }}>
      <div style={{ maxWidth: '1060px', margin: '0 auto', padding: isMobile ? '16px 12px' : '24px 24px' }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px' }}>
          <div style={{
            width: '48px', height: '48px', borderRadius: '14px',
            background: `${ACCENT}25`, border: `1px solid ${ACCENT}50`,
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}>
            <Sun size={24} color={ACCENT} />
          </div>
          <div style={{ flex: 1 }}>
            <h1 style={{ fontSize: isMobile ? '18px' : '22px', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>Solar Observatory</h1>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>Real-time Sun monitoring from SDO, SOHO, and NOAA</p>
          </div>
          <button onClick={() => fetchData(true)} disabled={refreshing} title="Refresh data" style={{
            padding: '8px', borderRadius: '8px', border: '1px solid var(--border-color)',
            background: 'var(--bg-card)', color: 'var(--text-muted)', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <RefreshCw size={16} style={refreshing ? { animation: 'spin 1s linear infinite' } : undefined} />
          </button>
        </div>

        {/* Space Weather Panel */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(5, 1fr)', gap: '10px', marginBottom: '24px' }}>
          <div style={{ ...cardStyle, textAlign: 'center' }}>
            <Wind size={16} color={windColor(weather.solar_wind_speed)} style={{ marginBottom: '6px' }} />
            <div style={{ fontSize: '20px', fontWeight: 700, color: windColor(weather.solar_wind_speed) }}>{weather.solar_wind_speed}</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Solar Wind ({weather.solar_wind_unit})</div>
          </div>
          <div style={{ ...cardStyle, textAlign: 'center' }}>
            <Activity size={16} color={ACCENT} style={{ marginBottom: '6px' }} />
            <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)' }}>{weather.solar_flux}</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Solar Flux (SFU)</div>
          </div>
          <div style={{ ...cardStyle, textAlign: 'center' }}>
            <Activity size={16} color={kpColor(weather.kp_index)} style={{ marginBottom: '6px' }} />
            <div style={{ fontSize: '20px', fontWeight: 700, color: kpColor(weather.kp_index) }}>{weather.kp_index}</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Kp Index</div>
          </div>
          <div style={{ ...cardStyle, textAlign: 'center' }}>
            <Zap size={16} color={xrayColor(weather.xray_class)} style={{ marginBottom: '6px' }} />
            <div style={{ fontSize: '20px', fontWeight: 700, color: xrayColor(weather.xray_class) }}>{weather.xray_class}</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>X-Ray Class</div>
          </div>
          <div style={{ ...cardStyle, textAlign: 'center', gridColumn: isMobile ? 'span 2' : undefined }}>
            <Sun size={16} color={ACCENT} style={{ marginBottom: '6px' }} />
            <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)' }}>{weather.sunspot_number}</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Sunspot Number</div>
          </div>
        </div>

        {/* Solar Image Grid */}
        <h2 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 14px 0' }}>Solar Imagery</h2>
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)', gap: '12px', marginBottom: '28px' }}>
          {images.map(img => (
            <div key={img.id} style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
              <div style={{ position: 'relative', width: '100%', paddingBottom: '100%', background: '#000' }}>
                <img
                  src={img.url}
                  alt={img.name}
                  loading="lazy"
                  style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'cover' }}
                />
              </div>
              <div style={{ padding: '10px 12px' }}>
                <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-primary)', marginBottom: '2px' }}>{img.name}</div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '6px', lineHeight: 1.4 }}>{img.description}</div>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '10px', padding: '2px 8px', borderRadius: '10px', background: 'var(--bg-secondary)', color: 'var(--text-muted)' }}>{img.wavelength}</span>
                  <span style={{ fontSize: '10px', padding: '2px 8px', borderRadius: '10px', background: `${ACCENT}20`, color: ACCENT }}>{img.instrument}</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Active Regions */}
        {active_regions.length > 0 && (
          <>
            <h2 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 14px 0' }}>Active Regions</h2>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)', gap: '10px', marginBottom: '24px' }}>
              {active_regions.map((ar, idx) => (
                <div key={`${ar.region_number}-${idx}`} style={{ ...cardStyle, display: 'flex', alignItems: 'center', gap: '14px' }}>
                  <div style={{
                    width: '40px', height: '40px', borderRadius: '10px',
                    background: `${ACCENT}15`, border: `1px solid ${ACCENT}30`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                  }}>
                    <MapPin size={18} color={ACCENT} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: '14px', color: 'var(--text-primary)' }}>AR {ar.region_number}</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                      Lat {ar.latitude > 0 ? '+' : ''}{ar.latitude.toFixed(1)} / Lon {ar.longitude > 0 ? '+' : ''}{ar.longitude.toFixed(1)}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    <span style={{ fontSize: '10px', padding: '2px 8px', borderRadius: '10px', background: 'var(--bg-secondary)', color: 'var(--text-muted)' }}>Area: {ar.area}</span>
                    <span style={{ fontSize: '10px', padding: '2px 8px', borderRadius: '10px', background: 'var(--bg-secondary)', color: 'var(--text-muted)' }}>Spots: {ar.num_spots}</span>
                    <span style={{ fontSize: '10px', padding: '2px 8px', borderRadius: '10px', background: `${ACCENT}20`, color: ACCENT, fontWeight: 600 }}>{ar.mag_class}</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* Footer */}
        {data.cached_at && (
          <div style={{ textAlign: 'center', padding: '24px 0 16px', fontSize: '11px', color: 'var(--text-muted)' }}>
            Last updated: {formatDate(data.cached_at)}
          </div>
        )}
      </div>
      <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
