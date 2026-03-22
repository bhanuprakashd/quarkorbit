'use client';

import { Rocket, Telescope, Atom, Cpu, Wifi, Satellite } from 'lucide-react';
import DomainCard from './DomainCard';

const domains = [
  {
    icon: <Rocket size={28} />,
    title: 'Aerospace',
    description: 'AI-powered aerodynamic simulations, autonomous flight systems, structural health monitoring, and propulsion optimization for next-generation aircraft and spacecraft.',
    color: 'cyan' as const,
    href: '/products#aerospace',
  },
  {
    icon: <Telescope size={28} />,
    title: 'Astronomy',
    description: 'Automated telescope observations, real-time transient event detection, galaxy classification, and exoplanet signal discovery using deep learning.',
    color: 'purple' as const,
    href: '/products#astronomy',
  },
  {
    icon: <Atom size={28} />,
    title: 'Cosmology',
    description: 'Universe simulations, dark matter mapping, cosmic structure formation analysis, and AI-powered black hole imaging interpretation.',
    color: 'amber' as const,
    href: '/products#cosmology',
  },
  {
    icon: <Cpu size={28} />,
    title: 'Quantum Mechanics',
    description: 'Quantum circuit optimization, neural quantum state simulation, experiment design, and quantum machine learning toolkits.',
    color: 'cyan' as const,
    href: '/products#quantum',
  },
  {
    icon: <Wifi size={28} />,
    title: 'Communications',
    description: 'LEO satellite constellation optimization, intelligent routing, interference detection, and space-ground network management.',
    color: 'purple' as const,
    href: '/products#communications',
  },
  {
    icon: <Satellite size={28} />,
    title: 'Space Technology',
    description: 'On-orbit AI for CubeSats, autonomous rendezvous navigation, debris tracking, and intelligent mission planning assistants.',
    color: 'green' as const,
    href: '/products#space',
  },
];

export default function DomainsSection() {
  return (
    <section className="section" style={{ background: 'var(--bg-primary)' }}>
      <div className="container">
        <div style={{ textAlign: 'center', marginBottom: '60px' }}>
          <span className="badge badge-purple" style={{ marginBottom: '16px' }}>
            Research Domains
          </span>
          <h2 style={{
            fontSize: 'clamp(28px, 5vw, 42px)',
            fontWeight: 700,
            marginBottom: '16px',
          }}>
            Six Pillars of <span className="gradient-text">Innovation</span>
          </h2>
          <p style={{
            fontSize: '16px',
            color: 'var(--text-secondary)',
            maxWidth: '600px',
            margin: '0 auto',
          }}>
            Our AI research spans the entire spectrum from quantum mechanics to space technology, 
            creating tools that accelerate scientific discovery.
          </p>
        </div>

        <div className="grid grid-3">
          {domains.map((domain, index) => (
            <DomainCard key={domain.title} {...domain} index={index} />
          ))}
        </div>
      </div>
    </section>
  );
}
