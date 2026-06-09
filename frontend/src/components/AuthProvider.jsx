import { createContext, useContext, useState, useCallback } from 'react'

// Removed static credentials

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem('ievrs_current_user'))
      return saved || null
    } catch {
      return null
    }
  })

  const [users, setUsers] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('ievrs_db_users'))
      if (saved) return saved
    } catch {}
    return {
      driver: { 
        'AMB-001': '1234', 
        'AMB-002': '1234', 
        'POL-001': '1234', 
        'POL-002': '1234', 
        'FIRE-001': '1234', 
        'FIRE-002': '1234' 
      },
      admin:  { 'admin': 'admin123'  }
    }
  })

  // Global Auth Modal State
  const [authModal, setAuthModal] = useState({ isOpen: false, role: 'driver', target: null })

  const register = useCallback((role, username, password) => {
    if (users[role] && users[role][username]) {
      return { ok: false, error: 'User already exists. Please sign in.' }
    }
    setUsers(prev => {
      const next = { ...prev, [role]: { ...(prev[role] || {}), [username]: password } }
      localStorage.setItem('ievrs_db_users', JSON.stringify(next))
      return next
    })
    return { ok: true }
  }, [users])

  const login = useCallback((role, username, password) => {
    if (currentUser && currentUser.role !== role) {
      return { ok: false, error: `You are already logged in as ${currentUser.role}. Please logout to switch roles.` }
    }

    const roleUsers = users[role] || {}
    const expectedPassword = roleUsers[username]
    if (!expectedPassword || expectedPassword !== password) {
      return { ok: false, error: 'Invalid username or password' }
    }
    
    const userObj = { role, username }
    if (role === 'driver') {
      const u = username.toUpperCase();
      if (u === 'AMB-001') {
        userObj.vehicle_id = 'AMB-001-QKKG';
        userObj.vehicle_type = 'ambulance';
        userObj.driver_name = 'Rahul Sharma';
        userObj.driver_phone = '+91 9876543210';
      } else if (u === 'AMB-002') {
        userObj.vehicle_id = 'AMB-002-BFZR';
        userObj.vehicle_type = 'ambulance';
        userObj.driver_name = 'Aman Verma';
        userObj.driver_phone = '+91 9876543211';
      } else if (u === 'POL-001') {
        userObj.vehicle_id = 'POL-001-XTKA';
        userObj.vehicle_type = 'police';
        userObj.driver_name = 'Priya Singh';
        userObj.driver_phone = '+91 9876543212';
      } else if (u === 'POL-002') {
        userObj.vehicle_id = 'POL-002-ZXCV';
        userObj.vehicle_type = 'police';
        userObj.driver_name = 'Arjun Singh';
        userObj.driver_phone = '+91 9876543213';
      } else if (u === 'FIRE-001') {
        userObj.vehicle_id = 'FIRE-001-LMNP';
        userObj.vehicle_type = 'fire_truck';
        userObj.driver_name = 'Rohan Gupta';
        userObj.driver_phone = '+91 9876543214';
      } else if (u === 'FIRE-002') {
        userObj.vehicle_id = 'FIRE-002-ASDF';
        userObj.vehicle_type = 'fire_truck';
        userObj.driver_name = 'Neha Kapoor';
        userObj.driver_phone = '+91 9876543215';
      } else {
        const uniqueSuffix = Math.random().toString(36).substring(2, 6).toUpperCase();
        userObj.vehicle_id = `${u}-${uniqueSuffix}`;
        if (u.startsWith('AMB')) {
          userObj.vehicle_type = 'ambulance';
          userObj.driver_name = 'Rahul Sharma';
          userObj.driver_phone = '+91 9876543210';
        } else if (u.startsWith('POL')) {
          userObj.vehicle_type = 'police';
          userObj.driver_name = 'Priya Singh';
          userObj.driver_phone = '+91 9876543212';
        } else if (u.startsWith('FIRE')) {
          userObj.vehicle_type = 'fire_truck';
          userObj.driver_name = 'Rohan Gupta';
          userObj.driver_phone = '+91 9876543214';
        } else {
          userObj.vehicle_type = 'ambulance';
          userObj.driver_name = 'Unknown';
          userObj.driver_phone = '';
        }
      }
    }

    setCurrentUser(userObj)
    sessionStorage.setItem('ievrs_current_user', JSON.stringify(userObj))
    return { ok: true }
  }, [users, currentUser])

  const logout = useCallback(() => {
    setCurrentUser(null)
    sessionStorage.removeItem('ievrs_current_user')
  }, [])

  const isAuthenticated = useCallback((role) => {
    if (!currentUser) return false
    if (!role) return true
    return currentUser.role === role
  }, [currentUser])

  const requireAuth = useCallback((role, target) => {
    if (!currentUser || currentUser.role !== role) {
      setAuthModal({ isOpen: true, role, target })
    }
  }, [currentUser])

  const closeAuthModal = useCallback(() => {
    setAuthModal(prev => ({ ...prev, isOpen: false }))
  }, [])

  return (
    <AuthContext.Provider value={{ 
      currentUser, login, logout, register, isAuthenticated, 
      authModal, requireAuth, closeAuthModal 
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
