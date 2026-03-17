'use client';

import { motion } from 'framer-motion';
import { FileText, Download, ExternalLink } from 'lucide-react';

const papers = [
  {
    title: 'Autonomous Quantum Simulation through Large Language Model Agents',
    authors: 'Li, Ren, Cheng, Gong',
    domain: 'Quantum',
    date: '2026',
    citations: 45,
  },
  {
    title: 'StarWhisper Telescope: AI for End-to-End Astronomical Observations',
    authors: 'Wang, Zhang, Li, et al.',
    domain: 'Astronomy',
    date: '2025',
    citations: 128,
  },
  {
    title: 'Cosmos World Foundation Model Platform for Physical AI',
    authors: 'NVIDIA Research',
    domain: 'Cosmology',
    date: '2025',
    citations: 256,
  },
  {
    title: 'Optimizing Deep Learning Models for On-Orbit Deployment',
    authors: 'Nature Scientific Reports',
    domain: 'Space Tech',
    date: '2025',
    citations: 34,
  },
];

export default function FeaturedResearch() {
  return (
    <section className="section" style={{ background: 'var(--bg-secondary)' }}>
      <div className="container">
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          marginBottom: '40px',
          flexWrap: 'wrap',
          gap: '20px',
        }}>
          <div>
            <span className="badge badge-cyan" style={{ marginBottom: '12px' }}>Latest Research</span>
            <h2 style={{ fontSize: 'clamp(28px, 4vw, 36px)', fontWeight: 700 }}>
              Featured <span className="gradient-text">Publications</span>
            </h2>
          </div>
          <a href="/research" className="btn btn-secondary">
            View All Papers
            <ExternalLink size={16} />
          </a>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {papers.map((paper, index) => (
            <motion.a
              key={paper.title}
              href="#"
              initial={{ opacity: 0, x: -20 }}
              whileInView={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.4, delay: index * 0.1 }}
              viewport={{ once: true }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'var(--bg-card)',
                border: '1px solid var(--border-color)',
                borderRadius: '16px',
                padding: '24px',
                transition: 'all 0.3s ease',
              }}
            >
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
                  <span className={`badge ${paper.domain === 'Quantum' ? 'badge-cyan' : paper.domain === 'Astronomy' ? 'badge-purple' : paper.domain === 'Cosmology' ? 'badge-amber' : 'badge-green'}`}>
                    {paper.domain}
                  </span>
                  <span style={{ color: 'var(--text-muted)', fontSize: '13px' }}>{paper.date}</span>
                </div>
                <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '6px' }}>{paper.title}</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>
                  {paper.authors} • {paper.citations} citations
                </p>
              </div>
              <div style={{ display: 'flex', gap: '8px', marginLeft: '20px' }}>
                <button style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '10px',
                  background: 'var(--bg-tertiary)',
                  border: '1px solid var(--border-color)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                }}>
                  <Download size={18} />
                </button>
                <button style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '10px',
                  background: 'var(--bg-tertiary)',
                  border: '1px solid var(--border-color)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                }}>
                  <ExternalLink size={18} />
                </button>
              </div>
            </motion.a>
          ))}
        </div>
      </div>
    </section>
  );
}
