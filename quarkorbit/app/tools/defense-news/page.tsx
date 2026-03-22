'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { Shield, RefreshCw } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';

// ── Types ───────────────────────────────────────────────────────────

interface Article {
  title: string;
  url: string;
  date: string;
  summary: string;
}

interface SourceData {
  name: string;
  color: string;
  emoji: string;
  focus: string;
  articles: Article[];
}

interface DashboardResponse {
  sources: Record<string, SourceData>;
  total_articles: number;
  source_count: number;
  fetched_at: string;
  error?: string;
}

// ── Source display order ─────────────────────────────────────────────

const SOURCE_ORDER = [
  'breaking_defense',
  'war_zone',
  'defense_news',
  'defense_one',
  'rusi',
  'sipri',
  'nato',
  'aviation_week_defense',
  'spacenews_military',
] as const;

// ── Page ─────────────────────────────────────────────────────────────

export default function DefenseNewsPage() {
  const isMobile = useIsMobile();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedSource, setSelectedSource] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const fetchData = useCallback(async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true);
    try {
      const res = await fetch('/api/defense-news');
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
    const interval = setInterval(() => fetchData(), 300_000); // 5 min refresh
    return () => clearInterval(interval);
  }, [fetchData]);

  const timeSinceUpdate = data?.fetched_at
    ? Math.round((Date.now() - new Date(data.fetched_at).getTime()) / 60000)
    : null;

  // Build unified feed sorted by date (most recent first)
  const allArticles = useMemo(() => {
    if (!data?.sources) return [];
    const articles: (Article & { source_id: string; source_name: string; source_color: string; source_emoji: string })[] = [];
    for (const [sid, source] of Object.entries(data.sources)) {
      for (const article of source.articles) {
        articles.push({
          ...article,
          source_id: sid,
          source_name: source.name,
          source_color: source.color,
          source_emoji: source.emoji,
        });
      }
    }
    return articles.sort((a, b) => {
      if (!a.date && !b.date) return 0;
      if (!a.date) return 1;
      if (!b.date) return -1;
      return b.date.localeCompare(a.date);
    });
  }, [data]);

  if (loading) {
    return (
      <div style={{ paddingTop: '100px', height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
        <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
          <Shield size={40} style={{ opacity: 0.5, marginBottom: '12px' }} />
          <div>Loading defense intelligence feeds...</div>
        </div>
      </div>
    );
  }

  const currentSource = selectedSource && data?.sources?.[selectedSource]
    ? data.sources[selectedSource]
    : null;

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
            background: 'linear-gradient(135deg, #dc2626, #1e3a5f)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Shield size={18} color="#fff" />
          </div>
          <div>
            <h1 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>Defense News Intelligence</h1>
            <p style={{ fontSize: '10px', color: 'var(--text-muted)', margin: 0 }}>
              {data?.total_articles ?? 0} articles from {data?.source_count ?? 0} sources
              {timeSinceUpdate !== null ? ` \u00B7 updated ${timeSinceUpdate}m ago` : ''}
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

      {/* Source tabs */}
      <div style={{
        display: 'flex', gap: '4px', padding: '8px 16px',
        borderBottom: '1px solid var(--border-color)',
        background: 'var(--bg-secondary)', overflowX: 'auto',
      }}>
        <button
          onClick={() => setSelectedSource(null)}
          style={{
            padding: '8px 14px', borderRadius: '8px', border: 'none',
            background: selectedSource === null ? 'var(--bg-card)' : 'transparent',
            color: selectedSource === null ? 'var(--text-primary)' : 'var(--text-muted)',
            fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap',
            fontWeight: selectedSource === null ? 600 : 400,
          }}
        >
          All Sources
        </button>
        {SOURCE_ORDER.map(id => {
          const s = data?.sources?.[id];
          if (!s) return null;
          return (
            <button
              key={id}
              onClick={() => setSelectedSource(id)}
              style={{
                padding: '8px 14px', borderRadius: '8px', border: 'none',
                background: selectedSource === id ? `${s.color}22` : 'transparent',
                color: selectedSource === id ? s.color : 'var(--text-muted)',
                fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap',
                fontWeight: selectedSource === id ? 600 : 400,
                borderBottom: selectedSource === id ? `2px solid ${s.color}` : '2px solid transparent',
              }}
            >
              {s.emoji} {s.name}
            </button>
          );
        })}
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '20px' }}>
        {!selectedSource ? (
          <AllSourcesFeed articles={allArticles} isMobile={isMobile} />
        ) : currentSource ? (
          <SourceDetail source={currentSource} isMobile={isMobile} />
        ) : null}
      </div>

      <style jsx>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}

// ── All Sources Feed ────────────────────────────────────────────────

interface EnrichedArticle extends Article {
  source_id: string;
  source_name: string;
  source_color: string;
  source_emoji: string;
}

function AllSourcesFeed({ articles, isMobile }: {
  articles: EnrichedArticle[];
  isMobile: boolean;
}) {
  if (articles.length === 0) {
    return (
      <div style={{ color: 'var(--text-muted)', fontSize: '13px', padding: '40px 0', textAlign: 'center' }}>
        No articles available. Try refreshing.
      </div>
    );
  }

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(380px, 1fr))',
      gap: '12px',
    }}>
      {articles.map((a, i) => (
        <a
          key={`${a.source_id}-${i}`}
          href={a.url}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            background: 'var(--bg-card)',
            padding: '16px',
            borderRadius: '12px',
            border: '1px solid var(--border-color)',
            borderLeft: `3px solid ${a.source_color}`,
            textDecoration: 'none',
            color: 'inherit',
            transition: 'background 0.15s',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
            <span style={{
              fontSize: '10px', padding: '2px 8px', borderRadius: '10px',
              background: `${a.source_color}15`, color: a.source_color,
              fontWeight: 600, whiteSpace: 'nowrap',
            }}>
              {a.source_emoji} {a.source_name}
            </span>
            {a.date && (
              <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{a.date}</span>
            )}
          </div>
          <div style={{ fontSize: '14px', fontWeight: 600, marginBottom: '6px', lineHeight: 1.4 }}>
            {a.title}
          </div>
          {a.summary && (
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {a.summary}
            </div>
          )}
        </a>
      ))}
    </div>
  );
}

// ── Source Detail ────────────────────────────────────────────────────

function SourceDetail({ source, isMobile }: {
  source: SourceData;
  isMobile: boolean;
}) {
  return (
    <div>
      {/* Source header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '8px' }}>
        <span style={{ fontSize: '36px' }}>{source.emoji}</span>
        <div>
          <h2 style={{ fontSize: '22px', fontWeight: 700, margin: 0 }}>{source.name}</h2>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: 0 }}>{source.focus}</p>
        </div>
      </div>
      <div style={{
        fontSize: '11px', color: 'var(--text-muted)', marginBottom: '20px',
      }}>
        {source.articles.length} article{source.articles.length !== 1 ? 's' : ''} loaded
      </div>

      {/* Articles */}
      {source.articles.length === 0 ? (
        <div style={{ color: 'var(--text-muted)', fontSize: '13px', padding: '20px 0' }}>
          No recent articles available. Data will refresh automatically.
        </div>
      ) : (
        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(380px, 1fr))',
          gap: '10px',
        }}>
          {source.articles.map((a, i) => (
            <a
              key={i}
              href={a.url}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                background: 'var(--bg-card)',
                padding: '16px',
                borderRadius: '12px',
                border: '1px solid var(--border-color)',
                borderLeft: `3px solid ${source.color}`,
                textDecoration: 'none',
                color: 'inherit',
                transition: 'background 0.15s',
              }}
            >
              <div style={{ fontSize: '14px', fontWeight: 600, marginBottom: '6px', lineHeight: 1.4 }}>
                {a.title}
              </div>
              {a.summary && (
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: '6px' }}>
                  {a.summary}
                </div>
              )}
              {a.date && (
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{a.date}</div>
              )}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
