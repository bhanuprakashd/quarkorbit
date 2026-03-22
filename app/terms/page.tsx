'use client';

import { motion } from 'framer-motion';
import { Shield, FileText, Brain, Lock, AlertTriangle, RefreshCw, Mail } from 'lucide-react';
import Link from 'next/link';

const sections = [
  {
    icon: FileText,
    title: 'Acceptance of Terms',
    content:
      'By accessing or using QuarkOrbit, you agree to be bound by these Terms of Service. If you do not agree, please do not use our platform. We reserve the right to update these terms at any time.',
  },
  {
    icon: Brain,
    title: 'Use of Services',
    content:
      'QuarkOrbit provides AI-powered tools for space research and education. All AI-generated content is provided for informational and educational purposes only. Results should be independently verified before use in critical applications. You agree not to misuse our services or attempt to access them through unauthorized means.',
  },
  {
    icon: Shield,
    title: 'Intellectual Property',
    content:
      'All content, branding, and technology on QuarkOrbit are owned by or licensed to QuarkOrbit. You retain ownership of any data you provide. By using our tools, you grant us a limited license to process your inputs solely to deliver results back to you.',
  },
  {
    icon: Lock,
    title: 'Privacy',
    content:
      'Your privacy matters to us. We collect only the data necessary to provide our services. We do not sell your personal information. For full details, please review our Privacy Policy.',
    link: { href: '/privacy', label: 'Privacy Policy' },
  },
  {
    icon: AlertTriangle,
    title: 'Limitation of Liability',
    content:
      'QuarkOrbit is provided "as is" without warranties of any kind. We are not liable for any damages arising from your use of the platform, including but not limited to inaccuracies in AI-generated content, service interruptions, or data loss.',
  },
  {
    icon: RefreshCw,
    title: 'Changes to Terms',
    content:
      'We may revise these terms from time to time. Continued use of QuarkOrbit after changes are posted constitutes your acceptance of the revised terms. We encourage you to review this page periodically.',
  },
];

export default function TermsPage() {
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
            <Shield size={14} /> Legal
          </div>
          <h1
            style={{
              fontSize: 'clamp(28px, 5vw, 44px)',
              fontWeight: 800,
              color: 'var(--text-primary)',
              margin: '0 0 12px',
            }}
          >
            Terms of Service
          </h1>
          <p style={{ color: 'var(--text-muted)', maxWidth: 540, margin: '0 auto', fontSize: 16 }}>
            Please read these terms carefully before using QuarkOrbit.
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
                  {s.link && (
                    <>
                      {' '}
                      <Link href={s.link.href} style={{ color: 'var(--accent)', textDecoration: 'underline' }}>
                        {s.link.label}
                      </Link>
                    </>
                  )}
                </p>
              </motion.div>
            );
          })}
        </div>

        {/* Contact */}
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
          <p style={{ color: 'var(--text-muted)', fontSize: 14, margin: 0 }}>
            Questions about these terms? Contact us at{' '}
            <a href="mailto:hello@quarkorbit.space" style={{ color: 'var(--accent)' }}>
              hello@quarkorbit.space
            </a>
          </p>
        </motion.div>
      </section>
    </div>
  );
}
