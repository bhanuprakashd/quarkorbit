'use client';

import { useState, useEffect } from 'react';
import { Loader2, Globe, AlertTriangle, X, MapPin } from 'lucide-react';

interface EpicImage {
  image_name: string;
  date: string;
  caption: string;
  image_url: string;
  lat: number;
  lon: number;
}

interface EonetEvent {
  id: string;
  title: string;
  category: string;
  coordinates: [number, number] | null;
  date: string;
}

const CATEGORY_COLORS: Record<string, string> = {
  Wildfires: '#ef4444',
  'Severe Storms': '#3b82f6',
  Volcanoes: '#f97316',
  Earthquakes: '#a855f7',
  'Sea and Lake Ice': '#06b6d4',
  Floods: '#2563eb',
  Drought: '#d97706',
  Landslides: '#78716c',
};

function getCategoryColor(category: string): string {
  for (const [key, color] of Object.entries(CATEGORY_COLORS)) {
    if (category.toLowerCase().includes(key.toLowerCase()) || key.toLowerCase().includes(category.toLowerCase())) {
      return color;
    }
  }
  return '#6b7280';
}

export default function EarthSection() {
  const [epicImages, setEpicImages] = useState<EpicImage[]>([]);
  const [eonetEvents, setEonetEvents] = useState<EonetEvent[]>([]);
  const [eonetTotal, setEonetTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedImage, setSelectedImage] = useState<EpicImage | null>(null);

  useEffect(() => {
    Promise.all([
      fetch('/api/nasa-dashboard/epic').then((r) => {
        if (!r.ok) throw new Error('Failed to fetch EPIC');
        return r.json();
      }),
      fetch('/api/nasa-dashboard/eonet').then((r) => {
        if (!r.ok) throw new Error('Failed to fetch EONET');
        return r.json();
      }),
    ])
      .then(([epicData, eonetData]) => {
        setEpicImages(epicData.images || []);
        setEonetEvents(eonetData.events || []);
        setEonetTotal(eonetData.total || 0);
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
        Failed to load Earth data: {error}
      </div>
    );
  }

  // Group events by category
  const grouped: Record<string, EonetEvent[]> = {};
  eonetEvents.forEach((ev) => {
    if (!grouped[ev.category]) grouped[ev.category] = [];
    grouped[ev.category].push(ev);
  });

  return (
    <section style={{ marginBottom: 32 }}>
      {/* Section header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
        <Globe size={22} style={{ color: '#3b82f6' }} />
        <h2 style={{ color: 'var(--text-primary)', fontSize: 22, fontWeight: 700, margin: 0 }}>
          Our Planet
        </h2>
      </div>

      <div style={{ display: 'flex', gap: 20, alignItems: 'flex-start' }}>
        {/* Left: EPIC images (60%) */}
        <div style={{ flex: '0 0 60%' }}>
          <h3 style={{ color: 'var(--text-primary)', fontSize: 16, fontWeight: 600, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ color: '#60a5fa' }}>Earth from Space</span>
            <span style={{ color: 'var(--text-muted)', fontSize: 12, fontWeight: 400 }}>EPIC Camera</span>
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            {epicImages.map((img) => (
              <div
                key={img.image_name}
                onClick={() => setSelectedImage(img)}
                style={{
                  background: 'var(--bg-card)',
                  borderRadius: 12,
                  overflow: 'hidden',
                  border: '1px solid var(--border-color)',
                  cursor: 'pointer',
                  transition: 'transform 0.2s, box-shadow 0.2s',
                }}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLDivElement).style.transform = 'translateY(-2px)';
                  (e.currentTarget as HTMLDivElement).style.boxShadow = '0 8px 24px rgba(0,0,0,0.3)';
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLDivElement).style.transform = 'translateY(0)';
                  (e.currentTarget as HTMLDivElement).style.boxShadow = 'none';
                }}
              >
                <img
                  src={img.image_url}
                  alt={img.caption || 'Earth from EPIC'}
                  style={{ width: '100%', height: 180, objectFit: 'cover', display: 'block' }}
                />
                <div style={{ padding: '10px 12px' }}>
                  <div style={{ color: 'var(--text-secondary)', fontSize: 12, marginBottom: 4 }}>
                    {new Date(img.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </div>
                  <div style={{ color: 'var(--text-muted)', fontSize: 11, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <MapPin size={10} />
                    {img.lat.toFixed(1)}, {img.lon.toFixed(1)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: EONET events (40%) */}
        <div style={{ flex: '0 0 38%' }}>
          <h3 style={{ color: 'var(--text-primary)', fontSize: 16, fontWeight: 600, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={16} style={{ color: '#f97316' }} />
            <span>Active Natural Events</span>
            <span style={{
              background: 'rgba(249,115,22,0.15)',
              color: '#f97316',
              fontSize: 11,
              fontWeight: 600,
              padding: '2px 8px',
              borderRadius: 10,
            }}>
              {eonetTotal}
            </span>
          </h3>
          <div style={{
            maxHeight: 520,
            overflowY: 'auto',
            paddingRight: 8,
          }}>
            {Object.entries(grouped).map(([category, events]) => (
              <div key={category} style={{ marginBottom: 16 }}>
                <div style={{
                  color: getCategoryColor(category),
                  fontSize: 12,
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: 1,
                  marginBottom: 8,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}>
                  <span style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: getCategoryColor(category),
                    display: 'inline-block',
                  }} />
                  {category} ({events.length})
                </div>
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    style={{
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border-color)',
                      borderRadius: 10,
                      padding: '10px 14px',
                      marginBottom: 8,
                      borderLeft: `3px solid ${getCategoryColor(category)}`,
                    }}
                  >
                    <div style={{ color: 'var(--text-primary)', fontSize: 13, fontWeight: 500, marginBottom: 4 }}>
                      {ev.title}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>
                        {new Date(ev.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      </span>
                      {ev.coordinates && (
                        <span style={{ color: 'var(--text-muted)', fontSize: 11, display: 'flex', alignItems: 'center', gap: 3 }}>
                          <MapPin size={9} />
                          {ev.coordinates[0].toFixed(1)}, {ev.coordinates[1].toFixed(1)}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Lightbox */}
      {selectedImage && (
        <div
          onClick={() => setSelectedImage(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.85)',
            zIndex: 1000,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            cursor: 'pointer',
          }}
        >
          <div style={{ position: 'relative', maxWidth: '80vw', maxHeight: '80vh' }}>
            <button
              onClick={() => setSelectedImage(null)}
              style={{
                position: 'absolute',
                top: -40,
                right: 0,
                background: 'none',
                border: 'none',
                color: '#fff',
                cursor: 'pointer',
              }}
            >
              <X size={24} />
            </button>
            <img
              src={selectedImage.image_url}
              alt={selectedImage.caption}
              style={{ maxWidth: '80vw', maxHeight: '80vh', borderRadius: 12 }}
            />
            <div style={{ textAlign: 'center', marginTop: 12, color: '#fff' }}>
              <div style={{ fontSize: 14 }}>{selectedImage.caption}</div>
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.6)', marginTop: 4 }}>
                {selectedImage.date} | {selectedImage.lat.toFixed(2)}, {selectedImage.lon.toFixed(2)}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
