// app/tools/satellite-tracker/page.tsx
'use client';

import { useState, useEffect, useMemo, useCallback, useRef, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import { Satellite, Globe, Filter, Share2, X, Sparkles } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';
import {
  TLESatellite, CATEGORY_COLORS, SatelliteRecord,
  satGeodetic, orbitalPeriodMin, initSatelliteRecords,
  predictPasses, PassEvent,
} from './satelliteUtils';

const SatelliteGlobe = dynamic(() => import('./SatelliteGlobe'), { ssr: false });

const CATEGORIES = ['all', 'stations', 'starlink', 'weather', 'gps-ops', 'active'] as const;
type Category = typeof CATEGORIES[number];

// ── NL search parser ──────────────────────────────────────────────────

function parseSearchQuery(query: string): { categoryFilter: Category | null; nameFilter: string } {
  const q = query.toLowerCase().trim();
  if (!q) return { categoryFilter: null, nameFilter: '' };

  if (q.includes('weather') || q.includes('noaa') || q.includes('goes')) {
    return { categoryFilter: 'weather', nameFilter: '' };
  }
  if (q.includes('starlink')) {
    return { categoryFilter: 'starlink', nameFilter: '' };
  }
  if (q.includes('station') || q.includes('iss') || q.includes('tiangong')) {
    return { categoryFilter: 'stations', nameFilter: '' };
  }
  if (q.includes('gps') || q.includes('navigation') || q.includes('gnss') ||
      q.includes('glonass') || q.includes('galileo')) {
    return { categoryFilter: 'gps-ops', nameFilter: '' };
  }

  return { categoryFilter: null, nameFilter: query };
}

// ── TLE orbital element parser ────────────────────────────────────────

function parseTleElements(line1: string, line2: string) {
  try {
    const inclination  = parseFloat(line2.substring(8, 16)).toFixed(2) + '°';
    const eccentricity = ('0.' + line2.substring(26, 33)).slice(0, 7);
    return { inclination, eccentricity };
  } catch {
    return null;
  }
}

// ── Main content component ─────────────────────────────────────────────

interface SelectedSatInfo {
  sat: TLESatellite;
  geo: ReturnType<typeof satGeodetic>;
  record: SatelliteRecord;
}

function SatelliteTrackerContent() {
  const isMobile = useIsMobile();
  const searchParams = useSearchParams();
  const [showSidebar, setShowSidebar] = useState(false);

  const [tles, setTles]                       = useState<TLESatellite[]>([]);
  const [records, setRecords]                 = useState<SatelliteRecord[]>([]);
  const [loading, setLoading]                 = useState(true);
  const [error, setError]                     = useState<string | null>(null);
  const [filterCategory, setFilterCategory]   = useState<Category>('all');
  const [searchQuery, setSearchQuery]         = useState('');
  const [selected, setSelected]               = useState<SelectedSatInfo | null>(null);
  const [secondsAgo, setSecondsAgo]           = useState(0);
  const [aiDesc, setAiDesc]                   = useState<string | null>(null);
  const [aiLoading, setAiLoading]             = useState(false);
  const [copied, setCopied]                   = useState(false);
  const [followMode, setFollowMode]           = useState(false);
  const hasAutoSelected                       = useRef(false);
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'assistant'; content: string }[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  // SimClock
  interface SimClock {
    paused: boolean;
    rate: number;
    simTime: number;
    lastReal: number;
  }

  const [simClock, setSimClock] = useState<SimClock>({
    paused: false,
    rate: 1,
    simTime: Date.now(),
    lastReal: Date.now(),
  });

  const currentSimTime = useCallback(() => {
    return simClock.simTime + (Date.now() - simClock.lastReal) * simClock.rate;
  }, [simClock]);

  const [displaySimTime, setDisplaySimTime] = useState<number>(Date.now());

  // Pass predictions state
  const [locationState, setLocationState] = useState<'idle' | 'requesting' | 'granted' | 'denied'>('idle');
  const [observerLatLon, setObserverLatLon] = useState<{ lat: number; lon: number } | null>(null);
  const [passes, setPasses] = useState<PassEvent[]>([]);
  const [passesLoading, setPassesLoading] = useState(false);

  // Display sim time timer (500ms)
  useEffect(() => {
    const id = setInterval(() => setDisplaySimTime(currentSimTime()), 500);
    return () => clearInterval(id);
  }, [currentSimTime]);

  // Pass predictions effect
  useEffect(() => {
    if (!selected || locationState !== 'granted' || !observerLatLon) return;
    setPassesLoading(true);
    setPasses([]);

    const timeout = setTimeout(() => {
      try {
        const result = predictPasses(
          selected.record.satrec,
          observerLatLon.lat,
          observerLatLon.lon,
          0,
          currentSimTime(),
        );
        setPasses(result);
      } catch {
        setPasses([]);
      } finally {
        setPassesLoading(false);
      }
    }, 50);

    return () => clearTimeout(timeout);
  }, [selected?.sat.id, locationState, observerLatLon]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch TLEs
  useEffect(() => {
    fetch('/api/satellites')
      .then(r => { if (!r.ok) throw new Error(`Server error (${r.status})`); return r.json(); })
      .then(data => {
        if (data.error) { setError(data.error); return; }
        const sats: TLESatellite[] = data.satellites || [];
        setTles(sats);
        setRecords(initSatelliteRecords(sats));
      })
      .catch(e => setError(String(e)))
      .finally(() => setLoading(false));
  }, []);

  // Auto-select from ?norad= param (runs when tles load)
  useEffect(() => {
    if (tles.length === 0 || hasAutoSelected.current) return;
    const noradParam = searchParams.get('norad');
    if (!noradParam) return;
    hasAutoSelected.current = true;
    const noradId = parseInt(noradParam, 10);
    const sat = tles.find(t => t.id === noradId);
    const record = records.find(r => r.id === noradId);
    if (sat && record) {
      setSelected({ sat, geo: satGeodetic(record.satrec, new Date()), record });
    } else {
      window.history.replaceState(null, '', '/tools/satellite-tracker');
    }
  }, [tles, records, searchParams]);

  // Fetch AI description when selection changes
  useEffect(() => {
    setChatMessages([]);
    setChatInput('');
    if (!selected) { setAiDesc(null); return; }
    setAiDesc(null);
    setAiLoading(true);
    fetch('/api/satellites/ai-info', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: selected.sat.name, noradId: selected.sat.id }),
    })
      .then(r => { if (!r.ok) throw new Error(`Server error (${r.status})`); return r.json(); })
      .then(d => { if (!d.error) setAiDesc(d.description); })
      .catch(() => {})
      .finally(() => setAiLoading(false));
  }, [selected?.sat.id]);

  // Refresh live stats every 10 seconds when panel is open
  useEffect(() => {
    if (!selected) return;
    const interval = setInterval(() => {
      const freshGeo = satGeodetic(selected.record.satrec, new Date());
      setSelected(prev => prev ? { ...prev, geo: freshGeo } : null);
    }, 10_000);
    return () => clearInterval(interval);
  }, [selected?.sat.id]);

  // ISS auto-select when user types "iss" exactly
  useEffect(() => {
    if (searchQuery.trim().toLowerCase() !== 'iss') return;
    if (tles.length === 0) return;
    const sat = tles.find(t => t.id === 25544);
    const record = records.find(r => r.id === 25544);
    if (sat && record) {
      setSelected({ sat, geo: satGeodetic(record.satrec, new Date()), record });
      window.history.replaceState(null, '', `/tools/satellite-tracker?norad=${sat.id}`);
      setSearchQuery('');
    }
  }, [searchQuery, tles, records]);

  // NL search parsing
  const { categoryFilter: nlCategory, nameFilter } = useMemo(
    () => parseSearchQuery(searchQuery),
    [searchQuery],
  );

  const activeCategoryFilter = nlCategory ?? filterCategory;

  const filteredTles = useMemo(() => {
    let result = tles;
    if (activeCategoryFilter !== 'all') {
      result = result.filter(t => t.category === activeCategoryFilter);
    }
    if (nameFilter.trim()) {
      const q = nameFilter.toLowerCase();
      result = result.filter(t => t.name.toLowerCase().includes(q));
    }
    return result;
  }, [tles, activeCategoryFilter, nameFilter]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const t of tles) counts[t.category] = (counts[t.category] ?? 0) + 1;
    return counts;
  }, [tles]);

  const selectedPeriod = useMemo(() => {
    if (!selected) return null;
    try { return Math.round(orbitalPeriodMin(selected.record.satrec)); } catch { return null; }
  }, [selected]);

  const tleElements = useMemo(() => {
    if (!selected) return null;
    return parseTleElements(selected.sat.line1, selected.sat.line2);
  }, [selected]);

  const handleSelectSat = useCallback((sat: TLESatellite | null, geo: ReturnType<typeof satGeodetic>) => {
    if (!sat) {
      setSelected(null);
      setFollowMode(false);
      window.history.replaceState(null, '', '/tools/satellite-tracker');
      return;
    }
    const record = records.find(r => r.id === sat.id);
    if (!record) return;
    setSelected({ sat, geo, record });
    setFollowMode(true);
    window.history.replaceState(null, '', `/tools/satellite-tracker?norad=${sat.id}`);
  }, [records]);

  const handleShare = useCallback(() => {
    if (!selected) return;
    const url = `https://quarkorbit.in/tools/satellite-tracker?norad=${selected.sat.id}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, [selected]);

  const sendChatMessage = useCallback(async () => {
    if (!chatInput.trim() || !selected || chatLoading) return;
    const userMsg = { role: 'user' as const, content: chatInput.trim() };
    const newMessages = [...chatMessages, userMsg];
    setChatMessages(newMessages);
    setChatInput('');
    setChatLoading(true);
    try {
      const res = await fetch('/api/satellites/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          satellite: {
            name: selected.sat.name,
            norad_id: selected.sat.id,
            altitude_km: selected.geo?.altKm ?? null,
            lat: selected.geo?.lat ?? null,
            lon: selected.geo?.lon ?? null,
            next_passes: passes,
          },
          messages: newMessages,
        }),
      });
      const data = await res.json() as { reply?: string };
      setChatMessages(m => [...m, { role: 'assistant', content: data.reply ?? 'No response.' }]);
    } catch {
      setChatMessages(m => [...m, { role: 'assistant', content: 'Sorry, something went wrong.' }]);
    } finally {
      setChatLoading(false);
    }
  }, [chatInput, chatMessages, chatLoading, selected, passes]);

  const panelOpen = !!selected;
  const catColor = selected ? (CATEGORY_COLORS[selected.sat.category] ?? '#6b7280') : '#6b7280';

  return (
    <div style={{ paddingTop: '100px', height: '100vh', display: 'flex', flexDirection: isMobile ? 'column' : 'row', background: 'var(--bg-primary)' }}>

      {/* Mobile toggle */}
      {isMobile && (
        <div style={{
          display: 'flex', gap: '8px', padding: '8px 12px',
          borderBottom: '1px solid var(--border-color)', background: 'var(--bg-secondary)',
        }}>
          <button
            onClick={() => setShowSidebar(!showSidebar)}
            style={{
              padding: '6px 12px', borderRadius: '8px', border: 'none',
              background: showSidebar ? '#f97316' : 'var(--bg-tertiary)',
              color: showSidebar ? '#fff' : 'var(--text-secondary)',
              fontSize: '12px', cursor: 'pointer',
            }}
          >
            {showSidebar ? 'Globe' : 'Satellites'}
          </button>
          {selected && (
            <span style={{ fontSize: '12px', color: '#f97316', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <Satellite size={12} /> {selected.sat.name}
            </span>
          )}
        </div>
      )}

      {/* ── Sidebar (300px) ── */}
      <div style={{
        width: isMobile ? '100%' : '300px',
        minWidth: isMobile ? undefined : '300px',
        display: isMobile && !showSidebar ? 'none' : 'flex',
        flexDirection: 'column',
        borderRight: isMobile ? 'none' : '1px solid var(--border-color)',
        background: 'var(--bg-secondary)',
        overflowY: 'auto',
        ...(isMobile ? { flex: 1 } : {}),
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

        {/* NL Search */}
        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-color)' }}>
          <div style={{ position: 'relative' }}>
            <span style={{
              position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)',
              fontSize: '12px', color: 'var(--text-muted)', pointerEvents: 'none',
            }}>✦</span>
            <input
              placeholder="Search satellites or ask... e.g. 'weather satellites'"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              style={{
                width: '100%', padding: '8px 12px 8px 26px', borderRadius: '8px',
                border: '1px solid var(--border-color)', background: 'var(--bg-card)',
                color: 'var(--text-primary)', fontSize: '13px', outline: 'none', boxSizing: 'border-box',
              }}
            />
          </div>
          {nlCategory && (
            <div style={{ fontSize: '11px', color: CATEGORY_COLORS[nlCategory] ?? '#888', marginTop: '6px' }}>
              {nlCategory} · {filteredTles.length.toLocaleString()} satellites
            </div>
          )}
        </div>

        {/* Category filters */}
        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-color)' }}>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Filter size={11} /> Categories
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {CATEGORIES.map(cat => {
              const active = filterCategory === cat && !nlCategory;
              const color = cat === 'all' ? '#888' : (CATEGORY_COLORS[cat] ?? '#888');
              const count = cat === 'all' ? tles.length : (categoryCounts[cat] ?? 0);
              return (
                <button
                  key={cat}
                  onClick={() => { setFilterCategory(cat); setSearchQuery(''); }}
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

        {/* Search results list */}
        {searchQuery && !nlCategory && (
          <div style={{ flex: 1, overflowY: 'auto', padding: '8px 0' }}>
            {filteredTles.slice(0, 50).map(t => (
              <div key={t.id}
                onClick={() => {
                  const rec = records.find(r => r.id === t.id);
                  if (rec) handleSelectSat(t, satGeodetic(rec.satrec, new Date()));
                }}
                style={{
                  padding: '8px 16px', fontSize: '12px',
                  borderBottom: '1px solid var(--border-color)', cursor: 'pointer',
                }}
              >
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

        {error && (
          <div style={{ padding: '16px', color: '#ef4444', fontSize: '13px' }}>{error}</div>
        )}
      </div>

      {/* ── Globe + Detail Panel ── */}
      <div style={{ flex: 1, display: isMobile && showSidebar ? 'none' : 'flex', flexDirection: isMobile ? 'column' : 'row', overflow: 'hidden' }}>

        {/* Globe */}
        <div style={{ flex: 1, position: 'relative', minWidth: 0 }}>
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
              filterCategory={activeCategoryFilter}
              onSelectSat={handleSelectSat}
              onCountUpdate={() => {}}
              onTickUpdate={setSecondsAgo}
              selectedRecord={selected?.record ?? null}
              selectedId={selected?.sat.id ?? null}
              followMode={followMode}
              simRate={simClock.paused ? 0 : simClock.rate}
              simTime={currentSimTime()}
            />
          )}

          {/* Time Warp Controls */}
          <div style={{
            position: 'absolute',
            bottom: 16,
            left: '50%',
            transform: 'translateX(-50%)',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: 'rgba(0,0,0,0.7)',
            borderRadius: 24,
            padding: '8px 16px',
            fontSize: 12,
            color: '#fff',
            zIndex: 10,
            userSelect: 'none',
          }}>
            {simClock.rate > 1 && (
              <span style={{
                position: 'absolute',
                top: -20,
                left: '50%',
                transform: 'translateX(-50%)',
                color: '#f59e0b',
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: 1,
              }}>TIME WARP</span>
            )}
            {/* Reset button */}
            <button
              onClick={() => setSimClock({ paused: false, rate: 1, simTime: Date.now(), lastReal: Date.now() })}
              style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', fontSize: 14, padding: '0 4px' }}
              title="Reset to now"
            >⏮</button>
            {/* Play/Pause */}
            <button
              onClick={() => setSimClock(c => ({ ...c, paused: !c.paused, simTime: currentSimTime(), lastReal: Date.now() }))}
              style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', fontSize: 14, padding: '0 4px' }}
            >{simClock.paused ? '▶' : '⏸'}</button>
            {/* Rate buttons */}
            {([1, 10, 60, 600, 3600] as const).map(rate => (
              <button
                key={rate}
                onClick={() => setSimClock(c => ({ ...c, rate, paused: false, simTime: currentSimTime(), lastReal: Date.now() }))}
                style={{
                  background: simClock.rate === rate && !simClock.paused ? 'rgba(255,255,255,0.2)' : 'none',
                  border: simClock.rate === rate && !simClock.paused ? '1px solid rgba(255,255,255,0.5)' : '1px solid transparent',
                  color: '#fff',
                  cursor: 'pointer',
                  borderRadius: 12,
                  padding: '2px 8px',
                  fontSize: 11,
                }}
              >
                {rate === 1 ? '1×' : rate === 10 ? '10×' : rate === 60 ? '1min/s' : rate === 600 ? '10min/s' : '1hr/s'}
              </button>
            ))}
            {/* Sim time display */}
            <span style={{ marginLeft: 8, fontVariantNumeric: 'tabular-nums', opacity: 0.8, fontSize: 11 }}>
              {new Date(displaySimTime).toISOString().replace('T', ' ').slice(0, 19)} UTC
            </span>
          </div>
        </div>

        {/* Slide-in Detail Panel */}
        <div style={{
          width: isMobile ? (panelOpen ? '100%' : '0') : (panelOpen ? '380px' : '0'),
          minWidth: isMobile ? undefined : (panelOpen ? '380px' : '0'),
          maxHeight: isMobile ? (panelOpen ? '50vh' : '0') : undefined,
          overflow: 'hidden',
          transition: isMobile ? 'max-height 250ms ease' : 'min-width 250ms ease, width 250ms ease',
          borderLeft: !isMobile && panelOpen ? '1px solid var(--border-color)' : 'none',
          borderTop: isMobile && panelOpen ? '1px solid var(--border-color)' : 'none',
          background: 'var(--bg-secondary)',
          display: 'flex',
          flexDirection: 'column',
        }}>
          {selected && (
            <div style={{ width: isMobile ? '100%' : '380px', overflowY: 'auto', height: '100%' }}>

              {/* Panel header */}
              <div style={{
                padding: '16px', borderBottom: '1px solid var(--border-color)',
                display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
              }}>
                <div>
                  <div style={{ fontSize: '15px', fontWeight: 700, marginBottom: '4px' }}>
                    {selected.sat.name}
                  </div>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>NORAD {selected.sat.id}</span>
                    <span style={{
                      fontSize: '10px', padding: '2px 8px', borderRadius: '10px',
                      background: `${catColor}22`, color: catColor, border: `1px solid ${catColor}44`,
                    }}>
                      {selected.sat.category}
                    </span>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {followMode && selected && (
                    <button
                      onClick={() => setFollowMode(false)}
                      style={{
                        background: 'rgba(255,255,255,0.1)',
                        border: '1px solid rgba(255,255,255,0.3)',
                        color: '#fff',
                        borderRadius: 12,
                        padding: '2px 10px',
                        fontSize: 11,
                        cursor: 'pointer',
                      }}
                    >Following ✕</button>
                  )}
                  <button
                    onClick={() => handleSelectSat(null, null)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: '4px' }}
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              {/* AI description */}
              <div style={{ padding: '16px', borderBottom: '1px solid var(--border-color)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '10px', fontSize: '11px', color: 'var(--text-muted)' }}>
                  <Sparkles size={11} /> AI Summary
                </div>
                {aiLoading ? (
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Generating description...</div>
                ) : aiDesc ? (
                  <div style={{ fontSize: '13px', lineHeight: 1.6, color: 'var(--text-secondary)' }}>{aiDesc}</div>
                ) : null}
              </div>

              {/* Live stats */}
              {selected.geo && (
                <div style={{ padding: '16px', borderBottom: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '10px' }}>Live Position</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '12px' }}>
                    {[
                      { label: 'Altitude',  value: `${Math.round(selected.geo.altKm)} km` },
                      { label: 'Speed',     value: `${selected.geo.speedKmS.toFixed(1)} km/s` },
                      { label: 'Latitude',  value: `${selected.geo.lat.toFixed(2)}°` },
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
                </div>
              )}

              {/* Orbital elements */}
              {tleElements && (
                <div style={{ padding: '16px', borderBottom: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '10px' }}>Orbital Elements</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '12px' }}>
                    {[
                      { label: 'Inclination',  value: tleElements.inclination },
                      { label: 'Eccentricity', value: tleElements.eccentricity },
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
                </div>
              )}

              {/* Pass Predictions */}
              <div style={{ padding: '16px', borderBottom: '1px solid var(--border-color)' }}>
                <div style={{ marginTop: 0, paddingTop: 0 }}>
                  {locationState === 'idle' && (
                    <button
                      onClick={() => {
                        setLocationState('requesting');
                        navigator.geolocation.getCurrentPosition(
                          (pos) => {
                            setObserverLatLon({ lat: pos.coords.latitude, lon: pos.coords.longitude });
                            setLocationState('granted');
                          },
                          () => setLocationState('denied'),
                        );
                      }}
                      style={{
                        background: 'rgba(255,255,255,0.08)',
                        border: '1px solid rgba(255,255,255,0.2)',
                        color: '#fff',
                        borderRadius: 8,
                        padding: '6px 12px',
                        fontSize: 12,
                        cursor: 'pointer',
                        width: '100%',
                      }}
                    >
                      📍 Enable location for pass predictions
                    </button>
                  )}
                  {locationState === 'requesting' && (
                    <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: 12, margin: 0 }}>Requesting location...</p>
                  )}
                  {locationState === 'granted' && (
                    <>
                      <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: 11, margin: '0 0 8px 0', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1 }}>
                        Next Passes
                      </p>
                      {passesLoading && (
                        <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: 12, margin: 0 }}>Computing...</p>
                      )}
                      {!passesLoading && passes.length === 0 && (
                        <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: 12, margin: 0 }}>No visible passes in the next 24 hours</p>
                      )}
                      {!passesLoading && passes.slice(0, 3).map((p) => (
                        <div key={p.riseUtc} style={{ display: 'flex', gap: 8, fontSize: 12, color: 'rgba(255,255,255,0.8)', marginBottom: 4 }}>
                          <span>🛰</span>
                          <span>{new Date(p.riseUtc).toISOString().slice(11, 16)} UTC</span>
                          <span>·</span>
                          <span>max {Math.round(p.maxElDeg)}°</span>
                          <span>·</span>
                          <span>{Math.round(p.durationMin)} min</span>
                        </div>
                      ))}
                    </>
                  )}
                  {locationState === 'denied' && (
                    <p style={{ color: 'rgba(255,255,255,0.3)', fontSize: 12, margin: 0 }}>Location access denied</p>
                  )}
                </div>
              </div>

              {/* Chat */}
              <div style={{ padding: '16px', borderBottom: '1px solid var(--border-color)' }}>
                <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid rgba(255,255,255,0.1)' }}>
                  <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: 11, margin: '0 0 8px 0', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1 }}>
                    Ask about this satellite
                  </p>
                  {/* Message history */}
                  <div style={{ maxHeight: 200, overflowY: 'auto', marginBottom: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {chatMessages.map((m, i) => (
                      <div key={i} style={{
                        alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                        background: m.role === 'user' ? 'rgba(99,102,241,0.3)' : 'rgba(255,255,255,0.08)',
                        borderRadius: 10,
                        padding: '6px 10px',
                        fontSize: 12,
                        color: '#fff',
                        maxWidth: '90%',
                        lineHeight: 1.4,
                        wordBreak: 'break-word',
                      }}>
                        {m.content}
                      </div>
                    ))}
                    {chatLoading && (
                      <div style={{ alignSelf: 'flex-start', color: 'rgba(255,255,255,0.4)', fontSize: 12, padding: '4px 8px' }}>...</div>
                    )}
                  </div>
                  {/* Input row */}
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      value={chatInput}
                      onChange={e => setChatInput(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChatMessage(); } }}
                      placeholder="Ask anything..."
                      style={{
                        flex: 1,
                        background: 'rgba(255,255,255,0.08)',
                        border: '1px solid rgba(255,255,255,0.15)',
                        borderRadius: 8,
                        padding: '6px 10px',
                        color: '#fff',
                        fontSize: 12,
                        outline: 'none',
                      }}
                    />
                    <button
                      onClick={sendChatMessage}
                      disabled={chatLoading || !chatInput.trim()}
                      style={{
                        background: chatLoading || !chatInput.trim() ? 'rgba(99,102,241,0.2)' : 'rgba(99,102,241,0.5)',
                        border: 'none',
                        borderRadius: 8,
                        padding: '6px 12px',
                        color: '#fff',
                        fontSize: 12,
                        cursor: chatLoading || !chatInput.trim() ? 'not-allowed' : 'pointer',
                      }}
                    >Send</button>
                  </div>
                </div>
              </div>

              {/* Share button */}
              <div style={{ padding: '16px' }}>
                <button
                  onClick={handleShare}
                  style={{
                    width: '100%', padding: '10px', borderRadius: '8px',
                    border: `1px solid ${catColor}44`, background: `${catColor}11`,
                    color: catColor, fontSize: '13px', fontWeight: 500,
                    cursor: 'pointer', display: 'flex', alignItems: 'center',
                    justifyContent: 'center', gap: '8px',
                  }}
                >
                  <Share2 size={14} />
                  {copied ? 'Copied!' : 'Share this satellite'}
                </button>
              </div>

            </div>
          )}
        </div>

      </div>
    </div>
  );
}

export default function SatelliteTrackerPage() {
  return (
    <Suspense fallback={<div style={{ padding: '100px', textAlign: 'center', color: '#666' }}>Loading...</div>}>
      <SatelliteTrackerContent />
    </Suspense>
  );
}
