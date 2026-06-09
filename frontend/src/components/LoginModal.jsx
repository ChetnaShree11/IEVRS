import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Lock, LogIn, Shield, Siren, User, X, Ambulance, LayoutDashboard } from 'lucide-react'
import { useAuth } from './AuthProvider'

const ROLE_META = {
  driver: {
    icon: Ambulance,
    title: 'Driver Login',
    subtitle: 'Access the emergency vehicle driver console',
    color: 'var(--accent-red)',
    gradient: 'linear-gradient(135deg, var(--accent-red), var(--accent-orange))',
  },
  admin: {
    icon: LayoutDashboard,
    title: 'Admin Login',
    subtitle: 'Access the monitoring & control dashboard',
    color: 'var(--accent-blue)',
    gradient: 'linear-gradient(135deg, var(--accent-blue), var(--accent-cyan))',
  },
}

export default function LoginModal({ role, onSuccess, onClose }) {
  const { login, register } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [isRegistering, setIsRegistering] = useState(false)

  const meta = ROLE_META[role] || ROLE_META.driver
  const Icon = meta.icon

  function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)

    // Small delay to feel like a real auth call
    setTimeout(() => {
      let result
      if (isRegistering) {
        result = register(role, username.trim(), password)
        if (result.ok) {
          result = login(role, username.trim(), password) // Auto login
        }
      } else {
        result = login(role, username.trim(), password)
      }

      if (result.ok) {
        onSuccess?.()
      } else {
        setError(result.error)
      }
      setLoading(false)
    }, 400)
  }

  const toggleMode = (e) => {
    e.preventDefault()
    setError('')
    setIsRegistering(!isRegistering)
  }

  return (
    <AnimatePresence>
      <motion.div
        className="login-overlay"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
      >
        <motion.div
          className="login-modal"
          onClick={(e) => e.stopPropagation()}
          initial={{ opacity: 0, scale: 0.92, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        >
          {onClose && (
            <button className="login-close-btn" onClick={onClose} type="button">
              <X size={20} />
            </button>
          )}
          {/* Header */}
          <div className="login-header">
            <div className="login-icon-wrap" style={{ background: `${meta.color}15`, border: `1px solid ${meta.color}30` }}>
              <Icon size={28} color={meta.color} />
            </div>
            <h2 className="login-title">{meta.title}</h2>
            <p className="login-subtitle">{meta.subtitle}</p>
          </div>

          {/* Form */}
          <form className="login-form" onSubmit={handleSubmit}>
            {error && (
              <motion.div
                className="login-error"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                transition={{ duration: 0.2 }}
              >
                <Shield size={14} />
                {error}
              </motion.div>
            )}

            <div className="login-field">
              <label className="login-label">
                <User size={13} />
                Username
              </label>
              <input
                className="input"
                type="text"
                placeholder="Enter username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoFocus
                autoComplete="username"
                id={`login-username-${role}`}
              />
            </div>

            <div className="login-field">
              <label className="login-label">
                <Lock size={13} />
                Password
              </label>
              <input
                className="input"
                type="password"
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                id={`login-password-${role}`}
              />
            </div>

            <button
              className="btn btn-lg w-full login-submit"
              type="submit"
              disabled={loading || !username.trim() || !password}
              style={{ background: meta.gradient }}
              id={`login-submit-${role}`}
            >
              {loading
                ? <><div className="spinner" /> {isRegistering ? 'Registering...' : 'Authenticating...'}</>
                : <><LogIn size={18} /> {isRegistering ? 'Register' : 'Sign In'}</>
              }
            </button>
          </form>

          {/* Footer */}
          <div className="login-footer">
            <span>
              {isRegistering ? 'Already have an account?' : "Don't have an account?"}{' '}
              <button 
                type="button" 
                onClick={toggleMode} 
                className="mode-toggle-btn"
                style={{ color: meta.color }}
              >
                {isRegistering ? 'Sign In' : 'Register'}
              </button>
            </span>
          </div>
        </motion.div>

        <style>{`
          .login-overlay {
            position: fixed;
            inset: 0;
            z-index: 10000;
            display: flex;
            align-items: center;
            justify-content: center;
            background: var(--bg-overlay);
            backdrop-filter: blur(24px);
          }

          .login-modal {
            width: 100%;
            max-width: 400px;
            background: var(--bg-surface);
            border: 1px solid var(--border-med);
            border-radius: var(--radius-xl);
            padding: 36px;
            box-shadow: var(--shadow-lg), 0 0 80px rgba(0,0,0,0.4);
            position: relative;
          }

          .login-close-btn {
            position: absolute;
            top: 16px;
            right: 16px;
            background: transparent;
            border: none;
            color: var(--text-muted);
            cursor: pointer;
            border-radius: 50%;
            padding: 6px;
            display: flex;
            transition: all 0.2s;
          }
          .login-close-btn:hover {
            color: var(--text-primary);
            background: var(--bg-hover);
          }

          .login-header {
            text-align: center;
            margin-bottom: 28px;
          }

          .login-icon-wrap {
            width: 60px;
            height: 60px;
            border-radius: 16px;
            display: flex;
            align-items: center;
            justify-content: center;
            margin: 0 auto 16px;
          }

          .login-title {
            font-size: 22px;
            font-weight: 800;
            letter-spacing: -0.5px;
            margin-bottom: 4px;
          }

          .login-subtitle {
            font-size: 13px;
            color: var(--text-secondary);
          }

          .login-form {
            display: flex;
            flex-direction: column;
            gap: 16px;
          }

          .login-field {
            display: flex;
            flex-direction: column;
            gap: 6px;
          }

          .login-label {
            display: flex;
            align-items: center;
            gap: 6px;
            font-size: 11px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            color: var(--text-muted);
          }

          .login-error {
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 10px 14px;
            background: rgba(255,59,59,0.1);
            border: 1px solid rgba(255,59,59,0.25);
            border-radius: var(--radius-md);
            font-size: 13px;
            color: var(--accent-red);
          }

          .login-submit {
            margin-top: 4px;
            color: #fff;
            justify-content: center;
            font-size: 15px;
            border: none;
          }
          .login-submit:hover {
            filter: brightness(1.12);
            transform: translateY(-1px);
          }

          .login-footer {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            margin-top: 24px;
            padding-top: 16px;
            border-top: 1px solid var(--border);
            font-size: 13px;
            color: var(--text-muted);
          }

          .mode-toggle-btn {
            background: none;
            border: none;
            font-weight: 600;
            cursor: pointer;
            padding: 0;
            margin-left: 4px;
            transition: opacity 0.2s;
          }
          .mode-toggle-btn:hover {
            opacity: 0.8;
            text-decoration: underline;
          }
        `}</style>
      </motion.div>
    </AnimatePresence>
  )
}
