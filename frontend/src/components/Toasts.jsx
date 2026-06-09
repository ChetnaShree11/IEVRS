import { useState, useCallback, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { AlertTriangle, CheckCircle2, Info, Siren, X } from 'lucide-react'

let toastIdCounter = 0

const TOAST_ICONS = {
  critical: Siren,
  warning: AlertTriangle,
  success: CheckCircle2,
  info: Info,
}

const TOAST_COLORS = {
  critical: 'var(--accent-red)',
  warning: 'var(--accent-orange)',
  success: 'var(--accent-green)',
  info: 'var(--accent-blue)',
}

/**
 * Hook to manage toast notifications.
 * Returns [toasts, addToast, ToastContainer]
 */
export function useToasts(maxToasts = 5) {
  const [toasts, setToasts] = useState([])
  const timerMap = useRef({})

  const dismiss = useCallback((id) => {
    clearTimeout(timerMap.current[id])
    delete timerMap.current[id]
    setToasts(prev => prev.filter(t => t.id !== id))
  }, [])

  const addToast = useCallback((param1, param2) => {
    let level = 'info'
    let title = 'System Update'
    let message = ''
    let duration = 5000

    if (typeof param1 === 'string') {
      message = param1
      if (typeof param2 === 'string') {
        level = param2
      } else if (param2 && typeof param2 === 'object') {
        duration = param2.duration || duration
        title = param2.title || title
      }
    } else if (param1 && typeof param1 === 'object') {
      // Handle array-like or legacy positional arguments passed as single object by mistake
      if (Array.isArray(param1)) {
        message = param1[0]
        level = param1[1] || 'info'
      } else {
        level = param1.level || param1.type || 'info'
        if (level === 'error') level = 'critical'
        title = param1.title || (level === 'critical' ? 'Emergency Alert' : 'Notification')
        message = param1.message || param1.description || ''
        duration = param1.duration !== undefined ? param1.duration : 5000
      }
    }

    if (level === 'error') level = 'critical'
    if (title === 'System Update' && level === 'critical') title = 'Emergency Alert'
    if (title === 'System Update' && level !== 'info') title = 'Notification'

    if (!message) {
      console.warn('Toast suppressed: No message content provided.', param1)
      return null
    }

    const id = ++toastIdCounter
    setToasts(prev => {
      const duplicate = prev.find(t => t.title === title && t.message === message)
      if (duplicate) {
        clearTimeout(timerMap.current[duplicate.id])
        delete timerMap.current[duplicate.id]
      }
      const filtered = prev.filter(t => !(t.title === title && t.message === message))
      return [...filtered.slice(-(maxToasts - 1)), { id, level, title, message }]
    })
    
    if (duration > 0) {
      timerMap.current[id] = setTimeout(() => dismiss(id), duration)
    }
    return id
  }, [dismiss, maxToasts])

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      Object.values(timerMap.current).forEach(clearTimeout)
    }
  }, [])

  function ToastContainer() {
    return (
      <div className="toast-container">
        <AnimatePresence>
          {toasts.map(t => (
            <Toast key={t.id} toast={t} onDismiss={() => dismiss(t.id)} />
          ))}
        </AnimatePresence>
        <style>{`
          .toast-container {
            position: fixed;
            top: 68px;
            right: 20px;
            z-index: 9999;
            display: flex;
            flex-direction: column;
            gap: 8px;
            pointer-events: none;
            max-width: 380px;
            width: 100%;
          }
          .toast {
            pointer-events: auto;
            display: flex;
            align-items: flex-start;
            gap: 12px;
            padding: 14px 16px;
            background: var(--bg-toast);
            backdrop-filter: blur(20px);
            border: 1px solid var(--border-med);
            border-radius: var(--radius-md);
            box-shadow: var(--shadow-lg);
            cursor: pointer;
          }
          .toast-icon {
            flex-shrink: 0;
            width: 28px;
            height: 28px;
            border-radius: 8px;
            display: flex;
            align-items: center;
            justify-content: center;
          }
          .toast-body {
            flex: 1;
            min-width: 0;
          }
          .toast-title {
            font-size: 13px;
            font-weight: 700;
            margin-bottom: 2px;
          }
          .toast-message {
            font-size: 12px;
            color: var(--text-secondary);
            line-height: 1.4;
          }
          .toast-close {
            flex-shrink: 0;
            background: none;
            border: none;
            color: var(--text-muted);
            cursor: pointer;
            padding: 2px;
            border-radius: 4px;
            transition: color 150ms;
          }
          .toast-close:hover { color: var(--text-primary); }
        `}</style>
      </div>
    )
  }

  return { toasts, addToast, ToastContainer }
}

function Toast({ toast, onDismiss }) {
  const Icon = TOAST_ICONS[toast.level] || TOAST_ICONS.info
  const color = TOAST_COLORS[toast.level] || TOAST_COLORS.info

  return (
    <motion.div
      className="toast"
      onClick={onDismiss}
      initial={{ opacity: 0, x: 60, scale: 0.95 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: 40, scale: 0.95 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      style={{ borderLeftColor: color, borderLeftWidth: 3 }}
    >
      <div className="toast-icon" style={{ background: `${color}18`, border: `1px solid ${color}30` }}>
        <Icon size={15} color={color} />
      </div>
      <div className="toast-body">
        <div className="toast-title">{toast.title || 'Notification'}</div>
        <div className="toast-message">{toast.message || 'System operation processed successfully.'}</div>
      </div>
      <button className="toast-close" onClick={(e) => { e.stopPropagation(); onDismiss() }}>
        <X size={14} />
      </button>
    </motion.div>
  )
}
