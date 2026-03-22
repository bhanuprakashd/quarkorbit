'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { Layers, Radio, Sun, Zap, Atom, ChevronDown, ChevronUp, RefreshCw, Loader2, AlertTriangle } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

// ── Types ────────────────────────────────────────────────────────────────

interface EventDetails {
  [key: string]: any;
}

interface Coordinates {
  ra: number | null;
  dec: number | null;
}

interface MMEvent {
  id: string;
  name: string;
  messenger: string;
  timestamp: string | null;
  description: string;
  significance: string;
  coordinates: Coordinates | null;
  details: EventDetails;
  multi_messenger_candidate: boolean;
  correlated_events: string[];
}

interface MessengerStatus {
  count: number;
  latest: string | null;
  status?: string;
  current_xray_class?: string;
  current_level?: string;
  proton_flux_10mev?: number | null;
}

interface MMCandidate {
  event_name: string;
  messengers: string[];
  confidence: string;
}

interface MMResponse {
  events: MMEvent[];
  messenger_summary: Record<string, MessengerStatus>;
  multi_messenger_candidates: MMCandidate[];
  stats: {
    total_events: number;
    multi_messenger_count: number;
    by_messenger: Record<string, number>;
  };
  last_updated: string;
  error?: string;
}

type MessengerFilter = 'all' | 'gravitational_wave' | 'electromagnetic' | 'cosmic_ray' | 'neutrino' | 'radio';

// ── Constants ────────────────────────────────────────────────────────────

const MESSENGER_CONFIG: Record<string, { label: string; color: string; icon: string; border: string }> = {
  gravitational_wave: { label: 'Gravitational Waves', color: '#a78bfa', icon: 'wave', border: '#7c3aed' },
  electromagnetic: { label: 'Electromagnetic', color: '#fbbf24', icon: 'sun', border: '#f59e0b' },
  cosmic_ray: { label: 'Cosmic Rays', color: '#34d399', icon: 'zap', border: '#10b981' },
  neutrino: { label: 'Neutrinos', color: '#22d3ee', icon: 'atom', border: '#06b6d4' },
  radio: { label: 'Radio (FRB)', color: '#60a5fa', icon: 'radio', border: '#3b82f6' },
};

const SIGNIFICANCE_COLORS: Record<string, string> = {
  exceptional: '#ef4444',
  high: '#f59e0b',
  moderate: '#3b82f6',
  routine: '#6b7280',
};

const FILTER_OPTIONS: { key: MessengerFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'gravitational_wave', label: 'Gravitational Waves' },
  { key: 'electromagnetic', label: 'Electromagnetic' },
  { key: 'cosmic_ray', label: 'Cosmic Rays' },
  { key: 'neutrino', label: 'Neutrinos' },
  { key: 'radio', label: 'Radio' },
];

// ── Messenger Icon Component ─────────────────────────────────────────────

function MessengerIcon({ messenger, size = 18 }: { messenger: string; size?: number }) {
  const color = MESSENGER_CONFIG[messenger]?.color || '#a0a0b0';
  switch (messenger) {
    case 'gravitational_wave':
      return <Radio size={size} color={color} />;
    case 'electromagnetic':
      return <Sun size={size} color={color} />;
    case 'cosmic_ray':
      return <Zap size={size} color={color} />;
    case 'neutrino':
      return <Atom size={size} color={color} />;
    case 'radio':
      return <Radio size={size} color={color} />;
    default:
      return <Layers size={size} color={color} />;
  }
}

// ── Status Dot ───────────────────────────────────────────────────────────

function StatusDot({ status }: { status: string }) {
  const color =
    status === 'active' || status === 'elevated'
      ? '#10b981'
      : status === 'quiet' || status === 'Background'
        ? '#6b7280'
        : '#f59e0b';

  return (
    <span
      style={{
        display: 'inline-block',
        width: 8,
        height: 8,
        borderRadius: '50%',
        backgroundColor: color,
        boxShadow: `0 0 6px ${color}`,
        marginRight: 6,
      }}
    />
  );
}

// ── Format Timestamp ─────────────────────────────────────────────────────

function formatTimestamp(ts: string | null): string {
  if (!ts) return 'Unknown';
  try {
    const d = new Date(ts);
    if (isNaN(d.getTime())) return ts.slice(0, 19);
    const now = new Date();
    const diff = now.getTime() - d.getTime();
    const hours = diff / 3600000;
    if (hours < 1) return `${Math.round(diff / 60000)}m ago`;
    if (hours < 24) return `${Math.round(hours)}h ago`;
    if (hours < 168) return `${Math.round(hours / 24)}d ago`;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return ts.slice(0, 19);
  }
}

// ── Main Component ───────────────────────────────────────────────────────

export default function MultiMessengerPage() {
  const isMobile = useIsMobile();
  const [data, setData] = useState<MMResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<MessengerFilter>('all');
  const [expandedEvent, setExpandedEvent] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch('/api/multi-messenger');
      if (!res.ok) throw new Error(`Failed to fetch: ${res.status}`);
      const json = await res.json();
      if (json.error) throw new Error(json.error);
      setData(json);
      setLastRefresh(new Date());
    } catch (e: any) {
      setError(e.message || 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 300000); // 5 minutes
    return () => clearInterval(interval);
  }, [fetchData]);

  const filteredEvents = useMemo(() => {
    if (!data) return [];
    if (filter === 'all') return data.events;
    return data.events.filter((e) => e.messenger === filter);
  }, [data, filter]);

  // ── Styles ─────────────────────────────────────────────────────────────

  const styles = {
    page: {
      minHeight: '100vh',
      paddingTop: '100px',
      backgroundColor: '#0a0a0f',
      color: '#f0f0f5',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    } as React.CSSProperties,
    container: {
      maxWidth: 1200,
      margin: '0 auto',
      padding: isMobile ? '16px 12px' : '32px 24px',
    } as React.CSSProperties,
    header: {
      display: 'flex',
      alignItems: 'center',
      gap: 12,
      marginBottom: 8,
      flexWrap: 'wrap' as const,
    } as React.CSSProperties,
    title: {
      fontSize: isMobile ? 24 : 32,
      fontWeight: 700,
      background: 'linear-gradient(135deg, #a78bfa, #22d3ee)',
      WebkitBackgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
      margin: 0,
    } as React.CSSProperties,
    subtitle: {
      color: '#a0a0b0',
      fontSize: isMobile ? 13 : 15,
      marginBottom: 24,
      lineHeight: 1.5,
    } as React.CSSProperties,
    refreshBtn: {
      background: 'transparent',
      border: '1px solid #2a2a3a',
      borderRadius: 8,
      color: '#a0a0b0',
      padding: '6px 12px',
      cursor: 'pointer',
      display: 'flex',
      alignItems: 'center',
      gap: 6,
      fontSize: 12,
      marginLeft: 'auto',
    } as React.CSSProperties,
    statusGrid: {
      display: 'grid',
      gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(5, 1fr)',
      gap: isMobile ? 8 : 12,
      marginBottom: 24,
    } as React.CSSProperties,
    statusCard: (messenger: string) => ({
      background: '#15151f',
      border: `1px solid ${MESSENGER_CONFIG[messenger]?.border || '#2a2a3a'}33`,
      borderRadius: 12,
      padding: isMobile ? '12px 10px' : '16px',
      position: 'relative' as const,
      overflow: 'hidden' as const,
    }),
    statusCardGlow: (messenger: string) => ({
      position: 'absolute' as const,
      top: 0,
      left: 0,
      right: 0,
      height: 2,
      background: MESSENGER_CONFIG[messenger]?.border || '#2a2a3a',
      opacity: 0.6,
    }),
    candidateSection: {
      marginBottom: 24,
    } as React.CSSProperties,
    candidateCard: {
      background: 'linear-gradient(135deg, #1a1a0f, #15151f)',
      border: '1px solid #f59e0b44',
      borderRadius: 12,
      padding: isMobile ? 14 : 20,
      marginBottom: 12,
    } as React.CSSProperties,
    candidateBadge: {
      display: 'inline-block',
      background: 'linear-gradient(135deg, #f59e0b, #d97706)',
      color: '#000',
      fontSize: 10,
      fontWeight: 700,
      padding: '3px 8px',
      borderRadius: 4,
      letterSpacing: '0.5px',
      textTransform: 'uppercase' as const,
    } as React.CSSProperties,
    filterRow: {
      display: 'flex',
      gap: 8,
      marginBottom: 20,
      flexWrap: 'wrap' as const,
    } as React.CSSProperties,
    filterPill: (active: boolean) => ({
      padding: '6px 14px',
      borderRadius: 20,
      border: active ? '1px solid #a78bfa' : '1px solid #2a2a3a',
      background: active ? '#a78bfa22' : '#12121a',
      color: active ? '#a78bfa' : '#a0a0b0',
      cursor: 'pointer',
      fontSize: 13,
      fontWeight: active ? 600 : 400,
      transition: 'all 0.2s',
    }),
    sectionTitle: {
      fontSize: isMobile ? 16 : 20,
      fontWeight: 600,
      color: '#f0f0f5',
      marginBottom: 16,
      display: 'flex',
      alignItems: 'center',
      gap: 8,
    } as React.CSSProperties,
    eventCard: (messenger: string, isCandidate: boolean) => ({
      background: isCandidate ? '#15151f' : '#12121a',
      border: isCandidate
        ? '1px solid #f59e0b44'
        : `1px solid ${MESSENGER_CONFIG[messenger]?.border || '#2a2a3a'}22`,
      borderLeft: `3px solid ${MESSENGER_CONFIG[messenger]?.border || '#2a2a3a'}`,
      borderRadius: 10,
      padding: isMobile ? '12px 10px' : '16px 20px',
      marginBottom: 10,
      cursor: 'pointer',
      transition: 'all 0.2s',
    }),
    eventHeader: {
      display: 'flex',
      alignItems: 'flex-start',
      gap: 10,
      flexWrap: 'wrap' as const,
    } as React.CSSProperties,
    eventName: {
      fontSize: isMobile ? 13 : 15,
      fontWeight: 600,
      color: '#f0f0f5',
      flex: 1,
      minWidth: 0,
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: isMobile ? ('normal' as const) : ('nowrap' as const),
    } as React.CSSProperties,
    sigBadge: (sig: string) => ({
      display: 'inline-block',
      fontSize: 10,
      fontWeight: 600,
      padding: '2px 8px',
      borderRadius: 4,
      background: `${SIGNIFICANCE_COLORS[sig] || '#6b7280'}22`,
      color: SIGNIFICANCE_COLORS[sig] || '#6b7280',
      textTransform: 'uppercase' as const,
      letterSpacing: '0.3px',
      whiteSpace: 'nowrap' as const,
    }),
    eventTimestamp: {
      fontSize: 12,
      color: '#606070',
      whiteSpace: 'nowrap' as const,
    } as React.CSSProperties,
    eventDescription: {
      fontSize: 13,
      color: '#a0a0b0',
      marginTop: 6,
      lineHeight: 1.5,
    } as React.CSSProperties,
    expandedDetails: {
      marginTop: 14,
      padding: '14px 16px',
      background: '#0d0d14',
      borderRadius: 8,
      border: '1px solid #2a2a3a',
    } as React.CSSProperties,
    detailRow: {
      display: 'flex',
      justifyContent: 'space-between',
      padding: '4px 0',
      fontSize: 13,
      borderBottom: '1px solid #1a1a25',
    } as React.CSSProperties,
    detailLabel: {
      color: '#606070',
      fontWeight: 500,
    } as React.CSSProperties,
    detailValue: {
      color: '#f0f0f5',
      textAlign: 'right' as const,
      maxWidth: '60%',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
    } as React.CSSProperties,
    correlatedList: {
      marginTop: 10,
      padding: '10px 14px',
      background: '#f59e0b0a',
      borderRadius: 8,
      border: '1px solid #f59e0b22',
    } as React.CSSProperties,
    loadingContainer: {
      display: 'flex',
      flexDirection: 'column' as const,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '60vh',
      gap: 16,
    } as React.CSSProperties,
    errorContainer: {
      display: 'flex',
      flexDirection: 'column' as const,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '40vh',
      gap: 12,
      textAlign: 'center' as const,
    } as React.CSSProperties,
    emptyState: {
      textAlign: 'center' as const,
      padding: '48px 24px',
      color: '#606070',
      fontSize: 15,
    } as React.CSSProperties,
    metaRow: {
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      marginTop: 4,
      flexWrap: 'wrap' as const,
    } as React.CSSProperties,
  };

  // ── Loading ────────────────────────────────────────────────────────────

  if (loading && !data) {
    return (
      <div style={styles.page}>
        <div style={styles.loadingContainer}>
          <Loader2 size={36} color="#a78bfa" style={{ animation: 'spin 1s linear infinite' }} />
          <p style={{ color: '#a0a0b0', fontSize: 15 }}>Scanning all messenger channels...</p>
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      </div>
    );
  }

  // ── Error ──────────────────────────────────────────────────────────────

  if (error && !data) {
    return (
      <div style={styles.page}>
        <div style={styles.errorContainer}>
          <AlertTriangle size={36} color="#ef4444" />
          <p style={{ color: '#ef4444', fontSize: 16, fontWeight: 600 }}>Multi-Messenger Hub Offline</p>
          <p style={{ color: '#a0a0b0', fontSize: 14, maxWidth: 400 }}>{error}</p>
          <button onClick={fetchData} style={{ ...styles.refreshBtn, marginLeft: 0, marginTop: 8 }}>
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { messenger_summary, multi_messenger_candidates, stats } = data;

  // ── Render ─────────────────────────────────────────────────────────────

  return (
    <div style={styles.page}>
      <div style={styles.container}>
        {/* Header */}
        <div style={styles.header}>
          <Layers size={isMobile ? 24 : 30} color="#a78bfa" />
          <h1 style={styles.title}>Multi-Messenger Astronomy Hub</h1>
          <button onClick={fetchData} style={styles.refreshBtn} disabled={loading}>
            <RefreshCw size={14} style={loading ? { animation: 'spin 1s linear infinite' } : {}} />
            {loading ? 'Updating...' : 'Refresh'}
          </button>
        </div>
        <p style={styles.subtitle}>
          Unified gravitational wave, electromagnetic, neutrino &amp; cosmic ray correlation
          {data.last_updated && (
            <span style={{ marginLeft: 12, fontSize: 11, color: '#606070' }}>
              Updated {formatTimestamp(data.last_updated)}
            </span>
          )}
        </p>

        {/* Messenger Status Dashboard */}
        <div style={styles.statusGrid}>
          {/* Gravitational Waves */}
          <div style={styles.statusCard('gravitational_wave')}>
            <div style={styles.statusCardGlow('gravitational_wave')} />
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <Radio size={18} color="#a78bfa" />
              <span style={{ fontSize: 12, fontWeight: 600, color: '#a78bfa' }}>Gravitational Waves</span>
            </div>
            <div style={{ fontSize: 28, fontWeight: 700, color: '#f0f0f5', marginBottom: 4 }}>
              {messenger_summary?.gravitational_wave?.count ?? 0}
            </div>
            <div style={{ fontSize: 11, color: '#a0a0b0', marginBottom: 4 }}>
              <StatusDot status={messenger_summary?.gravitational_wave?.status || 'quiet'} />
              {messenger_summary?.gravitational_wave?.status === 'active' ? 'Active' : 'Quiet'}
            </div>
            {messenger_summary?.gravitational_wave?.latest && (
              <div style={{ fontSize: 11, color: '#606070', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                Latest: {messenger_summary.gravitational_wave.latest}
              </div>
            )}
          </div>

          {/* Electromagnetic */}
          <div style={styles.statusCard('electromagnetic')}>
            <div style={styles.statusCardGlow('electromagnetic')} />
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <Sun size={18} color="#fbbf24" />
              <span style={{ fontSize: 12, fontWeight: 600, color: '#fbbf24' }}>Electromagnetic</span>
            </div>
            <div style={{ fontSize: 28, fontWeight: 700, color: '#f0f0f5', marginBottom: 4 }}>
              {messenger_summary?.electromagnetic?.count ?? 0}
            </div>
            <div style={{ fontSize: 11, color: '#a0a0b0', marginBottom: 4 }}>
              X-ray: {messenger_summary?.electromagnetic?.current_xray_class || 'Quiet'}
            </div>
            {messenger_summary?.electromagnetic?.latest && (
              <div style={{ fontSize: 11, color: '#606070', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                Latest: {messenger_summary.electromagnetic.latest}
              </div>
            )}
          </div>

          {/* Cosmic Rays */}
          <div style={styles.statusCard('cosmic_ray')}>
            <div style={styles.statusCardGlow('cosmic_ray')} />
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <Zap size={18} color="#34d399" />
              <span style={{ fontSize: 12, fontWeight: 600, color: '#34d399' }}>Cosmic Rays</span>
            </div>
            <div style={{ fontSize: 20, fontWeight: 700, color: '#f0f0f5', marginBottom: 4 }}>
              {messenger_summary?.cosmic_ray?.current_level || 'Background'}
            </div>
            {messenger_summary?.cosmic_ray?.proton_flux_10mev != null && (
              <div style={{ fontSize: 11, color: '#a0a0b0' }}>
                Flux: {messenger_summary.cosmic_ray.proton_flux_10mev} pfu
              </div>
            )}
          </div>

          {/* Neutrinos */}
          <div style={styles.statusCard('neutrino')}>
            <div style={styles.statusCardGlow('neutrino')} />
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <Atom size={18} color="#22d3ee" />
              <span style={{ fontSize: 12, fontWeight: 600, color: '#22d3ee' }}>Neutrinos</span>
            </div>
            <div style={{ fontSize: 28, fontWeight: 700, color: '#f0f0f5', marginBottom: 4 }}>
              {messenger_summary?.neutrino?.count ?? 0}
            </div>
            {messenger_summary?.neutrino?.latest ? (
              <div style={{ fontSize: 11, color: '#606070', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                Latest: {messenger_summary.neutrino.latest}
              </div>
            ) : (
              <div style={{ fontSize: 11, color: '#606070' }}>No recent detections</div>
            )}
          </div>

          {/* Radio (FRB) */}
          <div style={styles.statusCard('radio')}>
            <div style={styles.statusCardGlow('radio')} />
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <Radio size={18} color="#60a5fa" />
              <span style={{ fontSize: 12, fontWeight: 600, color: '#60a5fa' }}>Radio (FRB)</span>
            </div>
            <div style={{ fontSize: 28, fontWeight: 700, color: '#f0f0f5', marginBottom: 4 }}>
              {messenger_summary?.radio?.count ?? 0}
            </div>
            {messenger_summary?.radio?.latest ? (
              <div style={{ fontSize: 11, color: '#606070', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                Latest: {messenger_summary.radio.latest}
              </div>
            ) : (
              <div style={{ fontSize: 11, color: '#606070' }}>No recent bursts</div>
            )}
          </div>
        </div>

        {/* Multi-Messenger Candidates */}
        {multi_messenger_candidates && multi_messenger_candidates.length > 0 && (
          <div style={styles.candidateSection}>
            <h2 style={styles.sectionTitle}>
              <span style={styles.candidateBadge}>MULTI-MESSENGER</span>
              <span>Candidate Events</span>
              <span style={{ fontSize: 13, color: '#606070', fontWeight: 400 }}>
                ({multi_messenger_candidates.length} found)
              </span>
            </h2>
            {multi_messenger_candidates.map((candidate, i) => (
              <div key={i} style={styles.candidateCard}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
                  <span style={styles.candidateBadge}>MULTI-MESSENGER</span>
                  <span style={{ fontSize: 15, fontWeight: 600, color: '#f0f0f5' }}>
                    {candidate.event_name}
                  </span>
                  <span
                    style={{
                      fontSize: 11,
                      color:
                        candidate.confidence === 'high'
                          ? '#10b981'
                          : candidate.confidence === 'medium'
                            ? '#f59e0b'
                            : '#6b7280',
                      fontWeight: 600,
                      marginLeft: 'auto',
                    }}
                  >
                    {candidate.confidence.toUpperCase()} CONFIDENCE
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {candidate.messengers.map((m) => (
                    <span
                      key={m}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '4px 10px',
                        borderRadius: 6,
                        background: `${MESSENGER_CONFIG[m]?.border || '#6b7280'}15`,
                        border: `1px solid ${MESSENGER_CONFIG[m]?.border || '#6b7280'}33`,
                        fontSize: 12,
                        color: MESSENGER_CONFIG[m]?.color || '#a0a0b0',
                      }}
                    >
                      <MessengerIcon messenger={m} size={12} />
                      {MESSENGER_CONFIG[m]?.label || m}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Filter Pills */}
        <div style={styles.filterRow}>
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              onClick={() => setFilter(opt.key)}
              style={styles.filterPill(filter === opt.key)}
            >
              {opt.label}
              {opt.key !== 'all' && stats?.by_messenger?.[opt.key] != null && (
                <span style={{ marginLeft: 4, opacity: 0.7 }}>({stats.by_messenger[opt.key]})</span>
              )}
            </button>
          ))}
        </div>

        {/* Unified Timeline */}
        <h2 style={styles.sectionTitle}>
          Unified Timeline
          <span style={{ fontSize: 13, color: '#606070', fontWeight: 400 }}>
            ({filteredEvents.length} events)
          </span>
        </h2>

        {filteredEvents.length === 0 ? (
          <div style={styles.emptyState}>No events found for this messenger type.</div>
        ) : (
          filteredEvents.map((event) => {
            const isExpanded = expandedEvent === event.id;
            const config = MESSENGER_CONFIG[event.messenger];

            return (
              <div
                key={event.id}
                style={styles.eventCard(event.messenger, event.multi_messenger_candidate)}
                onClick={() => setExpandedEvent(isExpanded ? null : event.id)}
              >
                {/* Event Header */}
                <div style={styles.eventHeader}>
                  <MessengerIcon messenger={event.messenger} size={16} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={styles.eventName}>{event.name}</span>
                      <span style={styles.sigBadge(event.significance)}>{event.significance}</span>
                      {event.multi_messenger_candidate && (
                        <span style={styles.candidateBadge}>MULTI-MESSENGER</span>
                      )}
                    </div>
                    <div style={styles.metaRow}>
                      <span
                        style={{
                          fontSize: 11,
                          color: config?.color || '#a0a0b0',
                          fontWeight: 500,
                        }}
                      >
                        {config?.label || event.messenger}
                      </span>
                      <span style={{ color: '#2a2a3a' }}>|</span>
                      <span style={styles.eventTimestamp}>{formatTimestamp(event.timestamp)}</span>
                    </div>
                  </div>
                  {isExpanded ? (
                    <ChevronUp size={16} color="#606070" />
                  ) : (
                    <ChevronDown size={16} color="#606070" />
                  )}
                </div>

                {/* Description */}
                <p style={styles.eventDescription}>{event.description}</p>

                {/* Expanded Details */}
                {isExpanded && (
                  <div style={styles.expandedDetails}>
                    {Object.entries(event.details || {}).map(([key, value]) => {
                      if (value == null || value === '' || key === 'body_preview') return null;
                      return (
                        <div key={key} style={styles.detailRow}>
                          <span style={styles.detailLabel}>
                            {key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                          </span>
                          <span style={styles.detailValue}>
                            {typeof value === 'number' ? value.toLocaleString() : String(value)}
                          </span>
                        </div>
                      );
                    })}

                    {/* Body preview for GCN circulars */}
                    {event.details?.body_preview && (
                      <div style={{ marginTop: 10, fontSize: 12, color: '#a0a0b0', lineHeight: 1.6, fontStyle: 'italic' }}>
                        {event.details.body_preview}
                      </div>
                    )}

                    {/* Coordinates */}
                    {event.coordinates && (
                      <div style={styles.detailRow}>
                        <span style={styles.detailLabel}>Coordinates</span>
                        <span style={styles.detailValue}>
                          RA: {event.coordinates.ra}, Dec: {event.coordinates.dec}
                        </span>
                      </div>
                    )}

                    {/* Correlated Events */}
                    {event.correlated_events && event.correlated_events.length > 0 && (
                      <div style={styles.correlatedList}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: '#f59e0b', marginBottom: 6 }}>
                          Correlated Events
                        </div>
                        {event.correlated_events.map((name, i) => (
                          <div key={i} style={{ fontSize: 12, color: '#a0a0b0', padding: '2px 0' }}>
                            {name}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}

        {/* Footer Stats */}
        <div
          style={{
            marginTop: 32,
            padding: '16px 20px',
            background: '#12121a',
            borderRadius: 10,
            border: '1px solid #2a2a3a',
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 16,
            fontSize: 13,
          }}
        >
          <div>
            <span style={{ color: '#606070' }}>Total Events: </span>
            <span style={{ color: '#f0f0f5', fontWeight: 600 }}>{stats?.total_events || 0}</span>
          </div>
          <div>
            <span style={{ color: '#606070' }}>Multi-Messenger Candidates: </span>
            <span style={{ color: '#f59e0b', fontWeight: 600 }}>{stats?.multi_messenger_count || 0}</span>
          </div>
          <div>
            <span style={{ color: '#606070' }}>Sources: </span>
            <span style={{ color: '#a0a0b0' }}>GWOSC, NOAA GOES, GCN Circulars</span>
          </div>
        </div>

        <style>{`
          @keyframes spin { to { transform: rotate(360deg); } }
        `}</style>
      </div>
    </div>
  );
}
