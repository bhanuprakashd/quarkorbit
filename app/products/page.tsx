'use client';

import { motion } from 'framer-motion';
import Link from 'next/link';
import { Rocket, Telescope, Atom, Wifi, Satellite, Wind, Sparkles, Zap, Activity, Globe, Cpu, Shield } from 'lucide-react';

const products = [
  {
    id: 'aero1',
    category: 'Aerospace',
    icon: <Wind size={24} />,
    title: 'AeroAI Design Studio',
    description: 'AI-powered aerodynamic simulation and aircraft component optimization using deep learning.',
    difficulty: 'Advanced',
    color: '#00d4ff',
  },
  {
    id: 'aero2',
    category: 'Aerospace',
    icon: <Activity size={24} />,
    title: 'Structural Health Monitor',
    description: 'Predictive maintenance AI for spacecraft and aircraft structural integrity analysis.',
    difficulty: 'Intermediate',
    color: '#00d4ff',
  },
  {
    id: 'aero3',
    category: 'Aerospace',
    icon: <Rocket size={24} />,
    title: 'Autonomous Flight Navigator',
    description: 'LLM-powered autonomous systems for aircraft and drone navigation.',
    difficulty: 'Advanced',
    color: '#00d4ff',
  },
  {
    id: 'astro1',
    category: 'Astronomy',
    icon: <Telescope size={24} />,
    title: 'StarWhisper-Lite',
    description: 'Tonight\'s best deep-sky objects for your location with real weather data and visibility scoring.',
    difficulty: 'Beginner',
    color: '#7c3aed',
    href: '/tools/starwhisper',
  },
  {
    id: 'astro2',
    category: 'Astronomy',
    icon: <Sparkles size={24} />,
    title: 'Cosmic Event Detector',
    description: 'Live alerts from LIGO gravitational waves, NASA solar flares, NEO approaches, and astronomical transients.',
    difficulty: 'Beginner',
    color: '#7c3aed',
    href: '/tools/cosmic-events',
  },
  {
    id: 'astro3',
    category: 'Astronomy',
    icon: <Globe size={24} />,
    title: 'Galaxy Classifier',
    description: 'AI-powered morphological classification of real galaxies using SDSS imagery and vision models.',
    difficulty: 'Beginner',
    color: '#7c3aed',
    href: '/tools/galaxy-classifier',
  },
  {
    id: 'cosm1',
    category: 'Cosmology',
    icon: <Zap size={24} />,
    title: 'Universe Digital Twin',
    description: '3D visualization of 1500+ real galaxies from astronomical surveys — explore the cosmic web.',
    difficulty: 'Beginner',
    color: '#f59e0b',
    href: '/tools/universe-twin',
  },
  {
    id: 'cosm2',
    category: 'Cosmology',
    icon: <Shield size={24} />,
    title: 'Dark Matter Mapper',
    description: 'Machine learning for weak gravitational lensing analysis and dark matter distribution.',
    difficulty: 'Advanced',
    color: '#f59e0b',
  },
  {
    id: 'quant1',
    category: 'Quantum',
    icon: <Cpu size={24} />,
    title: 'Quantum Circuit Optimizer',
    description: 'AI for quantum circuit design, optimization, and error correction.',
    difficulty: 'Advanced',
    color: '#00d4ff',
  },
  {
    id: 'quant2',
    category: 'Quantum',
    icon: <Atom size={24} />,
    title: 'Quantum State Simulator',
    description: 'Neural network quantum state representation for many-body systems.',
    difficulty: 'Advanced',
    color: '#00d4ff',
  },
  {
    id: 'comm1',
    category: 'Communications',
    icon: <Wifi size={24} />,
    title: 'SatNet Optimizer',
    description: 'Real-time satellite constellation coverage analysis with live TLE data — Starlink, GPS, Galileo, and more.',
    difficulty: 'Beginner',
    color: '#7c3aed',
    href: '/tools/satnet-optimizer',
  },
  {
    id: 'comm2',
    category: 'Communications',
    icon: <Activity size={24} />,
    title: 'Interference Detector',
    description: 'AI for space communication interference detection and mitigation.',
    difficulty: 'Intermediate',
    color: '#7c3aed',
  },
  {
    id: 'space1',
    category: 'Space Tech',
    icon: <Satellite size={24} />,
    title: 'AI Space Navigator',
    description: 'AI-powered interplanetary flight planner with cinematic 3D animated space travel.',
    difficulty: 'Intermediate',
    color: '#10b981',
    href: '/tools/space-navigator',
  },
  {
    id: 'space2',
    category: 'Space Tech',
    icon: <Rocket size={24} />,
    title: 'Debris Predictor',
    description: 'Orbital debris tracking and collision prediction using ML.',
    difficulty: 'Intermediate',
    color: '#10b981',
    href: '/tools/debris-predictor',
  },
  {
    id: 'space3',
    category: 'Space Tech',
    icon: <Sparkles size={24} />,
    title: 'Mission Planning Assistant',
    description: 'LLM-powered space mission planning and scheduling optimizer.',
    difficulty: 'Beginner',
    color: '#10b981',
    href: '/tools/mission-planner',
  },
  {
    id: 'space4',
    category: 'Space Tech',
    icon: <Satellite size={24} />,
    title: 'Satellite Tracker',
    description: 'Real-time 3D satellite tracking',
    difficulty: 'Beginner',
    color: '#10b981',
    href: '/tools/satellite-tracker',
  },
  {
    id: 'space5',
    category: 'Space Tech',
    icon: <Globe size={24} />,
    title: 'NASA Dashboard',
    description: 'AI-powered space analytics: asteroids, satellites, space weather, exoplanets, and Mars weather in one place.',
    difficulty: 'Beginner',
    color: '#1e90ff',
    href: '/tools/nasa-dashboard',
  },
  {
    id: 'space6',
    category: 'Space Tech',
    icon: <Globe size={24} />,
    title: 'World Space Intelligence',
    description: 'Live dashboard covering NASA, ESA, ISRO, CNSA, JAXA, CNES, and Roscosmos — news, missions, rockets, and satellites.',
    difficulty: 'Beginner',
    color: '#10b981',
    href: '/tools/space-agencies',
  },
];

const categories = ['All', 'Aerospace', 'Astronomy', 'Cosmology', 'Quantum', 'Communications', 'Space Tech'];

export default function ProductsPage() {
  return (
    <div style={{ paddingTop: '72px' }}>
      <section style={{
        background: 'linear-gradient(180deg, var(--bg-secondary) 0%, var(--bg-primary) 100%)',
        padding: '80px 0 40px',
      }}>
        <div className="container">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <span className="badge badge-cyan" style={{ marginBottom: '16px' }}>AI Products</span>
            <h1 style={{
              fontSize: 'clamp(32px, 6vw, 52px)',
              fontWeight: 800,
              marginBottom: '16px',
            }}>
              Explore Our <span className="gradient-text">AI Tools</span>
            </h1>
            <p style={{
              fontSize: '18px',
              color: 'var(--text-secondary)',
              maxWidth: '600px',
              marginBottom: '40px',
            }}>
              Open-source AI tools for aerospace, astronomy, cosmology, quantum mechanics, 
              communications, and space technology. Free forever.
            </p>
          </motion.div>

          <div style={{
            display: 'flex',
            gap: '12px',
            flexWrap: 'wrap',
            marginBottom: '40px',
          }}>
            {categories.map((cat) => (
              <button
                key={cat}
                style={{
                  padding: '10px 20px',
                  borderRadius: '8px',
                  border: cat === 'All' ? '1px solid var(--accent-primary)' : '1px solid var(--border-color)',
                  background: cat === 'All' ? 'rgba(0, 212, 255, 0.1)' : 'var(--bg-card)',
                  color: cat === 'All' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  fontSize: '14px',
                  fontWeight: 500,
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                }}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section style={{ padding: '40px 0 100px' }}>
        <div className="container">
          <div className="grid grid-3">
            {products.map((product, index) => (
              <motion.div
                key={product.id}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: index * 0.05 }}
                style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '20px',
                  padding: '28px',
                  transition: 'all 0.3s ease',
                }}
              >
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  marginBottom: '20px',
                }}>
                  <div style={{
                    width: '52px',
                    height: '52px',
                    borderRadius: '14px',
                    background: `${product.color}15`,
                    border: `1px solid ${product.color}33`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: product.color,
                  }}>
                    {product.icon}
                  </div>
                  <span className={`badge ${product.difficulty === 'Beginner' ? 'badge-green' : product.difficulty === 'Intermediate' ? 'badge-purple' : 'badge-cyan'}`}>
                    {product.difficulty}
                  </span>
                </div>

                <span style={{
                  fontSize: '12px',
                  color: 'var(--text-muted)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                }}>
                  {product.category}
                </span>

                <h3 style={{
                  fontSize: '18px',
                  fontWeight: 600,
                  marginTop: '6px',
                  marginBottom: '10px',
                }}>
                  {product.title}
                </h3>

                <p style={{
                  fontSize: '14px',
                  color: 'var(--text-secondary)',
                  lineHeight: 1.6,
                  marginBottom: '20px',
                }}>
                  {product.description}
                </p>

                {(product as { href?: string }).href ? (
                  <Link href={(product as { href?: string }).href!} style={{
                    display: 'block',
                    width: '100%',
                    padding: '12px',
                    borderRadius: '10px',
                    background: '#10b981',
                    border: '1px solid #10b981',
                    color: 'white',
                    fontSize: '14px',
                    fontWeight: 500,
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                    textAlign: 'center',
                    textDecoration: 'none',
                  }}>
                    Launch Tool →
                  </Link>
                ) : (
                  <button style={{
                    width: '100%',
                    padding: '12px',
                    borderRadius: '10px',
                    background: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-color)',
                    color: 'var(--text-primary)',
                    fontSize: '14px',
                    fontWeight: 500,
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                  }}>
                    Launch Tool →
                  </button>
                )}
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <section style={{
        background: 'var(--bg-secondary)',
        padding: '80px 0',
        borderTop: '1px solid var(--border-color)',
      }}>
        <div className="container" style={{ textAlign: 'center' }}>
          <h2 style={{ fontSize: '28px', fontWeight: 700, marginBottom: '16px' }}>
            Need a Custom AI Solution?
          </h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '24px', maxWidth: '500px', margin: '0 auto 24px' }}>
            Contact us for custom AI development partnerships with universities and research institutions.
          </p>
          <a href="/about#contact" className="btn btn-primary">
            Get in Touch
          </a>
        </div>
      </section>
    </div>
  );
}
