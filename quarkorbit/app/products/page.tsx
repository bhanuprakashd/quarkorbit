'use client';

import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { Rocket, Telescope, Atom, Wifi, Satellite, Wind, Sparkles, Zap, Activity, Globe, Cpu, Shield, Sun, Orbit, Radio, Signal, Plane, Crosshair, Newspaper, FlaskConical, Star, Circle, Eye, Layers, Expand, Search, X } from 'lucide-react';

const products = [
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
    difficulty: 'Intermediate',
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
    id: 'comm1',
    category: 'Communications',
    icon: <Wifi size={24} />,
    title: 'Satellite Coverage Analyzer',
    description: 'See what\'s overhead from any location — real-time satellite visibility, signal quality, and 24h coverage timelines for 7 constellations.',
    difficulty: 'Beginner',
    color: '#7c3aed',
    href: '/tools/satnet-optimizer',
  },
  {
    id: 'comm2',
    category: 'Communications',
    icon: <Radio size={24} />,
    title: 'DSN Live',
    description: 'Real-time NASA Deep Space Network — see which antennas are talking to spacecraft right now with AI narration.',
    difficulty: 'Beginner',
    color: '#00d4ff',
    href: '/tools/dsn-live',
  },
  {
    id: 'comm3',
    category: 'Communications',
    icon: <Signal size={24} />,
    title: 'Link Budget Calculator',
    description: 'Calculate satellite communication feasibility — EIRP, path loss, Eb/No, and margin with AI-powered natural language input.',
    difficulty: 'Advanced',
    color: '#06b6d4',
    href: '/tools/link-budget',
  },
  {
    id: 'comm4',
    category: 'Communications',
    icon: <Zap size={24} />,
    title: 'Space Weather Comms Impact',
    description: 'See how current solar activity affects each frequency band — from HF blackouts to Ka-band rain fade.',
    difficulty: 'Intermediate',
    color: '#ef4444',
    href: '/tools/comms-impact',
  },
  {
    id: 'comm5',
    category: 'Communications',
    icon: <Satellite size={24} />,
    title: 'Communication Window Planner',
    description: 'Plan satellite contact windows — visibility passes, max elevation, and optimal scheduling for any ground station.',
    difficulty: 'Intermediate',
    color: '#22c55e',
    href: '/tools/comm-window',
  },
  {
    id: 'comm7',
    category: 'Communications',
    icon: <Activity size={24} />,
    title: 'RF Spectrum Visualizer',
    description: 'Interactive frequency allocation chart for space services — satellite, deep space, radio astronomy, and navigation bands.',
    difficulty: 'Intermediate',
    color: '#f59e0b',
    href: '/tools/rf-spectrum',
  },
  {
    id: 'comm8',
    category: 'Communications',
    icon: <Radio size={24} />,
    title: 'Doppler Shift Calculator',
    description: 'Calculate frequency drift for spacecraft tracking — Doppler curves for LEO passes, deep space, and lunar missions.',
    difficulty: 'Intermediate',
    color: '#8b5cf6',
    href: '/tools/doppler-calculator',
  },
  {
    id: 'comm9',
    category: 'Communications',
    icon: <Cpu size={24} />,
    title: 'Telemetry Decoder',
    description: 'Database of 30+ satellite beacon frequencies, modulation types, and protocols — AX.25, CCSDS, CubeSat formats.',
    difficulty: 'Advanced',
    color: '#06b6d4',
    href: '/tools/telemetry-decoder',
  },
  {
    id: 'comm10',
    category: 'Communications',
    icon: <Signal size={24} />,
    title: 'Antenna Design Assistant',
    description: 'Calculate antenna parameters — gain, beamwidth, effective area for dipole, Yagi, parabolic, helical, and patch antennas.',
    difficulty: 'Advanced',
    color: '#f97316',
    href: '/tools/antenna-designer',
  },
  {
    id: 'comm11',
    category: 'Communications',
    icon: <Shield size={24} />,
    title: 'QKD Simulator',
    description: 'Simulate BB84 quantum key distribution over satellite links — key rates, QBER, and protocol visualization.',
    difficulty: 'Advanced',
    color: '#ec4899',
    href: '/tools/qkd-simulator',
  },
  {
    id: 'comm12',
    category: 'Communications',
    icon: <Sparkles size={24} />,
    title: 'Optical Link Calculator',
    description: 'Laser communication link budgets — beam divergence, atmospheric turbulence, and data rates for NASA LCRD and ESA EDRS.',
    difficulty: 'Advanced',
    color: '#a855f7',
    href: '/tools/optical-link',
  },
  {
    id: 'comm13',
    category: 'Communications',
    icon: <Globe size={24} />,
    title: 'Interplanetary Internet (DTN)',
    description: 'Visualize delay-tolerant networking — how data travels across the solar system using store-and-forward relays.',
    difficulty: 'Intermediate',
    color: '#14b8a6',
    href: '/tools/dtn-visualizer',
  },
  {
    id: 'comm14',
    category: 'Communications',
    icon: <Satellite size={24} />,
    title: 'Constellation Coverage',
    description: 'Analyze satellite constellation coverage — Starlink, OneWeb, Iridium, GPS footprints, gaps, and optimal configurations.',
    difficulty: 'Advanced',
    color: '#3b82f6',
    href: '/tools/constellation-optimizer',
  },
  {
    id: 'comm15',
    category: 'Communications',
    icon: <Zap size={24} />,
    title: 'AI Signal Classifier',
    description: 'AI-powered radio signal identification — classify modulation, bandwidth, and source from signal characteristics.',
    difficulty: 'Advanced',
    color: '#f43f5e',
    href: '/tools/signal-classifier',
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
    difficulty: 'Intermediate',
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
    difficulty: 'Intermediate',
    color: '#1e90ff',
    href: '/tools/nasa-dashboard',
  },
  {
    id: 'space6',
    category: 'Space Tech',
    icon: <Globe size={24} />,
    title: 'World Space Intelligence',
    description: 'Live news from 27 organizations — space agencies, CERN, LIGO, ESO, JWST, observatories, SpaceX, and more.',
    difficulty: 'Intermediate',
    color: '#10b981',
    href: '/tools/space-agencies',
  },
  {
    id: 'space7',
    category: 'Space Tech',
    icon: <Sparkles size={24} />,
    title: 'AI Research for Space Tech',
    description: 'Latest AI agents, LLMs, research papers, GitHub repos, and Python tools at the intersection of AI and space science.',
    difficulty: 'Advanced',
    color: '#10b981',
    href: '/tools/ai-space-research',
  },
  {
    id: 'space8',
    category: 'Space Tech',
    icon: <Rocket size={24} />,
    title: 'Spacecraft Design Studio',
    description: 'Interactive 3D models of 53 rockets worldwide — PSLV, Falcon 9, Starship, Ariane 6, Long March, and more with full specs.',
    difficulty: 'Intermediate',
    color: '#3b82f6',
    href: '/tools/spacecraft-studio',
  },
  {
    id: 'astro4',
    category: 'Astronomy',
    icon: <Globe size={24} />,
    title: 'Exoplanet Transit Detector',
    description: 'Explore confirmed exoplanets, view real Kepler/TESS light curves, and detect planetary transits.',
    difficulty: 'Intermediate',
    color: '#8b5cf6',
    href: '/tools/exoplanet-transit',
  },
  {
    id: 'astro5',
    category: 'Astronomy',
    icon: <Sun size={24} />,
    title: 'Solar Observatory',
    description: 'Real-time Sun monitoring — SDO/SOHO imagery, space weather, active regions, and flare alerts.',
    difficulty: 'Beginner',
    color: '#f59e0b',
    href: '/tools/solar-observatory',
  },
  {
    id: 'cosm2',
    category: 'Cosmology',
    icon: <Activity size={24} />,
    title: 'Gravitational Wave Explorer',
    description: 'Explore 200+ detected black hole and neutron star mergers from LIGO/Virgo/KAGRA with mass plots and AI narratives.',
    difficulty: 'Beginner',
    color: '#7c3aed',
    href: '/tools/gravitational-waves',
  },
  {
    id: 'cosm3',
    category: 'Cosmology',
    icon: <Sun size={24} />,
    title: 'Space Weather Command Center',
    description: 'Real-time solar wind, aurora forecast, X-ray flux, geomagnetic storms — unified space weather intelligence.',
    difficulty: 'Beginner',
    color: '#f59e0b',
    href: '/tools/space-weather',
  },
  {
    id: 'cosm4',
    category: 'Cosmology',
    icon: <Shield size={24} />,
    title: 'Asteroid Threat Dashboard',
    description: 'NASA Sentry risk objects, close approaches, and real fireball events — impact probability and Torino scale ratings.',
    difficulty: 'Beginner',
    color: '#ef4444',
    href: '/tools/asteroid-threats',
  },
  {
    id: 'space9',
    category: 'Space Tech',
    icon: <Rocket size={24} />,
    title: 'Launch Mission Control',
    description: 'Live countdown to next launch, upcoming missions, rocket details, and launch site info from SpaceDevs.',
    difficulty: 'Beginner',
    color: '#10b981',
    href: '/tools/launch-tracker',
  },
  {
    id: 'phys1',
    category: 'Physics',
    icon: <Atom size={24} />,
    title: 'Nuclear Propulsion Lab',
    description: 'Compare 6 propulsion types — chemical to antimatter — for interplanetary missions with real physics calculations.',
    difficulty: 'Intermediate',
    color: '#7c3aed',
    href: '/tools/nuclear-propulsion',
  },
  {
    id: 'phys2',
    category: 'Physics',
    icon: <Globe size={24} />,
    title: 'Porkchop Plot Generator',
    description: 'Generate interplanetary transfer window charts — find optimal launch dates for Mars, Venus, Jupiter, and beyond.',
    difficulty: 'Advanced',
    color: '#3b82f6',
    href: '/tools/porkchop-plot',
  },
  {
    id: 'phys3',
    category: 'Physics',
    icon: <Shield size={24} />,
    title: 'Radiation Environment Calculator',
    description: 'Calculate space radiation doses for any mission — GCR, solar events, shielding effectiveness, and astronaut dose limits.',
    difficulty: 'Intermediate',
    color: '#22c55e',
    href: '/tools/radiation-calculator',
  },
  {
    id: 'space11',
    category: 'Space Tech',
    icon: <Sparkles size={24} />,
    title: "Tonight's Sky",
    description: 'Personalized nightly sky briefing — visible planets, Moon phase, meteor showers, ISS passes, and aurora probability.',
    difficulty: 'Beginner',
    color: '#6366f1',
    href: '/tools/tonights-sky',
  },
  {
    id: 'space10',
    category: 'Space Tech',
    icon: <Cpu size={24} />,
    title: 'AI Mission Architect',
    description: 'Describe a space mission in plain English — AI designs orbital mechanics, propulsion, power, and communications.',
    difficulty: 'Advanced',
    color: '#ec4899',
    href: '/tools/mission-architect',
  },
  // ── Defense & Aerospace Intelligence ──
  {
    id: 'defense1',
    category: 'Defense & Aerospace',
    icon: <Plane size={24} />,
    title: 'Military Aircraft Tracker',
    description: 'Live military aircraft tracking via OpenSky Network — filter by ICAO hex ranges, callsign patterns, and origin country.',
    difficulty: 'Intermediate',
    color: '#dc2626',
    href: '/tools/military-aircraft',
  },
  {
    id: 'defense2',
    category: 'Defense & Aerospace',
    icon: <Crosshair size={24} />,
    title: 'Conflict & Strike Monitor',
    description: 'Real-time conflict events from ACLED, thermal anomaly detection from NASA FIRMS, and geopolitical news aggregation.',
    difficulty: 'Advanced',
    color: '#ea580c',
    href: '/tools/conflict-monitor',
  },
  {
    id: 'defense3',
    category: 'Defense & Aerospace',
    icon: <Newspaper size={24} />,
    title: 'Defense News Intelligence',
    description: 'Aggregated live feeds from Breaking Defense, The War Zone, Defense News, RUSI, SIPRI, NATO, and more.',
    difficulty: 'Beginner',
    color: '#2563eb',
    href: '/tools/defense-news',
  },
  // ── Astrophysics (AI-Powered) ──
  {
    id: 'astro-phys1',
    category: 'Astrophysics',
    icon: <FlaskConical size={24} />,
    title: 'AI Spectroscopy Lab',
    description: 'Real SDSS stellar & galaxy spectra with AI compositional analysis — redshifts, color indices, temperature derivation.',
    difficulty: 'Advanced',
    color: '#06b6d4',
    href: '/tools/spectroscopy-lab',
  },
  {
    id: 'astro-phys2',
    category: 'Astrophysics',
    icon: <Sparkles size={24} />,
    title: 'Supernova Tracker',
    description: 'Real-time supernova catalog from the Open Supernova Catalog with AI type classification and progenitor analysis.',
    difficulty: 'Advanced',
    color: '#f97316',
    href: '/tools/supernova-tracker',
  },
  {
    id: 'astro-phys3',
    category: 'Astrophysics',
    icon: <Radio size={24} />,
    title: 'Pulsar Timing Lab',
    description: 'ATNF pulsar catalog with spin-down physics, death line analysis, magnetic field calculations, and P-Pdot diagrams.',
    difficulty: 'Advanced',
    color: '#3b82f6',
    href: '/tools/pulsar-lab',
  },
  {
    id: 'astro-phys4',
    category: 'Astrophysics',
    icon: <Zap size={24} />,
    title: 'Gamma Ray Burst Command',
    description: 'HEASARC Fermi GRB catalog with AI short/long classification, T90 histograms, and afterglow prediction.',
    difficulty: 'Advanced',
    color: '#ef4444',
    href: '/tools/grb-command',
  },
  {
    id: 'astro-phys5',
    category: 'Astrophysics',
    icon: <Circle size={24} />,
    title: 'Black Hole Atlas',
    description: 'Comprehensive catalog — X-ray binaries, merger remnants, AGN — with Schwarzschild radius and Hawking temperature.',
    difficulty: 'Advanced',
    color: '#7c3aed',
    href: '/tools/black-hole-atlas',
  },
  {
    id: 'astro-phys6',
    category: 'Astrophysics',
    icon: <Star size={24} />,
    title: 'Variable Star Observatory',
    description: 'AAVSO variable stars with AI period detection, variability classification, and period-amplitude diagrams.',
    difficulty: 'Intermediate',
    color: '#eab308',
    href: '/tools/variable-stars',
  },
  {
    id: 'astro-phys7',
    category: 'Astrophysics',
    icon: <Eye size={24} />,
    title: 'Gravitational Lensing Lab',
    description: 'Einstein ring calculator and known lens catalog — magnification profiles, image positions, time delays.',
    difficulty: 'Advanced',
    color: '#6366f1',
    href: '/tools/lensing-lab',
  },
  {
    id: 'astro-phys8',
    category: 'Astrophysics',
    icon: <Sun size={24} />,
    title: 'Stellar Evolution Engine',
    description: 'Real SIMBAD star data on an interactive HR diagram — lifecycle prediction, stellar fate, remnant determination.',
    difficulty: 'Advanced',
    color: '#f59e0b',
    href: '/tools/stellar-evolution',
  },
  {
    id: 'astro-phys9',
    category: 'Astrophysics',
    icon: <Layers size={24} />,
    title: 'Multi-Messenger Hub',
    description: 'Unified gravitational wave, electromagnetic, neutrino & cosmic ray correlation — the first public multi-messenger dashboard.',
    difficulty: 'Advanced',
    color: '#8b5cf6',
    href: '/tools/multi-messenger',
  },
  {
    id: 'astro-phys10',
    category: 'Astrophysics',
    icon: <Expand size={24} />,
    title: 'Dark Energy Survey',
    description: 'Type Ia supernova Hubble diagram proving cosmic acceleration — measure H₀ and dark energy parameters from real data.',
    difficulty: 'Advanced',
    color: '#10b981',
    href: '/tools/dark-energy',
  },
];

const categories = ['All', 'Astronomy', 'Cosmology', 'Astrophysics', 'Communications', 'Space Tech', 'Physics', 'Defense & Aerospace'];

export default function ProductsPage() {
  const [activeCategory, setActiveCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const filtered = useMemo(() => {
    let results = activeCategory === 'All' ? products : products.filter(p => p.category === activeCategory);
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      results = results.filter(p =>
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    }
    return results;
  }, [activeCategory, searchQuery]);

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
            <span className="badge badge-cyan" style={{ marginBottom: '16px' }}>AI Tools</span>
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
              marginBottom: '24px',
            }}>
              {products.length}+ open-source AI tools for aerospace, astronomy, cosmology, quantum mechanics,
              communications, and space technology. Free forever.
            </p>
          </motion.div>

          <div style={{
            position: 'relative',
            maxWidth: '480px',
            marginBottom: '24px',
          }}>
            <Search size={18} style={{
              position: 'absolute',
              left: '14px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-muted)',
              pointerEvents: 'none',
            }} />
            <input
              type="text"
              placeholder="Search tools... e.g. pulsar, lensing, satellite"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '12px 40px 12px 42px',
                borderRadius: '10px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-card)',
                color: 'var(--text-primary)',
                fontSize: '15px',
                outline: 'none',
                transition: 'border-color 0.2s ease',
              }}
              onFocus={(e) => e.currentTarget.style.borderColor = 'var(--accent-primary)'}
              onBlur={(e) => e.currentTarget.style.borderColor = 'var(--border-color)'}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                style={{
                  position: 'absolute',
                  right: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: '4px',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <X size={16} />
              </button>
            )}
          </div>

          <div style={{
            display: 'flex',
            gap: '10px',
            flexWrap: 'wrap',
            marginBottom: '16px',
            alignItems: 'center',
          }}>
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                style={{
                  padding: '10px 20px',
                  borderRadius: '8px',
                  border: cat === activeCategory ? '1px solid var(--accent-primary)' : '1px solid var(--border-color)',
                  background: cat === activeCategory ? 'rgba(0, 212, 255, 0.1)' : 'var(--bg-card)',
                  color: cat === activeCategory ? 'var(--accent-primary)' : 'var(--text-secondary)',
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
          <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '8px' }}>
            Showing {filtered.length} of {products.length} tools
            {searchQuery && <> matching &quot;{searchQuery}&quot;</>}
          </div>
        </div>
      </section>

      <section style={{ padding: '40px 0 100px' }}>
        <div className="container">
          {filtered.length === 0 ? (
            <div style={{
              textAlign: 'center',
              padding: '80px 20px',
              color: 'var(--text-muted)',
            }}>
              <Search size={48} style={{ marginBottom: '16px', opacity: 0.3 }} />
              <p style={{ fontSize: '18px', marginBottom: '8px', color: 'var(--text-secondary)' }}>
                No tools found
              </p>
              <p style={{ fontSize: '14px' }}>
                Try a different search term or category
              </p>
            </div>
          ) : (
          <div className="grid grid-3">
            {filtered.map((product, index) => (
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
                  display: 'flex',
                  flexDirection: 'column',
                  minHeight: '280px',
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
                  fontSize: '17px',
                  fontWeight: 600,
                  marginTop: '6px',
                  marginBottom: '10px',
                  lineHeight: 1.3,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}>
                  {product.title}
                </h3>

                <p style={{
                  fontSize: '13px',
                  color: 'var(--text-secondary)',
                  lineHeight: 1.6,
                  marginBottom: '20px',
                  flex: 1,
                  overflow: 'hidden',
                  display: '-webkit-box',
                  WebkitLineClamp: 3,
                  WebkitBoxOrient: 'vertical' as const,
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
          )}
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
