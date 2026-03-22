'use client';

import { motion } from 'framer-motion';
import { Users, MessageCircle, Calendar, Award, Globe, Github, Disc, Linkedin, Mail, ChevronRight } from 'lucide-react';

const events = [
  {
    title: 'QuarkOrbit AI Summit 2026',
    date: 'June 15-18, 2026',
    type: 'Conference',
    location: 'Virtual + Cambridge, MA',
    attendees: '500+',
  },
  {
    title: 'Weekly Research Seminar',
    date: 'Every Wednesday',
    type: 'Seminar',
    location: 'Online',
    attendees: '200+',
  },
  {
    title: 'AI for Space Hackathon',
    date: 'April 20-22, 2026',
    type: 'Hackathon',
    location: 'Global (Online)',
    attendees: '1000+',
  },
  {
    title: 'Summer School 2026',
    date: 'July 1-14, 2026',
    type: 'Program',
    location: 'TBD',
    attendees: '50',
  },
];

const programs = [
  {
    title: 'Research Fellowship',
    description: 'Full-time research positions for PhDs and postdocs',
    spots: '12/year',
    deadline: 'March 31',
  },
  {
    title: 'Student Internship',
    description: 'Summer internships for undergraduate and graduate students',
    spots: '24/year',
    deadline: 'April 15',
  },
  {
    title: 'Visiting Researcher',
    description: 'Short-term research visits for academics',
    spots: 'Unlimited',
    deadline: 'Rolling',
  },
];

const team = [
  { name: 'Dr. Sarah Chen', role: 'Executive Director', domain: 'AI Research' },
  { name: 'Prof. James Wilson', role: 'Research Director', domain: 'Astrophysics' },
  { name: 'Dr. Maya Patel', role: 'CTO', domain: 'Quantum Computing' },
  { name: 'Dr. Alex Rivera', role: 'Head of Education', domain: 'Machine Learning' },
];

export default function CommunityPage() {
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
            <span className="badge badge-cyan" style={{ marginBottom: '16px' }}>Community</span>
            <h1 style={{
              fontSize: 'clamp(32px, 6vw, 52px)',
              fontWeight: 800,
              marginBottom: '16px',
            }}>
              Join the <span className="gradient-text">QuarkOrbit</span> Community
            </h1>
            <p style={{
              fontSize: '18px',
              color: 'var(--text-secondary)',
              maxWidth: '600px',
              marginBottom: '40px',
            }}>
              Connect with 12,000+ researchers, engineers, and space enthusiasts from around the world.
            </p>
          </motion.div>

          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
            <a href="#" className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Disc size={18} /> Join Discord
            </a>
            <a href="#" className="btn btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Github size={18} /> GitHub
            </a>
            <a href="#" className="btn btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Linkedin size={18} /> LinkedIn
            </a>
          </div>
        </div>
      </section>

      <section style={{ padding: '60px 0' }}>
        <div className="container">
          <h2 style={{ fontSize: '24px', fontWeight: 700, marginBottom: '24px' }}>Upcoming Events</h2>
          <div className="grid grid-2">
            {events.map((event, index) => (
              <motion.div
                key={event.title}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: index * 0.1 }}
                style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '20px',
                  padding: '28px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
                  <span className="badge badge-purple">{event.type}</span>
                  <span style={{ color: 'var(--text-muted)', fontSize: '13px' }}>{event.date}</span>
                </div>
                <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '8px' }}>{event.title}</h3>
                <div style={{ display: 'flex', gap: '20px', color: 'var(--text-secondary)', fontSize: '14px' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Globe size={14} /> {event.location}
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Users size={14} /> {event.attendees}
                  </span>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <section style={{ padding: '60px 0', background: 'var(--bg-secondary)' }}>
        <div className="container">
          <h2 style={{ fontSize: '24px', fontWeight: 700, marginBottom: '24px' }}>Programs & Opportunities</h2>
          <div className="grid grid-3">
            {programs.map((program, index) => (
              <motion.div
                key={program.title}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: index * 0.1 }}
                style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '20px',
                  padding: '28px',
                }}
              >
                <Award size={28} color="var(--accent-primary)" style={{ marginBottom: '16px' }} />
                <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '8px' }}>{program.title}</h3>
                <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '16px' }}>
                  {program.description}
                </p>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: 'var(--text-muted)' }}>
                  <span>{program.spots} spots</span>
                  <span>Deadline: {program.deadline}</span>
                </div>
                <button style={{
                  width: '100%',
                  marginTop: '16px',
                  padding: '12px',
                  borderRadius: '10px',
                  background: 'var(--bg-tertiary)',
                  border: '1px solid var(--border-color)',
                  color: 'var(--text-primary)',
                  fontSize: '14px',
                  fontWeight: 500,
                  cursor: 'pointer',
                }}>
                  Apply Now
                </button>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <section style={{ padding: '80px 0' }}>
        <div className="container">
          <h2 style={{ fontSize: '24px', fontWeight: 700, marginBottom: '24px' }}>Featured Community Members</h2>
          <div className="grid grid-4">
            {team.map((member, index) => (
              <motion.div
                key={member.name}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: index * 0.1 }}
                style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '16px',
                  padding: '24px',
                  textAlign: 'center',
                }}
              >
                <div style={{
                  width: '64px',
                  height: '64px',
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                  margin: '0 auto 16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '24px',
                  fontWeight: 700,
                  color: 'white',
                }}>
                  {member.name.split(' ').map(n => n[0]).join('')}
                </div>
                <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '4px' }}>{member.name}</h3>
                <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>{member.role}</p>
                <span className="badge badge-cyan" style={{ marginTop: '12px' }}>{member.domain}</span>
              </motion.div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
