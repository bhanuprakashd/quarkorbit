'use client';

import { useState, useCallback } from 'react';
import { Loader2, Cpu, Rocket, Zap, Radio, Shield, DollarSign, Clock, AlertTriangle } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

interface TimelinePhase {
  phase: string;
  duration: string;
  description: string;
}

interface Risk {
  risk: string;
  severity: string;
  mitigation: string;
}

interface MissionResponse {
  mission_name: string;
  destination: string;
  parsed: {
    target: string;
    mass_kg: number;
    launch_year: number;
    mission_type: string;
  };
  orbital_mechanics: {
    delta_v_kms: number;
    transfer_time_days: number;
    launch_window: string;
  };
  propulsion: {
    recommended: string;
    isp_s: number;
    fuel_mass_kg: number;
    total_mass_kg: number;
  };
  power: {
    type: string;
    power_watts: number;
    solar_distance_au: number;
  };
  communication: {
    signal_delay_s: number;
    dish_diameter_m: number;
    data_rate_bps: number;
  };
  cost_estimate: {
    total_usd: number;
    category: string;
  };
  timeline: TimelinePhase[];
  risks: Risk[];
}

const PRESET_PROMPTS = [
  'Send a 500kg probe to Mars in 2028',
  'Put a communications relay in lunar orbit',
  'Design an asteroid mining mission to 16 Psyche',
];

const SEVERITY_COLORS: Record<string, { bg: string; border: string; text: string }> = {
  Low: { bg: 'rgba(34,197,94,0.1)', border: 'rgba(34,197,94,0.3)', text: '#22c55e' },
  Medium: { bg: 'rgba(234,179,8,0.1)', border: 'rgba(234,179,8,0.3)', text: '#eab308' },
  High: { bg: 'rgba(239,68,68,0.1)', border: 'rgba(239,68,68,0.3)', text: '#ef4444' },
};

export default function MissionArchitectPage() {
  const isMobile = useIsMobile();
  const [prompt, setPrompt] = useState('');
  const [data, setData] = useState<MissionResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchMission = useCallback(async (text: string) => {
    if (!text.trim()) return;
    setLoading(true);
    setError(null);
    setData(null);
    try {
      const res = await fetch(`/api/mission-architect?prompt=${encodeURIComponent(text)}`);
      if (!res.ok) throw new Error(`Server error (${res.status})`);
      const json = await res.json();
      if (json.error) {
        setError(json.error);
      } else {
        setData(json);
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchMission(prompt);
  };

  const selectPreset = (text: string) => {
    setPrompt(text);
    fetchMission(text);
  };

  const cardStyle = {
    background: 'var(--bg-card)',
    borderRadius: '14px' as const,
    padding: isMobile ? '16px' : '20px',
    border: '1px solid var(--border-color)',
  };

  const labelStyle = { fontSize: '11px', color: 'var(--text-muted)' as const };
  const valueStyle = { fontSize: '14px', fontWeight: 600 as const, color: 'var(--text-primary)' as const };

  return (
    <div style={{ paddingTop: '100px', minHeight: '100vh', background: 'var(--bg-primary)' }}>
      <div style={{ maxWidth: '960px', margin: '0 auto', padding: isMobile ? '16px 12px' : '24px 24px' }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px' }}>
          <div style={{
            width: '48px', height: '48px', borderRadius: '14px',
            background: 'linear-gradient(135deg, rgba(236,72,153,0.2), rgba(168,85,247,0.2))',
            border: '1px solid rgba(236,72,153,0.3)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}>
            <Cpu size={24} color="#ec4899" />
          </div>
          <div>
            <h1 style={{ fontSize: isMobile ? '18px' : '22px', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
              AI Mission Architect
            </h1>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
              Describe a space mission in plain English and get a full design
            </p>
          </div>
        </div>

        {/* Input Area */}
        <div style={{ ...cardStyle, marginBottom: '20px' }}>
          <form onSubmit={handleSubmit}>
            <textarea
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
              placeholder="Describe your space mission... e.g. Send a 500kg probe to Mars in 2028"
              rows={4}
              style={{
                width: '100%', padding: '14px', borderRadius: '10px',
                border: '1px solid var(--border-color)', background: 'var(--bg-secondary)',
                color: 'var(--text-primary)', fontSize: '14px', resize: 'vertical', outline: 'none',
                fontFamily: 'inherit', lineHeight: 1.6, boxSizing: 'border-box',
              }}
            />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '12px', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {PRESET_PROMPTS.map((p, i) => (
                  <button key={i} type="button" onClick={() => selectPreset(p)} style={{
                    padding: '6px 14px', borderRadius: '20px', border: 'none',
                    background: 'var(--bg-secondary)', color: 'var(--text-muted)',
                    fontSize: '11px', cursor: 'pointer', transition: 'all 0.2s',
                  }}>
                    {p}
                  </button>
                ))}
              </div>
              <button type="submit" disabled={loading || !prompt.trim()} style={{
                padding: '10px 24px', borderRadius: '8px', border: 'none',
                background: !prompt.trim() ? 'var(--bg-tertiary)' : 'linear-gradient(135deg, #ec4899, #a855f7)',
                color: '#fff', fontSize: '13px', fontWeight: 600,
                cursor: !prompt.trim() ? 'not-allowed' : 'pointer',
                display: 'flex', alignItems: 'center', gap: '8px',
              }}>
                <Rocket size={14} />
                Design Mission
              </button>
            </div>
          </form>
        </div>

        {/* Loading */}
        {loading && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '64px 0', gap: '16px' }}>
            <Cpu size={32} color="#ec4899" style={{ animation: 'spin 2s linear infinite' }} />
            <span style={{ color: 'var(--text-muted)', fontSize: '14px' }}>Designing your mission...</span>
          </div>
        )}

        {/* Error */}
        {error && !loading && (
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            padding: '48px 16px', gap: '12px', color: '#ef4444',
          }}>
            <AlertTriangle size={28} />
            <div style={{ fontSize: '14px' }}>{error}</div>
            <button onClick={() => fetchMission(prompt)} style={{
              padding: '8px 20px', borderRadius: '8px', border: '1px solid #ef4444',
              background: 'transparent', color: '#ef4444', cursor: 'pointer', fontSize: '13px',
            }}>
              Retry
            </button>
          </div>
        )}

        {/* Results */}
        {data && !loading && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

            {/* Mission Overview */}
            <div style={{
              ...cardStyle,
              background: 'linear-gradient(135deg, rgba(236,72,153,0.06), rgba(168,85,247,0.06))',
              border: '1px solid rgba(236,72,153,0.2)',
            }}>
              <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 4px 0' }}>
                {data.mission_name || 'Mission Design'}
              </h2>
              <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '14px' }}>
                Destination: {data.destination || 'N/A'}
              </div>
              {data.parsed && (
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : '1fr 1fr 1fr 1fr', gap: '12px' }}>
                  <div>
                    <div style={labelStyle}>Target</div>
                    <div style={valueStyle}>{data.parsed.target || 'N/A'}</div>
                  </div>
                  <div>
                    <div style={labelStyle}>Mass</div>
                    <div style={valueStyle}>{data.parsed.mass_kg != null ? `${data.parsed.mass_kg.toLocaleString()} kg` : 'N/A'}</div>
                  </div>
                  <div>
                    <div style={labelStyle}>Launch Year</div>
                    <div style={valueStyle}>{data.parsed.launch_year || 'N/A'}</div>
                  </div>
                  <div>
                    <div style={labelStyle}>Mission Type</div>
                    <div style={valueStyle}>{data.parsed.mission_type || 'N/A'}</div>
                  </div>
                </div>
              )}
            </div>

            {/* Orbital Mechanics */}
            {data.orbital_mechanics && (
              <div style={cardStyle}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px' }}>
                  <Zap size={18} color="#60a5fa" />
                  <span style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-primary)' }}>Orbital Mechanics</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr 1fr', gap: '12px' }}>
                  <div>
                    <div style={labelStyle}>Delta-V</div>
                    <div style={valueStyle}>
                      {data.orbital_mechanics.delta_v_kms != null ? `${data.orbital_mechanics.delta_v_kms.toFixed(2)} km/s` : 'N/A'}
                    </div>
                  </div>
                  <div>
                    <div style={labelStyle}>Transfer Time</div>
                    <div style={valueStyle}>
                      {data.orbital_mechanics.transfer_time_days != null ? `${data.orbital_mechanics.transfer_time_days.toLocaleString()} days` : 'N/A'}
                    </div>
                  </div>
                  <div>
                    <div style={labelStyle}>Launch Window</div>
                    <div style={valueStyle}>{data.orbital_mechanics.launch_window || 'N/A'}</div>
                  </div>
                </div>
              </div>
            )}

            {/* Propulsion */}
            {data.propulsion && (
              <div style={cardStyle}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px' }}>
                  <Rocket size={18} color="#f59e0b" />
                  <span style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-primary)' }}>Propulsion</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : '1fr 1fr 1fr 1fr', gap: '12px' }}>
                  <div>
                    <div style={labelStyle}>System</div>
                    <div style={valueStyle}>{data.propulsion.recommended || 'N/A'}</div>
                  </div>
                  <div>
                    <div style={labelStyle}>Isp</div>
                    <div style={valueStyle}>
                      {data.propulsion.isp_s != null ? `${data.propulsion.isp_s.toLocaleString()} s` : 'N/A'}
                    </div>
                  </div>
                  <div>
                    <div style={labelStyle}>Fuel Mass</div>
                    <div style={valueStyle}>
                      {data.propulsion.fuel_mass_kg != null ? `${data.propulsion.fuel_mass_kg.toLocaleString()} kg` : 'N/A'}
                    </div>
                  </div>
                  <div>
                    <div style={labelStyle}>Total Mass</div>
                    <div style={valueStyle}>
                      {data.propulsion.total_mass_kg != null ? `${data.propulsion.total_mass_kg.toLocaleString()} kg` : 'N/A'}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Power Budget */}
            {data.power && (
              <div style={cardStyle}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px' }}>
                  <Zap size={18} color="#22c55e" />
                  <span style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-primary)' }}>Power Budget</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr 1fr', gap: '12px' }}>
                  <div>
                    <div style={labelStyle}>Type</div>
                    <div style={valueStyle}>{data.power.type || 'N/A'}</div>
                  </div>
                  <div>
                    <div style={labelStyle}>Power</div>
                    <div style={valueStyle}>
                      {data.power.power_watts != null ? `${data.power.power_watts.toLocaleString()} W` : 'N/A'}
                    </div>
                  </div>
                  <div>
                    <div style={labelStyle}>Solar Distance</div>
                    <div style={valueStyle}>
                      {data.power.solar_distance_au != null ? `${data.power.solar_distance_au.toFixed(2)} AU` : 'N/A'}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Communication */}
            {data.communication && (
              <div style={cardStyle}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px' }}>
                  <Radio size={18} color="#a78bfa" />
                  <span style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-primary)' }}>Communication</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr 1fr', gap: '12px' }}>
                  <div>
                    <div style={labelStyle}>Signal Delay</div>
                    <div style={valueStyle}>
                      {data.communication.signal_delay_s != null ? `${data.communication.signal_delay_s.toFixed(1)} s` : 'N/A'}
                    </div>
                  </div>
                  <div>
                    <div style={labelStyle}>Dish Diameter</div>
                    <div style={valueStyle}>
                      {data.communication.dish_diameter_m != null ? `${data.communication.dish_diameter_m.toFixed(1)} m` : 'N/A'}
                    </div>
                  </div>
                  <div>
                    <div style={labelStyle}>Data Rate</div>
                    <div style={valueStyle}>
                      {data.communication.data_rate_bps != null ? `${data.communication.data_rate_bps.toLocaleString()} bps` : 'N/A'}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Timeline */}
            {data.timeline && data.timeline.length > 0 && (
              <div style={cardStyle}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px' }}>
                  <Clock size={18} color="#60a5fa" />
                  <span style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-primary)' }}>Mission Timeline</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0px' }}>
                  {data.timeline.map((phase, i) => (
                    <div key={i} style={{ display: 'flex', gap: '14px', alignItems: 'flex-start' }}>
                      {/* Vertical line + dot */}
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '20px', flexShrink: 0 }}>
                        <div style={{
                          width: '10px', height: '10px', borderRadius: '50%',
                          background: '#60a5fa', border: '2px solid rgba(96,165,250,0.3)',
                          flexShrink: 0, marginTop: '4px',
                        }} />
                        {i < data.timeline.length - 1 && (
                          <div style={{ width: '2px', flex: 1, minHeight: '24px', background: 'rgba(96,165,250,0.2)' }} />
                        )}
                      </div>
                      <div style={{ paddingBottom: '16px' }}>
                        <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-primary)' }}>
                          {phase.phase}
                          {phase.duration && (
                            <span style={{ color: 'var(--text-muted)', fontWeight: 400, marginLeft: '8px', fontSize: '12px' }}>
                              ({phase.duration})
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px', lineHeight: 1.5 }}>
                          {phase.description}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Risk Assessment */}
            {data.risks && data.risks.length > 0 && (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
                  <Shield size={18} color="#ef4444" />
                  <span style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-primary)' }}>Risk Assessment</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {data.risks.map((risk, i) => {
                    const colors = SEVERITY_COLORS[risk.severity] || SEVERITY_COLORS.Medium;
                    return (
                      <div key={i} style={{
                        background: colors.bg, borderRadius: '12px', padding: '14px 16px',
                        border: `1px solid ${colors.border}`,
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                          <span style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-primary)' }}>{risk.risk}</span>
                          <span style={{
                            fontSize: '11px', fontWeight: 700, padding: '2px 10px', borderRadius: '10px',
                            background: colors.bg, color: colors.text, textTransform: 'uppercase',
                          }}>
                            {risk.severity}
                          </span>
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                          {risk.mitigation}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Cost Estimate */}
            {data.cost_estimate && (
              <div style={{
                ...cardStyle,
                background: 'linear-gradient(135deg, rgba(34,197,94,0.06), rgba(16,185,129,0.06))',
                border: '1px solid rgba(34,197,94,0.2)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
                  <DollarSign size={18} color="#22c55e" />
                  <span style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-primary)' }}>Cost Estimate</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '24px', fontWeight: 700, color: '#22c55e' }}>
                    {data.cost_estimate.total_usd != null ? `$${data.cost_estimate.total_usd.toLocaleString()}` : 'N/A'}
                  </span>
                  {data.cost_estimate.category && (
                    <span style={{
                      fontSize: '12px', fontWeight: 600, padding: '4px 12px', borderRadius: '10px',
                      background: 'rgba(34,197,94,0.1)', color: '#22c55e',
                    }}>
                      {data.cost_estimate.category}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
