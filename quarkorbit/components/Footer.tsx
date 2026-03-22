'use client';

import Link from 'next/link';
import { Rocket, Github, Twitter, Linkedin, Mail, Youtube } from 'lucide-react';

const footerLinks = {
  products: [
    { label: 'AeroAI Studio', href: '/products#aero' },
    { label: 'StarWhisper', href: '/products#astronomy' },
    { label: 'Quantum Tools', href: '/products#quantum' },
    { label: 'Satellite Coverage Analyzer', href: '/products#communications' },
  ],
  research: [
    { label: 'Publications', href: '/research' },
    { label: 'AI Papers', href: '/research#papers' },
    { label: 'Datasets', href: '/research#datasets' },
    { label: 'Code', href: '/research#code' },
  ],
  community: [
    { label: 'Discord', href: '/community#discord' },
    { label: 'Events', href: '/community#events' },
    { label: 'Fellowship', href: '/community#fellowship' },
    { label: 'Summer School', href: '/community#summer' },
  ],
  company: [
    { label: 'About Us', href: '/about' },
    { label: 'Team', href: '/about#team' },
    { label: 'Careers', href: '/about#careers' },
    { label: 'Contact', href: '/about#contact' },
  ],
};

const socialLinks = [
  { icon: Github, href: 'https://github.com/quarkorbit', label: 'GitHub' },
  { icon: Twitter, href: 'https://twitter.com/quarkorbit', label: 'Twitter' },
  { icon: Linkedin, href: 'https://linkedin.com/company/quarkorbit', label: 'LinkedIn' },
  { icon: Youtube, href: 'https://youtube.com/quarkorbit', label: 'YouTube' },
  { icon: Mail, href: 'mailto:hello@quarkorbit.org', label: 'Email' },
];

export default function Footer() {
  return (
    <footer style={{
      background: 'var(--bg-secondary)',
      borderTop: '1px solid var(--border-color)',
      padding: '60px 0 30px',
    }}>
      <div className="container">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '40px', marginBottom: '40px' }}>
          <div style={{ gridColumn: 'span 2' }}>
            <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
              <div style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
                <Rocket size={20} color="white" />
              </div>
              <span style={{ fontSize: '20px', fontWeight: 700 }}>
                Quark<span className="gradient-text">Orbit</span>
              </span>
            </Link>
            <p style={{ color: 'var(--text-secondary)', fontSize: '14px', maxWidth: '280px', marginBottom: '20px' }}>
              Advancing humanity&apos;s understanding of the universe through open AI research and tools.
            </p>
            <div style={{ display: 'flex', gap: '12px' }}>
              {socialLinks.map((social) => (
                <a
                  key={social.label}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '8px',
                    background: 'var(--bg-tertiary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--text-secondary)',
                    transition: 'all 0.2s ease',
                  }}
                >
                  <social.icon size={18} />
                </a>
              ))}
            </div>
          </div>

          <div>
            <h4 style={{ fontSize: '14px', fontWeight: 600, marginBottom: '16px', color: 'var(--text-primary)' }}>Products</h4>
            <ul style={{ listStyle: 'none' }}>
              {footerLinks.products.map((link) => (
                <li key={link.href} style={{ marginBottom: '10px' }}>
                  <Link href={link.href} style={{ color: 'var(--text-secondary)', fontSize: '14px', transition: 'color 0.2s' }}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 style={{ fontSize: '14px', fontWeight: 600, marginBottom: '16px', color: 'var(--text-primary)' }}>Research</h4>
            <ul style={{ listStyle: 'none' }}>
              {footerLinks.research.map((link) => (
                <li key={link.href} style={{ marginBottom: '10px' }}>
                  <Link href={link.href} style={{ color: 'var(--text-secondary)', fontSize: '14px', transition: 'color 0.2s' }}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 style={{ fontSize: '14px', fontWeight: 600, marginBottom: '16px', color: 'var(--text-primary)' }}>Community</h4>
            <ul style={{ listStyle: 'none' }}>
              {footerLinks.community.map((link) => (
                <li key={link.href} style={{ marginBottom: '10px' }}>
                  <Link href={link.href} style={{ color: 'var(--text-secondary)', fontSize: '14px', transition: 'color 0.2s' }}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div style={{
          paddingTop: '30px',
          borderTop: '1px solid var(--border-color)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
        }}>
          <p style={{ color: 'var(--text-muted)', fontSize: '13px' }}>
            © 2026 QuarkOrbit. All rights reserved. A non-profit organization.
          </p>
          <div style={{ display: 'flex', gap: '24px' }}>
            <Link href="/privacy" style={{ color: 'var(--text-muted)', fontSize: '13px' }}>Privacy Policy</Link>
            <Link href="/terms" style={{ color: 'var(--text-muted)', fontSize: '13px' }}>Terms of Service</Link>
          </div>
        </div>
      </div>

      <style jsx>{`
        @media (max-width: 768px) {
          div[style*="grid-template-columns"] {
            grid-template-columns: repeat(2, 1fr) !important;
          }
        }
        @media (max-width: 480px) {
          div[style*="grid-template-columns"] {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </footer>
  );
}
