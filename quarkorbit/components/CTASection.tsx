'use client';

import { motion } from 'framer-motion';
import { ArrowRight, Users, Code, BookOpen } from 'lucide-react';

const ctaOptions = [
  {
    icon: <Users size={24} />,
    title: 'Join Community',
    description: 'Connect with researchers and engineers around the world',
    href: '/community',
    color: 'var(--accent-primary)',
  },
  {
    icon: <Code size={24} />,
    title: 'Open Source',
    description: 'Access all our tools and datasets for free',
    href: '/products',
    color: 'var(--accent-secondary)',
  },
  {
    icon: <BookOpen size={24} />,
    title: 'Learn & Grow',
    description: 'Take our courses and attend workshops',
    href: '/education',
    color: 'var(--accent-tertiary)',
  },
];

export default function CTASection() {
  return (
    <section className="section" style={{
      background: 'var(--bg-primary)',
      position: 'relative',
      overflow: 'hidden',
    }}>
      <div style={{
        position: 'absolute',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        width: '800px',
        height: '800px',
        borderRadius: '50%',
        background: 'radial-gradient(circle, var(--glow-purple) 0%, transparent 60%)',
        opacity: 0.15,
      }} />

      <div className="container" style={{ position: 'relative', zIndex: 1 }}>
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          viewport={{ once: true }}
          style={{ textAlign: 'center', marginBottom: '50px' }}
        >
          <h2 style={{
            fontSize: 'clamp(28px, 5vw, 42px)',
            fontWeight: 700,
            marginBottom: '16px',
          }}>
            Ready to <span className="gradient-text">Explore</span>?
          </h2>
          <p style={{
            fontSize: '16px',
            color: 'var(--text-secondary)',
            maxWidth: '500px',
            margin: '0 auto',
          }}>
            Start your journey into AI-powered space science today.
          </p>
        </motion.div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: '24px',
        }}>
          {ctaOptions.map((option, index) => (
            <motion.a
              key={option.title}
              href={option.href}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: index * 0.15 }}
              viewport={{ once: true }}
              whileHover={{ scale: 1.03 }}
              style={{
                display: 'block',
                background: 'var(--bg-card)',
                border: '1px solid var(--border-color)',
                borderRadius: '20px',
                padding: '32px',
                textAlign: 'center',
              }}
            >
              <div style={{
                width: '60px',
                height: '60px',
                borderRadius: '16px',
                margin: '0 auto 20px',
                background: `${option.color}15`,
                border: `1px solid ${option.color}33`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: option.color,
              }}>
                {option.icon}
              </div>
              <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '8px' }}>{option.title}</h3>
              <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '16px' }}>
                {option.description}
              </p>
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                color: option.color,
                fontSize: '14px',
                fontWeight: 500,
              }}>
                Get Started <ArrowRight size={14} />
              </div>
            </motion.a>
          ))}
        </div>
      </div>

      <style jsx>{`
        @media (max-width: 768px) {
          div[style*="grid-template-columns"] {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </section>
  );
}
