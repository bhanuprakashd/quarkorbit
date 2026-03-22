'use client';

import { useState, useEffect, useMemo } from 'react';
import { Telescope, MapPin, Loader2, Cloud, Eye, Clock, Filter } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

/* ── types ── */
interface DeepSkyObject {
  id: string;
  ra: number;
  dec: number;
  mag: number;
  type: string;
  name: string;
  constellation: string;
  size: number;
  altitude: number;
  azimuth: number;
  direction: string;
  transit_time: string;
  visibility_score: number;
}

interface HourlyWeather {
  time: string;
  cloud_cover: number;
  visibility_m: number;
  temperature_c: number;
  humidity: number;
  wind_km_h: number;
}

interface Weather {
  condition: string;
  avg_cloud_cover: number;
  tonight_hourly: HourlyWeather[];
}

interface StarWhisperData {
  objects: DeepSkyObject[];
  total_visible: number;
  observer: { lat: number; lon: number };
  computed_for: string;
  weather: Weather;
}

/* ── constants ── */
const TYPE_COLORS: Record<string, string> = {
  galaxy: '#7c3aed',
  nebula: '#ef4444',
  open_cluster: '#22c55e',
  globular_cluster: '#f59e0b',
  planetary_nebula: '#1e90ff',
  supernova_remnant: '#ff6600',
};

const TYPE_LABELS: Record<string, string> = {
  galaxy: 'Galaxy',
  nebula: 'Nebula',
  open_cluster: 'Open Cluster',
  globular_cluster: 'Globular Cluster',
  planetary_nebula: 'Planetary Nebula',
  supernova_remnant: 'Supernova Remnant',
};

const FILTER_OPTIONS: { label: string; value: string }[] = [
  { label: 'All', value: 'all' },
  { label: 'Galaxies', value: 'galaxy' },
  { label: 'Nebulae', value: 'nebula' },
  { label: 'Clusters', value: 'cluster' },
  { label: 'Planetary Nebulae', value: 'planetary_nebula' },
];

const CONDITION_COLORS: Record<string, string> = {
  excellent: '#22c55e',
  good: '#84cc16',
  fair: '#f59e0b',
  poor: '#ef4444',
  overcast: '#6b7280',
};

/* ── helpers ── */
function scoreColor(score: number): string {
  if (score > 70) return '#22c55e';
  if (score > 40) return '#eab308';
  return '#ef4444';
}

function matchesFilter(type: string, filter: string): boolean {
  if (filter === 'all') return true;
  if (filter === 'cluster') return type === 'open_cluster' || type === 'globular_cluster';
  return type === filter;
}

/* ── component ── */
export default function StarWhisperPage() {
  const isMobile = useIsMobile();

  const [lat, setLat] = useState('');
  const [lon, setLon] = useState('');
  const [data, setData] = useState<StarWhisperData | null>(null);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState('all');

  /* fetch data */
  const fetchData = async (latitude: string, longitude: string) => {
    if (!latitude || !longitude) return;
    setLoading(true);
    setError(null);
    try {
      const r = await fetch(`/api/starwhisper?lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}`);
      if (!r.ok) {
        setError(`Server error (${r.status}). Please try again.`);
        return;
      }
      const json = await r.json();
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
  };

  /* geolocate */
  const handleGeolocate = () => {
    if (!navigator.geolocation) {
      setError('Geolocation not supported by your browser');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const la = pos.coords.latitude.toFixed(2);
        const lo = pos.coords.longitude.toFixed(2);
        setLat(la);
        setLon(lo);
        setLocating(false);
        fetchData(la, lo);
      },
      (err) => {
        setLocating(false);
        if (err.code === 1) {
          // User denied — fall back to a default location
          setError('Location access denied. Using default location — enter your coordinates manually for accurate results.');
          const defaultLat = '28.61';
          const defaultLon = '77.21';
          setLat(defaultLat);
          setLon(defaultLon);
          fetchData(defaultLat, defaultLon);
        } else {
          setError(`Location error: ${err.message}. Enter coordinates manually below.`);
        }
      },
      { timeout: 10000 }
    );
  };

  /* filtered + sorted objects */
  const objects = useMemo(() => {
    if (!data) return [];
    return data.objects
      .filter((o) => matchesFilter(o.type, filter))
      .sort((a, b) => b.visibility_score - a.visibility_score);
  }, [data, filter]);

  /* ── styles ── */
  const card: React.CSSProperties = {
    background: 'var(--card, #18181b)',
    border: '1px solid var(--border, #27272a)',
    borderRadius: 12,
    padding: isMobile ? 14 : 18,
  };

  return (
    <div style={{ paddingTop: '100px', minHeight: '100vh', background: 'var(--background, #09090b)', color: 'var(--foreground, #fafafa)' }}>
      <div style={{ maxWidth: 900, margin: '0 auto', padding: isMobile ? '16px 12px' : '24px 20px' }}>

        {/* ── header ── */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
          <Telescope size={28} color="#7c3aed" />
          <h1 style={{ fontSize: isMobile ? 22 : 28, fontWeight: 700, margin: 0 }}>StarWhisper-Lite</h1>
        </div>
        <p style={{ color: 'var(--muted-foreground, #a1a1aa)', fontSize: 14, marginBottom: 24, marginTop: 0 }}>
          Tonight&apos;s best deep-sky objects for your location
        </p>

        {/* ── location input ── */}
        <div style={{ ...card, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 20 }}>
          <input
            type="text"
            placeholder="Latitude"
            value={lat}
            onChange={(e) => setLat(e.target.value)}
            style={{
              flex: '1 1 100px',
              minWidth: 90,
              padding: '8px 12px',
              borderRadius: 8,
              border: '1px solid var(--border, #27272a)',
              background: 'var(--background, #09090b)',
              color: 'inherit',
              fontSize: 14,
            }}
          />
          <input
            type="text"
            placeholder="Longitude"
            value={lon}
            onChange={(e) => setLon(e.target.value)}
            style={{
              flex: '1 1 100px',
              minWidth: 90,
              padding: '8px 12px',
              borderRadius: 8,
              border: '1px solid var(--border, #27272a)',
              background: 'var(--background, #09090b)',
              color: 'inherit',
              fontSize: 14,
            }}
          />
          <button
            onClick={() => fetchData(lat, lon)}
            disabled={loading || !lat || !lon}
            style={{
              padding: '8px 16px',
              borderRadius: 8,
              border: 'none',
              background: '#7c3aed',
              color: '#fff',
              fontWeight: 600,
              fontSize: 14,
              cursor: 'pointer',
              opacity: loading || !lat || !lon ? 0.5 : 1,
            }}
          >
            {loading ? <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} /> : 'Observe'}
          </button>
          <button
            onClick={handleGeolocate}
            disabled={locating}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 14px',
              borderRadius: 8,
              border: '1px solid var(--border, #27272a)',
              background: 'transparent',
              color: 'var(--foreground, #fafafa)',
              fontSize: 13,
              cursor: 'pointer',
              opacity: locating ? 0.5 : 1,
            }}
          >
            <MapPin size={14} />
            {locating ? 'Locating...' : 'Use My Location'}
          </button>
        </div>

        {/* ── error ── */}
        {error && (
          <div style={{ ...card, borderColor: '#ef4444', color: '#ef4444', marginBottom: 20, fontSize: 14 }}>
            {error}
          </div>
        )}

        {/* ── loading ── */}
        {loading && (
          <div style={{ textAlign: 'center', padding: 40 }}>
            <Loader2 size={32} color="#7c3aed" style={{ animation: 'spin 1s linear infinite' }} />
            <p style={{ color: 'var(--muted-foreground, #a1a1aa)', marginTop: 12, fontSize: 14 }}>Scanning tonight&apos;s sky...</p>
          </div>
        )}

        {data && !loading && (
          <>
            {/* ── weather summary ── */}
            <div style={{ ...card, marginBottom: 20 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 14, marginBottom: data.weather.tonight_hourly?.length ? 16 : 0 }}>
                <Cloud size={18} color="#a1a1aa" />
                <span
                  style={{
                    padding: '3px 10px',
                    borderRadius: 20,
                    fontSize: 12,
                    fontWeight: 600,
                    textTransform: 'capitalize',
                    background: CONDITION_COLORS[data.weather.condition] ?? '#6b7280',
                    color: '#fff',
                  }}
                >
                  {data.weather.condition}
                </span>
                <span style={{ fontSize: 13, color: 'var(--muted-foreground, #a1a1aa)' }}>
                  Cloud cover: {data.weather.avg_cloud_cover}%
                </span>
                {data.weather.tonight_hourly?.[0] && (
                  <span style={{ fontSize: 13, color: 'var(--muted-foreground, #a1a1aa)' }}>
                    {data.weather.tonight_hourly[0].temperature_c}°C
                  </span>
                )}
                <span style={{ fontSize: 13, color: 'var(--muted-foreground, #a1a1aa)', marginLeft: 'auto' }}>
                  {data.total_visible} objects visible
                </span>
              </div>

              {/* ── weather timeline ── */}
              {data.weather.tonight_hourly?.length > 0 && (
                <div>
                  <div style={{ fontSize: 11, color: 'var(--muted-foreground, #a1a1aa)', marginBottom: 6 }}>Cloud cover tonight</div>
                  <div style={{ display: 'flex', gap: 2, height: 32, alignItems: 'flex-end' }}>
                    {data.weather.tonight_hourly.map((h, i) => {
                      const pct = h.cloud_cover;
                      const barColor = pct > 70 ? '#ef4444' : pct > 40 ? '#eab308' : '#22c55e';
                      return (
                        <div
                          key={i}
                          title={`${h.time} — ${pct}% clouds, ${h.temperature_c}°C`}
                          style={{
                            flex: 1,
                            background: barColor,
                            opacity: 0.8,
                            borderRadius: '3px 3px 0 0',
                            height: `${Math.max(pct, 4)}%`,
                            minHeight: 2,
                            cursor: 'default',
                          }}
                        />
                      );
                    })}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 3 }}>
                    <span style={{ fontSize: 10, color: 'var(--muted-foreground, #a1a1aa)' }}>
                      {data.weather.tonight_hourly[0]?.time}
                    </span>
                    <span style={{ fontSize: 10, color: 'var(--muted-foreground, #a1a1aa)' }}>
                      {data.weather.tonight_hourly[data.weather.tonight_hourly.length - 1]?.time}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* ── filter pills ── */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 18 }}>
              <Filter size={14} color="#a1a1aa" style={{ alignSelf: 'center' }} />
              {FILTER_OPTIONS.map((f) => (
                <button
                  key={f.value}
                  onClick={() => setFilter(f.value)}
                  style={{
                    padding: '5px 14px',
                    borderRadius: 20,
                    border: filter === f.value ? '1px solid #7c3aed' : '1px solid var(--border, #27272a)',
                    background: filter === f.value ? 'rgba(124,58,237,0.15)' : 'transparent',
                    color: filter === f.value ? '#a78bfa' : 'var(--muted-foreground, #a1a1aa)',
                    fontSize: 13,
                    fontWeight: 500,
                    cursor: 'pointer',
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* ── object list ── */}
            {objects.length === 0 && (
              <p style={{ color: 'var(--muted-foreground, #a1a1aa)', textAlign: 'center', padding: 24, fontSize: 14 }}>
                No objects match this filter.
              </p>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {objects.map((obj) => (
                <div key={obj.id} style={card}>
                  {/* top row: ID + name + type badge */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                    <span style={{ fontWeight: 700, fontSize: 16 }}>{obj.id}</span>
                    {obj.name && <span style={{ fontSize: 14, color: 'var(--muted-foreground, #a1a1aa)' }}>{obj.name}</span>}
                    <span
                      style={{
                        marginLeft: 'auto',
                        padding: '2px 10px',
                        borderRadius: 20,
                        fontSize: 11,
                        fontWeight: 600,
                        background: TYPE_COLORS[obj.type] ?? '#6b7280',
                        color: '#fff',
                      }}
                    >
                      {TYPE_LABELS[obj.type] ?? obj.type}
                    </span>
                  </div>

                  {/* visibility bar */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                    <Eye size={14} color={scoreColor(obj.visibility_score)} />
                    <div
                      style={{
                        flex: 1,
                        height: 8,
                        background: 'var(--border, #27272a)',
                        borderRadius: 4,
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          width: `${obj.visibility_score}%`,
                          height: '100%',
                          background: scoreColor(obj.visibility_score),
                          borderRadius: 4,
                          transition: 'width 0.4s ease',
                        }}
                      />
                    </div>
                    <span style={{ fontSize: 13, fontWeight: 600, minWidth: 28, textAlign: 'right' }}>
                      {obj.visibility_score}
                    </span>
                  </div>

                  {/* detail row */}
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: isMobile ? 8 : 16,
                      fontSize: 13,
                      color: 'var(--muted-foreground, #a1a1aa)',
                    }}
                  >
                    <span>{obj.altitude}° alt, {obj.azimuth}° {obj.direction}</span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Clock size={12} /> {obj.transit_time}
                    </span>
                    <span
                      style={{
                        padding: '1px 8px',
                        borderRadius: 8,
                        border: '1px solid var(--border, #27272a)',
                        fontSize: 11,
                      }}
                    >
                      {obj.constellation}
                    </span>
                    <span>mag {obj.mag}</span>
                    {obj.size > 0 && <span>{obj.size}&prime;</span>}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* ── empty state ── */}
        {!data && !loading && !error && (
          <div style={{ textAlign: 'center', padding: 48, color: 'var(--muted-foreground, #a1a1aa)' }}>
            <Telescope size={48} color="#7c3aed" style={{ opacity: 0.4, marginBottom: 12 }} />
            <p style={{ fontSize: 15 }}>Enter your coordinates or use your location to see tonight&apos;s sky.</p>
          </div>
        )}
      </div>

      {/* spin keyframes */}
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
