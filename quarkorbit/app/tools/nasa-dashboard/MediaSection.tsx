'use client';

import { useState, useEffect, useRef } from 'react';
import { Loader2, Search, Image, Calendar } from 'lucide-react';

interface MediaItem {
  nasa_id: string;
  title: string;
  description: string;
  date_created: string;
  thumbnail: string;
}

const SUGGESTIONS = ['Galaxy', 'Mars', 'Jupiter', 'Hubble', 'ISS', 'Moon Landing', 'Earth', 'Artemis'];

export default function MediaSection() {
  const [query, setQuery] = useState('nebula');
  const [searchInput, setSearchInput] = useState('nebula');
  const [items, setItems] = useState<MediaItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchResults = (q: string) => {
    if (!q.trim()) return;
    setLoading(true);
    setError(null);
    fetch(`/api/nasa-dashboard/image-library?q=${encodeURIComponent(q)}`)
      .then((r) => {
        if (!r.ok) throw new Error('Failed to fetch media');
        return r.json();
      })
      .then((data) => {
        setItems(data.items || []);
        setTotal(data.total || 0);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  // Fetch on mount with default query
  useEffect(() => {
    fetchResults(query);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Debounced search on input change
  const handleInputChange = (value: string) => {
    setSearchInput(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setQuery(value);
      fetchResults(value);
    }, 300);
  };

  const handleSuggestion = (suggestion: string) => {
    setSearchInput(suggestion);
    setQuery(suggestion);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    fetchResults(suggestion);
  };

  const truncate = (text: string, max: number) => {
    if (!text) return '';
    return text.length > max ? text.slice(0, max) + '...' : text;
  };

  return (
    <section style={{ marginBottom: 32 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
        <Image size={22} style={{ color: '#a78bfa' }} />
        <h2 style={{ color: 'var(--text-primary)', fontSize: 22, fontWeight: 700, margin: 0 }}>
          NASA Media Library
        </h2>
      </div>

      {/* Search bar */}
      <div style={{
        position: 'relative',
        marginBottom: 14,
      }}>
        <Search
          size={18}
          style={{
            position: 'absolute',
            left: 16,
            top: '50%',
            transform: 'translateY(-50%)',
            color: 'var(--text-muted)',
            pointerEvents: 'none',
          }}
        />
        <input
          type="text"
          value={searchInput}
          onChange={(e) => handleInputChange(e.target.value)}
          placeholder="Search NASA Archives..."
          style={{
            width: '100%',
            padding: '14px 18px 14px 44px',
            fontSize: 15,
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: 12,
            color: 'var(--text-primary)',
            outline: 'none',
            boxSizing: 'border-box',
            transition: 'border-color 0.2s',
          }}
          onFocus={(e) => (e.target.style.borderColor = '#a78bfa')}
          onBlur={(e) => (e.target.style.borderColor = 'var(--border-color)')}
        />
      </div>

      {/* Suggestion chips */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20 }}>
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            onClick={() => handleSuggestion(s)}
            style={{
              padding: '6px 14px',
              borderRadius: 20,
              border: query === s ? '1px solid #a78bfa' : '1px solid var(--border-color)',
              background: query === s ? 'rgba(167,139,250,0.12)' : 'var(--bg-secondary)',
              color: query === s ? '#c4b5fd' : 'var(--text-muted)',
              fontSize: 12,
              fontWeight: 500,
              cursor: 'pointer',
              transition: 'all 0.15s',
            }}
          >
            {s}
          </button>
        ))}
      </div>

      {/* Results count */}
      {!loading && !error && (
        <div style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 14 }}>
          {total.toLocaleString()} results for &ldquo;<span style={{ color: 'var(--text-secondary)' }}>{query}</span>&rdquo;
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 200, color: 'var(--text-muted)' }}>
          <Loader2 size={28} style={{ animation: 'spin 1s linear infinite' }} />
          <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
        </div>
      )}

      {/* Error */}
      {error && (
        <div style={{ padding: 24, color: '#ef4444', background: 'var(--bg-card)', borderRadius: 12, textAlign: 'center' }}>
          Failed to search media: {error}
        </div>
      )}

      {/* Results grid */}
      {!loading && !error && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16 }}>
          {items.map((item) => (
            <div
              key={item.nasa_id}
              style={{
                background: 'var(--bg-card)',
                borderRadius: 12,
                overflow: 'hidden',
                border: '1px solid var(--border-color)',
                transition: 'transform 0.2s, box-shadow 0.2s',
              }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLDivElement).style.transform = 'translateY(-3px)';
                (e.currentTarget as HTMLDivElement).style.boxShadow = '0 8px 24px rgba(0,0,0,0.3)';
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLDivElement).style.transform = 'translateY(0)';
                (e.currentTarget as HTMLDivElement).style.boxShadow = 'none';
              }}
            >
              <img
                src={item.thumbnail}
                alt={item.title}
                style={{ width: '100%', height: 180, objectFit: 'cover', display: 'block' }}
              />
              <div style={{ padding: '12px 14px' }}>
                <h4 style={{
                  color: 'var(--text-primary)',
                  fontSize: 13,
                  fontWeight: 600,
                  margin: '0 0 6px 0',
                  lineHeight: 1.4,
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                  minHeight: 36,
                }}>
                  {item.title}
                </h4>
                {item.date_created && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'var(--text-muted)', fontSize: 11, marginBottom: 6 }}>
                    <Calendar size={10} />
                    {new Date(item.date_created).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </div>
                )}
                <p style={{
                  color: 'var(--text-muted)',
                  fontSize: 11,
                  lineHeight: 1.5,
                  margin: 0,
                  display: '-webkit-box',
                  WebkitLineClamp: 3,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                }}>
                  {truncate(item.description, 150)}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* No results */}
      {!loading && !error && items.length === 0 && (
        <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)', background: 'var(--bg-card)', borderRadius: 12, border: '1px solid var(--border-color)' }}>
          No results found. Try a different search term.
        </div>
      )}
    </section>
  );
}
