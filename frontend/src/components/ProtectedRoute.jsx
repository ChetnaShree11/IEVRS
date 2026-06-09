import { useState } from 'react'
import { useAuth } from './AuthProvider'
import LoginModal from './LoginModal'

/**
 * Wraps a page component and shows a login modal if the user
 * hasn't authenticated for the given role.
 */
export default function ProtectedRoute({ role, children }) {
  const { isAuthenticated, currentUser } = useAuth()

  if (!isAuthenticated(role)) {
    if (currentUser) {
      // Logged in as someone else, shouldn't be here
      return (
        <div className="protected-fallback" style={{ height: '100%', background: 'var(--bg-base)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <h2 style={{ fontSize: 24, marginBottom: 12 }}>Access Denied</h2>
          <p style={{ color: 'var(--text-secondary)' }}>You must logout as <b style={{textTransform:'capitalize'}}>{currentUser.role}</b> to access the {role} dashboard.</p>
          <a href="/" className="btn btn-primary" style={{ marginTop: 24 }}>Return to Home</a>
        </div>
      )
    }

    return (
      <div className="protected-fallback" style={{ height: '100%', background: 'var(--bg-base)' }}>
        <LoginModal role={role} onSuccess={() => window.location.reload()} />
      </div>
    )
  }

  return children
}
