'use client';

import { motion } from 'framer-motion';
import { BookOpen, Video, GraduationCap, Calendar, ChevronRight, Play, Clock, Users } from 'lucide-react';

const courses = [
  {
    title: 'AI for Space Exploration',
    description: 'Learn how AI is revolutionizing space missions, from autonomous navigation to planetary rovers.',
    level: 'Intermediate',
    duration: '8 weeks',
    students: 3420,
    thumbnail: '🚀',
  },
  {
    title: 'Quantum Machine Learning Fundamentals',
    description: 'Introduction to quantum computing concepts and their intersection with machine learning.',
    level: 'Beginner',
    duration: '6 weeks',
    students: 2180,
    thumbnail: '⚛️',
  },
  {
    title: 'Deep Learning for Astronomy',
    description: 'Apply deep learning techniques to analyze astronomical data and discover celestial objects.',
    level: 'Advanced',
    duration: '10 weeks',
    students: 1560,
    thumbnail: '🔭',
  },
  {
    title: 'Satellite Communications with AI',
    description: 'Design and optimize satellite communication systems using artificial intelligence.',
    level: 'Intermediate',
    duration: '8 weeks',
    students: 980,
    thumbnail: '🛰️',
  },
  {
    title: 'Cosmological Simulations with AI',
    description: 'Build AI-powered simulations of cosmic structure formation and evolution.',
    level: 'Advanced',
    duration: '12 weeks',
    students: 720,
    thumbnail: '🌌',
  },
  {
    title: 'Aerospace Design with Machine Learning',
    description: 'Use ML for aerodynamic optimization and aircraft design automation.',
    level: 'Intermediate',
    duration: '8 weeks',
    students: 1890,
    thumbnail: '✈️',
  },
];

const workshops = [
  {
    title: 'Building Your First AI Model for Space',
    date: 'Every Saturday',
    attendees: 500,
    type: 'Live Workshop',
  },
  {
    title: 'Quantum Computing for Beginners',
    date: 'Monthly',
    attendees: 300,
    type: 'Workshop',
  },
  {
    title: 'AI in Aerospace: Industry Perspectives',
    date: 'Quarterly',
    attendees: 200,
    type: 'Panel',
  },
];

export default function EducationPage() {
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
            <span className="badge badge-green" style={{ marginBottom: '16px' }}>Education</span>
            <h1 style={{
              fontSize: 'clamp(32px, 6vw, 52px)',
              fontWeight: 800,
              marginBottom: '16px',
            }}>
              Learn <span className="gradient-text">AI for Space</span>
            </h1>
            <p style={{
              fontSize: '18px',
              color: 'var(--text-secondary)',
              maxWidth: '600px',
              marginBottom: '40px',
            }}>
              Free courses, tutorials, and workshops to help you master AI in aerospace, astronomy, and space technology.
            </p>
          </motion.div>
        </div>
      </section>

      <section style={{ padding: '40px 0 60px' }}>
        <div className="container">
          <h2 style={{ fontSize: '24px', fontWeight: 700, marginBottom: '24px' }}>Featured Courses</h2>
          <div className="grid grid-3">
            {courses.map((course, index) => (
              <motion.div
                key={course.title}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: index * 0.1 }}
                style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '20px',
                  overflow: 'hidden',
                }}
              >
                <div style={{
                  height: '140px',
                  background: 'linear-gradient(135deg, var(--accent-primary)22, var(--accent-secondary)22)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '48px',
                }}>
                  {course.thumbnail}
                </div>
                <div style={{ padding: '24px' }}>
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '12px',
                  }}>
                    <span className={`badge ${course.level === 'Beginner' ? 'badge-green' : course.level === 'Intermediate' ? 'badge-purple' : 'badge-cyan'}`}>
                      {course.level}
                    </span>
                    <span style={{ color: 'var(--text-muted)', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Clock size={14} /> {course.duration}
                    </span>
                  </div>
                  <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '8px' }}>{course.title}</h3>
                  <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '16px', lineHeight: 1.5 }}>
                    {course.description}
                  </p>
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingTop: '16px',
                    borderTop: '1px solid var(--border-color)',
                  }}>
                    <span style={{ color: 'var(--text-muted)', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Users size={14} /> {course.students.toLocaleString()} students
                    </span>
                    <button style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--accent-primary)',
                      fontSize: '14px',
                      fontWeight: 500,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}>
                      Start <ChevronRight size={16} />
                    </button>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <section style={{ padding: '60px 0', background: 'var(--bg-secondary)' }}>
        <div className="container">
          <h2 style={{ fontSize: '24px', fontWeight: 700, marginBottom: '24px' }}>Upcoming Workshops</h2>
          <div className="grid grid-3">
            {workshops.map((workshop, index) => (
              <motion.div
                key={workshop.title}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: index * 0.1 }}
                style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '16px',
                  padding: '24px',
                }}
              >
                <span className="badge badge-cyan" style={{ marginBottom: '12px' }}>{workshop.type}</span>
                <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '8px' }}>{workshop.title}</h3>
                <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '12px' }}>
                  {workshop.date}
                </p>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)', fontSize: '13px' }}>
                  <Users size={14} /> {workshop.attendees} attendees
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <section style={{ padding: '80px 0' }}>
        <div className="container">
          <div style={{
            background: 'linear-gradient(135deg, var(--accent-primary)15, var(--accent-secondary)15)',
            border: '1px solid var(--border-color)',
            borderRadius: '24px',
            padding: '60px',
            textAlign: 'center',
          }}>
            <GraduationCap size={48} color="var(--accent-primary)" style={{ marginBottom: '20px' }} />
            <h2 style={{ fontSize: '28px', fontWeight: 700, marginBottom: '12px' }}>Summer School 2026</h2>
            <p style={{ color: 'var(--text-secondary)', maxWidth: '500px', margin: '0 auto 24px' }}>
              Join our intensive 2-week AI for Space program. Applications open now for students and researchers.
            </p>
            <a href="/community#summer" className="btn btn-primary">
              Apply Now
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
