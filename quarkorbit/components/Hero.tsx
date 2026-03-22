'use client';

import { motion, type Variants } from 'framer-motion';
import Link from 'next/link';
import { ArrowRight, Sparkles, Zap, Globe } from 'lucide-react';
import ParticleBackground from './ParticleBackground';

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.15,
      delayChildren: 0.3,
    },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 30 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease: [0.25, 0.1, 0.25, 1] as any },
  },
};

export default function Hero() {
  return (
    <section style={{
      position: 'relative',
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      paddingTop: '72px',
    }}>
      <ParticleBackground />
      
      <div style={{
        position: 'absolute',
        top: '20%',
        left: '10%',
        width: '400px',
        height: '400px',
        borderRadius: '50%',
        background: 'radial-gradient(circle, var(--glow-cyan) 0%, transparent 70%)',
        filter: 'blur(80px)',
        opacity: 0.4,
      }} />
      
      <div style={{
        position: 'absolute',
        bottom: '10%',
        right: '10%',
        width: '500px',
        height: '500px',
        borderRadius: '50%',
        background: 'radial-gradient(circle, var(--glow-purple) 0%, transparent 70%)',
        filter: 'blur(100px)',
        opacity: 0.3,
      }} />

      <motion.div
        className="container"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        style={{ position: 'relative', zIndex: 1, textAlign: 'center' }}
      >
        <motion.div variants={itemVariants} style={{ marginBottom: '24px' }}>
          <span className="badge badge-cyan" style={{ fontSize: '13px', padding: '8px 16px' }}>
            <Sparkles size={14} style={{ marginRight: '6px' }} />
            Non-profit AI Research Organization
          </span>
        </motion.div>

        <motion.h1 variants={itemVariants} style={{
          fontSize: 'clamp(40px, 8vw, 72px)',
          fontWeight: 800,
          lineHeight: 1.1,
          marginBottom: '24px',
          letterSpacing: '-2px',
        }}>
          Shaping the Future of
          <br />
          <span className="gradient-text">Space & AI</span>
        </motion.h1>

        <motion.p variants={itemVariants} style={{
          fontSize: 'clamp(16px, 2vw, 20px)',
          color: 'var(--text-secondary)',
          maxWidth: '640px',
          margin: '0 auto 40px',
          lineHeight: 1.7,
        }}>
          We build open AI tools for aerospace, astronomy, cosmology, quantum mechanics, 
          and space communications. Empowering the next generation of space engineers.
        </motion.p>

        <motion.div variants={itemVariants} style={{
          display: 'flex',
          gap: '16px',
          justifyContent: 'center',
          flexWrap: 'wrap',
          marginBottom: '60px',
        }}>
          <Link href="/products" className="btn btn-primary" style={{ fontSize: '16px', padding: '16px 32px' }}>
            Explore AI Tools
            <ArrowRight size={18} />
          </Link>
          <Link href="/about" className="btn btn-secondary" style={{ fontSize: '16px', padding: '16px 32px' }}>
            <Zap size={18} />
            Join Our Mission
          </Link>
        </motion.div>

        <motion.div variants={itemVariants} style={{
          display: 'flex',
          gap: '40px',
          justifyContent: 'center',
          flexWrap: 'wrap',
        }}>
          {[
            { icon: Globe, label: '6 Research Domains', value: 'Aerospace, Astronomy, Cosmology, Quantum, Communications, Space Tech' },
            { icon: Sparkles, label: 'Open Source', value: 'All tools free forever' },
            { icon: Zap, label: 'Non-Profit', value: 'Powered by donations' },
          ].map((stat, i) => (
            <div key={i} style={{ textAlign: 'center' }}>
              <stat.icon size={24} color="var(--accent-primary)" style={{ marginBottom: '8px' }} />
              <div style={{ fontSize: '14px', color: 'var(--text-muted)', marginBottom: '4px' }}>{stat.label}</div>
              <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>{stat.value}</div>
            </div>
          ))}
        </motion.div>
      </motion.div>

      <motion.div
        animate={{ y: [0, 10, 0] }}
        transition={{ repeat: Infinity, duration: 2 }}
        style={{
          position: 'absolute',
          bottom: '30px',
          left: '50%',
          transform: 'translateX(-50%)',
          color: 'var(--text-muted)',
        }}
      >
        <div style={{ width: '24px', height: '40px', border: '2px solid var(--border-color)', borderRadius: '12px', padding: '4px' }}>
          <div style={{ width: '4px', height: '8px', background: 'var(--accent-primary)', borderRadius: '2px', margin: '0 auto' }} />
        </div>
      </motion.div>
    </section>
  );
}
