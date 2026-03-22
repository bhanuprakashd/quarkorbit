'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Rocket, MapPin, Clock, Loader2, AlertTriangle, RefreshCw, ExternalLink, Video, Building2 } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

interface LaunchPad { name: string; location: string; country: string; lat: number; lng: number; }
interface LaunchAgency { name: string; country: string; logo_url: string; }
interface LaunchRocket { name: string; image_url: string; }
interface LaunchMission { name: string; description: string; type: string; orbit: string; }

interface Launch {
  name: string;
  status: string;
  net: string;
  rocket: LaunchRocket;
  mission: LaunchMission;
  pad: LaunchPad;
  agency: LaunchAgency;
  countdown_seconds: number;
  webcast_live: boolean;
  video_url: string;
}

interface LaunchData {
  upcoming: Launch[];
  recent: Launch[];
  next_launch: Launch | null;
  stats: { total_upcoming: number; by_agency: Record<string, number>; by_pad_country: Record<string, number> };
}

const ACCENT = '#3b82f6';
const STATUS_COLORS: Record<string, string> = {
  Go: '#22c55e',
  TBD: '#eab308',
  TBC: '#f97316',
  Success: '#22c55e',
  Failure: '#ef4444',
  'In Flight': '#3b82f6',
};

function statusColor(status: string): string {
  if (!status) return '#6b7280';
  for (const [key, color] of Object.entries(STATUS_COLORS)) {
    if (status.toLowerCase().includes(key.toLowerCase())) return color;
  }
  return '#6b7280';
}

function formatDate(dateStr: string): string {
  try {
    return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch { return dateStr; }
}

function CountdownTimer({ initialSeconds }: { initialSeconds: number }) {
  const [remaining, setRemaining] = useState(initialSeconds);
  const startRef = useRef(Date.now());
  const initialRef = useRef(initialSeconds);

  useEffect(() => {
    startRef.current = Date.now();
    initialRef.current = initialSeconds;
    setRemaining(initialSeconds);
  }, [initialSeconds]);

  useEffect(() => {
    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startRef.current) / 1000);
      const newVal = Math.max(0, initialRef.current - elapsed);
      setRemaining(newVal);
      if (newVal <= 0) clearInterval(interval);
    }, 1000);
    return () => clearInterval(interval);
  }, [initialSeconds]);

  if (remaining <= 0) {
    return <span style={{ color: '#22c55e', fontWeight: 700 }}>LIFTOFF!</span>;
  }

  const days = Math.floor(remaining / 86400);
  const hours = Math.floor((remaining % 86400) / 3600);
  const mins = Math.floor((remaining % 3600) / 60);
  const secs = remaining % 60;

  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
      {[
        { val: days, label: 'DAYS' },
        { val: hours, label: 'HRS' },
        { val: mins, label: 'MIN' },
        { val: secs, label: 'SEC' },
      ].map((unit, i) => (
        <div key={i} style={{ textAlign: 'center' }}>
          <div style={{
            fontSize: '28px', fontWeight: 800, color: 'var(--text-primary)',
            fontFamily: 'monospace', letterSpacing: '2px', lineHeight: 1,
          }}>
            {pad(unit.val)}
          </div>
          <div style={{ fontSize: '9px', color: 'var(--text-muted)', fontWeight: 600, marginTop: '4px', letterSpacing: '1px' }}>
            {unit.label}
          </div>
        </div>
      ))}
    </div>
  );
}

const STATUS_FILTERS = ['All', 'Go', 'TBD', 'TBC'];

export default function LaunchTrackerPage() {
  const isMobile = useIsMobile();
  const [data, setData] = useState<LaunchData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [statusFilter, setStatusFilter] = useState('All');

  const fetchData = useCallback(async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const r = await fetch('/api/launches');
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
    const interval = setInterval(() => fetchData(true), 5 * 60 * 1000);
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
  const { upcoming, recent, next_launch, stats } = data;

  const filteredUpcoming = statusFilter === 'All'
    ? upcoming
    : upcoming?.filter(l => l.status?.toLowerCase().includes(statusFilter.toLowerCase())) ?? [];

  const cardStyle: React.CSSProperties = {
    background: 'var(--bg-card)', borderRadius: '14px', border: '1px solid var(--border-color)', padding: '16px',
  };

  return (
    <div style={{ paddingTop: '100px', minHeight: '100vh', background: 'var(--bg-primary)' }}>
      <div style={{ maxWidth: '1100px', margin: '0 auto', padding: isMobile ? '16px 12px' : '24px 24px' }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '20px' }}>
          <div style={{
            width: '52px', height: '52px', borderRadius: '16px',
            background: `${ACCENT}25`, border: `1px solid ${ACCENT}50`,
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}>
            <Rocket size={28} color={ACCENT} />
          </div>
          <div style={{ flex: 1 }}>
            <h1 style={{ fontSize: isMobile ? '20px' : '24px', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>Launch Mission Control</h1>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
              {stats?.total_upcoming ?? 0} upcoming launches worldwide
            </p>
          </div>
          <button onClick={() => fetchData(true)} disabled={refreshing} title="Refresh data" style={{
            padding: '8px', borderRadius: '8px', border: '1px solid var(--border-color)',
            background: 'var(--bg-card)', color: 'var(--text-muted)', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <RefreshCw size={16} style={refreshing ? { animation: 'spin 1s linear infinite' } : undefined} />
          </button>
        </div>

        {/* HERO: Next Launch */}
        {next_launch && (
          <div style={{
            ...cardStyle, marginBottom: '24px', padding: isMobile ? '20px 16px' : '24px',
            borderLeft: `4px solid ${statusColor(next_launch.status)}`,
            display: 'flex', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? '16px' : '24px', alignItems: isMobile ? 'stretch' : 'center',
          }}>
            {/* Rocket image */}
            {next_launch.rocket?.image_url && (
              <div style={{
                width: isMobile ? '100%' : '140px', height: isMobile ? '160px' : '140px',
                borderRadius: '10px', overflow: 'hidden', flexShrink: 0, background: '#000',
              }}>
                <img src={next_launch.rocket.image_url} alt={next_launch.rocket?.name ?? 'Rocket'} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              </div>
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '10px', fontWeight: 700, padding: '3px 10px', borderRadius: '10px', background: `${statusColor(next_launch.status)}20`, color: statusColor(next_launch.status), textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  {next_launch.status}
                </span>
                {next_launch.webcast_live && (
                  <span style={{ fontSize: '10px', fontWeight: 700, padding: '3px 10px', borderRadius: '10px', background: '#ef444420', color: '#ef4444' }}>
                    LIVE
                  </span>
                )}
                <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginLeft: 'auto' }}>NEXT LAUNCH</span>
              </div>
              <div style={{ fontSize: isMobile ? '16px' : '18px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
                {next_launch.rocket?.name ?? next_launch.name}
              </div>
              <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '10px' }}>
                {next_launch.mission?.name ?? ''}
              </div>
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', fontSize: '11px', color: 'var(--text-muted)', marginBottom: '14px' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <MapPin size={12} /> {next_launch.pad?.name ?? ''}{next_launch.pad?.country ? `, ${next_launch.pad.country}` : ''}
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Clock size={12} /> {formatDate(next_launch.net)}
                </span>
                {next_launch.agency?.name && (
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Building2 size={12} /> {next_launch.agency.name}
                  </span>
                )}
              </div>
              <CountdownTimer initialSeconds={next_launch.countdown_seconds ?? 0} />
            </div>
            {next_launch.video_url && (
              <a href={next_launch.video_url} target="_blank" rel="noopener noreferrer" style={{
                display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px',
                borderRadius: '8px', border: '1px solid var(--border-color)',
                background: 'var(--bg-secondary)', color: 'var(--text-primary)',
                fontSize: '12px', fontWeight: 600, textDecoration: 'none', alignSelf: 'flex-start',
              }}>
                <Video size={14} /> Watch
              </a>
            )}
          </div>
        )}

        {/* Status Filter Pills */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '18px', flexWrap: 'wrap' }}>
          {STATUS_FILTERS.map(f => (
            <button key={f} onClick={() => setStatusFilter(f)} style={{
              padding: '6px 16px', borderRadius: '20px', fontSize: '12px', fontWeight: 600,
              border: statusFilter === f ? `1px solid ${ACCENT}` : '1px solid var(--border-color)',
              background: statusFilter === f ? `${ACCENT}20` : 'var(--bg-card)',
              color: statusFilter === f ? ACCENT : 'var(--text-muted)',
              cursor: 'pointer', transition: 'all 0.15s',
            }}>
              {f}
            </button>
          ))}
        </div>

        {/* Upcoming Launches */}
        <h2 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 14px 0' }}>Upcoming Launches</h2>
        {filteredUpcoming && filteredUpcoming.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)', gap: '10px', marginBottom: '28px' }}>
            {filteredUpcoming.map((launch, i) => (
              <div key={i} style={{ ...cardStyle, display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                {launch.rocket?.image_url && (
                  <div style={{
                    width: '56px', height: '56px', borderRadius: '10px', overflow: 'hidden', flexShrink: 0, background: '#000',
                  }}>
                    <img src={launch.rocket.image_url} alt={launch.rocket?.name ?? ''} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                    <span style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-primary)' }}>{launch.rocket?.name ?? launch.name}</span>
                    <span style={{ fontSize: '9px', fontWeight: 700, padding: '2px 8px', borderRadius: '8px', background: `${statusColor(launch.status)}20`, color: statusColor(launch.status), marginLeft: 'auto', flexShrink: 0 }}>
                      {launch.status}
                    </span>
                  </div>
                  {launch.mission?.name && (
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {launch.mission.name}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', fontSize: '11px', color: 'var(--text-muted)' }}>
                    <span>{formatDate(launch.net)}</span>
                    {launch.pad?.name && <span>{launch.pad.name}</span>}
                    {launch.agency?.name && <span>{launch.agency.name}</span>}
                  </div>
                  {launch.mission?.type && (
                    <div style={{ marginTop: '6px' }}>
                      <span style={{ fontSize: '10px', padding: '2px 8px', borderRadius: '10px', background: 'var(--bg-secondary)', color: 'var(--text-muted)' }}>{launch.mission.type}</span>
                      {launch.mission.orbit && <span style={{ fontSize: '10px', padding: '2px 8px', borderRadius: '10px', background: `${ACCENT}15`, color: ACCENT, marginLeft: '4px' }}>{launch.mission.orbit}</span>}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ ...cardStyle, textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px', marginBottom: '28px', padding: '32px' }}>
            No upcoming launches matching filter.
          </div>
        )}

        {/* Recent Launches */}
        {recent && recent.length > 0 && (
          <>
            <h2 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 14px 0' }}>Recent Launches</h2>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: '10px', marginBottom: '24px' }}>
              {recent.map((launch, i) => (
                <div key={i} style={{ ...cardStyle, padding: '12px 14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                    <span style={{ fontWeight: 600, fontSize: '12px', color: 'var(--text-primary)', flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {launch.rocket?.name ?? launch.name}
                    </span>
                    <span style={{ fontSize: '9px', fontWeight: 700, padding: '2px 8px', borderRadius: '8px', background: `${statusColor(launch.status)}20`, color: statusColor(launch.status), flexShrink: 0 }}>
                      {launch.status}
                    </span>
                  </div>
                  {launch.mission?.name && (
                    <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '4px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {launch.mission.name}
                    </div>
                  )}
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{formatDate(launch.net)}</div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
