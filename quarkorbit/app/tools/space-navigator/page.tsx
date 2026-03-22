'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import dynamic from 'next/dynamic';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { useIsMobile } from '../../hooks/useIsMobile';
import { Message, RouteOption, BodyInfo, NarrationBlock } from './types';
import FlightHUD from './components/FlightHUD';
import TimelineScrubber from './components/TimelineScrubber';
import PorkchopPlot from './components/PorkchopPlot';

const UniverseScene = dynamic(() => import('./components/UniverseScene'), { ssr: false });

const BODIES = [
  'Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune',
  'Moon', 'Titan', 'Europa', 'Ganymede', 'Callisto', 'Io', 'Enceladus', 'Triton',
  'Proxima Centauri', 'Alpha Centauri A', 'Sirius A', "Barnard's Star", 'Tau Ceti', 'Epsilon Eridani',
  'Andromeda (M31)', 'Triangulum (M33)', 'Large Magellanic Cloud',
];

export default function SpaceNavigatorPage() {
  const isMobile = useIsMobile();
  const [src, setSrc] = useState('Earth');
  const [dest, setDest] = useState('Mars');
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [bodies, setBodies] = useState<BodyInfo[]>([]);
  const [activeRoute, setActiveRoute] = useState<RouteOption | null>(null);
  const [narration, setNarration] = useState<NarrationBlock[]>([]);
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [sessionId] = useState(() => `nav-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const [porkchop, setPorkchop] = useState<{
    departureDates: string[]; arrivalDates: string[];
    dvGrid: (number | null)[][]; best: { departure_date: string; arrival_date: string; dv_km_s: number };
  } | null>(null);
  const [showPorkchop, setShowPorkchop] = useState(false);
  const [currentNarration, setCurrentNarration] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch('/api/navigator/bodies?date=2026-06-15')
      .then((r) => { if (!r.ok) throw new Error(`Server error (${r.status})`); return r.json(); })
      .then((data) => setBodies(data.bodies || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!narration.length) return;
    const current = narration.reduce<NarrationBlock | null>((best, n) => {
      if (n.t <= progress) return n;
      return best;
    }, null);
    if (current) setCurrentNarration(current.text);
  }, [progress, narration]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const planRoute = async () => {
    setLoading(true);
    setMessages([{ role: 'user', content: `Plan a route from ${src} to ${dest}` }]);

    try {
      const res = await fetch('/api/navigator/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ src: src.toLowerCase(), dest: dest.toLowerCase() }),
      });
      if (!res.ok) throw new Error(`Server error (${res.status})`);
      const data = await res.json();

      setMessages((prev) => [...prev, { role: 'assistant', content: data.response || data.error || 'Route computed.' }]);

      const routeCall = data.tool_calls?.find(
        (tc: { tool: string }) => tc.tool === 'compute_routes' || tc.tool === 'compute_route',
      );
      if (routeCall?.result) {
        const routes = routeCall.result.routes || [routeCall.result];
        const recommended = routeCall.result.recommended || 0;
        const route = routes[recommended];
        if (route?.waypoints) {
          console.log('Route loaded:', route.waypoints.length, 'waypoints');
          setActiveRoute(route);
          setProgress(0);
          setPlaying(true); // auto-play animation
        }
      }

      try {
        const narrationMatch = data.response.match(/\[[\s\S]*?\{[\s\S]*?"t"[\s\S]*?\}[\s\S]*?\]/);
        if (narrationMatch) {
          const parsed = JSON.parse(narrationMatch[0]);
          setNarration(parsed);
        }
      } catch {
        // narration parsing failed — non-critical
      }
    } catch {
      setMessages((prev) => [...prev, { role: 'assistant', content: 'Failed to plan route. Please try again.' }]);
    }
    setLoading(false);
  };

  const sendChat = async () => {
    if (!input.trim()) return;
    const newMessages = [...messages, { role: 'user' as const, content: input }];
    setMessages(newMessages);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/navigator/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: newMessages,
          session_id: sessionId,
          route_context: activeRoute ? {
            route_type: activeRoute.route_type,
            departure_body: activeRoute.departure_body,
            arrival_body: activeRoute.arrival_body,
            total_dv_km_s: activeRoute.total_dv_km_s,
            progress,
          } : undefined,
        }),
      });
      if (!res.ok) throw new Error(`Server error (${res.status})`);
      const data = await res.json();
      setMessages((prev) => [...prev, { role: 'assistant', content: data.response }]);
    } catch {
      setMessages((prev) => [...prev, { role: 'assistant', content: 'Connection error.' }]);
    }
    setLoading(false);
  };

  const loadPorkchop = async () => {
    setShowPorkchop(true);
    if (porkchop) return;
    try {
      const res = await fetch(
        `/api/navigator/porkchop?src=${src.toLowerCase()}&dest=${dest.toLowerCase()}&year=2026`,
      );
      if (!res.ok) throw new Error(`Server error (${res.status})`);
      const data = await res.json();
      setPorkchop({
        departureDates: data.departure_dates,
        arrivalDates: data.arrival_dates,
        dvGrid: data.dv_grid,
        best: data.best,
      });
    } catch {
      // porkchop failed — non-critical
    }
  };

  const handleProgressUpdate = useCallback((t: number) => {
    setProgress(t);
    if (t >= 1) setPlaying(false);
  }, []);

  return (
    <div style={{ paddingTop: '100px', height: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* Top Bar */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px',
        background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)',
        flexWrap: 'wrap',
      }}>
        <select
          value={src}
          onChange={(e) => setSrc(e.target.value)}
          style={{
            padding: '8px 12px', borderRadius: '8px', background: 'var(--bg-card)',
            border: '1px solid var(--border-color)', color: 'white', fontSize: '14px',
          }}
        >
          {BODIES.map((b) => <option key={b} value={b}>{b}</option>)}
        </select>
        <span style={{ color: '#888' }}>→</span>
        <select
          value={dest}
          onChange={(e) => setDest(e.target.value)}
          style={{
            padding: '8px 12px', borderRadius: '8px', background: 'var(--bg-card)',
            border: '1px solid var(--border-color)', color: 'white', fontSize: '14px',
          }}
        >
          {BODIES.map((b) => <option key={b} value={b}>{b}</option>)}
        </select>
        <button
          onClick={planRoute}
          disabled={loading || src === dest}
          style={{
            padding: '8px 20px', borderRadius: '8px', border: 'none',
            background: '#00d4ff', color: '#000', fontWeight: 600, fontSize: '14px',
            cursor: loading ? 'wait' : 'pointer', opacity: loading ? 0.6 : 1,
          }}
        >
          {loading ? 'Planning...' : 'Plan Route'}
        </button>
        <button
          onClick={loadPorkchop}
          style={{
            padding: '8px 14px', borderRadius: '8px',
            border: '1px solid var(--border-color)', background: 'transparent',
            color: '#888', fontSize: '13px', cursor: 'pointer', marginLeft: 'auto',
          }}
        >
          Porkchop Plot
        </button>
      </div>

      {/* Main Content */}
      <div style={{ flex: 1, display: 'flex', flexDirection: isMobile ? 'column' : 'row', overflow: 'hidden' }}>
        {/* Chat Panel */}
        <div style={{
          width: isMobile ? '100%' : '300px', display: 'flex', flexDirection: 'column',
          borderRight: isMobile ? 'none' : '1px solid var(--border-color)',
          borderBottom: isMobile ? '1px solid var(--border-color)' : 'none',
          background: 'var(--bg-primary)',
          ...(isMobile ? { maxHeight: '40vh' } : {}),
        }}>
          <div style={{ flex: 1, overflowY: 'auto', padding: '12px' }}>
            {messages.map((m, i) => (
              <div key={i} style={{
                marginBottom: '12px', padding: '10px', borderRadius: '10px',
                background: m.role === 'user' ? 'rgba(0,212,255,0.1)' : 'var(--bg-card)',
                border: `1px solid ${m.role === 'user' ? 'rgba(0,212,255,0.2)' : 'var(--border-color)'}`,
              }}>
                <div style={{ fontSize: '11px', color: '#888', marginBottom: '4px' }}>
                  {m.role === 'user' ? 'You' : 'NavigatorAI'}
                </div>
                <div style={{ fontSize: '13px', lineHeight: 1.6 }}>
                  <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                    {m.content}
                  </ReactMarkdown>
                </div>
              </div>
            ))}
            {loading && <div style={{ color: '#888', fontSize: '13px', padding: '8px' }}>Thinking...</div>}
            <div ref={chatEndRef} />
          </div>
          {currentNarration && (
            <div style={{
              padding: '10px 12px', background: 'rgba(0,212,255,0.05)',
              borderTop: '1px solid rgba(0,212,255,0.2)', fontSize: '12px',
              color: '#00d4ff', lineHeight: 1.5,
            }}>
              {currentNarration}
            </div>
          )}
          <div style={{ padding: '12px', borderTop: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && sendChat()}
                placeholder="Ask about the route..."
                style={{
                  flex: 1, padding: '8px 12px', borderRadius: '8px',
                  background: 'var(--bg-card)', border: '1px solid var(--border-color)',
                  color: 'white', fontSize: '13px', outline: 'none',
                }}
              />
              <button
                onClick={sendChat}
                disabled={loading}
                style={{
                  padding: '8px 14px', borderRadius: '8px', border: 'none',
                  background: '#00d4ff', color: '#000', fontWeight: 600,
                  fontSize: '13px', cursor: 'pointer',
                }}
              >
                Send
              </button>
            </div>
          </div>
        </div>

        {/* 3D Viewport */}
        <div style={{ flex: 1, position: 'relative' }}>
          <UniverseScene
            bodies={bodies}
            waypoints={activeRoute?.waypoints || []}
            progress={progress}
            playing={playing}
            speed={speed}
            onProgressUpdate={handleProgressUpdate}
          />
          {showPorkchop && porkchop && (
            <div style={{
              position: 'absolute', top: '16px', right: '16px',
              background: 'rgba(0,0,0,0.85)', borderRadius: '12px',
              border: '1px solid var(--border-color)', padding: '12px',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ color: 'white', fontSize: '13px', fontWeight: 600 }}>Launch Windows</span>
                <button onClick={() => setShowPorkchop(false)} style={{
                  background: 'none', border: 'none', color: '#888', cursor: 'pointer', fontSize: '16px',
                }}>×</button>
              </div>
              <PorkchopPlot
                departureDates={porkchop.departureDates}
                arrivalDates={porkchop.arrivalDates}
                dvGrid={porkchop.dvGrid}
                best={porkchop.best}
                onSelectWindow={(dep, arr) => {
                  setMessages((prev) => [...prev, { role: 'user', content: `Replan with departure ${dep} and arrival ${arr}` }]);
                }}
              />
            </div>
          )}
        </div>

        {/* Flight HUD */}
        {!isMobile && (
          <div style={{ width: '200px', padding: '12px', overflowY: 'auto' }}>
            <FlightHUD route={activeRoute} progress={progress} />
          </div>
        )}
      </div>

      {/* Timeline */}
      <TimelineScrubber
        progress={progress}
        playing={playing}
        speed={speed}
        onTogglePlay={() => {
          if (progress >= 1) setProgress(0);
          setPlaying(!playing);
        }}
        onSeek={setProgress}
        onSpeedChange={setSpeed}
      />
    </div>
  );
}
