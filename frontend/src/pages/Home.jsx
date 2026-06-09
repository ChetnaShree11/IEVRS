import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../components/AuthProvider'
import { motion } from 'framer-motion'
import {
  Activity,
  Ambulance,
  ArrowRight,
  ChevronRight,
  Globe,
  LayoutDashboard,
  MapPin,
  Radio,
  Route,
  Shield,
  Siren,
  Wifi,
  Zap,
} from 'lucide-react'
import { getStats } from '../services/api'

const fadeUp = (delay = 0) => ({
  initial: { opacity: 0, y: 30 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] } },
})

const stagger = {
  animate: { transition: { staggerChildren: 0.12 } },
}

const FEATURES = [
  {
    icon: Route,
    title: 'OSRM Routing',
    desc: 'Optimal route planning with turn-by-turn navigation and ETA estimation via OpenStreetMap.',
    color: 'var(--accent-orange)',
  },
  {
    icon: Radio,
    title: 'Live WebSocket',
    desc: 'Sub-second real-time updates to driver and admin dashboards through persistent connections.',
    color: 'var(--accent-blue)',
  },
  {
    icon: Shield,
    title: 'Junction Clearance',
    desc: 'Automatic corridor clearing along the emergency route for approaching vehicles.',
    color: 'var(--accent-green)',
  },
  {
    icon: Globe,
    title: 'Jammu City Map',
    desc: '12 monitored junctions across the city with live map visualization and route overlays.',
    color: 'var(--accent-cyan)',
  },
]

function LiveStatPill({ icon: Icon, label, value, color }) {
  return (
    <div className="live-stat">
      <div className="live-stat-icon" style={{ background: `${color}18`, border: `1px solid ${color}30` }}>
        <Icon size={16} color={color} />
      </div>
      <div>
        <div className="live-stat-value" style={{ color }}>{value ?? '—'}</div>
        <div className="live-stat-label">{label}</div>
      </div>
    </div>
  )
}

export default function HomePage() {
  const [stats, setStats] = useState(null)
  const { requireAuth, isAuthenticated, currentUser } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    getStats().then(res => setStats(res.data)).catch(() => {})
    const id = setInterval(() => {
      getStats().then(res => setStats(res.data)).catch(() => {})
    }, 10000)
    return () => clearInterval(id)
  }, [])

  return (
    <div className="home-page">
      {/* ── Hero ────────────────────────────────────────────── */}
      <section className="hero">
        <div className="hero-glow" />
        <div className="hero-glow-2" />

        <motion.div className="hero-content" {...stagger} initial="initial" animate="animate">
          <motion.div className="hero-badge" {...fadeUp(0)}>
            <Siren size={14} color="var(--accent-red)" />
            <span>Intelligent Response System</span>
          </motion.div>

          <motion.h1 className="hero-title" {...fadeUp(0.1)}>
            <span className="gradient-text">Intelligent Emergency</span>
            <br />
            Vehicle Routing System
          </motion.h1>

          <motion.p className="hero-desc" {...fadeUp(0.2)}>
            Optimal routing, real-time tracking, and coordinated junction clearance
            for emergency vehicles across Jammu City — powered by live GPS tracking.
          </motion.p>

          <motion.div className="hero-actions" {...fadeUp(0.3)}>
            {(!currentUser || currentUser.role === 'driver') && (
              <Link to="/driver" onClick={(e) => { if (!isAuthenticated('driver')) { e.preventDefault(); requireAuth('driver', '/driver') } }} className="btn btn-primary btn-lg" id="hero-driver-btn">
                <Ambulance size={20} />
                Driver Console
                {currentUser && <ArrowRight size={16} />}
              </Link>
            )}
            {(!currentUser || currentUser.role === 'admin') && (
              <Link to="/admin" onClick={(e) => { if (!isAuthenticated('admin')) { e.preventDefault(); requireAuth('admin', '/admin') } }} className="btn btn-secondary btn-lg" id="hero-admin-btn">
                <LayoutDashboard size={20} />
                Admin Dashboard
                {currentUser && <ArrowRight size={16} />}
              </Link>
            )}
            <Link to="/demo" className="btn btn-secondary btn-lg" id="hero-demo-btn" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}>
              <Zap size={20} color="var(--accent-cyan)" />
              Demo Simulator
              <ArrowRight size={16} />
            </Link>
          </motion.div>

          <motion.div className="hero-live-bar" {...fadeUp(0.4)}>
            <div className="live-pulse-wrap">
              <span className="pulse-dot pulse-green" />
              <span className="live-label">System Live</span>
            </div>
            <div className="live-stats-row">
              <LiveStatPill icon={Ambulance} label="Vehicles" value={stats?.total_vehicles} color="var(--accent-red)" />
              <LiveStatPill icon={Activity} label="On Route" value={stats?.on_route} color="var(--accent-orange)" />
              <LiveStatPill icon={MapPin} label="Junctions" value={stats?.junctions_monitored} color="var(--accent-green)" />
              <LiveStatPill icon={Wifi} label="WS Clients" value={(stats?.connected_admins ?? 0) + (stats?.connected_vehicles ?? 0)} color="var(--accent-cyan)" />
            </div>
          </motion.div>
        </motion.div>
      </section>

      {/* ── Features ────────────────────────────────────────── */}
      <section className="features-section">
        <motion.div className="section-header" {...fadeUp()} whileInView="animate" viewport={{ once: true }}>
          <span className="section-chip">Core Capabilities</span>
          <h2>End-to-End Emergency Intelligence</h2>
          <p>From routing to corridor clearance — every module designed for sub-second emergency response.</p>
        </motion.div>

        <motion.div className="features-grid" initial="initial" whileInView="animate" viewport={{ once: true }} variants={stagger}>
          {FEATURES.map((f) => (
            <motion.div key={f.title} className="feature-card" {...fadeUp()}>
              <div className="feature-icon" style={{ background: `${f.color}12`, border: `1px solid ${f.color}25` }}>
                <f.icon size={22} color={f.color} />
              </div>
              <h3>{f.title}</h3>
              <p>{f.desc}</p>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* ── Architecture Summary ─────────────────────────── */}
      <section className="arch-section">
        <motion.div className="arch-inner" {...fadeUp()} whileInView="animate" viewport={{ once: true }}>
          <div className="arch-left">
            <span className="section-chip">System Architecture</span>
            <h2>Modular & Real-Time</h2>
            <p>
              Built on FastAPI with WebSocket push, SQLite persistence, OSRM routing,
              and a React + Leaflet frontend. Every module is decoupled and testable.
            </p>
            <div className="arch-stack">
              {['FastAPI', 'WebSocket', 'SQLAlchemy', 'OSRM', 'React', 'Leaflet', 'Vite'].map(t => (
                <span key={t} className="stack-chip">{t}</span>
              ))}
            </div>
          </div>
          <div className="arch-flow">
            <div className="flow-step">
              <Siren size={18} />
              <span>Vehicle Registers</span>
              <ChevronRight size={14} className="flow-arrow" />
            </div>
            <div className="flow-step">
              <Route size={18} />
              <span>Route Planned</span>
              <ChevronRight size={14} className="flow-arrow" />
            </div>
            <div className="flow-step">
              <Shield size={18} />
              <span>Corridor Cleared</span>
              <ChevronRight size={14} className="flow-arrow" />
            </div>
            <div className="flow-step flow-step--final">
              <Zap size={18} />
              <span>Admin Alerted</span>
            </div>
          </div>
        </motion.div>
      </section>

      {/* ── Footer ──────────────────────────────────────────── */}
      <footer className="home-footer">
        <div className="footer-inner">
          <div className="footer-brand">
            <Siren size={18} color="var(--accent-red)" />
            <span className="gradient-text" style={{ fontWeight: 800, fontSize: 18 }}>IEVRS</span>
          </div>
          <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>
            Intelligent Emergency Vehicle Routing System · Jammu City Prototype
          </span>
        </div>
      </footer>

      <style>{`
        .home-page {
          min-height: 100%;
          overflow-y: auto;
          overflow-x: hidden;
        }

        /* ── Hero ── */
        .hero {
          position: relative;
          padding: 80px 40px 60px;
          display: flex;
          justify-content: center;
          overflow: hidden;
        }
        .hero-glow {
          position: absolute;
          width: 600px;
          height: 600px;
          border-radius: 50%;
          background: radial-gradient(circle, rgba(255,59,59,0.12) 0%, transparent 70%);
          top: -200px;
          left: 50%;
          transform: translateX(-50%);
          pointer-events: none;
        }
        .hero-glow-2 {
          position: absolute;
          width: 400px;
          height: 400px;
          border-radius: 50%;
          background: radial-gradient(circle, rgba(41,121,255,0.08) 0%, transparent 70%);
          bottom: -100px;
          right: -100px;
          pointer-events: none;
        }
        .hero-content {
          max-width: 800px;
          text-align: center;
          position: relative;
          z-index: 1;
        }
        .hero-badge {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 6px 18px;
          border-radius: 99px;
          background: rgba(255,59,59,0.1);
          border: 1px solid rgba(255,59,59,0.2);
          font-size: 12px;
          font-weight: 600;
          color: var(--accent-red);
          margin-bottom: 28px;
          text-transform: uppercase;
          letter-spacing: 0.8px;
        }
        .hero-title {
          font-size: 52px;
          font-weight: 900;
          line-height: 1.1;
          letter-spacing: -2px;
          margin-bottom: 20px;
        }
        .hero-desc {
          font-size: 17px;
          color: var(--text-secondary);
          line-height: 1.7;
          max-width: 620px;
          margin: 0 auto 36px;
        }
        .hero-actions {
          display: flex;
          gap: 14px;
          justify-content: center;
          flex-wrap: wrap;
        }
        .hero-live-bar {
          margin-top: 52px;
          background: var(--bg-card);
          border: 1px solid var(--border);
          border-radius: var(--radius-xl);
          padding: 18px 28px;
        }
        .live-pulse-wrap {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 14px;
        }
        .live-label {
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.8px;
          color: var(--accent-green);
        }
        .live-stats-row {
          display: flex;
          gap: 20px;
          justify-content: center;
          flex-wrap: wrap;
        }
        .live-stat {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .live-stat-icon {
          padding: 6px;
          border-radius: 8px;
        }
        .live-stat-value {
          font-size: 18px;
          font-weight: 800;
          line-height: 1;
        }
        .live-stat-label {
          font-size: 10px;
          color: var(--text-muted);
          text-transform: uppercase;
          letter-spacing: 0.3px;
        }

        /* ── Features ── */
        .features-section {
          padding: 60px 40px 70px;
        }
        .section-header {
          text-align: center;
          margin-bottom: 48px;
        }
        .section-header h2 {
          font-size: 32px;
          font-weight: 800;
          letter-spacing: -1px;
          margin: 10px 0 12px;
        }
        .section-header p {
          font-size: 15px;
          color: var(--text-secondary);
          max-width: 500px;
          margin: 0 auto;
        }
        .section-chip {
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 1px;
          color: var(--accent-blue);
        }
        .features-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
          gap: 16px;
          max-width: 960px;
          margin: 0 auto;
        }
        .feature-card {
          background: var(--bg-card);
          border: 1px solid var(--border);
          border-radius: var(--radius-lg);
          padding: 24px;
          transition: border-color var(--trans-med), transform var(--trans-med);
        }
        .feature-card:hover {
          border-color: var(--border-med);
          transform: translateY(-3px);
        }
        .feature-icon {
          width: 44px;
          height: 44px;
          border-radius: 12px;
          display: flex;
          align-items: center;
          justify-content: center;
          margin-bottom: 16px;
        }
        .feature-card h3 {
          font-size: 16px;
          font-weight: 700;
          margin-bottom: 8px;
        }
        .feature-card p {
          font-size: 13px;
          color: var(--text-secondary);
          line-height: 1.6;
        }

        /* ── Arch ── */
        .arch-section {
          padding: 40px 40px 70px;
        }
        .arch-inner {
          max-width: 960px;
          margin: 0 auto;
          display: flex;
          gap: 48px;
          align-items: flex-start;
          background: var(--bg-card);
          border: 1px solid var(--border);
          border-radius: var(--radius-xl);
          padding: 36px;
        }
        .arch-left {
          flex: 1;
        }
        .arch-left h2 {
          font-size: 26px;
          font-weight: 800;
          letter-spacing: -0.5px;
          margin: 10px 0 12px;
        }
        .arch-left p {
          font-size: 14px;
          color: var(--text-secondary);
          line-height: 1.7;
          margin-bottom: 20px;
        }
        .arch-stack {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        }
        .stack-chip {
          padding: 4px 12px;
          border-radius: 6px;
          font-size: 11px;
          font-weight: 600;
          background: var(--bg-subtle);
          border: 1px solid var(--border);
          color: var(--text-secondary);
        }
        .arch-flow {
          display: flex;
          flex-direction: column;
          gap: 10px;
          min-width: 200px;
        }
        .flow-step {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 10px 14px;
          background: var(--bg-hover);
          border-radius: var(--radius-md);
          font-size: 13px;
          font-weight: 600;
          color: var(--text-secondary);
          border: 1px solid var(--border);
          position: relative;
        }
        .flow-step--final {
          background: rgba(255,59,59,0.08);
          border-color: rgba(255,59,59,0.2);
          color: var(--accent-red);
        }
        .flow-arrow {
          margin-left: auto;
          opacity: 0.3;
        }

        /* ── Footer ── */
        .home-footer {
          border-top: 1px solid var(--border);
          padding: 20px 40px;
        }
        .footer-inner {
          max-width: 960px;
          margin: 0 auto;
          display: flex;
          align-items: center;
          justify-content: space-between;
        }
        .footer-brand {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        @media (max-width: 768px) {
          .hero-title { font-size: 32px; letter-spacing: -1px; }
          .hero-desc { font-size: 15px; }
          .hero { padding: 48px 20px 40px; }
          .features-section, .arch-section { padding: 40px 20px; }
          .arch-inner { flex-direction: column; }
          .live-stats-row { gap: 12px; }
        }
      `}</style>
    </div>
  )
}
