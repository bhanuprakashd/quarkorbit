'use client';

import { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Calendar, ExternalLink, Loader2, Sparkles, X, BookOpen, Atom, Rocket, Telescope, Wifi, Cpu, Zap, TrendingUp, ChevronDown, ChevronUp } from 'lucide-react';

const DOMAINS = [
  { id: 'aerospace',      label: 'AI for Aerospace',      icon: Rocket,    color: '#00d4ff', defaultQuery: 'deep learning aerospace',       keywords: 'deep learning aerospace autonomous flight neural network' },
  { id: 'astronomy',      label: 'AI for Astronomy',      icon: Telescope, color: '#7c3aed', defaultQuery: 'deep learning astronomy',       keywords: 'deep learning astronomy galaxy neural network telescope' },
  { id: 'cosmology',      label: 'AI for Cosmology',      icon: Zap,       color: '#f59e0b', defaultQuery: 'neural network cosmology',      keywords: 'neural network cosmology dark matter simulation structure' },
  { id: 'quantum',        label: 'AI for Quantum',        icon: Atom,      color: '#00d4ff', defaultQuery: 'machine learning quantum',      keywords: 'machine learning quantum computing entanglement optimization' },
  { id: 'communications', label: 'AI for Communications', icon: Wifi,      color: '#7c3aed', defaultQuery: 'AI communications',            keywords: 'AI communications 6G networks wireless deep learning' },
  { id: 'spacetech',      label: 'AI for Space Tech',     icon: Cpu,       color: '#10b981', defaultQuery: 'machine learning satellite',   keywords: 'machine learning satellite CubeSat on-orbit autonomous' },
];

interface Paper {
  id: string;
  title: string;
  authors: string[];
  summary: string;
  published: string;
  categories: string[];
  pdf_url: string;
  arxiv_id: string | null;
  citations: number;
  influential_citations: number | null;
  source: 'arxiv' | 'inspirehep' | 'openalex';
  openalex_id: string | null;
}

interface PaperCardProps {
  paper: Paper;
  index: number;
  domainColor: string;
  expandedRelated: Record<string, Paper[]>;
  relatedLoading: Record<string, boolean>;
  onToggleRelated: (paper: Paper) => void;
  formatDate: (d: string) => string;
}

function PaperCard({
  paper, index, domainColor, expandedRelated, relatedLoading, onToggleRelated, formatDate,
}: PaperCardProps) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: Math.min(index * 0.03, 0.3) }}
      style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border-color)',
        borderRadius: '20px',
        padding: '28px',
        borderLeft: `3px solid ${domainColor}`,
      }}
    >
      {/* header row: categories + date */}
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
                background: `${domainColor}15`,
                color: domainColor,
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

      {/* badges: citations + source */}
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
          {paper.source === 'inspirehep' ? 'INSPIRE' : paper.source === 'openalex' ? 'OpenAlex' : 'arXiv'}
        </span>
      </div>

      <p style={{
        fontSize: '14px',
        color: 'var(--text-secondary)',
        lineHeight: 1.7,
        paddingLeft: '12px',
        borderLeft: `2px solid ${domainColor}`,
      }}>
        {paper.summary.substring(0, 350)}{paper.summary.length > 350 ? '...' : ''}
      </p>

      {/* action buttons */}
      <div style={{
        marginTop: '16px',
        paddingTop: '16px',
        borderTop: '1px solid var(--border-color)',
        display: 'flex',
        gap: '12px',
        flexWrap: 'wrap',
        alignItems: 'center',
      }}>
        {paper.pdf_url && (
          <a
            href={paper.pdf_url}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              padding: '10px 16px',
              borderRadius: '8px',
              background: domainColor,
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
        {paper.arxiv_id && (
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
        )}
        {paper.openalex_id && (
          <button
            onClick={() => onToggleRelated(paper)}
            style={{
              padding: '10px 16px',
              borderRadius: '8px',
              background: 'var(--bg-tertiary)',
              border: '1px solid var(--border-color)',
              color: 'var(--text-secondary)',
              fontSize: '13px',
              fontWeight: 500,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            {relatedLoading[paper.id] ? (
              <Loader2 size={14} className="animate-spin" />
            ) : expandedRelated[paper.id] ? (
              <ChevronUp size={14} />
            ) : (
              <ChevronDown size={14} />
            )}
            Similar papers
          </button>
        )}
      </div>

      {/* Inline related papers expand */}
      {expandedRelated[paper.id] && expandedRelated[paper.id].length > 0 && (
        <div style={{
          marginTop: '16px',
          paddingTop: '16px',
          borderTop: '1px solid var(--border-color)',
        }}>
          <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '12px', fontWeight: 600 }}>
            SIMILAR PAPERS
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {expandedRelated[paper.id].slice(0, 5).map((rel) => (
              <div
                key={rel.id}
                style={{
                  padding: '12px',
                  borderRadius: '10px',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-color)',
                }}
              >
                <div style={{ fontSize: '13px', fontWeight: 500, marginBottom: '4px', lineHeight: 1.4 }}>
                  {rel.pdf_url ? (
                    <a href={rel.pdf_url} target="_blank" rel="noopener noreferrer"
                      style={{ color: domainColor, textDecoration: 'none' }}>
                      {rel.title}
                    </a>
                  ) : rel.title}
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    {rel.authors.slice(0, 3).join(', ')}{rel.authors.length > 3 ? ' et al.' : ''}
                  </span>
                  {rel.citations > 0 && (
                    <span style={{ fontSize: '11px', color: '#10b981', fontWeight: 500 }}>
                      {rel.citations.toLocaleString()} citations
                    </span>
                  )}
                  {rel.published && (
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      {rel.published.slice(0, 4)}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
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
  const [mode, setMode] = useState<'search' | 'trending'>('search');
  const [trendingPapers, setTrendingPapers] = useState<Paper[]>([]);
  const [trendingLoading, setTrendingLoading] = useState(false);
  const [expandedRelated, setExpandedRelated] = useState<Record<string, Paper[]>>({});
  const [relatedLoading, setRelatedLoading] = useState<Record<string, boolean>>({});

  const searchPapers = useCallback(async (searchQuery: string, domainId: string) => {
    if (!searchQuery.trim()) return;

    setLoading(true);
    setError('');
    setSearched(true);
    setPapers([]);

    try {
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
      setQuery(domain.defaultQuery);
    }
    if (mode === 'trending') {
      fetchTrending(domainId);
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

  const fetchTrending = useCallback(async (domainId: string) => {
    setTrendingLoading(true);
    setTrendingPapers([]);
    try {
      const r = await fetch(`/api/trending?domain=${domainId}`);
      if (!r.ok) throw new Error('Failed to fetch trending');
      const data = await r.json();
      setTrendingPapers(data.papers || []);
    } catch (err) {
      console.error(err);
    } finally {
      setTrendingLoading(false);
    }
  }, []);

  const fetchRelated = async (openalex_id: string, paperId: string) => {
    setRelatedLoading(prev => ({ ...prev, [paperId]: true }));
    try {
      const r = await fetch(`/api/related?openalex_id=${encodeURIComponent(openalex_id)}`);
      if (!r.ok) throw new Error('Failed to fetch related');
      const data = await r.json();
      setExpandedRelated(prev => ({ ...prev, [paperId]: data.papers || [] }));
    } catch (err) {
      console.error(err);
    } finally {
      setRelatedLoading(prev => ({ ...prev, [paperId]: false }));
    }
  };

  const toggleRelated = (paper: Paper) => {
    if (expandedRelated[paper.id]) {
      setExpandedRelated(prev => {
        const next = { ...prev };
        delete next[paper.id];
        return next;
      });
    } else if (paper.openalex_id) {
      fetchRelated(paper.openalex_id, paper.id);
    }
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
              Discover AI-driven research across aerospace, astronomy, cosmology, quantum, communications, and space technology — because AI is how we solve these problems.
            </p>
          </motion.div>

          {/* Mode tabs */}
          <div style={{ display: 'flex', gap: '8px', marginBottom: '20px' }}>
            <button
              onClick={() => setMode('search')}
              style={{
                padding: '10px 20px',
                borderRadius: '10px',
                border: mode === 'search' ? `1px solid ${getDomainColor(selectedDomain)}` : '1px solid var(--border-color)',
                background: mode === 'search' ? `${getDomainColor(selectedDomain)}15` : 'var(--bg-card)',
                color: mode === 'search' ? getDomainColor(selectedDomain) : 'var(--text-secondary)',
                fontSize: '14px',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <Search size={16} />
              Search
            </button>
            <button
              onClick={() => {
                setMode('trending');
                fetchTrending(selectedDomain);
              }}
              style={{
                padding: '10px 20px',
                borderRadius: '10px',
                border: mode === 'trending' ? `1px solid ${getDomainColor(selectedDomain)}` : '1px solid var(--border-color)',
                background: mode === 'trending' ? `${getDomainColor(selectedDomain)}15` : 'var(--bg-card)',
                color: mode === 'trending' ? getDomainColor(selectedDomain) : 'var(--text-secondary)',
                fontSize: '14px',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <TrendingUp size={16} />
              Trending
            </button>
          </div>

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

          {mode === 'search' && (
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
                    placeholder={`Search AI applications in ${DOMAINS.find(d => d.id === selectedDomain)?.label.replace('AI for ', '')}...`}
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
          )}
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
              <p style={{ color: 'var(--text-secondary)' }}>Searching for high-quality {DOMAINS.find(d => d.id === selectedDomain)?.label} papers...</p>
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

          {!loading && !error && searched && papers.length === 0 && mode === 'search' && (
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

          {!loading && papers.length > 0 && mode === 'search' && (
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
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Sources: arXiv + INSPIRE-HEP + OpenAlex</span>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <AnimatePresence mode="popLayout">
                  {papers.map((paper, index) => (
                    <PaperCard
                      key={paper.id}
                      paper={paper}
                      index={index}
                      domainColor={getDomainColor(selectedDomain)}
                      expandedRelated={expandedRelated}
                      relatedLoading={relatedLoading}
                      onToggleRelated={toggleRelated}
                      formatDate={formatDate}
                    />
                  ))}
                </AnimatePresence>
              </div>
            </>
          )}

          {mode === 'trending' && (
            <>
              {trendingLoading && (
                <div style={{ textAlign: 'center', padding: '60px 20px' }}>
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
                    style={{ margin: '0 auto 20px' }}
                  >
                    <Loader2 size={40} color={getDomainColor(selectedDomain)} />
                  </motion.div>
                  <p style={{ color: 'var(--text-secondary)' }}>Loading trending papers...</p>
                </div>
              )}
              {!trendingLoading && trendingPapers.length > 0 && (
                <>
                  <div style={{ marginBottom: '24px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <TrendingUp size={16} color={getDomainColor(selectedDomain)} />
                    <span style={{ fontSize: '14px', color: 'var(--text-muted)' }}>
                      Top <strong style={{ color: getDomainColor(selectedDomain) }}>{trendingPapers.length}</strong> trending {DOMAINS.find(d => d.id === selectedDomain)?.label} papers by citation velocity
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    {trendingPapers.map((paper, index) => (
                      <PaperCard
                        key={paper.id}
                        paper={paper}
                        index={index}
                        domainColor={getDomainColor(selectedDomain)}
                        expandedRelated={expandedRelated}
                        relatedLoading={relatedLoading}
                        onToggleRelated={toggleRelated}
                        formatDate={formatDate}
                      />
                    ))}
                  </div>
                </>
              )}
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
