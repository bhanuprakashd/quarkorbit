'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { Sparkles, Search, Loader2, AlertTriangle, ChevronDown, ChevronUp, Filter, ArrowUpDown, Clock, Flame, Target, Crosshair, MapPin, Calendar, User, Zap } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

/* ── Types ─────────────────────────────────────────────────────────── */
interface Supernova {
  name: string; type: string; classification_group: string;
  ra: number | null; dec: number | null; redshift: number | null;
  distance_mpc: number | null; peak_magnitude: number | null;
  absolute_magnitude: number | null; peak_date: string;
  peak_band: string; host_galaxy: string; discovery_date: string;
  discoverer: string; lookback_time_myr: number | null;
  energy_estimate: string | null; ai_analysis: string | null;
}
interface Stats {
  total: number; by_type: Record<string, number>;
  by_group: { Thermonuclear: number; 'Core-collapse': number; Other: number };
  brightest: { name: string; peak_magnitude: number; type: string } | null;
  most_recent: { name: string; discovery_date: string; type: string } | null;
  avg_redshift: number | null;
}
interface ApiResponse { supernovae: Supernova[]; stats: Stats; last_updated: string; error?: string }

type SortKey = 'date' | 'brightness' | 'distance';
type TypeFilter = 'ALL' | 'Ia' | 'II' | 'Ibc' | 'Other';

/* ── Helpers ───────────────────────────────────────────────────────── */
function fmtNum(n: number | null | undefined, digits = 2): string {
  if (n === null || n === undefined) return '--';
  if (Math.abs(n) >= 1e6) return n.toExponential(1);
  return n.toLocaleString(undefined, { maximumFractionDigits: digits });
}

function typeBadgeColor(type: string): string {
  if (!type) return '#606070';
  const t = type.toUpperCase();
  if (t.startsWith('IA') || t === 'IA') return '#f59e0b';
  if (t.startsWith('II')) return '#ef4444';
  if (t.startsWith('IB')) return '#f97316';
  if (t.startsWith('IC')) return '#ec4899';
  return '#606070';
}

function groupBadgeColor(group: string): string {
  switch (group) {
    case 'Thermonuclear': return '#f59e0b';
    case 'Core-collapse': return '#ef4444';
    default: return '#606070';
  }
}

function matchesTypeFilter(type: string, filter: TypeFilter): boolean {
  if (filter === 'ALL') return true;
  const t = (type || '').toUpperCase();
  switch (filter) {
    case 'Ia': return t.includes('IA') && !t.includes('IB') && !t.includes('IC');
    case 'II': return t.startsWith('II');
    case 'Ibc': return t.startsWith('IB') || t.startsWith('IC');
    case 'Other': return !t.includes('IA') && !t.startsWith('II') && !t.startsWith('IB') && !t.startsWith('IC');
  }
}

function formatLookback(myr: number | null): string {
  if (myr === null) return '--';
  if (myr > 1000) return `${(myr / 1000).toFixed(1)} billion years`;
  if (myr > 1) return `${fmtNum(myr, 1)} million years`;
  return `${fmtNum(myr * 1000, 0)} thousand years`;
}

/* ── Main Component ────────────────────────────────────────────────── */
export default function SupernovaTrackerPage() {
  const isMobile = useIsMobile();
  const [data, setData] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [expandedName, setExpandedName] = useState<string | null>(null);

  const fetchData = useCallback(async (search?: string, snType?: string) => {
    const isSearch = !!search;
    if (isSearch) setSearching(true); else setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (snType) params.set('type', snType);
      const paramStr = params.toString();
      const url = `/api/supernova-tracker${paramStr ? '?' + paramStr : ''}`;
      const r = await fetch(url);
      if (!r.ok) throw new Error(`Server error (${r.status})`);
      const json = await r.json();
      if (json.error) throw new Error(json.error);
      setData(json);
    } catch (e: any) {
      setError(e.message || String(e));
    } finally {
      setLoading(false);
      setSearching(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleSearch = useCallback(() => {
    fetchData(searchQuery.trim() || undefined);
  }, [fetchData, searchQuery]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSearch();
  }, [handleSearch]);

  const filteredAndSorted = useMemo(() => {
    if (!data?.supernovae) return [];
    let arr = data.supernovae;
    if (typeFilter !== 'ALL') {
      arr = arr.filter(sn => matchesTypeFilter(sn.type, typeFilter));
    }
    const sorted = [...arr];
    switch (sortKey) {
      case 'date': sorted.sort((a, b) => (b.discovery_date || '').localeCompare(a.discovery_date || '')); break;
      case 'brightness': sorted.sort((a, b) => (a.peak_magnitude ?? 99) - (b.peak_magnitude ?? 99)); break;
      case 'distance': sorted.sort((a, b) => (b.distance_mpc ?? 0) - (a.distance_mpc ?? 0)); break;
    }
    return sorted;
  }, [data, typeFilter, sortKey]);

  const stats = data?.stats;

  /* ── Loading state ─────────────────────────────────────────────── */
  if (loading) return (
    <div style={{ paddingTop: '100px', height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
      <Loader2 size={32} style={{ animation: 'spin 1s linear infinite', color: '#f59e0b' }} />
      <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );

  /* ── Error state ───────────────────────────────────────────────── */
  if (error && !data) return (
    <div style={{ paddingTop: '100px', height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', color: 'var(--text-primary)', gap: '16px' }}>
      <AlertTriangle size={40} color="#ef4444" />
      <p style={{ color: '#ef4444', maxWidth: '400px', textAlign: 'center' }}>{error}</p>
      <button onClick={() => fetchData()} style={{ padding: '8px 24px', borderRadius: '8px', border: '1px solid #f59e0b', background: 'transparent', color: '#f59e0b', cursor: 'pointer', fontSize: '14px' }}>Retry</button>
    </div>
  );

  return (
    <div style={{ paddingTop: '100px', minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      <style jsx>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }
        input::placeholder { color: var(--text-muted); }
      `}</style>

      <div style={{ maxWidth: '1100px', margin: '0 auto', padding: isMobile ? '16px' : '24px 32px' }}>

        {/* ── Header ─────────────────────────────────────────────── */}
        <div style={{ marginBottom: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '6px' }}>
            <Sparkles size={28} color="#f59e0b" />
            <h1 style={{ fontSize: isMobile ? '22px' : '28px', fontWeight: 700, margin: 0, background: 'linear-gradient(135deg, #f59e0b, #ef4444)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              Supernova Tracker
            </h1>
          </div>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: 0, marginLeft: '40px' }}>
            Real-time supernova catalog with AI progenitor analysis
          </p>
        </div>

        {/* ── Stats Row ──────────────────────────────────────────── */}
        {stats && (
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(5, 1fr)', gap: '10px', marginBottom: '20px' }}>
            <StatCard icon={<Target size={18} color="#f59e0b" />} label="Total Tracked" value={stats.total} color="#f59e0b" />
            <StatCard icon={<Flame size={18} color="#f59e0b" />} label="Thermonuclear" value={stats.by_group.Thermonuclear ?? 0} color="#f59e0b" sub="Type Ia" />
            <StatCard icon={<Zap size={18} color="#ef4444" />} label="Core-Collapse" value={stats.by_group['Core-collapse'] ?? 0} color="#ef4444" sub="II/Ib/Ic" />
            {stats.brightest && (
              <StatCard icon={<Sparkles size={18} color="#fbbf24" />} label="Brightest" value={`mag ${stats.brightest.peak_magnitude}`} color="#fbbf24" sub={stats.brightest.name} />
            )}
            {stats.most_recent && (
              <StatCard icon={<Clock size={18} color="#10b981" />} label="Most Recent" value={stats.most_recent.discovery_date.slice(0, 10)} color="#10b981" sub={stats.most_recent.name} />
            )}
          </div>
        )}

        {/* ── Search Bar ─────────────────────────────────────────── */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: '200px', position: 'relative' }}>
            <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Search by supernova name or host galaxy..."
              style={{
                width: '100%', padding: '10px 12px 10px 36px', borderRadius: '8px',
                border: '1px solid var(--border-color)', background: 'var(--bg-secondary)',
                color: 'var(--text-primary)', fontSize: '14px', outline: 'none',
                boxSizing: 'border-box',
              }}
            />
          </div>
          <button
            onClick={handleSearch}
            disabled={searching}
            style={{
              padding: '10px 20px', borderRadius: '8px', border: 'none',
              background: 'linear-gradient(135deg, #f59e0b, #f97316)', color: '#0a0a0f',
              fontWeight: 600, fontSize: '14px', cursor: searching ? 'wait' : 'pointer',
              opacity: searching ? 0.7 : 1, display: 'flex', alignItems: 'center', gap: '6px',
            }}
          >
            {searching ? <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} /> : <Search size={16} />}
            Search
          </button>
        </div>

        {/* ── Type Filter Pills ──────────────────────────────────── */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
          <Filter size={14} color="var(--text-muted)" />
          {([
            ['ALL', 'All', '#f59e0b'],
            ['Ia', 'Type Ia', '#f59e0b'],
            ['II', 'Type II', '#ef4444'],
            ['Ibc', 'Type Ib/c', '#f97316'],
            ['Other', 'Other', '#606070'],
          ] as [TypeFilter, string, string][]).map(([key, label, color]) => (
            <button
              key={key}
              onClick={() => setTypeFilter(key)}
              style={{
                padding: '6px 14px', borderRadius: '20px', border: 'none', fontSize: '12px',
                fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s',
                background: typeFilter === key ? color : 'var(--bg-card)',
                color: typeFilter === key ? '#0a0a0f' : 'var(--text-secondary)',
              }}
            >
              {label}
            </button>
          ))}

          <div style={{ flex: 1 }} />

          {/* Sort pills */}
          <ArrowUpDown size={14} color="var(--text-muted)" />
          {([['date', 'By Date'], ['brightness', 'By Brightness'], ['distance', 'By Distance']] as [SortKey, string][]).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setSortKey(key)}
              style={{
                padding: '5px 12px', borderRadius: '16px', border: sortKey === key ? '1px solid #f59e0b' : '1px solid var(--border-color)',
                fontSize: '11px', cursor: 'pointer', background: 'transparent',
                color: sortKey === key ? '#f59e0b' : 'var(--text-muted)',
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {/* ── Error banner ───────────────────────────────────────── */}
        {error && (
          <div style={{ padding: '10px 16px', borderRadius: '8px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#ef4444', fontSize: '13px', marginBottom: '16px' }}>
            {error}
          </div>
        )}

        {/* ── Supernova List ─────────────────────────────────────── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {filteredAndSorted.length === 0 && (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)' }}>
              <Sparkles size={48} style={{ marginBottom: '12px', opacity: 0.3 }} />
              <p>No supernovae found. Try a different search or filter.</p>
            </div>
          )}

          {filteredAndSorted.map(sn => {
            const expanded = expandedName === sn.name;
            const badgeColor = typeBadgeColor(sn.type);
            const groupColor = groupBadgeColor(sn.classification_group);
            return (
              <div
                key={sn.name}
                style={{
                  background: 'var(--bg-card)', borderRadius: '10px', border: '1px solid var(--border-color)',
                  overflow: 'hidden', transition: 'border-color 0.2s',
                  borderColor: expanded ? badgeColor + '60' : 'var(--border-color)',
                }}
              >
                {/* Card header */}
                <div
                  onClick={() => setExpandedName(expanded ? null : sn.name)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: isMobile ? '8px' : '16px',
                    padding: isMobile ? '10px 12px' : '14px 16px', cursor: 'pointer',
                    flexWrap: isMobile ? 'wrap' : 'nowrap',
                  }}
                >
                  {/* Type badge */}
                  <div style={{
                    padding: '4px 10px', borderRadius: '6px', fontSize: '11px', fontWeight: 700,
                    background: badgeColor + '18', color: badgeColor, border: `1px solid ${badgeColor}40`,
                    whiteSpace: 'nowrap', letterSpacing: '0.5px', minWidth: '50px', textAlign: 'center',
                  }}>
                    {sn.type || '?'}
                  </div>

                  {/* Name & host */}
                  <div style={{ minWidth: isMobile ? '120px' : '180px' }}>
                    <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>{sn.name}</div>
                    {sn.host_galaxy && (
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <MapPin size={10} /> {sn.host_galaxy}
                      </div>
                    )}
                  </div>

                  {/* Key metrics */}
                  <div style={{ display: 'flex', gap: isMobile ? '10px' : '18px', flex: 1, flexWrap: 'wrap', alignItems: 'center' }}>
                    {sn.peak_magnitude !== null && (
                      <MetricChip label="Mag" value={sn.peak_magnitude.toFixed(1)} color="#fbbf24" />
                    )}
                    {sn.redshift !== null && (
                      <MetricChip label="z" value={sn.redshift.toFixed(4)} color="#00d4ff" />
                    )}
                    {sn.distance_mpc !== null && (
                      <MetricChip label="Dist" value={`${fmtNum(sn.distance_mpc, 1)} Mpc`} color="#10b981" />
                    )}
                    {sn.discovery_date && (
                      <MetricChip label="Disc" value={sn.discovery_date.slice(0, 10)} color="var(--text-secondary)" />
                    )}
                  </div>

                  {/* Classification group badge */}
                  {!isMobile && (
                    <div style={{
                      padding: '3px 10px', borderRadius: '12px', fontSize: '10px', fontWeight: 600,
                      background: groupColor + '15', color: groupColor, border: `1px solid ${groupColor}30`,
                      whiteSpace: 'nowrap',
                    }}>
                      {sn.classification_group}
                    </div>
                  )}

                  {expanded ? <ChevronUp size={18} color="var(--text-muted)" /> : <ChevronDown size={18} color="var(--text-muted)" />}
                </div>

                {/* Lookback time + AI preview */}
                {!expanded && (
                  <div style={{ padding: '0 16px 10px', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                    {sn.lookback_time_myr !== null && (
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Clock size={10} /> Light from {formatLookback(sn.lookback_time_myr)} ago
                      </span>
                    )}
                    {isMobile && sn.classification_group !== 'Other' && (
                      <span style={{
                        padding: '2px 8px', borderRadius: '10px', fontSize: '9px', fontWeight: 600,
                        background: groupColor + '15', color: groupColor,
                      }}>
                        {sn.classification_group}
                      </span>
                    )}
                    {sn.ai_analysis && (
                      <span style={{ fontSize: '11px', color: '#7c3aed', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Sparkles size={10} /> AI analysis available
                      </span>
                    )}
                  </div>
                )}

                {/* ── Expanded detail ────────────────────────────── */}
                {expanded && (
                  <div style={{ padding: '0 16px 16px', borderTop: '1px solid var(--border-color)' }}>

                    {/* Lookback callout */}
                    {sn.lookback_time_myr !== null && (
                      <div style={{
                        marginTop: '14px', padding: '10px 14px', borderRadius: '8px',
                        background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.15)',
                        display: 'flex', alignItems: 'center', gap: '10px',
                      }}>
                        <Clock size={18} color="#f59e0b" />
                        <div>
                          <div style={{ fontSize: '13px', fontWeight: 600, color: '#f59e0b' }}>
                            Light from {formatLookback(sn.lookback_time_myr)} ago
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                            Distance: {fmtNum(sn.distance_mpc, 1)} Megaparsecs
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Details grid */}
                    <div style={{
                      display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)',
                      gap: '12px', marginTop: '14px',
                    }}>
                      <DetailCell label="Type" value={sn.type || 'Unknown'} />
                      <DetailCell label="Classification" value={sn.classification_group} />
                      {sn.ra !== null && <DetailCell label="RA" value={sn.ra.toFixed(5) + '\u00B0'} />}
                      {sn.dec !== null && <DetailCell label="Dec" value={sn.dec.toFixed(5) + '\u00B0'} />}
                      {sn.redshift !== null && <DetailCell label="Redshift" value={sn.redshift.toFixed(6)} />}
                      {sn.distance_mpc !== null && <DetailCell label="Luminosity Distance" value={`${fmtNum(sn.distance_mpc, 2)} Mpc`} />}
                      {sn.peak_magnitude !== null && <DetailCell label="Peak Apparent Mag" value={sn.peak_magnitude.toFixed(2) + (sn.peak_band ? ` (${sn.peak_band})` : '')} />}
                      {sn.absolute_magnitude !== null && <DetailCell label="Absolute Mag" value={sn.absolute_magnitude.toFixed(2)} />}
                      {sn.peak_date && <DetailCell label="Peak Date" value={sn.peak_date} />}
                      {sn.discovery_date && <DetailCell label="Discovery Date" value={sn.discovery_date} />}
                      {sn.host_galaxy && <DetailCell label="Host Galaxy" value={sn.host_galaxy} />}
                      {sn.discoverer && <DetailCell label="Discoverer" value={sn.discoverer} />}
                    </div>

                    {/* Energy estimate */}
                    {sn.energy_estimate && (
                      <div style={{ marginTop: '14px' }}>
                        <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '6px' }}>Estimated Energy Release</div>
                        <div style={{
                          padding: '8px 14px', borderRadius: '8px', background: 'var(--bg-secondary)',
                          border: '1px solid var(--border-color)', fontSize: '13px', color: '#f59e0b', fontWeight: 500,
                          display: 'flex', alignItems: 'center', gap: '8px',
                        }}>
                          <Zap size={14} />
                          {sn.energy_estimate}
                        </div>
                      </div>
                    )}

                    {/* AI Analysis */}
                    {sn.ai_analysis && (
                      <div style={{
                        marginTop: '16px', padding: '14px 16px', borderRadius: '10px',
                        background: 'rgba(124,58,237,0.06)', borderLeft: '3px solid #7c3aed',
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                          <Sparkles size={14} color="#7c3aed" />
                          <span style={{ fontSize: '11px', fontWeight: 700, color: '#7c3aed', textTransform: 'uppercase', letterSpacing: '0.5px' }}>AI Progenitor Analysis</span>
                        </div>
                        <p style={{ fontSize: '13px', lineHeight: '1.6', color: 'var(--text-secondary)', margin: 0 }}>{sn.ai_analysis}</p>
                      </div>
                    )}

                    {/* Links */}
                    <div style={{ marginTop: '12px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <a
                        href={`https://sne.space/sne/${encodeURIComponent(sn.name)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          fontSize: '12px', color: '#f59e0b', textDecoration: 'none',
                          padding: '4px 12px', borderRadius: '6px', border: '1px solid rgba(245,158,11,0.3)',
                          background: 'rgba(245,158,11,0.05)',
                        }}
                      >
                        View on Open SN Catalog
                      </a>
                      <a
                        href={`https://www.wis-tns.org/search?name=${encodeURIComponent(sn.name.replace('SN', '').trim())}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          fontSize: '12px', color: 'var(--text-muted)', textDecoration: 'none',
                          padding: '4px 12px', borderRadius: '6px', border: '1px solid var(--border-color)',
                          background: 'transparent',
                        }}
                      >
                        Search TNS
                      </a>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* ── Footer ─────────────────────────────────────────────── */}
        {data?.last_updated && (
          <div style={{ textAlign: 'center', padding: '24px 0 32px', color: 'var(--text-muted)', fontSize: '11px' }}>
            Data from Open Supernova Catalog (astrocats) | Updated {new Date(data.last_updated).toLocaleString()}
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Sub-components ──────────────────────────────────────────────── */

function StatCard({ icon, label, value, color, sub }: { icon: React.ReactNode; label: string; value: number | string; color: string; sub?: string }) {
  return (
    <div style={{
      background: 'var(--bg-secondary)', borderRadius: '12px', padding: '12px 14px',
      border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: '10px',
    }}>
      <div style={{ width: '34px', height: '34px', borderRadius: '9px', background: color + '15', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        {icon}
      </div>
      <div style={{ overflow: 'hidden' }}>
        <div style={{ fontSize: '9px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{label}</div>
        <div style={{ fontSize: '17px', fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {typeof value === 'number' ? value.toLocaleString() : value}
        </div>
        {sub && <div style={{ fontSize: '10px', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub}</div>}
      </div>
    </div>
  );
}

function MetricChip({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
      <span style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>{label}</span>
      <span style={{ fontSize: '13px', fontWeight: 600, color }}>{value}</span>
    </div>
  );
}

function DetailCell({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.3px', marginBottom: '3px' }}>{label}</div>
      <div style={{ fontSize: '13px', color: 'var(--text-primary)', fontWeight: 500 }}>{value}</div>
    </div>
  );
}
