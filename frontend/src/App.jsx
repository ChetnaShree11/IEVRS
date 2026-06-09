import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { BrowserRouter, Routes, Route, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import DriverPage from './pages/Driver'
import AdminPage  from './pages/Admin'
import HomePage   from './pages/Home'
import DemoPage   from './pages/DemoMode'
import { AuthProvider, useAuth } from './components/AuthProvider'
import { ThemeProvider, useTheme } from './components/ThemeProvider'
import ProtectedRoute from './components/ProtectedRoute'
import { Ambulance, Home, LayoutDashboard, LogOut, Siren, AlertTriangle } from 'lucide-react'
import LoginModal from './components/LoginModal'
import { getVehicle, cancelTrip } from './services/api'

function GlobalAuthModal() {
  const { authModal, closeAuthModal } = useAuth()
  const navigate = useNavigate()

  if (!authModal.isOpen) return null

  return (
    <LoginModal 
      role={authModal.role} 
      onClose={closeAuthModal}
      onSuccess={() => {
        closeAuthModal()
        if (authModal.target) {
          navigate(authModal.target)
        }
      }} 
    />
  )
}

function AuthNavLink({ to, role, className, children, ...props }) {
  const { isAuthenticated, requireAuth } = useAuth()
  
  const handleClick = (e) => {
    if (!isAuthenticated(role)) {
      e.preventDefault()
      requireAuth(role, to)
    }
  }

  return (
    <NavLink to={to} className={className} onClick={handleClick} {...props}>
      {children}
    </NavLink>
  )
}

function NavBar() {
  const location = useLocation()
  const navigate = useNavigate()
  const { currentUser, logout } = useAuth()
  const isHome = location.pathname === '/'

  const [logoutModalOpen, setLogoutModalOpen] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)

  useEffect(() => {
    if (logoutModalOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = 'unset'
    }
    return () => { document.body.style.overflow = 'unset' }
  }, [logoutModalOpen])

  const handleLogoutClick = async () => {
    if (currentUser?.role === 'driver') {
      try {
        const vehicleId = currentUser?.vehicle_id || 'AMB-001'
        const res = await getVehicle(vehicleId)
        if (res.data?.status === 'on_route') {
          setLogoutModalOpen(true)
          return
        }
      } catch (err) {}
    }
    doLogout()
  }

  const doLogout = () => {
    logout()
    navigate('/')
  }

  const confirmLogout = async () => {
    setIsProcessing(true)
    try {
      const vehicleId = currentUser?.vehicle_id || 'AMB-001'
      await cancelTrip(vehicleId)
    } catch(err) {}
    setIsProcessing(false)
    setLogoutModalOpen(false)
    doLogout()
  }

  const linkCls = ({ isActive }) =>
    `nav-link ${isActive ? 'nav-link--active' : ''}`

  return (
    <header className={`navbar ${isHome ? 'navbar--transparent' : ''}`}>
      <NavLink to="/" className="navbar-brand" style={{ textDecoration: 'none' }}>
        <Siren size={22} color="var(--accent-red)" strokeWidth={2.5} />
        <span className="navbar-title">
          <span className="gradient-text">IEVRS</span>
        </span>
        <span className="navbar-sub">Emergency Routing System</span>
      </NavLink>

      <nav className="navbar-nav">
        <NavLink to="/" end className={linkCls} id="nav-home">
          <Home size={16} />
          Home
        </NavLink>
        {(!currentUser || currentUser.role === 'driver') && (
          <AuthNavLink to="/driver" role="driver" className={linkCls} id="nav-driver">
            <Ambulance size={16} />
            Driver
          </AuthNavLink>
        )}
        {(!currentUser || currentUser.role === 'admin') && (
          <AuthNavLink to="/admin" role="admin" className={linkCls} id="nav-admin">
            <LayoutDashboard size={16} />
            Admin
          </AuthNavLink>
        )}

        <ThemeToggleButton />

        {currentUser && (
          <div className="user-nav-block" style={{ display: 'flex', alignItems: 'center', gap: '12px', marginLeft: '6px', paddingLeft: '14px', borderLeft: '1px solid var(--border-med)' }}>
            <span className="logged-in-text" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              Logged in as <b style={{ color: 'var(--text-primary)', textTransform: 'capitalize' }}>{currentUser.role}</b>
            </span>
            <button
              className="btn btn-ghost btn-sm btn-logout-mobile"
              onClick={handleLogoutClick}
              id="btn-logout"
              title="Logout"
              style={{ color: 'var(--accent-red)' }}
            >
              <LogOut size={16} />
            </button>
          </div>
        )}
      </nav>

      {logoutModalOpen && createPortal(
        <div 
          className="modal-overlay" 
          style={{ 
            position: 'fixed', 
            top: 0, 
            left: 0, 
            width: '100%', 
            height: '100%', 
            background: 'var(--bg-overlay)', 
            zIndex: 9998, 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center' 
          }}
        >
          <div 
            className="modal-content anim-slide-up" 
            style={{ 
              maxWidth: 400, 
              width: '90%', 
              padding: 24, 
              zIndex: 9999, 
              background: 'var(--bg-card)', 
              borderRadius: 'var(--radius-lg)', 
              boxShadow: '0 8px 32px rgba(0,0,0,0.4)', 
              position: 'relative' 
            }}
          >
            <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertTriangle color="var(--accent-red)" size={20} />
              Confirm Logout
            </h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.5, marginBottom: 20 }}>
              Logging out will automatically cancel the current trip. Do you want to continue?
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button 
                className="btn btn-ghost" 
                onClick={() => setLogoutModalOpen(false)}
                disabled={isProcessing}
              >
                Cancel
              </button>
              <button 
                className="btn btn-primary" 
                style={{ background: 'var(--accent-red)', borderColor: 'var(--accent-red)' }}
                onClick={confirmLogout}
                disabled={isProcessing}
              >
                {isProcessing ? <><div className="spinner" /> Cancelling...</> : 'Yes, Logout'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </header>
  )
}

const pageVariants = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.35, ease: 'easeOut' } },
  exit:    { opacity: 0, transition: { duration: 0.25 } },
}

function AnimatedRoutes() {
  const location = useLocation()
  return (
    <AnimatePresence mode="wait">
      <motion.main className="app-main" key={location.pathname} {...pageVariants}>
        <Routes location={location}>
          <Route path="/" element={<HomePage />} />
          <Route path="/demo" element={<DemoPage />} />
          <Route path="/driver" element={
            <ProtectedRoute role="driver">
              <DriverPage />
            </ProtectedRoute>
          } />
          <Route path="/admin" element={
            <ProtectedRoute role="admin">
              <AdminPage />
            </ProtectedRoute>
          } />
        </Routes>
      </motion.main>
    </AnimatePresence>
  )
}

function ThemeToggleButton() {
  const { isDark, toggleTheme } = useTheme()
  return (
    <button
      className="theme-toggle"
      onClick={toggleTheme}
      id="btn-theme-toggle"
      title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
    >
      <span className="theme-toggle-icon">{isDark ? '🌙' : '☀️'}</span>
    </button>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
      <AuthProvider>
        <div className="app-shell">
          <NavBar />
          <AnimatedRoutes />
          <GlobalAuthModal />
        </div>
      </AuthProvider>
      </ThemeProvider>

      <style>{`
        .app-shell {
          display: flex;
          flex-direction: column;
          height: 100vh;
          height: 100dvh;
          overflow: hidden;
        }
        .app-main {
          flex: 1;
          overflow: hidden;
        }

        /* ── Navbar ── */
        .navbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0 24px;
          height: 56px;
          background: var(--bg-surface);
          border-bottom: 1px solid var(--border);
          flex-shrink: 0;
          z-index: 100;
          transition: background 0.3s, border-color 0.3s;
        }
        .navbar--transparent {
          background: transparent;
          border-bottom-color: transparent;
        }
        .navbar-brand {
          display: flex;
          align-items: center;
          gap: 10px;
          cursor: pointer;
        }
        .navbar-title {
          font-size: 20px;
          font-weight: 900;
          letter-spacing: -0.5px;
        }
        .navbar-sub {
          font-size: 12px;
          color: var(--text-muted);
          padding-left: 10px;
          border-left: 1px solid var(--border-med);
          margin-left: 2px;
        }
        .navbar-nav {
          display: flex;
          gap: 4px;
          align-items: center;
        }
        .nav-link {
          display: flex;
          align-items: center;
          gap: 7px;
          padding: 7px 16px;
          border-radius: var(--radius-md);
          font-size: 14px;
          font-weight: 500;
          color: var(--text-secondary);
          text-decoration: none;
          transition: all var(--trans-fast);
        }
        .nav-link:hover {
          color: var(--text-primary);
          background: var(--bg-hover);
        }
        .nav-link--active {
          color: var(--text-primary);
          background: var(--bg-hover);
          font-weight: 600;
        }
      `}</style>
    </BrowserRouter>
  )
}
