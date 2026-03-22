'use client';

import { useState, useEffect, useCallback } from 'react';
import { Globe, RefreshCw, Rocket, Satellite, Newspaper, Radio, Microscope } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';
import dynamic from 'next/dynamic';

const Globe3D = dynamic(() => import('./Globe3D'), { ssr: false, loading: () => (
  <div style={{ height: '500px', background: 'var(--bg-card)', borderRadius: '16px', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', marginBottom: '24px' }}>
    Loading 3D Globe...
  </div>
) });

// ── Types ───────────────────────────────────────────────────────────

interface AgencyNews { title: string; url: string; date: string; summary: string; }
interface Mission { name: string; type: string; status?: string; launched?: string; launch_date?: string; }
interface RocketInfo { name: string; type: string; status: string; payload_leo_kg?: number; }
interface AgencySatellite { name: string; type: string; orbit: string; status: string; }
interface Instrument { name: string; type: string; status: string; specs: string; }

interface AgencyData {
  name: string; country: string; color: string; logo_emoji: string;
  entity_type?: 'agency' | 'facility' | 'media';
  news: AgencyNews[]; active_missions: Mission[];
  upcoming_missions: Mission[]; rockets: RocketInfo[]; satellites: AgencySatellite[];
  instruments?: Instrument[];
}

interface DashboardResponse {
  agencies: Record<string, AgencyData>;
  cached_at: string;
  error?: string;
}

// ── Agency order ────────────────────────────────────────────────────

const AGENCY_ORDER = ['nasa', 'esa', 'isro', 'cnsa', 'jaxa', 'cnes', 'roscosmos'] as const;
const FACILITY_ORDER = ['cern', 'ligo', 'eso', 'stsci', 'nrao', 'ska', 'keck', 'rubin', 'quantum_flagship'] as const;
const MEDIA_ORDER = ['spacecom', 'astronomy_mag', 'skytelescope', 'arxiv_astro', 'aviationweek', 'aiaa', 'sciencedaily'] as const;

type Section = 'news' | 'missions' | 'rockets' | 'satellites' | 'instruments';
const AGENCY_SECTIONS: { id: Section; label: string; icon: React.ReactNode }[] = [
  { id: 'news', label: 'News', icon: <Newspaper size={14} /> },
  { id: 'missions', label: 'Missions', icon: <Rocket size={14} /> },
  { id: 'rockets', label: 'Rockets', icon: <Radio size={14} /> },
  { id: 'satellites', label: 'Satellites', icon: <Satellite size={14} /> },
];
const FACILITY_SECTIONS: { id: Section; label: string; icon: React.ReactNode }[] = [
  { id: 'news', label: 'News', icon: <Newspaper size={14} /> },
  { id: 'missions', label: 'Experiments', icon: <Rocket size={14} /> },
  { id: 'instruments', label: 'Instruments', icon: <Microscope size={14} /> },
];
const MEDIA_SECTIONS: { id: Section; label: string; icon: React.ReactNode }[] = [
  { id: 'news', label: 'Latest Articles', icon: <Newspaper size={14} /> },
];

// ── Page ─────────────────────────────────────────────────────────────

export default function SpaceAgenciesPage() {
  const isMobile = useIsMobile();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedAgency, setSelectedAgency] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<Section>('news');
  const [refreshing, setRefreshing] = useState(false);

  const fetchData = useCallback(async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true);
    try {
      const res = await fetch('/api/space-agencies');
      if (!res.ok) throw new Error(`Server error (${res.status})`);
      const json = await res.json();
      setData(json);
    } catch {
      // keep existing data on error
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(() => fetchData(), 3_600_000);
    return () => clearInterval(interval);
  }, [fetchData]);

  const agency = selectedAgency && data?.agencies?.[selectedAgency]
    ? data.agencies[selectedAgency] : null;

  const timeSinceUpdate = data?.cached_at
    ? Math.round((Date.now() - new Date(data.cached_at).getTime()) / 60000)
    : null;

  if (loading) {
    return (
      <div style={{ paddingTop: '100px', height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
        <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
          <Globe size={40} style={{ opacity: 0.5, marginBottom: '12px' }} />
          <div>Loading space agency data...</div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ paddingTop: '100px', height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--bg-primary)' }}>
      {/* Header */}
      <div style={{
        padding: '12px 20px',
        borderBottom: '1px solid var(--border-color)',
        background: 'var(--bg-secondary)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        flexWrap: 'wrap', gap: '8px',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            width: '36px', height: '36px', borderRadius: '10px',
            background: 'linear-gradient(135deg, #00d4ff, #7c3aed)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Globe size={18} color="#fff" />
          </div>
          <div>
            <h1 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>World Space Intelligence</h1>
            <p style={{ fontSize: '10px', color: 'var(--text-muted)', margin: 0 }}>
              7 agencies · 8 facilities · {timeSinceUpdate !== null ? `updated ${timeSinceUpdate}m ago` : 'loading...'}
            </p>
          </div>
        </div>
        <button
          onClick={() => fetchData(true)}
          disabled={refreshing}
          style={{
            padding: '6px 14px', borderRadius: '8px', border: '1px solid var(--border-color)',
            background: 'transparent', color: 'var(--text-secondary)', fontSize: '12px',
            cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px',
          }}
        >
          <RefreshCw size={12} style={refreshing ? { animation: 'spin 1s linear infinite' } : undefined} />
          Refresh
        </button>
      </div>

      {/* Agency tabs */}
      <div style={{
        display: 'flex', gap: '4px', padding: '8px 16px',
        borderBottom: '1px solid var(--border-color)',
        background: 'var(--bg-secondary)', overflowX: 'auto',
      }}>
        <button
          onClick={() => setSelectedAgency(null)}
          style={{
            padding: '8px 14px', borderRadius: '8px', border: 'none',
            background: selectedAgency === null ? 'var(--bg-card)' : 'transparent',
            color: selectedAgency === null ? 'var(--text-primary)' : 'var(--text-muted)',
            fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap', fontWeight: selectedAgency === null ? 600 : 400,
          }}
        >
          Overview
        </button>
        {AGENCY_ORDER.map(id => {
          const a = data?.agencies?.[id];
          if (!a) return null;
          return (
            <button
              key={id}
              onClick={() => { setSelectedAgency(id); setActiveSection('news'); }}
              style={{
                padding: '8px 14px', borderRadius: '8px', border: 'none',
                background: selectedAgency === id ? `${a.color}22` : 'transparent',
                color: selectedAgency === id ? a.color : 'var(--text-muted)',
                fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap',
                fontWeight: selectedAgency === id ? 600 : 400,
                borderBottom: selectedAgency === id ? `2px solid ${a.color}` : '2px solid transparent',
              }}
            >
              {a.logo_emoji} {a.name}
            </button>
          );
        })}
        {/* Divider between agencies and facilities */}
        <div style={{ width: '1px', background: 'var(--border-color)', margin: '4px 6px', flexShrink: 0 }} />
        {FACILITY_ORDER.map(id => {
          const a = data?.agencies?.[id];
          if (!a) return null;
          return (
            <button
              key={id}
              onClick={() => { setSelectedAgency(id); setActiveSection('news'); }}
              style={{
                padding: '8px 14px', borderRadius: '8px', border: 'none',
                background: selectedAgency === id ? `${a.color}22` : 'transparent',
                color: selectedAgency === id ? a.color : 'var(--text-muted)',
                fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap',
                fontWeight: selectedAgency === id ? 600 : 400,
                borderBottom: selectedAgency === id ? `2px solid ${a.color}` : '2px solid transparent',
              }}
            >
              {a.logo_emoji} {a.name}
            </button>
          );
        })}
        {/* Divider between facilities and media */}
        <div style={{ width: '1px', background: 'var(--border-color)', margin: '4px 6px', flexShrink: 0 }} />
        {MEDIA_ORDER.map(id => {
          const a = data?.agencies?.[id];
          if (!a) return null;
          return (
            <button
              key={id}
              onClick={() => { setSelectedAgency(id); setActiveSection('news'); }}
              style={{
                padding: '8px 14px', borderRadius: '8px', border: 'none',
                background: selectedAgency === id ? `${a.color}22` : 'transparent',
                color: selectedAgency === id ? a.color : 'var(--text-muted)',
                fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap',
                fontWeight: selectedAgency === id ? 600 : 400,
                borderBottom: selectedAgency === id ? `2px solid ${a.color}` : '2px solid transparent',
              }}
            >
              {a.logo_emoji} {a.name}
            </button>
          );
        })}
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '20px' }}>
        {!selectedAgency ? (
          <OverviewGrid data={data} isMobile={isMobile} onSelect={setSelectedAgency} />
        ) : agency ? (
          <AgencyDetail
            agency={agency}
            activeSection={activeSection}
            onSectionChange={setActiveSection}
            isMobile={isMobile}
          />
        ) : null}
      </div>

      <style jsx>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}

// ── Overview Grid ───────────────────────────────────────────────────

function OverviewGrid({ data, isMobile, onSelect }: {
  data: DashboardResponse | null;
  isMobile: boolean;
  onSelect: (id: string) => void;
}) {
  if (!data?.agencies) return null;

  const renderCard = (id: string) => {
    const a = data.agencies[id];
    if (!a) return null;
    const latestNews = a.news?.[0];
    return (
      <div
        key={id}
        onClick={() => onSelect(id)}
        style={{
          background: 'var(--bg-card)',
          borderRadius: '16px',
          padding: '20px',
          border: '1px solid var(--border-color)',
          borderLeft: `4px solid ${a.color}`,
          cursor: 'pointer',
          transition: 'transform 0.15s',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
          <span style={{ fontSize: '28px' }}>{a.logo_emoji}</span>
          <div>
            <div style={{ fontSize: '16px', fontWeight: 700 }}>{a.name}</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{a.country}</div>
          </div>
        </div>

        {latestNews ? (
          <div style={{
            fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.5,
            marginBottom: '14px', minHeight: '40px',
          }}>
            {latestNews.title}
            {latestNews.date && (
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginLeft: '8px' }}>
                {latestNews.date}
              </span>
            )}
          </div>
        ) : (
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '14px' }}>
            No recent news available
          </div>
        )}

        <div style={{ display: 'flex', gap: '16px', fontSize: '11px', color: 'var(--text-muted)' }}>
          {a.entity_type === 'media' ? (
            <span>{a.news?.length || 0} articles</span>
          ) : (
            <>
              <span>{a.active_missions?.length || 0} {a.entity_type === 'facility' ? 'experiments' : 'active missions'}</span>
              {a.entity_type === 'facility' ? (
                <span>{a.instruments?.length || 0} instruments</span>
              ) : (
                <>
                  <span>{a.rockets?.length || 0} rockets</span>
                  <span>{a.satellites?.length || 0} satellites</span>
                </>
              )}
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div>
      {/* 3D Globe */}
      <Globe3D isMobile={isMobile} />

      {/* Space Agencies */}
      <h3 style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
        Space Agencies
      </h3>
      <div style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(320px, 1fr))',
        gap: '16px', marginBottom: '32px',
      }}>
        {AGENCY_ORDER.map(id => renderCard(id))}
      </div>

      {/* Observatories & Research Facilities */}
      <h3 style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
        Observatories & Research Facilities
      </h3>
      <div style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(320px, 1fr))',
        gap: '16px',
      }}>
        {FACILITY_ORDER.map(id => renderCard(id))}
      </div>

      {/* Media & Publications */}
      <h3 style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '12px', marginTop: '32px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
        Media & Publications
      </h3>
      <div style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(320px, 1fr))',
        gap: '16px',
      }}>
        {MEDIA_ORDER.map(id => renderCard(id))}
      </div>
    </div>
  );
}

// ── Agency Detail ───────────────────────────────────────────────────

function AgencyDetail({ agency, activeSection, onSectionChange, isMobile }: {
  agency: AgencyData;
  activeSection: Section;
  onSectionChange: (s: Section) => void;
  isMobile: boolean;
}) {
  return (
    <div>
      {/* Agency header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '20px' }}>
        <span style={{ fontSize: '36px' }}>{agency.logo_emoji}</span>
        <div>
          <h2 style={{ fontSize: '22px', fontWeight: 700, margin: 0 }}>{agency.name}</h2>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: 0 }}>{agency.country}</p>
        </div>
      </div>

      {/* Section tabs */}
      {(() => {
        const isMedia = agency.entity_type === 'media';
        const isFacility = agency.entity_type === 'facility';
        const sections = isMedia ? MEDIA_SECTIONS : isFacility ? FACILITY_SECTIONS : AGENCY_SECTIONS;
        return (
          <>
            <div style={{
              display: 'flex', gap: '4px', marginBottom: '20px',
              overflowX: 'auto', paddingBottom: '4px',
            }}>
              {sections.map(s => (
                <button
                  key={s.id}
                  onClick={() => onSectionChange(s.id)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '6px',
                    padding: '8px 14px', borderRadius: '8px', border: 'none',
                    background: activeSection === s.id ? `${agency.color}22` : 'var(--bg-card)',
                    color: activeSection === s.id ? agency.color : 'var(--text-muted)',
                    fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap',
                    fontWeight: activeSection === s.id ? 600 : 400,
                  }}
                >
                  {s.icon} {s.label}
                </button>
              ))}
            </div>

            {/* Section content */}
            {activeSection === 'news' && <NewsSection news={agency.news} color={agency.color} />}
            {activeSection === 'missions' && (
              <MissionsSection
                active={agency.active_missions}
                upcoming={agency.upcoming_missions}
                color={agency.color}
                isMobile={isMobile}
                isFacility={isFacility}
              />
            )}
            {activeSection === 'rockets' && !isFacility && <RocketsSection rockets={agency.rockets} color={agency.color} isMobile={isMobile} />}
            {activeSection === 'satellites' && !isFacility && <SatellitesSection satellites={agency.satellites} color={agency.color} />}
            {activeSection === 'instruments' && isFacility && <InstrumentsSection instruments={agency.instruments || []} color={agency.color} isMobile={isMobile} />}
          </>
        );
      })()}
    </div>
  );
}

// ── News Section ────────────────────────────────────────────────────

function NewsSection({ news, color }: { news: AgencyNews[]; color: string }) {
  if (news.length === 0) {
    return <div style={{ color: 'var(--text-muted)', fontSize: '13px', padding: '20px 0' }}>No recent news available. Data will refresh automatically.</div>;
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {news.map((n, i) => (
        <a
          key={i}
          href={n.url}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            background: 'var(--bg-card)',
            padding: '16px',
            borderRadius: '12px',
            border: '1px solid var(--border-color)',
            borderLeft: `3px solid ${color}`,
            textDecoration: 'none',
            color: 'inherit',
            transition: 'background 0.15s',
          }}
        >
          <div style={{ fontSize: '14px', fontWeight: 600, marginBottom: '6px', lineHeight: 1.4 }}>
            {n.title}
          </div>
          {n.summary && (
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: '6px' }}>
              {n.summary}
            </div>
          )}
          {n.date && (
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{n.date}</div>
          )}
        </a>
      ))}
    </div>
  );
}

// ── Missions Section ────────────────────────────────────────────────

function MissionsSection({ active, upcoming, color, isMobile, isFacility }: {
  active: Mission[]; upcoming: Mission[]; color: string; isMobile: boolean; isFacility?: boolean;
}) {
  return (
    <div>
      <h3 style={{ fontSize: '14px', fontWeight: 600, marginBottom: '12px', color }}>
        {isFacility ? 'Active Experiments' : 'Active Missions'} ({active.length})
      </h3>
      <div style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(260px, 1fr))',
        gap: '10px', marginBottom: '24px',
      }}>
        {active.map((m, i) => (
          <div key={i} style={{
            background: 'var(--bg-card)', padding: '14px', borderRadius: '12px',
            border: '1px solid var(--border-color)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#22c55e' }} />
              <span style={{ fontSize: '13px', fontWeight: 600 }}>{m.name}</span>
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'flex', gap: '8px' }}>
              <span style={{
                padding: '2px 8px', borderRadius: '10px',
                background: `${color}15`, color, fontSize: '10px',
              }}>
                {m.type}
              </span>
              {m.launched && <span>Launched: {m.launched}</span>}
            </div>
          </div>
        ))}
      </div>

      <h3 style={{ fontSize: '14px', fontWeight: 600, marginBottom: '12px', color: 'var(--text-secondary)' }}>
        {isFacility ? 'Upcoming Projects' : 'Upcoming Missions'} ({upcoming.length})
      </h3>
      <div style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(260px, 1fr))',
        gap: '10px',
      }}>
        {upcoming.map((m, i) => (
          <div key={i} style={{
            background: 'var(--bg-card)', padding: '14px', borderRadius: '12px',
            border: '1px solid var(--border-color)', opacity: 0.85,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#f59e0b', border: '1px solid #f59e0b44' }} />
              <span style={{ fontSize: '13px', fontWeight: 600 }}>{m.name}</span>
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'flex', gap: '8px' }}>
              <span style={{
                padding: '2px 8px', borderRadius: '10px',
                background: 'rgba(245,158,11,0.1)', color: '#f59e0b', fontSize: '10px',
              }}>
                {m.type}
              </span>
              {m.launch_date && <span>Target: {m.launch_date}</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Rockets Section ─────────────────────────────────────────────────

function RocketsSection({ rockets, color, isMobile }: { rockets: RocketInfo[]; color: string; isMobile: boolean }) {
  const maxPayload = Math.max(...rockets.map(r => r.payload_leo_kg || 0), 1);
  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(280px, 1fr))',
      gap: '10px',
    }}>
      {rockets.map((r, i) => (
        <div key={i} style={{
          background: 'var(--bg-card)', padding: '16px', borderRadius: '12px',
          border: '1px solid var(--border-color)',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '14px', fontWeight: 600 }}>{r.name}</span>
            <span style={{
              fontSize: '10px', padding: '2px 8px', borderRadius: '10px',
              background: r.status === 'operational' ? 'rgba(34,197,94,0.1)' : 'rgba(245,158,11,0.1)',
              color: r.status === 'operational' ? '#22c55e' : '#f59e0b',
            }}>
              {r.status}
            </span>
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '10px' }}>
            {r.type} {r.payload_leo_kg ? `· ${(r.payload_leo_kg / 1000).toFixed(1)}t to LEO` : ''}
          </div>
          {r.payload_leo_kg && (
            <div style={{ height: '6px', background: 'var(--bg-tertiary)', borderRadius: '3px', overflow: 'hidden' }}>
              <div style={{
                height: '100%', borderRadius: '3px',
                background: color,
                width: `${(r.payload_leo_kg / maxPayload) * 100}%`,
                transition: 'width 0.3s',
              }} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

// ── Satellites Section ──────────────────────────────────────────────

function SatellitesSection({ satellites, color }: { satellites: AgencySatellite[]; color: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {satellites.map((s, i) => (
        <div key={i} style={{
          background: 'var(--bg-card)', padding: '12px 16px', borderRadius: '10px',
          border: '1px solid var(--border-color)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        }}>
          <div>
            <span style={{ fontSize: '13px', fontWeight: 600 }}>{s.name}</span>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
              {s.type} · {s.orbit}
            </div>
          </div>
          <span style={{
            fontSize: '10px', padding: '2px 8px', borderRadius: '10px',
            background: s.status === 'active' ? 'rgba(34,197,94,0.1)' : 'rgba(245,158,11,0.1)',
            color: s.status === 'active' ? '#22c55e' : '#f59e0b',
          }}>
            {s.status}
          </span>
        </div>
      ))}
    </div>
  );
}

// ── Instruments Section ─────────────────────────────────────────────

function InstrumentsSection({ instruments, color, isMobile }: { instruments: Instrument[]; color: string; isMobile: boolean }) {
  if (instruments.length === 0) {
    return <div style={{ color: 'var(--text-muted)', fontSize: '13px', padding: '20px 0' }}>No instrument data available.</div>;
  }
  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(300px, 1fr))',
      gap: '10px',
    }}>
      {instruments.map((inst, i) => (
        <div key={i} style={{
          background: 'var(--bg-card)', padding: '16px', borderRadius: '12px',
          border: '1px solid var(--border-color)',
          borderLeft: `3px solid ${color}`,
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
            <span style={{ fontSize: '14px', fontWeight: 600 }}>{inst.name}</span>
            <span style={{
              fontSize: '10px', padding: '2px 8px', borderRadius: '10px', flexShrink: 0, marginLeft: '8px',
              background: inst.status === 'active' ? 'rgba(34,197,94,0.1)' : inst.status === 'under construction' ? 'rgba(245,158,11,0.1)' : 'rgba(99,102,241,0.1)',
              color: inst.status === 'active' ? '#22c55e' : inst.status === 'under construction' ? '#f59e0b' : '#6366f1',
            }}>
              {inst.status}
            </span>
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '6px' }}>
            {inst.type}
          </div>
          <div style={{
            fontSize: '11px', color: 'var(--text-secondary)',
            padding: '6px 10px', borderRadius: '6px',
            background: 'var(--bg-secondary)',
          }}>
            {inst.specs}
          </div>
        </div>
      ))}
    </div>
  );
}
