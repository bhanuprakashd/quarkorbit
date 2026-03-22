'use client';

import { motion } from 'framer-motion';
import { Rocket, Heart, Users, Globe, Award, Mail, Github, Linkedin, Twitter, ExternalLink } from 'lucide-react';

const stats = [
  { value: '2025', label: 'Founded' },
  { value: '50+', label: 'AI Tools' },
  { value: '30+', label: 'APIs Integrated' },
  { value: '24/7', label: 'Availability' },
];

const projects = [
  {
    name: 'QuarkOrbit',
    description: 'Open AI platform for aerospace, astronomy, cosmology, and space technology with 50+ free tools.',
    tags: ['Next.js', 'Python', 'FastAPI', 'Space APIs'],
  },
  {
    name: 'BioNeural AI',
    description: 'Agentic Hospital v2.0 — 40 AI specialist agents, 101+ clinical tools, real-time guideline retrieval for healthcare.',
    tags: ['AI Agents', 'Healthcare', 'Clinical AI', 'Multi-Agent'],
  },
];

const socialLinks = [
  {
    name: 'Email',
    value: 'bhanuprakash.13004110@gmail.com',
    href: 'mailto:bhanuprakash.13004110@gmail.com',
    icon: Mail,
    color: 'var(--accent-primary)',
  },
  {
    name: 'GitHub',
    value: 'bhanuprakashd',
    href: 'https://github.com/bhanuprakashd',
    icon: Github,
    color: '#f0f0f0',
  },
  {
    name: 'LinkedIn',
    value: 'bhanu-prakash-doppalapudi',
    href: 'https://www.linkedin.com/in/bhanu-prakash-doppalapudi-38b49489',
    icon: Linkedin,
    color: '#0A66C2',
  },
  {
    name: 'Twitter / X',
    value: '@Gamma_950',
    href: 'https://x.com/Gamma_950',
    icon: Twitter,
    color: '#1DA1F2',
  },
];

export default function AboutPage() {
  return (
    <div style={{ paddingTop: '100px' }}>
      {/* Hero */}
      <section style={{
        background: 'linear-gradient(180deg, var(--bg-secondary) 0%, var(--bg-primary) 100%)',
        padding: '60px 0 40px',
      }}>
        <div className="container">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            style={{ display: 'flex', gap: '60px', alignItems: 'center', flexWrap: 'wrap' }}
          >
            <div style={{ flex: '1 1 400px' }}>
              <span className="badge badge-cyan" style={{ marginBottom: '16px' }}>About the Creator</span>
              <h1 style={{
                fontSize: 'clamp(32px, 6vw, 48px)',
                fontWeight: 800,
                marginBottom: '16px',
              }}>
                Bhanu Prakash <span className="gradient-text">Doppalapudi</span>
              </h1>
              <p style={{
                fontSize: '18px',
                color: 'var(--text-secondary)',
                lineHeight: 1.8,
                marginBottom: '24px',
              }}>
                Builder of AI-powered platforms at the intersection of space science and healthcare.
                Creator of QuarkOrbit and BioNeural AI — open tools that make expert-level intelligence
                accessible to everyone, everywhere.
              </p>
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                {socialLinks.map((link) => (
                  <a
                    key={link.name}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '10px 18px',
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '12px',
                      color: 'var(--text-primary)',
                      textDecoration: 'none',
                      fontSize: '14px',
                      fontWeight: 500,
                      transition: 'all 0.2s ease',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.borderColor = link.color;
                      e.currentTarget.style.transform = 'translateY(-2px)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.borderColor = 'var(--border-color)';
                      e.currentTarget.style.transform = 'translateY(0)';
                    }}
                  >
                    <link.icon size={16} color={link.color} />
                    {link.name}
                  </a>
                ))}
              </div>
            </div>

            {/* Avatar */}
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.6, delay: 0.2 }}
              style={{
                width: '200px',
                height: '200px',
                borderRadius: '50%',
                background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '64px',
                fontWeight: 800,
                color: 'white',
                flexShrink: 0,
                boxShadow: '0 0 60px rgba(0, 210, 255, 0.15)',
              }}
            >
              BP
            </motion.div>
          </motion.div>

          {/* Stats */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: '40px',
            padding: '40px',
            marginTop: '60px',
            background: 'var(--bg-card)',
            borderRadius: '24px',
            border: '1px solid var(--border-color)',
          }}>
            {stats.map((stat, index) => (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
                style={{ textAlign: 'center' }}
              >
                <div style={{
                  fontSize: 'clamp(28px, 5vw, 44px)',
                  fontWeight: 800,
                  background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  marginBottom: '8px',
                }}>
                  {stat.value}
                </div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>{stat.label}</div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Mission */}
      <section style={{ padding: '80px 0' }}>
        <div className="container">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '60px', alignItems: 'center' }}>
            <div>
              <h2 style={{ fontSize: '28px', fontWeight: 700, marginBottom: '20px' }}>Mission</h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '16px', lineHeight: 1.8, marginBottom: '20px' }}>
                Make expert-level intelligence universally accessible — whether it&apos;s understanding
                the cosmos through QuarkOrbit or delivering specialist-level clinical reasoning through
                BioNeural AI&apos;s autonomous healthcare agents.
              </p>
              <p style={{ color: 'var(--text-secondary)', fontSize: '16px', lineHeight: 1.8 }}>
                Every tool is free, open, and built to close the gap between the knowledge people need
                and the expertise available at scale.
              </p>
            </div>
            <div style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '20px',
            }}>
              {[
                { icon: Rocket, title: 'Open Source', desc: 'All tools free forever', color: 'var(--accent-primary)' },
                { icon: Heart, title: 'Impact-Driven', desc: 'Built for real problems', color: 'var(--accent-secondary)' },
                { icon: Globe, title: 'Global Access', desc: 'No barriers to entry', color: 'var(--accent-tertiary)' },
                { icon: Award, title: 'AI-Powered', desc: '40+ specialist agents', color: 'var(--accent-warning)' },
              ].map((item) => (
                <div key={item.title} style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '20px',
                  padding: '28px',
                  textAlign: 'center',
                }}>
                  <item.icon size={32} color={item.color} style={{ marginBottom: '12px' }} />
                  <h3 style={{ fontSize: '18px', fontWeight: 600 }}>{item.title}</h3>
                  <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '8px' }}>{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Projects */}
      <section style={{ padding: '80px 0', background: 'var(--bg-secondary)' }}>
        <div className="container">
          <h2 style={{ fontSize: '28px', fontWeight: 700, marginBottom: '40px', textAlign: 'center' }}>Projects</h2>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px', maxWidth: '900px', margin: '0 auto' }}>
            {projects.map((project, index) => (
              <motion.div
                key={project.name}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: index * 0.15 }}
                style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '20px',
                  padding: '32px',
                }}
              >
                <h3 style={{ fontSize: '22px', fontWeight: 700, marginBottom: '12px' }}>{project.name}</h3>
                <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.7, marginBottom: '20px' }}>
                  {project.description}
                </p>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {project.tags.map((tag) => (
                    <span key={tag} style={{
                      padding: '4px 12px',
                      background: 'rgba(0, 210, 255, 0.08)',
                      border: '1px solid rgba(0, 210, 255, 0.15)',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: 'var(--accent-primary)',
                      fontWeight: 500,
                    }}>
                      {tag}
                    </span>
                  ))}
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Contact */}
      <section id="contact" style={{ padding: '80px 0' }}>
        <div className="container">
          <div style={{
            background: 'linear-gradient(135deg, rgba(0, 210, 255, 0.06), rgba(120, 80, 255, 0.06))',
            border: '1px solid var(--border-color)',
            borderRadius: '24px',
            padding: '60px',
          }}>
            <h2 style={{ fontSize: '28px', fontWeight: 700, marginBottom: '40px', textAlign: 'center' }}>
              Get in Touch
            </h2>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '20px',
              maxWidth: '900px',
              margin: '0 auto',
            }}>
              {socialLinks.map((link, index) => (
                <motion.a
                  key={link.name}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: index * 0.1 }}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '28px 20px',
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '16px',
                    textDecoration: 'none',
                    transition: 'all 0.2s ease',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = link.color;
                    e.currentTarget.style.transform = 'translateY(-4px)';
                    e.currentTarget.style.boxShadow = `0 8px 30px ${link.color}20`;
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = 'var(--border-color)';
                    e.currentTarget.style.transform = 'translateY(0)';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                >
                  <div style={{
                    width: '52px',
                    height: '52px',
                    borderRadius: '14px',
                    background: `${link.color}15`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                    <link.icon size={24} color={link.color} />
                  </div>
                  <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)' }}>
                    {link.name}
                  </div>
                  <div style={{
                    fontSize: '13px',
                    color: 'var(--text-secondary)',
                    textAlign: 'center',
                    wordBreak: 'break-all',
                  }}>
                    {link.value}
                  </div>
                  <ExternalLink size={14} color="var(--text-tertiary)" />
                </motion.a>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
