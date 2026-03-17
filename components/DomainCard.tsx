'use client';

import { motion } from 'framer-motion';
import { ReactNode } from 'react';

interface DomainCardProps {
  icon: ReactNode;
  title: string;
  description: string;
  color: 'cyan' | 'purple' | 'green' | 'amber';
  href: string;
  index: number;
}

const colorMap = {
  cyan: { primary: '#00d4ff', glow: 'rgba(0, 212, 255, 0.3)' },
  purple: { primary: '#7c3aed', glow: 'rgba(124, 58, 237, 0.3)' },
  green: { primary: '#10b981', glow: 'rgba(16, 185, 129, 0.3)' },
  amber: { primary: '#f59e0b', glow: 'rgba(245, 158, 11, 0.3)' },
};

export default function DomainCard({ icon, title, description, color, href, index }: DomainCardProps) {
  const colors = colorMap[color];

  return (
    <motion.a
      href={href}
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: index * 0.1 }}
      viewport={{ once: true }}
      whileHover={{ y: -8, transition: { duration: 0.2 } }}
      style={{
        display: 'block',
        background: 'var(--bg-card)',
        border: '1px solid var(--border-color)',
        borderRadius: '20px',
        padding: '32px',
        position: 'relative',
        overflow: 'hidden',
        cursor: 'pointer',
      }}
    >
      <div style={{
        position: 'absolute',
        top: '-50%',
        left: '-50%',
        width: '200%',
        height: '200%',
        background: `radial-gradient(circle at center, ${colors.glow} 0%, transparent 50%)`,
        opacity: 0,
        transition: 'opacity 0.3s ease',
      }} className="glow-overlay" />

      <div style={{
        width: '56px',
        height: '56px',
        borderRadius: '14px',
        background: `linear-gradient(135deg, ${colors.primary}22, ${colors.primary}11)`,
        border: `1px solid ${colors.primary}44`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: '20px',
        color: colors.primary,
      }}>
        {icon}
      </div>

      <h3 style={{
        fontSize: '20px',
        fontWeight: 600,
        marginBottom: '12px',
        color: 'var(--text-primary)',
      }}>
        {title}
      </h3>

      <p style={{
        fontSize: '14px',
        color: 'var(--text-secondary)',
        lineHeight: 1.6,
      }}>
        {description}
      </p>

      <div style={{
        marginTop: '20px',
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        color: colors.primary,
        fontSize: '14px',
        fontWeight: 500,
      }}>
        Explore →
      </div>

      <style jsx>{`
        a:hover .glow-overlay {
          opacity: 1;
        }
      `}</style>
    </motion.a>
  );
}
