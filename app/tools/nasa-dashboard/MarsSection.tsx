'use client';

import { useState, useEffect } from 'react';
import { Loader2, Thermometer, Wind, Gauge, Sun, X, Camera } from 'lucide-react';

interface RoverPhoto {
  id: number;
  img_src: string;
  earth_date: string;
  camera_name: string;
  camera_full_name: string;
}

interface MarsWeather {
  temperature?: { avg?: number; min?: number; max?: number };
  pressure?: { avg?: number };
  wind_speed?: { avg?: number };
  season?: string;
}

const CAMERAS = ['ALL', 'FHAZ', 'RHAZ', 'MAST', 'NAVCAM', 'CHEMCAM', 'MAHLI', 'MARDI'];

export default function MarsSection() {
  const [photos, setPhotos] = useState<RoverPhoto[]>([]);
  const [roverName, setRoverName] = useState('');
  const [weather, setWeather] = useState<MarsWeather | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCamera, setSelectedCamera] = useState('ALL');
  const [selectedPhoto, setSelectedPhoto] = useState<RoverPhoto | null>(null);

  useEffect(() => {
    Promise.all([
      fetch('/api/nasa-dashboard/mars-rover').then((r) => {
        if (!r.ok) throw new Error('Failed to fetch Mars Rover');
        return r.json();
      }),
      fetch('/api/nasa-dashboard').then((r) => {
        if (!r.ok) throw new Error('Failed to fetch dashboard');
        return r.json();
      }),
    ])
      .then(([roverData, dashData]) => {
        setPhotos(roverData.photos || []);
        setRoverName(roverData.rover || 'Curiosity');
        setWeather(dashData.marsWeather || null);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 400, color: 'var(--text-muted)' }}>
        <Loader2 size={32} style={{ animation: 'spin 1s linear infinite' }} />
        <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: 24, color: '#ef4444', background: 'var(--bg-card)', borderRadius: 12, textAlign: 'center' }}>
        Failed to load Mars data: {error}
      </div>
    );
  }

  const filteredPhotos = selectedCamera === 'ALL'
    ? photos
    : photos.filter((p) => p.camera_name === selectedCamera);

  const weatherCards = [
    {
      icon: <Thermometer size={20} />,
      label: 'Temperature',
      value: weather?.temperature?.avg != null ? `${weather.temperature.avg}°C` : 'N/A',
      sub: weather?.temperature?.min != null && weather?.temperature?.max != null
        ? `${weather.temperature.min}° / ${weather.temperature.max}°`
        : undefined,
    },
    {
      icon: <Gauge size={20} />,
      label: 'Pressure',
      value: weather?.pressure?.avg != null ? `${weather.pressure.avg} Pa` : 'N/A',
    },
    {
      icon: <Wind size={20} />,
      label: 'Wind Speed',
      value: weather?.wind_speed?.avg != null ? `${weather.wind_speed.avg} m/s` : 'N/A',
    },
    {
      icon: <Sun size={20} />,
      label: 'Season',
      value: weather?.season || 'N/A',
    },
  ];

  return (
    <section style={{ marginBottom: 32 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
        <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'linear-gradient(135deg, #dc2626, #f97316)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <span style={{ fontSize: 14 }}>&#9790;</span>
        </div>
        <h2 style={{ color: 'var(--text-primary)', fontSize: 22, fontWeight: 700, margin: 0 }}>
          Mars Exploration
        </h2>
      </div>

      {/* Weather strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 24 }}>
        {weatherCards.map((card) => (
          <div
            key={card.label}
            style={{
              background: 'linear-gradient(135deg, rgba(234,88,12,0.08), rgba(220,38,38,0.05))',
              border: '1px solid rgba(249,115,22,0.2)',
              borderRadius: 12,
              padding: '16px 18px',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#f97316' }}>
              {card.icon}
              <span style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1, color: 'var(--text-muted)' }}>
                {card.label}
              </span>
            </div>
            <div style={{ color: '#fb923c', fontSize: 22, fontWeight: 700 }}>{card.value}</div>
            {card.sub && (
              <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>{card.sub}</div>
            )}
          </div>
        ))}
      </div>

      {/* Gallery header + camera filters */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
        <h3 style={{ color: 'var(--text-primary)', fontSize: 16, fontWeight: 600, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Camera size={16} style={{ color: '#f97316' }} />
          {roverName} Rover Gallery
        </h3>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {CAMERAS.map((cam) => (
            <button
              key={cam}
              onClick={() => setSelectedCamera(cam)}
              style={{
                padding: '5px 12px',
                borderRadius: 8,
                border: selectedCamera === cam ? '1px solid #f97316' : '1px solid var(--border-color)',
                background: selectedCamera === cam ? 'rgba(249,115,22,0.15)' : 'var(--bg-secondary)',
                color: selectedCamera === cam ? '#fb923c' : 'var(--text-muted)',
                fontSize: 11,
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.15s',
              }}
            >
              {cam}
            </button>
          ))}
        </div>
      </div>

      {/* Photo grid */}
      {filteredPhotos.length === 0 ? (
        <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)', background: 'var(--bg-card)', borderRadius: 12, border: '1px solid var(--border-color)' }}>
          No photos available for this camera.
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14 }}>
          {filteredPhotos.map((photo) => (
            <div
              key={photo.id}
              onClick={() => setSelectedPhoto(photo)}
              style={{
                background: 'var(--bg-card)',
                borderRadius: 12,
                overflow: 'hidden',
                border: '1px solid var(--border-color)',
                cursor: 'pointer',
                transition: 'transform 0.2s, box-shadow 0.2s',
              }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLDivElement).style.transform = 'scale(1.02)';
                (e.currentTarget as HTMLDivElement).style.boxShadow = '0 8px 24px rgba(0,0,0,0.3)';
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLDivElement).style.transform = 'scale(1)';
                (e.currentTarget as HTMLDivElement).style.boxShadow = 'none';
              }}
            >
              <img
                src={photo.img_src}
                alt={`Mars ${photo.camera_full_name}`}
                style={{ width: '100%', height: 200, objectFit: 'cover', display: 'block' }}
              />
              <div style={{ padding: '10px 12px' }}>
                <span style={{
                  display: 'inline-block',
                  background: 'rgba(249,115,22,0.12)',
                  color: '#fb923c',
                  fontSize: 10,
                  fontWeight: 600,
                  padding: '2px 8px',
                  borderRadius: 6,
                  marginBottom: 6,
                }}>
                  {photo.camera_name}
                </span>
                <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>
                  {new Date(photo.earth_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Lightbox */}
      {selectedPhoto && (
        <div
          onClick={() => setSelectedPhoto(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.88)',
            zIndex: 1000,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            cursor: 'pointer',
          }}
        >
          <div style={{ position: 'relative', maxWidth: '85vw', maxHeight: '85vh' }}>
            <button
              onClick={() => setSelectedPhoto(null)}
              style={{ position: 'absolute', top: -40, right: 0, background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}
            >
              <X size={24} />
            </button>
            <img
              src={selectedPhoto.img_src}
              alt={selectedPhoto.camera_full_name}
              style={{ maxWidth: '85vw', maxHeight: '80vh', borderRadius: 12 }}
            />
            <div style={{ textAlign: 'center', marginTop: 12, color: '#fff' }}>
              <div style={{ fontSize: 14, fontWeight: 500 }}>{selectedPhoto.camera_full_name}</div>
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.6)', marginTop: 4 }}>
                {selectedPhoto.earth_date}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
