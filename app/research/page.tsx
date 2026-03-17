'use client';

import { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Calendar, ExternalLink, Loader2, Sparkles, X, BookOpen, Atom, Rocket, Telescope, Wifi, Cpu, Zap } from 'lucide-react';

const DOMAINS = [
  { id: 'aerospace', label: 'Aerospace', icon: Rocket, color: '#00d4ff', keywords: 'aerospace aircraft spacecraft autonomous flight' },
  { id: 'astronomy', label: 'Astronomy', icon: Telescope, color: '#7c3aed', keywords: 'astronomy astrophysics telescope observation galaxy' },
  { id: 'cosmology', label: 'Cosmology', icon: Zap, color: '#f59e0b', keywords: 'cosmology dark matter universe structure formation' },
  { id: 'quantum', label: 'Quantum', icon: Atom, color: '#00d4ff', keywords: 'quantum computing machine learning entanglement' },
  { id: 'communications', label: 'Communications', icon: Wifi, color: '#7c3aed', keywords: 'satellite communication 6G networks wireless' },
  { id: 'spacetech', label: 'Space Tech', icon: Cpu, color: '#10b981', keywords: 'space technology on-orbit CubeSat satellite' },
];

interface Paper {
  id: string;
  title: string;
  authors: string[];
  summary: string;
  published: string;
  categories: string[];
  pdf_url: string;
  arxiv_id: string;
  citations: number;
  influential_citations: number | null;
  source: 'arxiv' | 'inspirehep';
}

export default function ResearchSearchPage() {
  const [query, setQuery] = useState('quantum entanglement');
  const [papers, setPapers] = useState<Paper[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [selectedDomain, setSelectedDomain] = useState('quantum');
  const [error, setError] = useState('');
  const [yearFrom, setYearFrom] = useState('');
  const [yearTo, setYearTo] = useState('');

  const searchPapers = useCallback(async (searchQuery: string, domainId: string) => {
    if (!searchQuery.trim()) return;
    
    setLoading(true);
    setError('');
    setSearched(true);
    setPapers([]);

    try {
      // Try Python backend first, fall back to Next.js API
      let apiUrl = `/api/research?q=${encodeURIComponent(searchQuery)}&domain=${domainId}`;
      if (yearFrom) apiUrl += `&year_from=${yearFrom}`;
      if (yearTo) apiUrl += `&year_to=${yearTo}`;

      const response = await fetch(apiUrl);

      if (!response.ok) throw new Error('Failed to fetch papers');

      const data = await response.json();

      if (data.error) {
        throw new Error(data.error);
      }

      setPapers(data.papers || []);
    } catch (err) {
      setError('Failed to fetch papers. Please try again.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [yearFrom, yearTo]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    searchPapers(query, selectedDomain);
  };

  const handleDomainClick = (domainId: string) => {
    setSelectedDomain(domainId);
    const domain = DOMAINS.find(d => d.id === domainId);
    if (domain) {
      setQuery(domain.keywords.split(' ')[0]);
    }
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  };

  const getDomainColor = (domainId: string) => {
    const domain = DOMAINS.find(d => d.id === domainId);
    return domain?.color || '#00d4ff';
  };

  return (
    <div style={{ paddingTop: '72px', minHeight: '100vh', background: 'var(--bg-primary)' }}>
      <section style={{
        background: 'linear-gradient(180deg, var(--bg-secondary) 0%, var(--bg-primary) 100%)',
        padding: '60px 0 40px',
      }}>
        <div className="container">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <span className="badge badge-purple" style={{ marginBottom: '16px' }}>
              <Sparkles size={12} style={{ marginRight: '6px' }} />
              AI-Powered Research Discovery
            </span>
            <h1 style={{
              fontSize: 'clamp(32px, 6vw, 52px)',
              fontWeight: 800,
              marginBottom: '16px',
            }}>
              Search <span className="gradient-text">Research Papers</span>
            </h1>
            <p style={{
              fontSize: '18px',
              color: 'var(--text-secondary)',
              maxWidth: '600px',
              marginBottom: '40px',
            }}>
              Discover high-quality research in AI for aerospace, astronomy, cosmology, quantum mechanics, communications, and space technology.
            </p>
          </motion.div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
            gap: '12px',
            marginBottom: '32px',
          }}>
            {DOMAINS.map((domain) => (
              <button
                key={domain.id}
                onClick={() => handleDomainClick(domain.id)}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '20px 16px',
                  borderRadius: '16px',
                  border: selectedDomain === domain.id ? `1px solid ${domain.color}` : '1px solid var(--border-color)',
                  background: selectedDomain === domain.id ? `${domain.color}15` : 'var(--bg-card)',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                }}
              >
                <domain.icon size={24} color={domain.color} />
                <span style={{ 
                  fontSize: '13px', 
                  fontWeight: 500,
                  color: selectedDomain === domain.id ? domain.color : 'var(--text-secondary)'
                }}>
                  {domain.label}
                </span>
              </button>
            ))}
          </div>

          <form onSubmit={handleSearch} style={{ marginBottom: '24px' }}>
            <div style={{
              display: 'flex',
              gap: '12px',
              flexWrap: 'wrap',
            }}>
              <div style={{ flex: '1 1 300px', position: 'relative' }}>
                <Search size={18} style={{
                  position: 'absolute',
                  left: '16px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                }} />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={`Search ${DOMAINS.find(d => d.id === selectedDomain)?.label} papers...`}
                  style={{
                    width: '100%',
                    padding: '16px 16px 16px 48px',
                    borderRadius: '12px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-card)',
                    color: 'var(--text-primary)',
                    fontSize: '16px',
                    outline: 'none',
                  }}
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    style={{
                      position: 'absolute',
                      right: '16px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'var(--bg-tertiary)',
                      border: 'none',
                      borderRadius: '50%',
                      width: '24px',
                      height: '24px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <input
                  type="number"
                  value={yearFrom}
                  onChange={(e) => setYearFrom(e.target.value)}
                  placeholder="From year"
                  min="1900"
                  max={new Date().getFullYear()}
                  style={{
                    width: '110px',
                    padding: '16px 12px',
                    borderRadius: '12px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-card)',
                    color: 'var(--text-primary)',
                    fontSize: '14px',
                    outline: 'none',
                  }}
                />
                <input
                  type="number"
                  value={yearTo}
                  onChange={(e) => setYearTo(e.target.value)}
                  placeholder="To year"
                  min="1900"
                  max={new Date().getFullYear()}
                  style={{
                    width: '110px',
                    padding: '16px 12px',
                    borderRadius: '12px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-card)',
                    color: 'var(--text-primary)',
                    fontSize: '14px',
                    outline: 'none',
                  }}
                />
              </div>
              <button
                type="submit"
                disabled={loading || !query.trim()}
                style={{
                  padding: '16px 32px',
                  borderRadius: '12px',
                  background: loading ? 'var(--bg-tertiary)' : `linear-gradient(135deg, ${getDomainColor(selectedDomain)}, var(--accent-secondary))`,
                  border: 'none',
                  color: 'white',
                  fontSize: '16px',
                  fontWeight: 600,
                  cursor: loading ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                {loading ? <Loader2 size={18} className="animate-spin" /> : <Search size={18} />}
                Search
              </button>
            </div>
          </form>
        </div>
      </section>

      <section style={{ padding: '40px 0 100px' }}>
        <div className="container">
          {loading && (
            <div style={{ textAlign: 'center', padding: '60px 20px' }}>
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
                style={{ margin: '0 auto 20px' }}
              >
                <Loader2 size={40} color={getDomainColor(selectedDomain)} />
              </motion.div>
              <p style={{ color: 'var(--text-secondary)' }}>Searching arXiv for high-quality {DOMAINS.find(d => d.id === selectedDomain)?.label} papers...</p>
            </div>
          )}

          {error && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              style={{
                textAlign: 'center',
                padding: '40px',
                background: 'rgba(239, 68, 68, 0.1)',
                borderRadius: '16px',
                border: '1px solid rgba(239, 68, 68, 0.3)',
              }}
            >
              <p style={{ color: '#ef4444' }}>{error}</p>
            </motion.div>
          )}

          {!loading && !error && searched && papers.length === 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              style={{
                textAlign: 'center',
                padding: '60px 20px',
                background: 'var(--bg-card)',
                borderRadius: '20px',
                border: '1px solid var(--border-color)',
              }}
            >
              <Search size={48} color="var(--text-muted)" style={{ margin: '0 auto 16px' }} />
              <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '8px' }}>No papers found</h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>
                Try different keywords related to {DOMAINS.find(d => d.id === selectedDomain)?.label}
              </p>
            </motion.div>
          )}

          {!loading && papers.length > 0 && (
            <>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '24px',
                flexWrap: 'wrap',
                gap: '12px',
              }}>
                <div style={{ fontSize: '14px', color: 'var(--text-muted)' }}>
                  Found <strong style={{ color: getDomainColor(selectedDomain) }}>{papers.length}</strong> papers for &quot;{query}&quot;
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <BookOpen size={14} color="var(--text-muted)" />
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Source: arXiv (via QuarkOrbit API)</span>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <AnimatePresence mode="popLayout">
                  {papers.map((paper, index) => (
                    <motion.div
                      key={paper.id}
                      layout
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3, delay: Math.min(index * 0.03, 0.3) }}
                      style={{
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-color)',
                        borderRadius: '20px',
                        padding: '28px',
                        borderLeft: `3px solid ${getDomainColor(selectedDomain)}`,
                      }}
                    >
                      <div style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        marginBottom: '12px',
                        flexWrap: 'wrap',
                        gap: '12px',
                      }}>
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                          {paper.categories.slice(0, 4).map((cat) => (
                            <span
                              key={cat}
                              style={{
                                padding: '4px 10px',
                                borderRadius: '6px',
                                background: `${getDomainColor(selectedDomain)}15`,
                                color: getDomainColor(selectedDomain),
                                fontSize: '11px',
                                fontWeight: 500,
                              }}
                            >
                              {cat}
                            </span>
                          ))}
                        </div>
                        <span style={{ color: 'var(--text-muted)', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <Calendar size={14} /> {formatDate(paper.published)}
                        </span>
                      </div>

                      <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '10px', lineHeight: 1.4 }}>
                        {paper.title}
                      </h3>

                      <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '12px' }}>
                        {paper.authors.slice(0, 5).join(', ')}{paper.authors.length > 5 ? ' et al.' : ''}
                      </p>

                      <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
                        {paper.citations > 0 && (
                          <span style={{
                            padding: '3px 10px',
                            borderRadius: '6px',
                            background: 'rgba(16, 185, 129, 0.1)',
                            color: '#10b981',
                            fontSize: '12px',
                            fontWeight: 500,
                          }}>
                            {paper.citations.toLocaleString()} citations
                          </span>
                        )}
                        <span style={{
                          padding: '3px 10px',
                          borderRadius: '6px',
                          background: 'var(--bg-tertiary)',
                          color: 'var(--text-muted)',
                          fontSize: '12px',
                          fontWeight: 500,
                          border: '1px solid var(--border-color)',
                        }}>
                          {paper.source === 'inspirehep' ? 'INSPIRE' : 'arXiv'}
                        </span>
                      </div>

                      <p style={{
                        fontSize: '14px',
                        color: 'var(--text-secondary)',
                        lineHeight: 1.7,
                        paddingLeft: '12px',
                        borderLeft: `2px solid ${getDomainColor(selectedDomain)}`,
                      }}>
                        {paper.summary.substring(0, 350)}{paper.summary.length > 350 ? '...' : ''}
                      </p>

                      <div style={{
                        marginTop: '16px',
                        paddingTop: '16px',
                        borderTop: '1px solid var(--border-color)',
                        display: 'flex',
                        gap: '12px',
                        flexWrap: 'wrap',
                      }}>
                        {paper.pdf_url && (
                          <a
                            href={paper.pdf_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              padding: '10px 16px',
                              borderRadius: '8px',
                              background: getDomainColor(selectedDomain),
                              border: 'none',
                              color: 'white',
                              fontSize: '13px',
                              fontWeight: 500,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px',
                              textDecoration: 'none',
                            }}
                          >
                            <ExternalLink size={14} />
                            Read Paper
                          </a>
                        )}
                        <a
                          href={`https://arxiv.org/abs/${paper.arxiv_id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            padding: '10px 16px',
                            borderRadius: '8px',
                            background: 'var(--bg-tertiary)',
                            border: '1px solid var(--border-color)',
                            color: 'var(--text-secondary)',
                            fontSize: '13px',
                            fontWeight: 500,
                            cursor: 'pointer',
                            textDecoration: 'none',
                          }}
                        >
                          arXiv: {paper.arxiv_id}
                        </a>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </>
          )}
        </div>
      </section>

      <style jsx>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .animate-spin {
          animation: spin 1s linear infinite;
        }
      `}</style>
    </div>
  );
}
