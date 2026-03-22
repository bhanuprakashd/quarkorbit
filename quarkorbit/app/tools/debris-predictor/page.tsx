'use client';

import { useState, useEffect, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { AlertTriangle, Orbit, Activity, Calendar, TrendingUp, Loader2, Globe, Crosshair, BarChart3, Target, LineChart } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

const DebrisViewer = dynamic(() => import('./DebrisViewer'), { ssr: false });
const CloseApproachTimeline = dynamic(() => import('./CloseApproachTimeline'), { ssr: false });
const RiskAnalysis = dynamic(() => import('./RiskAnalysis'), { ssr: false });
const ApproachProfile = dynamic(() => import('./ApproachProfile'), { ssr: false });

interface DebrisObject {
  id: string;
  name: string;
  diameter_m: number;
  velocity_km_s: number;
  distance_au: number;
  miss_distance_km: number;
  impact_probability: number;
  risk_score: number;
  close_approach_date: string;
  orbit_class: string;
  h_mag: number;
  trajectory: [number, number, number][];
}

interface Summary {
  total_objects: number;
  high_risk: number;
  medium_risk: number;
  low_risk: number;
  next_close_approach: string;
}

const STARTER_QUERIES = [
  { icon: <AlertTriangle size={18} />, text: 'High risk objects' },
  { icon: <Calendar size={18} />, text: 'Next 30 days' },
  { icon: <TrendingUp size={18} />, text: 'By risk score' },
  { icon: <Orbit size={18} />, text: 'All trajectories' },
];

export default function DebrisPredictorPage() {
  const isMobile = useIsMobile();
  const [showList, setShowList] = useState(true);
  const [debris, setDebris] = useState<DebrisObject[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDebris, setSelectedDebris] = useState<DebrisObject | null>(null);
  const [filter, setFilter] = useState<'all' | 'high' | 'medium' | 'low'>('all');
  const [activeTab, setActiveTab] = useState<'3d' | 'timeline' | 'risk' | 'profile'>('timeline');

  useEffect(() => {
    fetch('/api/debris')
      .then(r => { if (!r.ok) throw new Error(`Server error (${r.status})`); return r.json(); })
      .then(data => {
        if (data.error) {
          setError(data.error);
        } else {
          setDebris(data.debris ?? []);
          setSummary(data.summary);
          if (data.debris?.length > 0) {
            setSelectedDebris(data.debris[0]);
          }
        }
      })
      .catch(e => setError(String(e)))
      .finally(() => setLoading(false));
  }, []);

  const filteredDebris = useMemo(() => {
    if (filter === 'all') return debris;
    if (filter === 'high') return debris.filter(d => d.risk_score > 50);
    if (filter === 'medium') return debris.filter(d => d.risk_score > 30 && d.risk_score <= 50);
    return debris.filter(d => d.risk_score <= 30);
  }, [debris, filter]);

  const getRiskColor = (score: number) => {
    if (score > 50) return '#ef4444';
    if (score > 30) return '#f59e0b';
    return '#22c55e';
  };

  const getRiskLabel = (score: number) => {
    if (score > 50) return 'HIGH';
    if (score > 30) return 'MEDIUM';
    return 'LOW';
  };

  if (loading) {
    return (
      <div style={{ paddingTop: '100px', height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
        <Loader2 size={32} style={{ animation: 'spin 1s linear infinite', color: '#ef4444' }} />
        <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ paddingTop: '100px', height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', color: '#ef4444' }}>
        Error: {error}
      </div>
    );
  }

  return (
    <div style={{ paddingTop: '100px', height: '100vh', display: 'flex', flexDirection: isMobile ? 'column' : 'row', background: 'var(--bg-primary)' }}>
      {/* Mobile toggle */}
      {isMobile && (
        <div style={{
          display: 'flex', gap: '8px', padding: '8px 12px',
          borderBottom: '1px solid var(--border-color)', background: 'var(--bg-secondary)',
        }}>
          <button
            onClick={() => setShowList(true)}
            style={{
              padding: '6px 12px', borderRadius: '8px', border: 'none',
              background: showList ? '#ef4444' : 'var(--bg-tertiary)',
              color: showList ? '#fff' : 'var(--text-secondary)',
              fontSize: '12px', cursor: 'pointer',
            }}
          >
            Objects
          </button>
          <button
            onClick={() => setShowList(false)}
            style={{
              padding: '6px 12px', borderRadius: '8px', border: 'none',
              background: !showList ? '#ef4444' : 'var(--bg-tertiary)',
              color: !showList ? '#fff' : 'var(--text-secondary)',
              fontSize: '12px', cursor: 'pointer',
            }}
          >
            Visualizations
          </button>
        </div>
      )}
      {/* Left Panel - Debris List */}
      <div style={{
        width: isMobile ? '100%' : '380px',
        minWidth: isMobile ? undefined : '320px',
        display: isMobile && !showList ? 'none' : 'flex',
        flexDirection: 'column',
        borderRight: isMobile ? 'none' : '1px solid var(--border-color)',
        background: 'var(--bg-secondary)',
        ...(isMobile ? { flex: 1 } : {}),
      }}>
        {/* Header */}
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-color)', background: 'var(--bg-tertiary)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Crosshair size={20} color="#ef4444" />
            </div>
            <div>
              <h1 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>Debris Predictor</h1>
              <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: 0 }}>
                Near-Earth objects & collision predictions
              </p>
            </div>
          </div>
        </div>

        {/* Summary Stats */}
        {summary && (
          <div style={{ padding: '16px', borderBottom: '1px solid var(--border-color)', display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
            <div style={{ background: 'rgba(239, 68, 68, 0.1)', borderRadius: '8px', padding: '10px', textAlign: 'center' }}>
              <div style={{ fontSize: '20px', fontWeight: 700, color: '#ef4444' }}>{summary.high_risk}</div>
              <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>High Risk</div>
            </div>
            <div style={{ background: 'rgba(245, 158, 11, 0.1)', borderRadius: '8px', padding: '10px', textAlign: 'center' }}>
              <div style={{ fontSize: '20px', fontWeight: 700, color: '#f59e0b' }}>{summary.medium_risk}</div>
              <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Medium</div>
            </div>
            <div style={{ background: 'rgba(34, 197, 94, 0.1)', borderRadius: '8px', padding: '10px', textAlign: 'center' }}>
              <div style={{ fontSize: '20px', fontWeight: 700, color: '#22c55e' }}>{summary.low_risk}</div>
              <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Low</div>
            </div>
          </div>
        )}

        {/* Filters */}
        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-color)', display: 'flex', gap: '6px' }}>
          {(['all', 'high', 'medium', 'low'] as const).map(f => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              style={{
                padding: '6px 12px', borderRadius: '6px', border: 'none',
                background: filter === f ? 'var(--bg-card)' : 'transparent',
                color: filter === f ? 'var(--text-primary)' : 'var(--text-muted)',
                fontSize: '11px', cursor: 'pointer', textTransform: 'uppercase',
              }}
            >
              {f}
            </button>
          ))}
        </div>

        {/* Debris List */}
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {filteredDebris.map((obj) => (
            <div
              key={obj.id}
              onClick={() => setSelectedDebris(obj)}
              style={{
                padding: '14px 16px', borderBottom: '1px solid var(--border-color)',
                background: selectedDebris?.id === obj.id ? 'rgba(239, 68, 68, 0.08)' : 'transparent',
                cursor: 'pointer', transition: 'background 0.2s',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <span style={{ fontWeight: 600, fontSize: '13px' }}>{obj.name}</span>
                <span style={{
                  fontSize: '10px', fontWeight: 700, padding: '2px 8px', borderRadius: '10px',
                  background: getRiskColor(obj.risk_score) + '20', color: getRiskColor(obj.risk_score),
                }}>
                  {getRiskLabel(obj.risk_score)}
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', fontSize: '11px', color: 'var(--text-secondary)' }}>
                <div>⌀ {obj.diameter_m}m</div>
                <div>{obj.velocity_km_s} km/s</div>
                <div>📅 {obj.close_approach_date}</div>
                <div style={{ color: getRiskColor(obj.risk_score) }}>Risk: {obj.risk_score}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Right Panel - Tabbed Visualizations */}
      <div style={{ flex: 1, display: isMobile && showList ? 'none' : 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Tabs */}
        <div style={{
          display: 'flex', gap: '4px', padding: '8px 16px',
          borderBottom: '1px solid var(--border-color)',
          background: 'var(--bg-secondary)',
        }}>
          {([
            { id: 'timeline' as const, label: 'Timeline', icon: <BarChart3 size={14} /> },
            { id: 'risk' as const, label: 'Risk Matrix', icon: <Target size={14} /> },
            { id: 'profile' as const, label: 'Approach Profile', icon: <LineChart size={14} /> },
            { id: '3d' as const, label: '3D Orbits', icon: <Globe size={14} /> },
          ]).map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                display: 'flex', alignItems: 'center', gap: '6px',
                padding: '8px 14px', borderRadius: '8px', border: 'none',
                background: activeTab === tab.id ? 'var(--bg-card)' : 'transparent',
                color: activeTab === tab.id ? 'var(--text-primary)' : 'var(--text-muted)',
                fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap',
              }}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
          {activeTab === '3d' && selectedDebris && (
            <DebrisViewer debris={selectedDebris} allDebris={debris} />
          )}
          {activeTab === 'timeline' && (
            <CloseApproachTimeline
              debris={debris}
              selectedId={selectedDebris?.id ?? null}
              onSelect={setSelectedDebris}
            />
          )}
          {activeTab === 'risk' && (
            <RiskAnalysis
              debris={debris}
              selectedId={selectedDebris?.id ?? null}
              onSelect={setSelectedDebris}
            />
          )}
          {activeTab === 'profile' && selectedDebris && (
            <ApproachProfile debris={selectedDebris} />
          )}
          {activeTab === 'profile' && !selectedDebris && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-muted)', fontSize: '14px' }}>
              Select a debris object to view its approach profile
            </div>
          )}
          {activeTab === '3d' && !selectedDebris && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-muted)', fontSize: '14px' }}>
              Select a debris object to view its 3D orbit
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
