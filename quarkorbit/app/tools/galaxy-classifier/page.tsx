'use client';

import { useState, useEffect, useCallback } from 'react';
import { Telescope, Search, Loader2, X, ChevronRight, Sparkles, Star } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

interface Galaxy {
  name: string;
  common: string;
  ra: number;
  dec: number;
  type: string;
  redshift: number;
  distance_mly: number;
  magnitude: number;
  image_url: string;
  image_url_large: string;
}

interface Classification {
  hubble_type: string;
  morphology: string;
  features: string[];
  bar: boolean | string;
  spiral_arms: string;
  bulge_prominence: string;
  notes: string;
  confidence: number;
  source: string;
}

export default function GalaxyClassifierPage() {
  const isMobile = useIsMobile();
  const [galaxies, setGalaxies] = useState<Galaxy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [classifyingName, setClassifyingName] = useState<string | null>(null);
  const [selectedGalaxy, setSelectedGalaxy] = useState<Galaxy | null>(null);
  const [classification, setClassification] = useState<Classification | null>(null);
  const [showDetail, setShowDetail] = useState(false);

  useEffect(() => {
    fetch('/api/galaxy-classifier')
      .then(r => {
        if (!r.ok) throw new Error(`Server error (${r.status})`);
        return r.json();
      })
      .then(data => {
        if (data.error) {
          setError(data.error);
        } else {
          setGalaxies(data.galaxies ?? []);
        }
      })
      .catch(e => setError(String(e)))
      .finally(() => setLoading(false));
  }, []);

  const handleSearch = useCallback(async () => {
    if (!searchQuery.trim()) {
      setLoading(true);
      fetch('/api/galaxy-classifier')
        .then(r => {
          if (!r.ok) throw new Error(`Server error (${r.status})`);
          return r.json();
        })
        .then(data => setGalaxies(data.galaxies ?? []))
        .catch(e => setError(String(e)))
        .finally(() => setLoading(false));
      return;
    }
    setSearching(true);
    try {
      const r = await fetch(`/api/galaxy-classifier?action=search&q=${encodeURIComponent(searchQuery.trim())}`);
      if (!r.ok) throw new Error(`Server error (${r.status})`);
      const data = await r.json();
      if (data.error) {
        setError(data.error);
      } else {
        setGalaxies(data.galaxies ?? []);
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setSearching(false);
    }
  }, [searchQuery]);

  const handleClassify = useCallback(async (galaxy: Galaxy) => {
    setClassifyingName(galaxy.name);
    setSelectedGalaxy(galaxy);
    setClassification(null);
    setShowDetail(true);
    try {
      const r = await fetch('/api/galaxy-classifier', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: galaxy.name,
          image_url: galaxy.image_url,
          ra: galaxy.ra,
          dec: galaxy.dec,
        }),
      });
      if (!r.ok) throw new Error(`Server error (${r.status})`);
      const data = await r.json();
      if (data.error) {
        setError(data.error);
        setShowDetail(false);
      } else {
        setClassification(data.classification);
      }
    } catch (e) {
      setError(String(e));
      setShowDetail(false);
    } finally {
      setClassifyingName(null);
    }
  }, []);

  const accent = '#7c3aed';

  if (loading) {
    return (
      <div style={{ paddingTop: '100px', height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
        <Loader2 size={32} style={{ animation: 'spin 1s linear infinite', color: accent }} />
        <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (error && galaxies.length === 0) {
    return (
      <div style={{ paddingTop: '100px', height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', color: '#ef4444' }}>
        Error: {error}
      </div>
    );
  }

  return (
    <div style={{ paddingTop: '100px', minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      <style jsx>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>

      {/* Header */}
      <div style={{
        padding: isMobile ? '20px 16px' : '28px 32px',
        borderBottom: '1px solid var(--border-color)',
        background: 'var(--bg-secondary)',
      }}>
        <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '16px' }}>
            <div style={{
              width: '44px', height: '44px', borderRadius: '12px',
              background: `rgba(124, 58, 237, 0.15)`, border: `1px solid rgba(124, 58, 237, 0.3)`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Telescope size={22} color={accent} />
            </div>
            <div>
              <h1 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}>Galaxy Classifier</h1>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: 0 }}>
                AI-powered morphological classification using SDSS imagery
              </p>
            </div>
          </div>

          {/* Search Bar */}
          <div style={{ display: 'flex', gap: '8px', maxWidth: '520px' }}>
            <div style={{
              flex: 1, display: 'flex', alignItems: 'center', gap: '8px',
              background: 'var(--bg-card)', borderRadius: '10px',
              border: '1px solid var(--border-color)', padding: '0 12px',
            }}>
              <Search size={16} color="var(--text-muted)" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSearch()}
                placeholder="Search galaxies (e.g. M31, NGC 1300, Andromeda)"
                style={{
                  flex: 1, border: 'none', background: 'transparent', outline: 'none',
                  color: 'var(--text-primary)', fontSize: '13px', padding: '10px 0',
                }}
              />
              {searchQuery && (
                <button
                  onClick={() => { setSearchQuery(''); handleSearch(); }}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: 'var(--text-muted)' }}
                >
                  <X size={14} />
                </button>
              )}
            </div>
            <button
              onClick={handleSearch}
              disabled={searching}
              style={{
                padding: '10px 18px', borderRadius: '10px', border: 'none',
                background: accent, color: '#fff', fontSize: '13px', fontWeight: 600,
                cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px',
                opacity: searching ? 0.7 : 1,
              }}
            >
              {searching ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Search size={14} />}
              Search
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div style={{ maxWidth: '1200px', margin: '0 auto', padding: isMobile ? '16px' : '24px 32px' }}>
        {galaxies.length === 0 && !loading && (
          <div style={{
            textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)',
          }}>
            <Telescope size={48} style={{ marginBottom: '16px', opacity: 0.3 }} />
            <p style={{ fontSize: '15px' }}>No galaxies found. Try a different search term.</p>
          </div>
        )}

        {/* Galaxy Grid */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)',
          gap: isMobile ? '14px' : '20px',
        }}>
          {galaxies.map((galaxy) => (
            <div
              key={galaxy.name}
              style={{
                borderRadius: '16px', border: '1px solid var(--border-color)',
                background: 'var(--bg-card)', overflow: 'hidden',
                transition: 'border-color 0.2s, box-shadow 0.2s',
              }}
              onMouseEnter={e => {
                (e.currentTarget as HTMLDivElement).style.borderColor = accent;
                (e.currentTarget as HTMLDivElement).style.boxShadow = `0 0 0 1px ${accent}40`;
              }}
              onMouseLeave={e => {
                (e.currentTarget as HTMLDivElement).style.borderColor = 'var(--border-color)';
                (e.currentTarget as HTMLDivElement).style.boxShadow = 'none';
              }}
            >
              {/* Galaxy Image */}
              <div style={{
                width: '100%', height: '180px', overflow: 'hidden',
                background: '#0a0a1a', position: 'relative',
              }}>
                <img
                  src={galaxy.image_url}
                  alt={galaxy.name}
                  style={{
                    width: '100%', height: '100%', objectFit: 'cover',
                  }}
                  onError={e => {
                    (e.target as HTMLImageElement).style.display = 'none';
                  }}
                />
                <div style={{
                  position: 'absolute', top: '8px', right: '8px',
                  padding: '3px 10px', borderRadius: '8px',
                  background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)',
                  color: '#fff', fontSize: '11px', fontWeight: 600,
                }}>
                  {galaxy.type}
                </div>
              </div>

              {/* Galaxy Info */}
              <div style={{ padding: '14px 16px' }}>
                <div style={{ marginBottom: '10px' }}>
                  <div style={{ fontSize: '15px', fontWeight: 700 }}>{galaxy.name}</div>
                  {galaxy.common && (
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                      {galaxy.common}
                    </div>
                  )}
                </div>

                <div style={{
                  display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px',
                  fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '14px',
                }}>
                  <div>
                    <span style={{ color: 'var(--text-muted)' }}>Redshift </span>
                    <span style={{ fontWeight: 600 }}>{galaxy.redshift?.toFixed(4) ?? 'N/A'}</span>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted)' }}>Mag </span>
                    <span style={{ fontWeight: 600 }}>{galaxy.magnitude?.toFixed(1) ?? 'N/A'}</span>
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Distance </span>
                    <span style={{ fontWeight: 600 }}>
                      {galaxy.distance_mly ? `${galaxy.distance_mly.toLocaleString()} Mly` : 'N/A'}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => handleClassify(galaxy)}
                  disabled={classifyingName === galaxy.name}
                  style={{
                    width: '100%', padding: '9px 0', borderRadius: '10px', border: 'none',
                    background: classifyingName === galaxy.name ? `${accent}80` : accent,
                    color: '#fff', fontSize: '13px', fontWeight: 600, cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                    transition: 'opacity 0.2s',
                  }}
                >
                  {classifyingName === galaxy.name ? (
                    <>
                      <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                      Classifying...
                    </>
                  ) : (
                    <>
                      <Sparkles size={14} />
                      Classify
                    </>
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Classification Detail Panel (Overlay) */}
      {showDetail && selectedGalaxy && (
        <div
          style={{
            position: 'fixed', inset: 0, zIndex: 1000,
            background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: isMobile ? '16px' : '32px',
          }}
          onClick={() => { setShowDetail(false); setClassification(null); }}
        >
          <div
            style={{
              width: '100%', maxWidth: '620px', maxHeight: '90vh', overflowY: 'auto',
              background: 'var(--bg-card)', borderRadius: '20px',
              border: '1px solid var(--border-color)',
              animation: 'fadeIn 0.25s ease-out',
            }}
            onClick={e => e.stopPropagation()}
          >
            {/* Detail Header */}
            <div style={{
              position: 'relative', height: '220px', overflow: 'hidden',
              borderRadius: '20px 20px 0 0', background: '#0a0a1a',
            }}>
              <img
                src={selectedGalaxy.image_url_large || selectedGalaxy.image_url}
                alt={selectedGalaxy.name}
                style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: 0.8 }}
              />
              <div style={{
                position: 'absolute', inset: 0,
                background: 'linear-gradient(to top, rgba(0,0,0,0.8) 0%, transparent 60%)',
              }} />
              <button
                onClick={() => { setShowDetail(false); setClassification(null); }}
                style={{
                  position: 'absolute', top: '12px', right: '12px',
                  width: '32px', height: '32px', borderRadius: '50%',
                  background: 'rgba(0,0,0,0.5)', border: 'none', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: '#fff',
                }}
              >
                <X size={16} />
              </button>
              <div style={{ position: 'absolute', bottom: '16px', left: '20px' }}>
                <h2 style={{ margin: 0, fontSize: '22px', fontWeight: 700, color: '#fff' }}>
                  {selectedGalaxy.name}
                </h2>
                {selectedGalaxy.common && (
                  <p style={{ margin: '2px 0 0', fontSize: '13px', color: 'rgba(255,255,255,0.7)' }}>
                    {selectedGalaxy.common}
                  </p>
                )}
              </div>
            </div>

            {/* Classification Content */}
            <div style={{ padding: '20px 24px' }}>
              {!classification ? (
                <div style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center',
                  padding: '40px 0', gap: '12px',
                }}>
                  <Loader2 size={28} style={{ animation: 'spin 1s linear infinite', color: accent }} />
                  <span style={{ fontSize: '14px', color: 'var(--text-muted)' }}>
                    Analyzing morphology...
                  </span>
                </div>
              ) : (
                <div>
                  {/* Hubble Type & Morphology */}
                  <div style={{
                    display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '20px',
                  }}>
                    <div style={{
                      background: 'var(--bg-secondary)', borderRadius: '12px', padding: '14px',
                      border: '1px solid var(--border-color)',
                    }}>
                      <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>
                        Hubble Type
                      </div>
                      <div style={{ fontSize: '18px', fontWeight: 700, color: accent }}>
                        {classification.hubble_type}
                      </div>
                    </div>
                    <div style={{
                      background: 'var(--bg-secondary)', borderRadius: '12px', padding: '14px',
                      border: '1px solid var(--border-color)',
                    }}>
                      <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>
                        Morphology
                      </div>
                      <div style={{ fontSize: '15px', fontWeight: 600 }}>
                        {classification.morphology}
                      </div>
                    </div>
                  </div>

                  {/* Properties Grid */}
                  <div style={{
                    display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', marginBottom: '20px',
                  }}>
                    <div style={{
                      background: 'var(--bg-secondary)', borderRadius: '12px', padding: '14px',
                      border: '1px solid var(--border-color)', textAlign: 'center',
                    }}>
                      <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>
                        Spiral Arms
                      </div>
                      <div style={{ fontSize: '14px', fontWeight: 600 }}>
                        {(classification as any).spiral_arms ?? (classification as any).spiral_structure ?? (classification as any).spiralArms ?? 'N/A'}
                      </div>
                    </div>
                    <div style={{
                      background: 'var(--bg-secondary)', borderRadius: '12px', padding: '14px',
                      border: '1px solid var(--border-color)', textAlign: 'center',
                    }}>
                      <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>
                        Bar
                      </div>
                      <div style={{ fontSize: '14px', fontWeight: 600 }}>
                        {(() => { const b = (classification as any).bar ?? (classification as any).bar_structure ?? (classification as any).barred; if (typeof b === 'boolean') return b ? 'Yes' : 'No'; return b || 'N/A'; })()}
                      </div>
                    </div>
                    <div style={{
                      background: 'var(--bg-secondary)', borderRadius: '12px', padding: '14px',
                      border: '1px solid var(--border-color)', textAlign: 'center',
                    }}>
                      <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>
                        Bulge
                      </div>
                      <div style={{ fontSize: '14px', fontWeight: 600 }}>
                        {(classification as any).bulge_prominence ?? (classification as any).bulge ?? (classification as any).bulge_size ?? 'N/A'}
                      </div>
                    </div>
                  </div>

                  {/* Features */}
                  {classification.features?.length > 0 && (
                    <div style={{ marginBottom: '20px' }}>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px' }}>
                        Features
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {classification.features.map((f, i) => (
                          <span
                            key={i}
                            style={{
                              padding: '5px 12px', borderRadius: '8px',
                              background: `${accent}15`, border: `1px solid ${accent}30`,
                              color: accent, fontSize: '12px', fontWeight: 500,
                            }}
                          >
                            {f}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Confidence Bar */}
                  <div style={{ marginBottom: '20px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        Confidence
                      </span>
                      <span style={{ fontSize: '13px', fontWeight: 700, color: accent }}>
                        {Math.round((classification.confidence ?? 0) * 100)}%
                      </span>
                    </div>
                    <div style={{
                      width: '100%', height: '8px', borderRadius: '4px',
                      background: 'var(--bg-secondary)',
                    }}>
                      <div style={{
                        width: `${(classification.confidence ?? 0) * 100}%`, height: '100%',
                        borderRadius: '4px', background: accent,
                        transition: 'width 0.6s ease-out',
                      }} />
                    </div>
                  </div>

                  {/* Notes */}
                  {classification.notes && (
                    <div style={{
                      background: 'var(--bg-secondary)', borderRadius: '12px', padding: '14px 16px',
                      border: '1px solid var(--border-color)',
                    }}>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '6px' }}>
                        Scientific Notes
                      </div>
                      <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                        {classification.notes}
                      </p>
                    </div>
                  )}

                  {/* Source */}
                  {classification.source && (
                    <div style={{ marginTop: '12px', fontSize: '11px', color: 'var(--text-muted)', textAlign: 'right' }}>
                      Source: {classification.source}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
