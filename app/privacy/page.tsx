'use client';

import { motion } from 'framer-motion';
import { Lock, Eye, Database, Shield, Globe, Trash2, Mail } from 'lucide-react';
import Link from 'next/link';

const sections = [
  {
    icon: Eye,
    title: 'Information We Collect',
    content:
      'QuarkOrbit collects minimal data necessary to operate: search queries for research discovery, location data (only when you explicitly use observation tools), and basic usage analytics. We do not require account creation or collect personal identifiers.',
  },
  {
    icon: Database,
    title: 'How We Use Your Data',
    content:
      'Your data is used solely to deliver search results, generate AI-powered insights, and improve our tools. We do not sell, rent, or share your data with third parties for marketing purposes.',
  },
  {
    icon: Shield,
    title: 'Data Security',
    content:
      'We use industry-standard encryption (HTTPS/TLS) for all data in transit. Backend services run on secure cloud infrastructure. API keys and credentials are stored as encrypted environment variables, never in source code.',
  },
  {
    icon: Globe,
    title: 'Third-Party Services',
    content:
      'QuarkOrbit integrates with external APIs (arXiv, NASA, GitHub, Semantic Scholar, OpenAlex, and others) to provide research data. When you use our tools, queries are sent to these services under their respective privacy policies. AI features use OpenRouter for processing.',
  },
  {
    icon: Trash2,
    title: 'Data Retention & Deletion',
    content:
      'Search results and API responses are cached temporarily (30-60 minutes) to improve performance and are automatically deleted. We do not maintain persistent user profiles or long-term data storage of your queries.',
  },
  {
    icon: Lock,
    title: 'Your Rights',
    content:
      'You have the right to access, correct, or request deletion of any data we hold. Since we collect minimal data and do not require accounts, most interactions are anonymous by default.',
  },
];

export default function PrivacyPage() {
  return (
    <div style={{ paddingTop: '72px' }}>
      {/* Hero */}
      <section
        style={{
          background: 'linear-gradient(180deg, var(--bg-secondary) 0%, var(--bg-primary) 100%)',
          padding: '80px 24px 60px',
          textAlign: 'center',
        }}
      >
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              background: 'rgba(99,102,241,0.12)',
              borderRadius: 20,
              padding: '6px 16px',
              marginBottom: 16,
              color: 'var(--accent)',
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            <Lock size={14} /> Privacy
          </div>
          <h1
            style={{
              fontSize: 'clamp(28px, 5vw, 44px)',
              fontWeight: 800,
              color: 'var(--text-primary)',
              margin: '0 0 12px',
            }}
          >
            Privacy Policy
          </h1>
          <p style={{ color: 'var(--text-muted)', maxWidth: 540, margin: '0 auto', fontSize: 16 }}>
            Your privacy matters. Here is how QuarkOrbit handles your data.
          </p>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 12 }}>
            Last updated: March 2026
          </p>
        </motion.div>
      </section>

      {/* Sections */}
      <section style={{ maxWidth: 760, margin: '0 auto', padding: '48px 24px 80px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          {sections.map((s, i) => {
            const Icon = s.icon;
            return (
              <motion.div
                key={s.title}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: i * 0.08 }}
                style={{
                  background: 'var(--bg-secondary)',
                  borderRadius: 16,
                  padding: '28px 28px 24px',
                  border: '1px solid var(--border)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 10,
                      background: 'rgba(99,102,241,0.1)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--accent)',
                    }}
                  >
                    <Icon size={18} />
                  </div>
                  <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                    {s.title}
                  </h2>
                </div>
                <p style={{ color: 'var(--text-muted)', fontSize: 14, lineHeight: 1.7, margin: 0 }}>
                  {s.content}
                </p>
              </motion.div>
            );
          })}
        </div>

        {/* Contact + Terms link */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6 }}
          style={{
            textAlign: 'center',
            marginTop: 48,
            padding: '32px 24px',
            background: 'var(--bg-secondary)',
            borderRadius: 16,
            border: '1px solid var(--border)',
          }}
        >
          <Mail size={20} style={{ color: 'var(--accent)', marginBottom: 8 }} />
          <p style={{ color: 'var(--text-muted)', fontSize: 14, margin: '0 0 8px' }}>
            Questions about privacy? Contact us at{' '}
            <a href="mailto:hello@quarkorbit.space" style={{ color: 'var(--accent)' }}>
              hello@quarkorbit.space
            </a>
          </p>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, margin: 0 }}>
            Also see our{' '}
            <Link href="/terms" style={{ color: 'var(--accent)', textDecoration: 'underline' }}>
              Terms of Service
            </Link>
          </p>
        </motion.div>
      </section>
    </div>
  );
}
