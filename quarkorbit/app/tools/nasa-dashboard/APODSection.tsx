'use client';

import { useState, useEffect } from 'react';
import { Loader2, Calendar, Camera, Star } from 'lucide-react';

interface APODData {
  title: string;
  explanation: string;
  url: string;
  hdurl?: string;
  media_type: string;
  date: string;
  copyright?: string;
}

export default function APODSection() {
  const [data, setData] = useState<APODData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/nasa-dashboard/apod')
      .then((res) => {
        if (!res.ok) throw new Error('Failed to fetch APOD');
        return res.json();
      })
      .then((d) => setData(d))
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

  if (error || !data) {
    return (
      <div style={{ padding: 24, color: '#ef4444', background: 'var(--bg-card)', borderRadius: 12, textAlign: 'center' }}>
        Failed to load Astronomy Picture of the Day: {error || 'No data'}
      </div>
    );
  }

  const imageSrc = data.hdurl || data.url;

  return (
    <section style={{ marginBottom: 32 }}>
      {/* Hero */}
      <div style={{ position: 'relative', borderRadius: 16, overflow: 'hidden', maxHeight: 600 }}>
        {data.media_type === 'video' ? (
          <iframe
            src={data.url}
            title={data.title}
            style={{ width: '100%', height: 500, border: 'none', borderRadius: 16 }}
            allowFullScreen
          />
        ) : (
          <img
            src={imageSrc}
            alt={data.title}
            style={{
              width: '100%',
              height: 500,
              objectFit: 'cover',
              borderRadius: 16,
              display: 'block',
            }}
          />
        )}

        {/* Gradient overlay */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.3) 40%, transparent 70%)',
            borderRadius: 16,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-end',
            padding: '32px 36px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <Star size={16} style={{ color: '#fbbf24' }} />
            <span style={{ color: '#fbbf24', fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1.5 }}>
              Astronomy Picture of the Day
            </span>
          </div>
          <h2 style={{ color: '#fff', fontSize: 32, fontWeight: 700, margin: '0 0 12px 0', lineHeight: 1.2 }}>
            {data.title}
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, color: 'rgba(255,255,255,0.7)', fontSize: 13 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <Calendar size={14} />
              {data.date}
            </span>
            {data.copyright && (
              <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <Camera size={14} />
                {data.copyright}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Explanation */}
      <div
        style={{
          marginTop: 20,
          padding: '24px 28px',
          background: 'var(--bg-card)',
          borderRadius: 12,
          border: '1px solid var(--border-color)',
        }}
      >
        <p style={{ color: 'var(--text-secondary)', fontSize: 15, lineHeight: 1.75, margin: 0 }}>
          {data.explanation}
        </p>
      </div>
    </section>
  );
}
