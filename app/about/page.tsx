'use client';

import { motion } from 'framer-motion';
import { Rocket, Heart, Users, Globe, Award, Mail, MapPin, Briefcase } from 'lucide-react';

const stats = [
  { value: '2025', label: 'Founded' },
  { value: '50+', label: 'Researchers' },
  { value: '12K+', label: 'Community' },
  { value: '30+', label: 'Partners' },
];

const team = [
  {
    name: 'Dr. Sarah Chen',
    role: 'Executive Director',
    bio: 'Former NASA JPL researcher with 15+ years in AI for space. PhD from MIT.',
    image: 'SC',
  },
  {
    name: 'Prof. James Wilson',
    role: 'Research Director, Astrophysics',
    bio: 'Leading cosmologist from Caltech. Published 200+ papers on dark matter.',
    image: 'JW',
  },
  {
    name: 'Dr. Maya Patel',
    role: 'CTO',
    bio: 'Ex-Google Quantum AI. Building next-gen quantum ML systems.',
    image: 'MP',
  },
  {
    name: 'Dr. Alex Rivera',
    role: 'Head of Education',
    bio: 'Former professor at Stanford. democratizing AI education globally.',
    image: 'AR',
  },
  {
    name: 'Dr. Kevin O\'Brien',
    role: 'Head of Aerospace',
    bio: 'Ex-SpaceX principal engineer. Expert in autonomous flight systems.',
    image: 'KO',
  },
  {
    name: 'Dr. Lisa Zhang',
    role: 'Head of Communications',
    bio: 'Leading researcher in satellite networks and 6G communications.',
    image: 'LZ',
  },
];

const advisors = [
  { name: 'Dr. Michio Kaku', role: 'Futurist, City College' },
  { name: 'Prof. Lisa Randall', role: 'Physicist, Harvard' },
  { name: 'Dr. Pete Worden', role: 'Former NASA Ames Director' },
];

const partners = [
  'NASA', 'ESA', 'JPL', 'MIT', 'Stanford', 'Caltech', 'Flatiron Institute', 'Google Research'
];

export default function AboutPage() {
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
            <span className="badge badge-cyan" style={{ marginBottom: '16px' }}>About Us</span>
            <h1 style={{
              fontSize: 'clamp(32px, 6vw, 52px)',
              fontWeight: 800,
              marginBottom: '16px',
            }}>
              Advancing Space Science with <span className="gradient-text">Open AI</span>
            </h1>
            <p style={{
              fontSize: '18px',
              color: 'var(--text-secondary)',
              maxWidth: '700px',
              marginBottom: '40px',
            }}>
              QuarkOrbit is a non-profit research organization dedicated to building open AI tools 
              for aerospace, astronomy, cosmology, quantum mechanics, communications, and space technology.
            </p>
          </motion.div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: '40px',
            padding: '40px',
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
                  fontSize: 'clamp(32px, 5vw, 48px)',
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

      <section style={{ padding: '80px 0' }}>
        <div className="container">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '60px', alignItems: 'center' }}>
            <div>
              <h2 style={{ fontSize: '28px', fontWeight: 700, marginBottom: '20px' }}>Our Mission</h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '16px', lineHeight: 1.8, marginBottom: '20px' }}>
                We believe that AI has the potential to accelerate humanity&apos;s understanding of the universe 
                by orders of magnitude. Our mission is to democratize access to these powerful tools.
              </p>
              <p style={{ color: 'var(--text-secondary)', fontSize: '16px', lineHeight: 1.8 }}>
                As a non-profit, we publish all our research openly, build free tools for researchers and 
                students, and foster a global community of space and AI enthusiasts.
              </p>
            </div>
            <div style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '20px',
            }}>
              <div style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-color)',
                borderRadius: '20px',
                padding: '28px',
                textAlign: 'center',
              }}>
                <Rocket size={32} color="var(--accent-primary)" style={{ marginBottom: '12px' }} />
                <h3 style={{ fontSize: '18px', fontWeight: 600 }}>Open Source</h3>
                <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '8px' }}>
                  All tools free forever
                </p>
              </div>
              <div style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-color)',
                borderRadius: '20px',
                padding: '28px',
                textAlign: 'center',
              }}>
                <Heart size={32} color="var(--accent-secondary)" style={{ marginBottom: '12px' }} />
                <h3 style={{ fontSize: '18px', fontWeight: 600 }}>Non-Profit</h3>
                <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '8px' }}>
                  Powered by donations
                </p>
              </div>
              <div style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-color)',
                borderRadius: '20px',
                padding: '28px',
                textAlign: 'center',
              }}>
                <Globe size={32} color="var(--accent-tertiary)" style={{ marginBottom: '12px' }} />
                <h3 style={{ fontSize: '18px', fontWeight: 600 }}>Global</h3>
                <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '8px' }}>
                  Worldwide community
                </p>
              </div>
              <div style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-color)',
                borderRadius: '20px',
                padding: '28px',
                textAlign: 'center',
              }}>
                <Award size={32} color="var(--accent-warning)" style={{ marginBottom: '12px' }} />
                <h3 style={{ fontSize: '18px', fontWeight: 600 }}>Impact</h3>
                <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '8px' }}>
                  Real-world applications
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section style={{ padding: '80px 0', background: 'var(--bg-secondary)' }}>
        <div className="container">
          <h2 style={{ fontSize: '28px', fontWeight: 700, marginBottom: '40px', textAlign: 'center' }}>Our Team</h2>
          <div className="grid grid-3">
            {team.map((member, index) => (
              <motion.div
                key={member.name}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: index * 0.1 }}
                style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '20px',
                  padding: '28px',
                }}
              >
                <div style={{
                  width: '72px',
                  height: '72px',
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                  marginBottom: '20px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '24px',
                  fontWeight: 700,
                  color: 'white',
                }}>
                  {member.image}
                </div>
                <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '4px' }}>{member.name}</h3>
                <p style={{ color: 'var(--accent-primary)', fontSize: '14px', fontWeight: 500, marginBottom: '12px' }}>
                  {member.role}
                </p>
                <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  {member.bio}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <section style={{ padding: '80px 0' }}>
        <div className="container">
          <h2 style={{ fontSize: '28px', fontWeight: 700, marginBottom: '40px', textAlign: 'center' }}>Advisory Board</h2>
          <div style={{
            display: 'flex',
            justifyContent: 'center',
            gap: '40px',
            flexWrap: 'wrap',
          }}>
            {advisors.map((advisor, index) => (
              <div
                key={advisor.name}
                style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '16px',
                  padding: '24px 40px',
                  textAlign: 'center',
                }}
              >
                <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '4px' }}>{advisor.name}</h3>
                <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>{advisor.role}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section style={{ padding: '80px 0', background: 'var(--bg-secondary)' }}>
        <div className="container">
          <h2 style={{ fontSize: '24px', fontWeight: 700, marginBottom: '30px', textAlign: 'center' }}>Our Partners</h2>
          <div style={{
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            gap: '40px',
            flexWrap: 'wrap',
          }}>
            {partners.map((partner) => (
              <div
                key={partner}
                style={{
                  padding: '16px 24px',
                  background: 'var(--bg-card)',
                  borderRadius: '10px',
                  border: '1px solid var(--border-color)',
                  color: 'var(--text-secondary)',
                  fontWeight: 600,
                  fontSize: '16px',
                }}
              >
                {partner}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="contact" style={{ padding: '80px 0' }}>
        <div className="container">
          <div style={{
            background: 'linear-gradient(135deg, var(--accent-primary)15, var(--accent-secondary)15)',
            border: '1px solid var(--border-color)',
            borderRadius: '24px',
            padding: '60px',
            textAlign: 'center',
          }}>
            <Mail size={48} color="var(--accent-primary)" style={{ marginBottom: '20px' }} />
            <h2 style={{ fontSize: '28px', fontWeight: 700, marginBottom: '12px' }}>Get in Touch</h2>
            <p style={{ color: 'var(--text-secondary)', maxWidth: '500px', margin: '0 auto 24px' }}>
              Have questions? Want to collaborate? We&apos;d love to hear from you.
            </p>
            <a href="mailto:hello@quarkorbit.org" className="btn btn-primary">
              hello@quarkorbit.org
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
