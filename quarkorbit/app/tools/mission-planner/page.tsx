'use client';

import { useState, useRef, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { Send, Loader2, Rocket, Zap, Globe, Telescope } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { deriveSceneData, SceneData, ToolCall } from './orbitMath';

const OrbitViewer = dynamic(() => import('./OrbitViewer'), { ssr: false });

interface Message {
  role: 'user' | 'assistant';
  content: string;
}


const STARTER_PROMPTS = [
  { icon: <Rocket size={18} />, text: 'What delta-V do I need to reach Mars in August 2026?' },
  { icon: <Zap size={18} />, text: 'Calculate a Hohmann transfer from LEO (400 km) to GEO' },
  { icon: <Globe size={18} />, text: 'What are the best launch windows to Jupiter in 2026-2027?' },
  { icon: <Telescope size={18} />, text: 'Give me the full delta-V budget for a lunar mission' },
];

const mdComponents = {
  p: ({ children }: { children: React.ReactNode }) => <p style={{ margin: '0 0 10px 0' }}>{children}</p>,
  h3: ({ children }: { children: React.ReactNode }) => <h3 style={{ fontSize: '15px', fontWeight: 700, margin: '14px 0 6px' }}>{children}</h3>,
  h4: ({ children }: { children: React.ReactNode }) => <h4 style={{ fontSize: '14px', fontWeight: 600, margin: '10px 0 4px' }}>{children}</h4>,
  ul: ({ children }: { children: React.ReactNode }) => <ul style={{ margin: '4px 0 10px 18px', padding: 0 }}>{children}</ul>,
  ol: ({ children }: { children: React.ReactNode }) => <ol style={{ margin: '4px 0 10px 18px', padding: 0 }}>{children}</ol>,
  li: ({ children }: { children: React.ReactNode }) => <li style={{ marginBottom: '4px' }}>{children}</li>,
  table: ({ children }: { children: React.ReactNode }) => (
    <div style={{ overflowX: 'auto', margin: '10px 0' }}>
      <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '13px' }}>{children}</table>
    </div>
  ),
  th: ({ children }: { children: React.ReactNode }) => <th style={{ border: '1px solid var(--border-color)', padding: '6px 12px', background: 'var(--bg-tertiary)', textAlign: 'left' }}>{children}</th>,
  td: ({ children }: { children: React.ReactNode }) => <td style={{ border: '1px solid var(--border-color)', padding: '6px 12px' }}>{children}</td>,
  strong: ({ children }: { children: React.ReactNode }) => <strong style={{ fontWeight: 700 }}>{children}</strong>,
  code: ({ children }: { children: React.ReactNode }) => <code style={{ background: 'var(--bg-tertiary)', padding: '1px 6px', borderRadius: '4px', fontSize: '12px', fontFamily: 'monospace' }}>{children}</code>,
};

// Single pipeline: remark-math parses $...$ and $$...$$, rehype-katex renders
// both as pure HTML (output: 'html') — no MathML, no duplication in tables.
function MathMarkdown({ content }: { content: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkMath]}
      rehypePlugins={[[rehypeKatex, { output: 'html' }]]}
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      components={mdComponents as any}
    >
      {content}
    </ReactMarkdown>
  );
}

function ToolCallCard({ call }: { call: ToolCall }) {
  const r = call.result as Record<string, unknown>;

  const renderContent = () => {
    switch (call.tool) {
      case 'hohmann_transfer':
        return (
          <span>
            r1={String(call.input.r1_km)} km → r2={String(call.input.r2_km)} km &nbsp;|&nbsp;
            ΔV₁: {String(r.dv1_km_s)} km/s &nbsp;|&nbsp; ΔV₂: {String(r.dv2_km_s)} km/s &nbsp;|&nbsp;
            Total: <strong>{String(r.total_dv_km_s)} km/s</strong> &nbsp;|&nbsp;
            Transfer: {String(r.transfer_time_days)} days
          </span>
        );
      case 'lambert_trajectory':
        return (
          <span>
            {String(r.departure_body)} → {String(r.arrival_body)} &nbsp;|&nbsp;
            Depart: {String(r.departure_date)} &nbsp;|&nbsp; Arrive: {String(r.arrival_date)} &nbsp;|&nbsp;
            ToF: {String(r.tof_days)} days &nbsp;|&nbsp;
            Total ΔV: <strong>{String(r.total_dv_km_s)} km/s</strong>
          </span>
        );
      case 'launch_windows': {
        const windows = r.windows as Array<Record<string, unknown>> | undefined;
        return (
          <div>
            <span style={{ display: 'block', marginBottom: '6px' }}>
              {String(r.departure_body)} → {String(r.arrival_body)} &nbsp;|&nbsp; {windows?.length ?? 0} windows
            </span>
            {windows && windows.length > 0 && (
              <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '11px' }}>
                <thead>
                  <tr>
                    {['#', 'Departure', 'Arrival', 'ToF (d)', 'ΔV (km/s)'].map(h => (
                      <th key={h} style={{ padding: '3px 8px', borderBottom: '1px solid rgba(0,212,255,0.2)', color: '#00d4ff', textAlign: 'left', fontWeight: 600 }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {windows.map((w, i) => (
                    <tr key={i} style={{ background: i === 0 ? 'rgba(0,212,255,0.07)' : 'transparent' }}>
                      <td style={{ padding: '3px 8px' }}>{i + 1}{i === 0 ? ' ★' : ''}</td>
                      <td style={{ padding: '3px 8px' }}>{String(w.departure_date)}</td>
                      <td style={{ padding: '3px 8px' }}>{String(w.arrival_date)}</td>
                      <td style={{ padding: '3px 8px' }}>{String(w.tof_days)}</td>
                      <td style={{ padding: '3px 8px' }}><strong>{String(w.total_dv_km_s)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        );
      }
      case 'planetary_positions': {
        const positions = r.positions as Array<Record<string, unknown>> | undefined;
        return (
          <span>
            {String(r.date)} &nbsp;|&nbsp;
            {positions?.map(p => `${String(p.body)}: ${String(p.distance_from_sun_au)} AU from Sun`).join(' | ')}
          </span>
        );
      }
      case 'delta_v_budget': {
        const phases = r.phases as unknown[] | undefined;
        return (
          <span>
            {String(r.mission_type)} → {String(r.destination)} &nbsp;|&nbsp;
            Total: <strong>{String(r.total_dv_km_s)} km/s</strong> &nbsp;|&nbsp;
            Propellant: {r.propellant_fraction ? `${Math.round(Number(r.propellant_fraction) * 100)}%` : 'N/A'} (Isp={String(r.isp_assumed_s)}s) &nbsp;|&nbsp;
            [{phases ? phases.length : 0} phases]
          </span>
        );
      }
      default:
        return <span>{JSON.stringify(call.result).substring(0, 120)}</span>;
    }
  };

  const toolLabel: Record<string, string> = {
    hohmann_transfer: 'Hohmann Transfer',
    lambert_trajectory: 'Lambert Trajectory',
    launch_windows: 'Launch Windows',
    planetary_positions: 'Planetary Positions',
    delta_v_budget: 'Delta-V Budget',
  };

  return (
    <div style={{
      padding: '10px 14px',
      borderRadius: '10px',
      background: 'rgba(0, 212, 255, 0.06)',
      border: '1px solid rgba(0, 212, 255, 0.2)',
      fontSize: '12px',
      color: 'var(--text-secondary)',
      marginBottom: '8px',
      fontFamily: 'monospace',
    }}>
      <span style={{ color: '#00d4ff', fontWeight: 600, marginRight: '8px' }}>
        ⚙ {toolLabel[call.tool] || call.tool}
      </span>
      {'error' in r ? (
        <span style={{ color: '#ef4444' }}>Error: {String(r.error)}</span>
      ) : (
        renderContent()
      )}
    </div>
  );
}

export default function MissionPlannerPage() {
  const isMobile = useIsMobile();
  const [messages, setMessages] = useState<Message[]>([]);
  const [toolCallsPerMessage, setToolCallsPerMessage] = useState<ToolCall[][]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId] = useState(() => crypto.randomUUID());
  const [sceneData, setSceneData] = useState<SceneData>({ mode: 'idle' });
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const sendMessage = async (text: string) => {
    if (!text.trim() || isLoading) return;

    const userMessage: Message = { role: 'user', content: text };
    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setInput('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/mission-planner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: newMessages, session_id: sessionId }),
      });
      if (!response.ok) throw new Error(`Server error (${response.status})`);

      const data = await response.json();

      const assistantMessage: Message = {
        role: 'assistant',
        content: data.error ? `Error: ${data.error}` : (data.response || 'No response received.'),
      };

      setMessages(prev => [...prev, assistantMessage]);
      setToolCallsPerMessage(prev => [...prev, data.tool_calls || []]);
      if (data.tool_calls?.length) {
        setSceneData(deriveSceneData(data.tool_calls as ToolCall[]));
      }
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Connection error. Please try again.' }]);
      setToolCallsPerMessage(prev => [...prev, []]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  let assistantIndex = -1;

  return (
    <div style={{
      paddingTop: '100px',
      height: '100vh',
      display: 'flex',
      flexDirection: isMobile ? 'column' : 'row',
      background: 'var(--bg-primary)',
    }}>
      {/* ── Chat panel (45%) ── */}
      <div style={{
        width: isMobile ? '100%' : '45%',
        minWidth: isMobile ? undefined : '320px',
        display: 'flex',
        flexDirection: 'column',
        borderRight: isMobile ? 'none' : '1px solid var(--border-color)',
        ...(isMobile ? { maxHeight: '50vh', borderBottom: '1px solid var(--border-color)' } : {}),
      }}>
        {/* Header */}
        <div style={{
          padding: '16px 20px',
          borderBottom: '1px solid var(--border-color)',
          background: 'var(--bg-secondary)',
          display: 'flex', alignItems: 'center', gap: '10px',
        }}>
          <div style={{
            width: '36px', height: '36px', borderRadius: '10px',
            background: 'rgba(16, 185, 129, 0.15)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Rocket size={18} color="#10b981" />
          </div>
          <div>
            <h1 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>MissionAI</h1>
            <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: 0 }}>
              delta-V · trajectories · launch windows
            </p>
          </div>
        </div>

        {/* Messages */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '16px' }}>
          <div style={{ maxWidth: '100%' }}>
            {messages.length === 0 && (
              <div style={{ textAlign: 'center', paddingTop: '24px' }}>
                <h2 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '6px' }}>
                  Plan a space mission
                </h2>
                <p style={{ color: 'var(--text-secondary)', marginBottom: '24px', fontSize: '13px' }}>
                  Ask about delta-V, Hohmann transfers, launch windows, or interplanetary trajectories.
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '8px' }}>
                  {STARTER_PROMPTS.map((prompt, i) => (
                    <button
                      key={i}
                      onClick={() => sendMessage(prompt.text)}
                      style={{
                        padding: '12px', borderRadius: '10px',
                        border: '1px solid var(--border-color)',
                        background: 'var(--bg-card)', color: 'var(--text-primary)',
                        fontSize: '12px', cursor: 'pointer', textAlign: 'left',
                        display: 'flex', gap: '8px', alignItems: 'flex-start',
                      }}
                    >
                      <span style={{ color: '#10b981', flexShrink: 0 }}>{prompt.icon}</span>
                      {prompt.text}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg, i) => {
              if (msg.role === 'assistant') assistantIndex++;
              const currentToolCalls = msg.role === 'assistant'
                ? (toolCallsPerMessage[assistantIndex] || []) : [];
              return (
                <div key={i} style={{
                  marginBottom: '16px',
                  display: 'flex',
                  justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start',
                }}>
                  <div style={{ maxWidth: '90%' }}>
                    {msg.role === 'assistant' && currentToolCalls.map((tc, j) => (
                      <ToolCallCard key={j} call={tc} />
                    ))}
                    <div style={{
                      padding: '12px 14px',
                      borderRadius: msg.role === 'user' ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                      background: msg.role === 'user' ? '#10b981' : 'var(--bg-card)',
                      border: msg.role === 'user' ? 'none' : '1px solid var(--border-color)',
                      color: msg.role === 'user' ? 'white' : 'var(--text-primary)',
                      fontSize: '13px', lineHeight: 1.7,
                    }}>
                      {msg.role === 'user' ? msg.content : <MathMarkdown content={msg.content} />}
                    </div>
                  </div>
                </div>
              );
            })}

            {isLoading && (
              <div style={{ display: 'flex', justifyContent: 'flex-start', marginBottom: '16px' }}>
                <div style={{
                  padding: '12px 14px', borderRadius: '16px 16px 16px 4px',
                  background: 'var(--bg-card)', border: '1px solid var(--border-color)',
                  display: 'flex', alignItems: 'center', gap: '8px',
                  color: 'var(--text-secondary)', fontSize: '13px',
                }}>
                  <Loader2 size={14} color="#10b981" style={{ animation: 'spin 1s linear infinite' }} />
                  Computing...
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        </div>

        {/* Input */}
        <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border-color)', background: 'var(--bg-secondary)' }}>
          <form onSubmit={handleSubmit} style={{ display: 'flex', gap: '10px' }}>
            <textarea
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(input); } }}
              placeholder="Ask about delta-V, launch windows, Hohmann transfers..."
              rows={1}
              style={{
                flex: 1, padding: '12px 14px', borderRadius: '10px',
                border: '1px solid var(--border-color)', background: 'var(--bg-card)',
                color: 'var(--text-primary)', fontSize: '13px', resize: 'none', outline: 'none',
                fontFamily: 'inherit',
              }}
            />
            <button
              type="submit" disabled={isLoading || !input.trim()}
              style={{
                width: '44px', height: '44px', borderRadius: '10px',
                background: isLoading || !input.trim() ? 'var(--bg-tertiary)' : '#10b981',
                border: 'none', color: 'white',
                cursor: isLoading || !input.trim() ? 'not-allowed' : 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
              }}
            >
              <Send size={16} />
            </button>
          </form>
        </div>
      </div>

      {/* ── 3D Viewer panel (55%) ── */}
      <div style={{ flex: 1, position: 'relative', minHeight: 0 }}>
        <OrbitViewer sceneData={sceneData} />
      </div>

      <style jsx>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}
