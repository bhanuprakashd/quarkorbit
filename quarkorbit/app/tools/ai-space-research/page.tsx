'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Loader2, ExternalLink, Star, GitFork, BookOpen, Bot, Brain, Cpu, Package,
  RefreshCw, Copy, Check, Sparkles, Globe, Atom, Radio, Rocket, Search,
} from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

/* ── Types ────────────────────────────────────────────────────────── */

interface Paper {
  title: string;
  authors: string[];
  abstract: string;
  url: string;
  published: string;
  citations: number;
  domain: string;
  source: string;
  categories: string[];
  venue: string;
  pdf_url?: string;
  influential_citations?: number;
  has_code?: boolean;
  repo_count?: number;
}

interface Repo {
  name: string;
  full_name: string;
  description: string;
  url: string;
  stars: number;
  forks: number;
  language: string;
  topics: string[];
  updated_at: string;
  domain: string;
}

interface Tool {
  name: string;
  description: string;
  url: string;
  category: string;
  pip_install: string;
  latest_version: string;
  domain: string;
}

interface DashboardData {
  domain: string;
  generated_at: string;
  ai_digest: string;
  categories: {
    research_papers: Paper[];
    llm_research: Paper[];
    ai_agents: Paper[];
    github_repos: Repo[];
    tools_frameworks: Tool[];
  };
  domain_summary: Record<string, number>;
  sources: string[];
  cached_at: string;
}

/* ── Constants ────────────────────────────────────────────────────── */

const ACCENT = '#10b981';

const DOMAIN_FILTERS = [
  { label: 'All', value: 'all', icon: <Globe size={14} /> },
  { label: 'Astronomy', value: 'astronomy', icon: <Star size={14} /> },
  { label: 'Cosmology', value: 'cosmology', icon: <Atom size={14} /> },
  { label: 'Aerospace', value: 'aerospace', icon: <Rocket size={14} /> },
  { label: 'Quantum', value: 'quantum', icon: <Cpu size={14} /> },
  { label: 'Communications', value: 'communications', icon: <Radio size={14} /> },
];

const TABS = [
  { label: 'Papers', key: 'research_papers', icon: <BookOpen size={14} /> },
  { label: 'LLM Research', key: 'llm_research', icon: <Brain size={14} /> },
  { label: 'AI Agents', key: 'ai_agents', icon: <Bot size={14} /> },
  { label: 'GitHub Repos', key: 'github_repos', icon: <GitFork size={14} /> },
  { label: 'Tools', key: 'tools_frameworks', icon: <Package size={14} /> },
];

const DOMAIN_COLORS: Record<string, string> = {
  astronomy: '#f59e0b',
  cosmology: '#8b5cf6',
  aerospace: '#3b82f6',
  quantum: '#ec4899',
  communications: '#06b6d4',
};

/* ── Helpers ──────────────────────────────────────────────────────── */

function formatDate(d: string): string {
  if (!d) return '';
  try { return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }
  catch { return d; }
}

function DomainBadge({ domain }: { domain: string }) {
  const color = DOMAIN_COLORS[domain] ?? '#6b7280';
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      padding: '2px 8px', borderRadius: 6, fontSize: 10, fontWeight: 600,
      background: `${color}18`, color, border: `1px solid ${color}30`,
      textTransform: 'capitalize',
    }}>
      {domain}
    </span>
  );
}

/* ── Main Component ──────────────────────────────────────────────── */

export default function AISpaceResearchPage() {
  const isMobile = useIsMobile();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [domain, setDomain] = useState('all');
  const [activeTab, setActiveTab] = useState('research_papers');
  const [refreshing, setRefreshing] = useState(false);
  const [copiedPip, setCopiedPip] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchData = useCallback(async (d: string, showRefresh = false) => {
    if (showRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/ai-space-research?domain=${encodeURIComponent(d)}`);
      if (!res.ok) throw new Error(`Server error (${res.status})`);
      const json = await res.json();
      if (json.error) setError(json.error);
      else setData(json);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { fetchData(domain); }, [domain, fetchData]);

  const handleDomainChange = (d: string) => {
    if (d === domain) return;
    setDomain(d);
  };

  const handleCopyPip = (cmd: string) => {
    navigator.clipboard.writeText(cmd);
    setCopiedPip(cmd);
    setTimeout(() => setCopiedPip(null), 2000);
  };

  // Filter items by search query
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const filterBySearch = useCallback(<T,>(items: T[], fields: string[]): T[] => {
    if (!searchQuery.trim()) return items;
    const q = searchQuery.toLowerCase();
    return items.filter(item =>
      fields.some(f => String((item as any)[f] ?? '').toLowerCase().includes(q))
    );
  }, [searchQuery]);

  const stats = useMemo(() => {
    if (!data) return { papers: 0, repos: 0, tools: 0 };
    const c = data.categories;
    return {
      papers: (c.research_papers?.length ?? 0) + (c.llm_research?.length ?? 0) + (c.ai_agents?.length ?? 0),
      repos: c.github_repos?.length ?? 0,
      tools: c.tools_frameworks?.length ?? 0,
    };
  }, [data]);

  /* ── Loading / Error ─────────────────────────────────────────── */

  if (loading) {
    return (
      <div style={{ paddingTop: 100, height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', gap: 12 }}>
        <Loader2 size={32} style={{ animation: 'spin 1s linear infinite', color: ACCENT }} />
        <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>Loading AI research data...</p>
        <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div style={{ paddingTop: 100, height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', color: '#ef4444' }}>
        Error: {error}
      </div>
    );
  }

  return (
    <div style={{ paddingTop: 100, minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      <style jsx>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>

      {/* ── Header ───────────────────────────────────────────────── */}
      <div style={{
        padding: isMobile ? '20px 16px' : '28px 32px',
        borderBottom: '1px solid var(--border-color)',
        background: 'var(--bg-secondary)',
      }}>
        <div style={{ maxWidth: 1200, margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16 }}>
            <div style={{
              width: 44, height: 44, borderRadius: 12,
              background: `${ACCENT}20`, border: `1px solid ${ACCENT}40`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Sparkles size={22} color={ACCENT} />
            </div>
            <div style={{ flex: 1 }}>
              <h1 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>AI Research for Space Tech</h1>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>
                Latest papers, repos, and tools at the intersection of AI & space sciences
              </p>
            </div>
            <button
              onClick={() => fetchData(domain, true)}
              disabled={refreshing}
              style={{
                background: 'var(--bg-card)', border: '1px solid var(--border-color)',
                borderRadius: 10, padding: '8px 14px', cursor: 'pointer',
                display: 'flex', alignItems: 'center', gap: 6,
                color: 'var(--text-primary)', fontSize: 12, fontWeight: 600,
              }}
            >
              <RefreshCw size={14} style={refreshing ? { animation: 'spin 1s linear infinite' } : {}} />
              {!isMobile && 'Refresh'}
            </button>
          </div>

          {/* Search bar */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8,
            background: 'var(--bg-card)', borderRadius: 10,
            border: '1px solid var(--border-color)', padding: '0 12px',
            maxWidth: 480, marginBottom: 16,
          }}>
            <Search size={16} color="var(--text-muted)" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search papers, repos, tools..."
              style={{
                flex: 1, border: 'none', background: 'transparent', outline: 'none',
                color: 'var(--text-primary)', fontSize: 13, padding: '10px 0',
              }}
            />
          </div>

          {/* Domain filter pills */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {DOMAIN_FILTERS.map(f => (
              <button
                key={f.value}
                onClick={() => handleDomainChange(f.value)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 5,
                  padding: '6px 14px', borderRadius: 20, border: 'none',
                  background: domain === f.value ? ACCENT : 'var(--bg-card)',
                  color: domain === f.value ? '#fff' : 'var(--text-secondary)',
                  fontSize: 12, fontWeight: 600, cursor: 'pointer',
                  transition: 'all 0.2s',
                }}
              >
                {f.icon} {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Content ──────────────────────────────────────────────── */}
      <div style={{ maxWidth: 1200, margin: '0 auto', padding: isMobile ? '16px' : '24px 32px' }}>

        {/* AI Digest */}
        {data?.ai_digest && (
          <div style={{
            background: `linear-gradient(135deg, ${ACCENT}12, ${ACCENT}06)`,
            border: `1px solid ${ACCENT}30`, borderRadius: 14,
            padding: '16px 20px', marginBottom: 20,
            display: 'flex', gap: 12, alignItems: 'flex-start',
          }}>
            <Sparkles size={18} color={ACCENT} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: ACCENT, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 }}>
                AI Digest
              </div>
              <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
                {data.ai_digest}
              </p>
            </div>
          </div>
        )}

        {/* Stats bar */}
        <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
          {[
            { label: 'Papers', value: stats.papers, icon: <BookOpen size={14} /> },
            { label: 'Repos', value: stats.repos, icon: <GitFork size={14} /> },
            { label: 'Tools', value: stats.tools, icon: <Package size={14} /> },
          ].map(s => (
            <div key={s.label} style={{
              display: 'flex', alignItems: 'center', gap: 8,
              background: 'var(--bg-secondary)', borderRadius: 10,
              border: '1px solid var(--border-color)', padding: '8px 14px',
            }}>
              <span style={{ color: ACCENT }}>{s.icon}</span>
              <span style={{ fontSize: 16, fontWeight: 700 }}>{s.value}</span>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{s.label}</span>
            </div>
          ))}

          {/* Domain counts */}
          {data?.domain_summary && Object.entries(data.domain_summary).length > 1 && (
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginLeft: 'auto', flexWrap: 'wrap' }}>
              {Object.entries(data.domain_summary).sort((a, b) => b[1] - a[1]).map(([d, count]) => (
                <span key={d} style={{
                  padding: '4px 10px', borderRadius: 8, fontSize: 10, fontWeight: 600,
                  background: `${DOMAIN_COLORS[d] ?? '#6b7280'}15`,
                  color: DOMAIN_COLORS[d] ?? '#6b7280',
                  border: `1px solid ${DOMAIN_COLORS[d] ?? '#6b7280'}25`,
                }}>
                  {d}: {count}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Active sources */}
        {data?.sources && data.sources.length > 0 && (
          <div style={{
            display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap',
            marginBottom: 16, padding: '8px 0',
          }}>
            <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
              Sources:
            </span>
            {data.sources.map(s => (
              <span key={s} style={{
                padding: '3px 8px', borderRadius: 6, fontSize: 10,
                background: `${ACCENT}10`, color: ACCENT,
                border: `1px solid ${ACCENT}20`, fontWeight: 500,
              }}>
                {s}
              </span>
            ))}
          </div>
        )}

        {/* Tabs */}
        <div style={{
          display: 'flex', gap: 4, marginBottom: 20,
          overflowX: 'auto', paddingBottom: 4,
        }}>
          {TABS.map(t => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '8px 16px', borderRadius: 10, border: 'none',
                background: activeTab === t.key ? ACCENT : 'var(--bg-secondary)',
                color: activeTab === t.key ? '#fff' : 'var(--text-secondary)',
                fontSize: 12, fontWeight: 600, cursor: 'pointer',
                whiteSpace: 'nowrap', transition: 'all 0.2s',
              }}
            >
              {t.icon} {t.label}
              {data?.categories && (
                <span style={{
                  fontSize: 10, padding: '1px 6px', borderRadius: 8,
                  background: activeTab === t.key ? 'rgba(255,255,255,0.2)' : 'var(--bg-card)',
                }}>
                  {(data.categories as Record<string, unknown[]>)[t.key]?.length ?? 0}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div style={{ animation: 'fadeIn 0.3s ease-out' }}>
          {/* Research Papers / LLM Research / AI Agents */}
          {(activeTab === 'research_papers' || activeTab === 'llm_research' || activeTab === 'ai_agents') && (
            <PaperGrid
              papers={filterBySearch<Paper>(
                ((data?.categories as unknown as Record<string, Paper[]>)?.[activeTab] ?? []),
                ['title', 'abstract']
              )}
              isMobile={isMobile}
            />
          )}

          {/* GitHub Repos */}
          {activeTab === 'github_repos' && (
            <RepoGrid
              repos={filterBySearch(data?.categories?.github_repos ?? [], ['name', 'description', 'full_name'])}
              isMobile={isMobile}
            />
          )}

          {/* Tools & Frameworks */}
          {activeTab === 'tools_frameworks' && (
            <ToolGrid
              tools={filterBySearch(data?.categories?.tools_frameworks ?? [], ['name', 'description', 'category'])}
              isMobile={isMobile}
              copiedPip={copiedPip}
              onCopyPip={handleCopyPip}
            />
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Paper Card Grid ─────────────────────────────────────────────── */

function PaperGrid({ papers, isMobile }: { papers: Paper[]; isMobile: boolean }) {
  if (papers.length === 0) {
    return <EmptyState message="No papers found for this domain." />;
  }
  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)',
      gap: isMobile ? 12 : 16,
    }}>
      {papers.map((p, i) => (
        <a
          key={`${p.url}-${i}`}
          href={p.url}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: 'block', textDecoration: 'none', color: 'inherit',
            background: 'var(--bg-card)', borderRadius: 14,
            border: '1px solid var(--border-color)', padding: '16px 18px',
            transition: 'border-color 0.2s, box-shadow 0.2s',
          }}
          onMouseEnter={e => {
            (e.currentTarget as HTMLElement).style.borderColor = ACCENT;
            (e.currentTarget as HTMLElement).style.boxShadow = `0 0 0 1px ${ACCENT}40`;
          }}
          onMouseLeave={e => {
            (e.currentTarget as HTMLElement).style.borderColor = 'var(--border-color)';
            (e.currentTarget as HTMLElement).style.boxShadow = 'none';
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 8 }}>
            <h3 style={{ fontSize: 14, fontWeight: 600, margin: 0, lineHeight: 1.4, flex: 1 }}>
              {p.title}
            </h3>
            <ExternalLink size={14} color="var(--text-muted)" style={{ flexShrink: 0 }} />
          </div>

          <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 10px', lineHeight: 1.5 }}>
            {p.authors.slice(0, 3).join(', ')}{p.authors.length > 3 ? ` +${p.authors.length - 3}` : ''}
          </p>

          <p style={{ fontSize: 11, color: 'var(--text-secondary)', margin: '0 0 10px', lineHeight: 1.5 }}>
            {p.abstract.slice(0, 180)}{p.abstract.length > 180 ? '...' : ''}
          </p>

          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <DomainBadge domain={p.domain} />
            <span style={{
              padding: '2px 8px', borderRadius: 6, fontSize: 10, fontWeight: 500,
              background: 'var(--bg-secondary)', color: 'var(--text-muted)',
            }}>
              {p.source}
            </span>
            {p.venue && p.venue !== p.source && (
              <span style={{
                padding: '2px 8px', borderRadius: 6, fontSize: 10, fontWeight: 500,
                background: '#3b82f615', color: '#3b82f6', border: '1px solid #3b82f620',
              }}>
                {p.venue.length > 30 ? p.venue.slice(0, 30) + '...' : p.venue}
              </span>
            )}
            {p.citations > 0 && (
              <span style={{
                padding: '2px 8px', borderRadius: 6, fontSize: 10, fontWeight: 600,
                background: '#f59e0b15', color: '#f59e0b',
              }}>
                {p.citations.toLocaleString()} cited
              </span>
            )}
            {p.has_code && (
              <span style={{
                padding: '2px 8px', borderRadius: 6, fontSize: 10, fontWeight: 600,
                background: `${ACCENT}15`, color: ACCENT,
              }}>
                Has Code
              </span>
            )}
            {p.published && (
              <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                {formatDate(p.published)}
              </span>
            )}
          </div>
        </a>
      ))}
    </div>
  );
}

/* ── Repo Card Grid ──────────────────────────────────────────────── */

function RepoGrid({ repos, isMobile }: { repos: Repo[]; isMobile: boolean }) {
  if (repos.length === 0) {
    return <EmptyState message="No repositories found for this domain." />;
  }
  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)',
      gap: isMobile ? 12 : 16,
    }}>
      {repos.map((r) => (
        <a
          key={r.full_name}
          href={r.url}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: 'block', textDecoration: 'none', color: 'inherit',
            background: 'var(--bg-card)', borderRadius: 14,
            border: '1px solid var(--border-color)', padding: '16px 18px',
            transition: 'border-color 0.2s, box-shadow 0.2s',
          }}
          onMouseEnter={e => {
            (e.currentTarget as HTMLElement).style.borderColor = ACCENT;
            (e.currentTarget as HTMLElement).style.boxShadow = `0 0 0 1px ${ACCENT}40`;
          }}
          onMouseLeave={e => {
            (e.currentTarget as HTMLElement).style.borderColor = 'var(--border-color)';
            (e.currentTarget as HTMLElement).style.boxShadow = 'none';
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
            <div style={{ fontSize: 14, fontWeight: 700 }}>{r.name}</div>
            <ExternalLink size={14} color="var(--text-muted)" />
          </div>

          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>
            {r.full_name}
          </div>

          <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '0 0 12px', lineHeight: 1.5 }}>
            {r.description?.slice(0, 120)}{(r.description?.length ?? 0) > 120 ? '...' : ''}
          </p>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 10 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 600, color: '#f59e0b' }}>
              <Star size={12} /> {r.stars.toLocaleString()}
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: 'var(--text-muted)' }}>
              <GitFork size={12} /> {r.forks.toLocaleString()}
            </span>
            {r.language && (
              <span style={{
                padding: '2px 8px', borderRadius: 6, fontSize: 10, fontWeight: 600,
                background: `${ACCENT}15`, color: ACCENT,
              }}>
                {r.language}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
            <DomainBadge domain={r.domain} />
            {r.topics?.slice(0, 3).map(t => (
              <span key={t} style={{
                padding: '2px 6px', borderRadius: 4, fontSize: 9,
                background: 'var(--bg-secondary)', color: 'var(--text-muted)',
              }}>
                {t}
              </span>
            ))}
          </div>
        </a>
      ))}
    </div>
  );
}

/* ── Tool Card Grid ──────────────────────────────────────────────── */

function ToolGrid({ tools, isMobile, copiedPip, onCopyPip }: {
  tools: Tool[]; isMobile: boolean; copiedPip: string | null; onCopyPip: (cmd: string) => void;
}) {
  if (tools.length === 0) {
    return <EmptyState message="No tools found for this domain." />;
  }
  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)',
      gap: isMobile ? 12 : 16,
    }}>
      {tools.map((t) => (
        <div
          key={t.name}
          style={{
            background: 'var(--bg-card)', borderRadius: 14,
            border: '1px solid var(--border-color)', padding: '16px 18px',
            transition: 'border-color 0.2s',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 2 }}>{t.name}</div>
              {t.latest_version && (
                <span style={{ fontSize: 10, color: ACCENT, fontWeight: 600 }}>v{t.latest_version}</span>
              )}
            </div>
            <a href={t.url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--text-muted)' }}>
              <ExternalLink size={14} />
            </a>
          </div>

          <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '0 0 12px', lineHeight: 1.5 }}>
            {t.description}
          </p>

          {/* pip install copyable */}
          <div
            onClick={() => onCopyPip(t.pip_install)}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              background: 'var(--bg-primary)', borderRadius: 8,
              padding: '6px 10px', cursor: 'pointer',
              border: '1px solid var(--border-color)',
              marginBottom: 10,
            }}
          >
            <code style={{ fontSize: 11, color: ACCENT }}>{t.pip_install}</code>
            {copiedPip === t.pip_install
              ? <Check size={12} color={ACCENT} />
              : <Copy size={12} color="var(--text-muted)" />
            }
          </div>

          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <DomainBadge domain={t.domain} />
            <span style={{
              padding: '2px 8px', borderRadius: 6, fontSize: 10, fontWeight: 500,
              background: 'var(--bg-secondary)', color: 'var(--text-muted)',
            }}>
              {t.category}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── Empty State ─────────────────────────────────────────────────── */

function EmptyState({ message }: { message: string }) {
  return (
    <div style={{
      textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)',
    }}>
      <BookOpen size={48} style={{ marginBottom: 16, opacity: 0.3 }} />
      <p style={{ fontSize: 14 }}>{message}</p>
    </div>
  );
}
