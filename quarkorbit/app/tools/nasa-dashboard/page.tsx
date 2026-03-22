'use client';

import { useState, useEffect, useRef } from 'react';
import {
  MessageCircle, Send, Loader2, Sparkles,
  Orbit, Satellite, Crosshair, Globe, Wind,
  Search, SparklesIcon, ChevronDown,
  Camera, Earth, Image, Rocket
} from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';
import dynamic from 'next/dynamic';
const APODSection = dynamic(() => import('./APODSection'), { ssr: false });
const EarthSection = dynamic(() => import('./EarthSection'), { ssr: false });
const MarsSection = dynamic(() => import('./MarsSection'), { ssr: false });
const MediaSection = dynamic(() => import('./MediaSection'), { ssr: false });

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  data?: unknown;
  type?: 'asteroid' | 'satellite' | 'space-weather' | 'exoplanet' | 'mars-weather' | 'general';
}

interface DashboardData {
  asteroids?: {
    total: number;
    hazardous: number;
    objects: {
      name: string;
      diameter: number;
      distance: number;
      velocity: number;
      risk: number;
      date: string;
    }[];
  };
  satellites?: {
    iss: { lat: number; lon: number; alt: number };
    tianlong: { lat: number; lon: number; alt: number };
    total: number;
  };
  spaceWeather?: {
    status: string;
    flares: number;
    cmEs: number;
    radiation: string;
  };
  exoplanets?: {
    count: number;
    habitable: number;
    nearest: { name: string; distance: number }[];
  };
  marsWeather?: {
    temp: number;
    pressure: number;
    wind: number;
    season: string;
  };
}

const DATA_TABS = [
  { id: 'overview', label: 'Overview', icon: <Sparkles size={16} /> },
  { id: 'asteroids', label: 'Asteroids', icon: <Crosshair size={16} /> },
  { id: 'satellites', label: 'Satellites', icon: <Satellite size={16} /> },
  { id: 'space-weather', label: 'Space Weather', icon: <Wind size={16} /> },
  { id: 'exoplanets', label: 'Exoplanets', icon: <Globe size={16} /> },
  { id: 'mars', label: 'Mars Weather', icon: <Orbit size={16} /> },
  { id: 'apod', label: 'APOD', icon: <Camera size={16} /> },
  { id: 'earth', label: 'Earth', icon: <Earth size={16} /> },
  { id: 'mars-gallery', label: 'Mars Gallery', icon: <Rocket size={16} /> },
  { id: 'media', label: 'Media Library', icon: <Image size={16} /> },
];

const SUGGESTIONS = [
  "Show me dangerous asteroids",
  "Where is ISS now?",
  "Any solar storms today?",
  "Habitable exoplanets",
  "Mars weather conditions",
  "Launch window to Mars",
];

export default function NASADashboard() {
  const isMobile = useIsMobile();
  const [showChat, setShowChat] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    { id: '1', role: 'assistant', content: 'Hello! I\'m your NASA AI Assistant. Ask me about:\n\n🪨 Asteroids & Near-Earth Objects\n🛰️ Satellites (ISS, Tian Gong)\n🌞 Space Weather (Solar storms)\n🪐 Exoplanets & Habitability\n🔴 Mars Weather\n🚀 Mission Planning\n\nWhat would you like to know?' }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function fetchDashboardData() {
    try {
      const res = await fetch('/api/nasa-dashboard');
      if (!res.ok) throw new Error(`Server error (${res.status})`);
      const data = await res.json();
      setDashboardData(data);
    } catch (e) {
      console.error('Failed to fetch dashboard data:', e);
    }
  }

  async function sendMessage(overrideText?: string) {
    const text = overrideText ?? input;
    if (!text.trim() || loading) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: text
    };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/nasa-dashboard/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, history: messages })
      });
      const data = await res.json();

      if (!res.ok || !data.response) {
        throw new Error(data.error ?? `Server error ${res.status}`);
      }

      const assistantMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: data.response,
        data: data.data,
        type: data.type
      };
      setMessages(prev => [...prev, assistantMsg]);
      
      // Auto-switch tab based on query type
      if (data.type === 'asteroid') setActiveTab('asteroids');
      else if (data.type === 'satellite') setActiveTab('satellites');
      else if (data.type === 'space-weather') setActiveTab('space-weather');
      else if (data.type === 'exoplanet') setActiveTab('exoplanets');
      else if (data.type === 'mars-weather') setActiveTab('mars');
      
      // Refresh dashboard data
      fetchDashboardData();
    } catch (e) {
      setMessages(prev => [...prev, {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: `Sorry, I encountered an error: ${e instanceof Error ? e.message : 'Please try again.'}`
      }]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ paddingTop: '100px', height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--bg-primary)' }}>
      {/* Header */}
      <div style={{ 
        padding: '12px 20px', 
        borderBottom: '1px solid var(--border-color)', 
        background: 'var(--bg-secondary)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ 
            width: '36px', height: '36px', borderRadius: '10px', 
            background: 'linear-gradient(135deg, #0b3d91, #1e90ff)', 
            display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}>
            <span style={{ fontSize: '18px' }}>🚀</span>
          </div>
          <div>
            <h1 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>NASA Dashboard</h1>
            <p style={{ fontSize: '10px', color: 'var(--text-muted)', margin: 0 }}>NASA Intelligence Dashboard</p>
          </div>
        </div>
        
        {/* Quick Stats */}
        {dashboardData && !isMobile && (
          <div style={{ display: 'flex', gap: '16px', fontSize: '11px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Crosshair size={14} color="#ef4444" />
              <span>{dashboardData.asteroids?.hazardous || 0} hazardous</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Satellite size={14} color="#22c55e" />
              <span>{dashboardData.satellites?.total || 0} satellites</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Wind size={14} color="#f59e0b" />
              <span>{dashboardData.spaceWeather?.flares || 0} flares</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Camera size={14} color="#8b5cf6" />
              <span>APOD Live</span>
            </div>
          </div>
        )}
        {isMobile && (
          <button
            onClick={() => setShowChat(!showChat)}
            style={{
              padding: '6px 12px', borderRadius: '8px', border: 'none',
              background: showChat ? '#1e90ff' : 'var(--bg-tertiary)',
              color: showChat ? '#fff' : 'var(--text-secondary)',
              fontSize: '12px', cursor: 'pointer', marginLeft: 'auto',
            }}
          >
            {showChat ? 'Dashboard' : 'Chat'}
          </button>
        )}
      </div>

      {/* Main Content */}
      <div style={{ flex: 1, display: 'flex', flexDirection: isMobile ? 'column' : 'row', overflow: 'hidden' }}>
        {/* Chat Panel */}
        <div style={{
          width: isMobile ? '100%' : '400px',
          display: isMobile && !showChat ? 'none' : 'flex',
          flexDirection: 'column',
          borderRight: isMobile ? 'none' : '1px solid var(--border-color)',
          background: 'var(--bg-secondary)',
          ...(isMobile ? { flex: 1 } : {}),
        }}>
          {/* Messages */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '16px' }}>
            {messages.map(msg => (
              <div key={msg.id} style={{ 
                display: 'flex', justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start',
                marginBottom: '12px'
              }}>
                <div style={{ 
                  maxWidth: '85%', padding: '12px 16px', borderRadius: '16px',
                  background: msg.role === 'user' 
                    ? 'linear-gradient(135deg, #0b3d91, #1e90ff)' 
                    : 'var(--bg-tertiary)',
                  fontSize: '13px', lineHeight: 1.5,
                  whiteSpace: 'pre-wrap'
                }}>
                  {msg.content}
                </div>
              </div>
            ))}
            {loading && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-muted)', fontSize: '12px' }}>
                <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                Analyzing...
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Suggestions */}
          <div style={{ padding: '8px 12px', borderTop: '1px solid var(--border-color)', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {SUGGESTIONS.map((s, i) => (
              <button
                key={i}
                onClick={() => { setInput(s); sendMessage(s); }}
                style={{
                  padding: '6px 10px', borderRadius: '12px', border: 'none',
                  background: 'var(--bg-tertiary)', color: 'var(--text-secondary)',
                  fontSize: '10px', cursor: 'pointer',
                }}
              >
                {s}
              </button>
            ))}
          </div>

          {/* Input */}
          <div style={{ padding: '12px', borderTop: '1px solid var(--border-color)', display: 'flex', gap: '8px' }}>
            <input
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && sendMessage()}
              placeholder="Ask about space..."
              style={{
                flex: 1, padding: '10px 14px', borderRadius: '12px', border: '1px solid var(--border-color)',
                background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '13px',
                outline: 'none'
              }}
            />
            <button
              onClick={() => sendMessage()}
              disabled={loading || !input.trim()}
              style={{
                width: '40px', height: '40px', borderRadius: '12px', border: 'none',
                background: input.trim() ? 'linear-gradient(135deg, #0b3d91, #1e90ff)' : 'var(--bg-tertiary)',
                color: '#fff', cursor: input.trim() ? 'pointer' : 'default',
                display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}
            >
              {loading ? <Loader2 size={18} style={{ animation: 'spin 1s linear infinite' }} /> : <Send size={18} />}
            </button>
          </div>
        </div>

        {/* Visualization Panel */}
        <div style={{ flex: 1, display: isMobile && showChat ? 'none' : 'flex', flexDirection: 'column' }}>
          {/* Tabs */}
          <div style={{ 
            display: 'flex', gap: '4px', padding: '8px 16px', 
            borderBottom: '1px solid var(--border-color)', 
            background: 'var(--bg-secondary)', overflowX: 'auto'
          }}>
            {DATA_TABS.map(tab => (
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

          {/* Content */}
          <div style={{ flex: 1, padding: '20px', overflowY: 'auto', background: 'var(--bg-primary)' }}>
            {activeTab === 'overview' && (
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: '16px' }}>
                {/* Asteroids Card */}
                <div style={{ background: 'var(--bg-card)', borderRadius: '16px', padding: '20px', border: '1px solid var(--border-color)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                    <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: 'rgba(239,68,68,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Crosshair size={20} color="#ef4444" />
                    </div>
                    <div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Near-Earth Objects</div>
                      <div style={{ fontSize: '24px', fontWeight: 700 }}>{dashboardData?.asteroids?.total || 0}</div>
                    </div>
                  </div>
                  <div style={{ fontSize: '12px', color: '#ef4444' }}>⚠️ {dashboardData?.asteroids?.hazardous || 0} hazardous</div>
                </div>

                {/* Satellites Card */}
                <div style={{ background: 'var(--bg-card)', borderRadius: '16px', padding: '20px', border: '1px solid var(--border-color)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                    <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: 'rgba(34,197,94,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Satellite size={20} color="#22c55e" />
                    </div>
                    <div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Active Satellites</div>
                      <div style={{ fontSize: '24px', fontWeight: 700 }}>{dashboardData?.satellites?.total || 0}</div>
                    </div>
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    ISS: {dashboardData?.satellites?.iss?.lat.toFixed(2)}°, {dashboardData?.satellites?.iss?.lon.toFixed(2)}°
                  </div>
                </div>

                {/* Space Weather Card */}
                <div style={{ background: 'var(--bg-card)', borderRadius: '16px', padding: '20px', border: '1px solid var(--border-color)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                    <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: 'rgba(245,158,11,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Wind size={20} color="#f59e0b" />
                    </div>
                    <div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Space Weather</div>
                      <div style={{ fontSize: '24px', fontWeight: 700 }}>{dashboardData?.spaceWeather?.status || 'Normal'}</div>
                    </div>
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    {dashboardData?.spaceWeather?.flares || 0} flares • {dashboardData?.spaceWeather?.cmEs || 0} CMEs
                  </div>
                </div>

                {/* Exoplanets Card */}
                <div style={{ background: 'var(--bg-card)', borderRadius: '16px', padding: '20px', border: '1px solid var(--border-color)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                    <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: 'rgba(139,92,246,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Globe size={20} color="#8b5cf6" />
                    </div>
                    <div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Exoplanets</div>
                      <div style={{ fontSize: '24px', fontWeight: 700 }}>{dashboardData?.exoplanets?.count || 0}</div>
                    </div>
                  </div>
                  <div style={{ fontSize: '12px', color: '#8b5cf6' }}>✨ {dashboardData?.exoplanets?.habitable || 0} potentially habitable</div>
                </div>

                {/* Mars Weather Card */}
                <div style={{ background: 'var(--bg-card)', borderRadius: '16px', padding: '20px', border: '1px solid var(--border-color)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                    <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: 'rgba(249,115,22,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Orbit size={20} color="#f97316" />
                    </div>
                    <div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Mars Weather</div>
                      <div style={{ fontSize: '24px', fontWeight: 700 }}>{dashboardData?.marsWeather?.temp?.toFixed(0) || 0}°C</div>
                    </div>
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    {dashboardData?.marsWeather?.season || 'Unknown'} • {dashboardData?.marsWeather?.pressure?.toFixed(0) || 0} Pa
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'asteroids' && (
              <div>
                <h3 style={{ fontSize: '14px', marginBottom: '16px' }}>🔴 Near-Earth Objects</h3>
                <div style={{ display: 'grid', gap: '8px' }}>
                  {dashboardData?.asteroids?.objects?.slice(0, 10).map((obj: any, i: number) => (
                    <div key={i} style={{ 
                      background: 'var(--bg-card)', padding: '14px', borderRadius: '12px',
                      border: obj.risk > 50 ? '1px solid #ef4444' : '1px solid var(--border-color)',
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                    }}>
                      <div>
                        <div style={{ fontWeight: 600 }}>{obj.name}</div>
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          ⌀ {obj.diameter}m • {obj.velocity} km/s • {obj.date}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '18px', fontWeight: 700, color: obj.risk > 50 ? '#ef4444' : obj.risk > 30 ? '#f59e0b' : '#22c55e' }}>
                          {obj.risk}
                        </div>
                        <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Risk Score</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'satellites' && (
              <div>
                <h3 style={{ fontSize: '14px', marginBottom: '16px' }}>🛰️ Active Satellites</h3>
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)', gap: '16px' }}>
                  <div style={{ background: 'var(--bg-card)', padding: '20px', borderRadius: '16px' }}>
                    <div style={{ fontSize: '16px', fontWeight: 700, marginBottom: '12px' }}>ISS (ZARYA)</div>
                    <div style={{ fontSize: '24px', fontWeight: 700, color: '#22c55e' }}>
                      {dashboardData?.satellites?.iss?.lat.toFixed(4)}°
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Latitude</div>
                    <div style={{ fontSize: '24px', fontWeight: 700, color: '#22c55e', marginTop: '8px' }}>
                      {dashboardData?.satellites?.iss?.lon.toFixed(4)}°
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Longitude</div>
                    <div style={{ fontSize: '24px', fontWeight: 700, color: '#22c55e', marginTop: '8px' }}>
                      {dashboardData?.satellites?.iss?.alt.toFixed(0)} km
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Altitude</div>
                  </div>
                  <div style={{ background: 'var(--bg-card)', padding: '20px', borderRadius: '16px' }}>
                    <div style={{ fontSize: '16px', fontWeight: 700, marginBottom: '12px' }}>Tian Gong</div>
                    <div style={{ fontSize: '24px', fontWeight: 700, color: '#f59e0b' }}>
                      {dashboardData?.satellites?.tianlong?.lat.toFixed(4)}°
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Latitude</div>
                    <div style={{ fontSize: '24px', fontWeight: 700, color: '#f59e0b', marginTop: '8px' }}>
                      {dashboardData?.satellites?.tianlong?.lon.toFixed(4)}°
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Longitude</div>
                    <div style={{ fontSize: '24px', fontWeight: 700, color: '#f59e0b', marginTop: '8px' }}>
                      {dashboardData?.satellites?.tianlong?.alt.toFixed(0)} km
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Altitude</div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'space-weather' && (
              <div>
                <h3 style={{ fontSize: '14px', marginBottom: '16px' }}>🌞 Space Weather</h3>
                <div style={{ background: 'var(--bg-card)', padding: '20px', borderRadius: '16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
                    <div style={{ 
                      width: '60px', height: '60px', borderRadius: '16px',
                      background: dashboardData?.spaceWeather?.status === 'Normal' ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '28px'
                    }}>
                      {dashboardData?.spaceWeather?.status === 'Normal' ? '☀️' : '⚠️'}
                    </div>
                    <div>
                      <div style={{ fontSize: '20px', fontWeight: 700 }}>{dashboardData?.spaceWeather?.status || 'Unknown'}</div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Current Status</div>
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: '16px' }}>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '28px', fontWeight: 700 }}>{dashboardData?.spaceWeather?.flares || 0}</div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Solar Flares (24h)</div>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '28px', fontWeight: 700 }}>{dashboardData?.spaceWeather?.cmEs || 0}</div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>CMEs (24h)</div>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '28px', fontWeight: 700 }}>{dashboardData?.spaceWeather?.radiation || 'N/A'}</div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Radiation Level</div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'exoplanets' && (
              <div>
                <h3 style={{ fontSize: '14px', marginBottom: '16px' }}>🪐 Exoplanets</h3>
                <div style={{ background: 'var(--bg-card)', padding: '20px', borderRadius: '16px', marginBottom: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-around', textAlign: 'center' }}>
                    <div>
                      <div style={{ fontSize: '36px', fontWeight: 700, color: '#8b5cf6' }}>{dashboardData?.exoplanets?.count || 0}</div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Total Discovered</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '36px', fontWeight: 700, color: '#22c55e' }}>{dashboardData?.exoplanets?.habitable || 0}</div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Potentially Habitable</div>
                    </div>
                  </div>
                </div>
                <h4 style={{ fontSize: '13px', marginBottom: '12px' }}>Nearest Exoplanets</h4>
                {dashboardData?.exoplanets?.nearest?.map((exo: any, i: number) => (
                  <div key={i} style={{ 
                    background: 'var(--bg-card)', padding: '12px 16px', borderRadius: '12px',
                    marginBottom: '8px', display: 'flex', justifyContent: 'space-between'
                  }}>
                    <span style={{ fontWeight: 600 }}>{exo.name}</span>
                    <span style={{ color: 'var(--text-muted)' }}>{exo.distance} parsecs</span>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'mars' && (
              <div>
                <h3 style={{ fontSize: '14px', marginBottom: '16px' }}>🔴 Mars Weather (InSight)</h3>
                <div style={{ background: 'var(--bg-card)', padding: '24px', borderRadius: '16px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)', gap: '24px' }}>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: isMobile ? '36px' : '48px', fontWeight: 700, color: '#f97316' }}>
                        {dashboardData?.marsWeather?.temp?.toFixed(1) || 0}°C
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Temperature</div>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '48px', fontWeight: 700, color: '#f97316' }}>
                        {dashboardData?.marsWeather?.pressure?.toFixed(0) || 0}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Pressure (Pa)</div>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '48px', fontWeight: 700, color: '#f97316' }}>
                        {dashboardData?.marsWeather?.wind?.toFixed(1) || 0}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Wind (m/s)</div>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '48px', fontWeight: 700, color: '#f97316' }}>
                        {dashboardData?.marsWeather?.season || 'N/A'}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Season</div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'apod' && <APODSection />}

            {activeTab === 'earth' && <EarthSection />}

            {activeTab === 'mars-gallery' && <MarsSection />}

            {activeTab === 'media' && <MediaSection />}
          </div>
        </div>
      </div>

      <style jsx>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}
