'use client';

import { useState, useRef, useEffect } from 'react';
import { Send, Loader2, Rocket, Zap, Globe, Telescope } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { InlineMath, BlockMath } from 'react-katex';
import 'katex/dist/katex.min.css';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

interface ToolCall {
  tool: string;
  input: Record<string, unknown>;
  result: Record<string, unknown>;
}

const STARTER_PROMPTS = [
  { icon: <Rocket size={18} />, text: 'What delta-V do I need to reach Mars in August 2026?' },
  { icon: <Zap size={18} />, text: 'Calculate a Hohmann transfer from LEO (400 km) to GEO' },
  { icon: <Globe size={18} />, text: 'What are the best launch windows to Jupiter in 2026-2027?' },
  { icon: <Telescope size={18} />, text: 'Give me the full delta-V budget for a lunar mission' },
];

// Split text into segments: plain text, inline math ($...$), block math ($$...$$)
function parseMath(text: string): Array<{ type: 'text' | 'inline' | 'block'; value: string }> {
  const segments: Array<{ type: 'text' | 'inline' | 'block'; value: string }> = [];
  const re = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) segments.push({ type: 'text', value: text.slice(last, m.index) });
    const raw = m[0];
    if (raw.startsWith('$$')) {
      segments.push({ type: 'block', value: raw.slice(2, -2).trim() });
    } else {
      segments.push({ type: 'inline', value: raw.slice(1, -1).trim() });
    }
    last = m.index + raw.length;
  }
  if (last < text.length) segments.push({ type: 'text', value: text.slice(last) });
  return segments;
}

// Render a line that may contain inline math
function MathLine({ line }: { line: string }) {
  const segs = parseMath(line);
  return (
    <>
      {segs.map((s, i) => {
        if (s.type === 'inline') {
          try { return <InlineMath key={i} math={s.value} />; }
          catch { return <span key={i}>${s.value}$</span>; }
        }
        if (s.type === 'block') {
          try { return <BlockMath key={i} math={s.value} />; }
          catch { return <div key={i}>$${s.value}$$</div>; }
        }
        return <span key={i}>{s.value}</span>;
      })}
    </>
  );
}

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

// Pre-process: extract $$...$$ blocks before passing to ReactMarkdown so they render correctly
function MathMarkdown({ content }: { content: string }) {
  const blockRe = /\$\$([\s\S]+?)\$\$/g;
  const parts: Array<{ type: 'md' | 'block'; value: string }> = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = blockRe.exec(content)) !== null) {
    if (m.index > last) parts.push({ type: 'md', value: content.slice(last, m.index) });
    parts.push({ type: 'block', value: m[1].trim() });
    last = m.index + m[0].length;
  }
  if (last < content.length) parts.push({ type: 'md', value: content.slice(last) });

  return (
    <div>
      {parts.map((part, i) => {
        if (part.type === 'block') {
          try { return <BlockMath key={i} math={part.value} />; }
          catch { return <div key={i}>$${part.value}$$</div>; }
        }
        // For markdown sections, replace inline $...$ after ReactMarkdown renders
        return (
          <ReactMarkdown
            key={i}
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            components={mdComponents as any}
          >
            {part.value}
          </ReactMarkdown>
        );
      })}
    </div>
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
        const best = r.best_window as Record<string, unknown> | undefined;
        const windows = r.windows as unknown[] | undefined;
        return (
          <span>
            {String(r.departure_body)} → {String(r.arrival_body)} &nbsp;|&nbsp;
            Best: {best ? `${String(best.departure_date)} → ${String(best.arrival_date)} | ΔV: ${String(best.total_dv_km_s)} km/s` : 'N/A'} &nbsp;|&nbsp;
            [{windows ? windows.length : 0} windows found]
          </span>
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
  const [messages, setMessages] = useState<Message[]>([]);
  const [toolCallsPerMessage, setToolCallsPerMessage] = useState<ToolCall[][]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId] = useState(() => crypto.randomUUID());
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

      const data = await response.json();

      const assistantMessage: Message = {
        role: 'assistant',
        content: data.error ? `Error: ${data.error}` : (data.response || 'No response received.'),
      };

      setMessages(prev => [...prev, assistantMessage]);
      setToolCallsPerMessage(prev => [...prev, data.tool_calls || []]);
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
      paddingTop: '72px',
      height: '100vh',
      display: 'flex',
      flexDirection: 'column',
      background: 'var(--bg-primary)',
    }}>
      <div style={{
        padding: '20px 24px',
        borderBottom: '1px solid var(--border-color)',
        background: 'var(--bg-secondary)',
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
      }}>
        <div style={{
          width: '40px', height: '40px', borderRadius: '12px',
          background: 'rgba(16, 185, 129, 0.15)',
          border: '1px solid rgba(16, 185, 129, 0.3)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <Rocket size={20} color="#10b981" />
        </div>
        <div>
          <h1 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}>MissionAI</h1>
          <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: 0 }}>
            Space mission planning assistant — delta-V, trajectories, launch windows
          </p>
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '24px' }}>
        <div style={{ maxWidth: '780px', margin: '0 auto' }}>

          {messages.length === 0 && (
            <div style={{ textAlign: 'center', paddingTop: '40px' }}>
              <h2 style={{ fontSize: '22px', fontWeight: 700, marginBottom: '8px' }}>
                Plan a space mission
              </h2>
              <p style={{ color: 'var(--text-secondary)', marginBottom: '32px', fontSize: '14px' }}>
                Ask about delta-V budgets, launch windows, Hohmann transfers, or interplanetary trajectories.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                {STARTER_PROMPTS.map((prompt, i) => (
                  <button
                    key={i}
                    onClick={() => sendMessage(prompt.text)}
                    style={{
                      padding: '16px',
                      borderRadius: '12px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-card)',
                      color: 'var(--text-primary)',
                      fontSize: '13px',
                      cursor: 'pointer',
                      textAlign: 'left',
                      display: 'flex',
                      gap: '10px',
                      alignItems: 'flex-start',
                      transition: 'border-color 0.2s',
                    }}
                  >
                    <span style={{ color: '#10b981', flexShrink: 0, marginTop: '1px' }}>{prompt.icon}</span>
                    {prompt.text}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg, i) => {
            if (msg.role === 'assistant') assistantIndex++;
            const currentToolCalls = msg.role === 'assistant' ? (toolCallsPerMessage[assistantIndex] || []) : [];

            return (
              <div key={i} style={{
                marginBottom: '24px',
                display: 'flex',
                justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start',
              }}>
                <div style={{ maxWidth: '80%' }}>
                  {msg.role === 'assistant' && currentToolCalls.map((tc, j) => (
                    <ToolCallCard key={j} call={tc} />
                  ))}

                  <div style={{
                    padding: '14px 18px',
                    borderRadius: msg.role === 'user' ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
                    background: msg.role === 'user' ? '#10b981' : 'var(--bg-card)',
                    border: msg.role === 'user' ? 'none' : '1px solid var(--border-color)',
                    color: msg.role === 'user' ? 'white' : 'var(--text-primary)',
                    fontSize: '14px',
                    lineHeight: 1.7,
                  }}>
                    {msg.role === 'user' ? (
                      msg.content
                    ) : (
                      <MathMarkdown content={msg.content} />
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {isLoading && (
            <div style={{ display: 'flex', justifyContent: 'flex-start', marginBottom: '24px' }}>
              <div style={{
                padding: '14px 18px',
                borderRadius: '18px 18px 18px 4px',
                background: 'var(--bg-card)',
                border: '1px solid var(--border-color)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                color: 'var(--text-secondary)',
                fontSize: '14px',
              }}>
                <Loader2 size={16} color="#10b981" style={{ animation: 'spin 1s linear infinite' }} />
                Computing...
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </div>

      <div style={{
        padding: '16px 24px',
        borderTop: '1px solid var(--border-color)',
        background: 'var(--bg-secondary)',
      }}>
        <form onSubmit={handleSubmit} style={{ maxWidth: '780px', margin: '0 auto', display: 'flex', gap: '12px' }}>
          <textarea
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage(input);
              }
            }}
            placeholder="Ask about delta-V, launch windows, Hohmann transfers..."
            rows={1}
            style={{
              flex: 1,
              padding: '14px 16px',
              borderRadius: '12px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-card)',
              color: 'var(--text-primary)',
              fontSize: '14px',
              resize: 'none',
              outline: 'none',
              fontFamily: 'inherit',
            }}
          />
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '12px',
              background: isLoading || !input.trim() ? 'var(--bg-tertiary)' : '#10b981',
              border: 'none',
              color: 'white',
              cursor: isLoading || !input.trim() ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Send size={18} />
          </button>
        </form>
      </div>

      <style jsx>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
