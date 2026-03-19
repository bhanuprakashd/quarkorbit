// app/tools/satellite-tracker/page.tsx
'use client';

import { useState, useEffect, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { Satellite, Globe, Filter } from 'lucide-react';
import { TLESatellite, CATEGORY_COLORS, satGeodetic, orbitalPeriodMin, initSatelliteRecords } from './satelliteUtils';

const SatelliteGlobe = dynamic(() => import('./SatelliteGlobe'), { ssr: false });

const CATEGORIES = ['all', 'stations', 'starlink', 'weather', 'gps-ops', 'active'] as const;
type Category = typeof CATEGORIES[number];

interface SelectedSatInfo {
  sat: TLESatellite;
  geo: ReturnType<typeof satGeodetic>;
}

export default function SatelliteTrackerPage() {
  const [tles, setTles] = useState<TLESatellite[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterCategory, setFilterCategory] = useState<Category>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selected, setSelected] = useState<SelectedSatInfo | null>(null);
  const [secondsAgo, setSecondsAgo] = useState(0);

  useEffect(() => {
    const CATEGORIES_TO_FETCH = ['stations', 'starlink', 'weather', 'gps-ops', 'active'] as const;
    const PRIORITY: Record<string, number> = Object.fromEntries(CATEGORIES_TO_FETCH.map((c, i) => [c, i]));

    function parseTle(text: string, category: string): TLESatellite[] {
      const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
      const out: TLESatellite[] = [];
      for (let i = 0; i + 2 < lines.length; ) {
        const name = lines[i], l1 = lines[i + 1], l2 = lines[i + 2];
        if (!l1.startsWith('1 ') || !l2.startsWith('2 ')) { i++; continue; }
        const id = parseInt(l1.slice(2, 7), 10);
        if (!isNaN(id)) out.push({ id, name, category, line1: l1, line2: l2 });
        i += 3;
      }
      return out;
    }

    Promise.allSettled(
      CATEGORIES_TO_FETCH.map(cat =>
        fetch(`https://celestrak.org/pub/TLE/${cat}.txt`)
          .then(r => { if (!r.ok) throw new Error(`${r.status}`); return r.text(); })
          .then(text => parseTle(text, cat))
      )
    ).then(results => {
      const best: Record<number, TLESatellite> = {};
      for (const r of results) {
        if (r.status !== 'fulfilled') continue;
        for (const sat of r.value) {
          const existing = best[sat.id];
          if (!existing || (PRIORITY[sat.category] ?? 999) < (PRIORITY[existing.category] ?? 999)) {
            best[sat.id] = sat;
          }
        }
      }
      const sats = Object.values(best);
      if (!sats.length) { setError('Failed to load satellite data'); return; }
      setTles(sats);
    }).catch(e => setError(String(e)))
      .finally(() => setLoading(false));
  }, []);

  const filteredTles = useMemo(() => {
    let result = tles;
    if (filterCategory !== 'all') result = result.filter(t => t.category === filterCategory);
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(t => t.name.toLowerCase().includes(q));
    }
    return result;
  }, [tles, filterCategory, searchQuery]);

  const handleSelectSat = (sat: TLESatellite | null, geo: ReturnType<typeof satGeodetic>) => {
    if (!sat) { setSelected(null); return; }
    setSelected({ sat, geo });
  };

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const t of tles) counts[t.category] = (counts[t.category] ?? 0) + 1;
    return counts;
  }, [tles]);

  const selectedPeriod = useMemo(() => {
    if (!selected) return null;
    try {
      const rec = initSatelliteRecords([selected.sat]);
      if (rec.length === 0) return null;
      return Math.round(orbitalPeriodMin(rec[0].satrec));
    } catch { return null; }
  }, [selected]);

  return (
    <div style={{ paddingTop: '72px', height: '100vh', display: 'flex', background: 'var(--bg-primary)' }}>

      {/* ── Sidebar (300px) ── */}
      <div style={{
        width: '300px', minWidth: '300px', display: 'flex', flexDirection: 'column',
        borderRight: '1px solid var(--border-color)', background: 'var(--bg-secondary)',
        overflowY: 'auto',
      }}>
        {/* Header */}
        <div style={{ padding: '16px', borderBottom: '1px solid var(--border-color)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
            <Satellite size={18} color="#f97316" />
            <h1 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>Satellite Tracker</h1>
          </div>
          <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: 0 }}>
            {loading ? 'Loading TLE data...' : error ? 'Error loading data' :
              `${tles.length.toLocaleString()} satellites · updated ${secondsAgo}s ago`}
          </p>
        </div>

        {/* Search */}
        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-color)' }}>
          <input
            placeholder="Search by name..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            style={{
              width: '100%', padding: '8px 12px', borderRadius: '8px',
              border: '1px solid var(--border-color)', background: 'var(--bg-card)',
              color: 'var(--text-primary)', fontSize: '13px', outline: 'none', boxSizing: 'border-box',
            }}
          />
        </div>

        {/* Category filters */}
        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-color)' }}>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Filter size={11} /> Categories
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {CATEGORIES.map(cat => {
              const active = filterCategory === cat;
              const color = cat === 'all' ? '#888' : (CATEGORY_COLORS[cat] ?? '#888');
              const count = cat === 'all' ? tles.length : (categoryCounts[cat] ?? 0);
              return (
                <button
                  key={cat}
                  onClick={() => setFilterCategory(cat)}
                  style={{
                    padding: '4px 10px', borderRadius: '20px', fontSize: '11px',
                    border: `1px solid ${active ? color : 'var(--border-color)'}`,
                    background: active ? `${color}22` : 'transparent',
                    color: active ? color : 'var(--text-secondary)',
                    cursor: 'pointer',
                  }}
                >
                  {cat === 'all' ? 'All' : cat} {count > 0 ? `(${count.toLocaleString()})` : ''}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected satellite card */}
        {selected && (
          <div style={{ padding: '16px', borderBottom: '1px solid var(--border-color)' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px' }}>Selected Satellite</div>
            <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '4px' }}>{selected.sat.name}</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '12px' }}>
              NORAD {selected.sat.id} · {selected.sat.category}
            </div>
            {selected.geo && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '12px' }}>
                {[
                  { label: 'Altitude', value: `${Math.round(selected.geo.altKm)} km` },
                  { label: 'Speed', value: `${selected.geo.speedKmS.toFixed(1)} km/s` },
                  { label: 'Latitude', value: `${selected.geo.lat.toFixed(2)}°` },
                  { label: 'Longitude', value: `${selected.geo.lon.toFixed(2)}°` },
                  ...(selectedPeriod ? [{ label: 'Period', value: `${selectedPeriod} min` }] : []),
                ].map(({ label, value }) => (
                  <div key={label} style={{
                    padding: '8px', borderRadius: '8px',
                    background: 'var(--bg-card)', border: '1px solid var(--border-color)',
                  }}>
                    <div style={{ color: 'var(--text-muted)', fontSize: '10px' }}>{label}</div>
                    <div style={{ fontWeight: 600 }}>{value}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Search results list */}
        {searchQuery && (
          <div style={{ flex: 1, overflowY: 'auto', padding: '8px 0' }}>
            {filteredTles.slice(0, 50).map(t => (
              <div key={t.id} style={{
                padding: '8px 16px', fontSize: '12px',
                borderBottom: '1px solid var(--border-color)',
              }}>
                <div style={{ fontWeight: 600 }}>{t.name}</div>
                <div style={{ color: 'var(--text-muted)', fontSize: '10px' }}>{t.category} · NORAD {t.id}</div>
              </div>
            ))}
            {filteredTles.length > 50 && (
              <div style={{ padding: '8px 16px', fontSize: '11px', color: 'var(--text-muted)' }}>
                +{filteredTles.length - 50} more
              </div>
            )}
          </div>
        )}

        {/* Error state */}
        {error && (
          <div style={{ padding: '16px', color: '#ef4444', fontSize: '13px' }}>{error}</div>
        )}
      </div>

      {/* ── Globe ── */}
      <div style={{ flex: 1, position: 'relative' }}>
        {loading ? (
          <div style={{
            height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: 'var(--text-muted)', flexDirection: 'column', gap: '12px',
          }}>
            <Globe size={40} color="#f97316" style={{ opacity: 0.6 }} />
            <span>Loading satellite data...</span>
          </div>
        ) : error ? (
          <div style={{
            height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#ef4444', fontSize: '14px',
          }}>
            Failed to load satellite data. Check backend connection.
          </div>
        ) : (
          <SatelliteGlobe
            tles={tles}
            filterCategory={filterCategory}
            onSelectSat={handleSelectSat}
            onCountUpdate={() => {}}
            onTickUpdate={setSecondsAgo}
          />
        )}
      </div>
    </div>
  );
}
