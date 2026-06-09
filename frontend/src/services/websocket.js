import { useEffect, useRef, useCallback, useState } from 'react'
import { getWebSocketBaseUrl, normalizePath } from './config'

/**
 * Generic WebSocket hook.
 * @param {string} path  e.g. '/ws/admin' or '/ws/vehicle/AMB-001'
 * @param {Function} onMessage  called with parsed JSON payload
 */
export function useWebSocket(path, onMessage) {
  const wsRef    = useRef(null)
  const [connected, setConnected] = useState(false)
  const onMessageRef = useRef(onMessage)

  // Keep callback reference fresh without causing reconnect loops
  useEffect(() => {
    onMessageRef.current = onMessage
  }, [onMessage])

  useEffect(() => {
    const url = `${getWebSocketBaseUrl()}${normalizePath(path)}`

    let ws
    let pingInterval
    let reconnectTimer
    let active = true

    function connect() {
      if (!active) return
      ws = new WebSocket(url)
      wsRef.current = ws

      ws.onopen = () => {
        if (!active) {
          ws.close()
          return
        }
        setConnected(true)
        // Keep-alive ping every 25 s
        pingInterval = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN)
            ws.send(JSON.stringify({ type: 'ping' }))
        }, 25_000)
      }

      ws.onmessage = (evt) => {
        if (!active) return
        try {
          const data = JSON.parse(evt.data)
          if (data.type !== 'pong') onMessageRef.current?.(data)
        } catch { /* ignore */ }
      }

      ws.onerror = () => { /* suppress noise */ }

      ws.onclose = () => {
        if (!active) return
        setConnected(false)
        clearInterval(pingInterval)
        // Reconnect after 3 s
        reconnectTimer = setTimeout(connect, 3000)
      }
    }

    connect()

    return () => {
      active = false
      clearTimeout(reconnectTimer)
      clearInterval(pingInterval)
      if (ws) {
        // Clear all listeners to prevent duplicate triggers on close
        ws.onopen = null
        ws.onmessage = null
        ws.onerror = null
        ws.onclose = null
        ws.close()
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path])

  const send = useCallback((data) => {
    if (wsRef.current?.readyState === WebSocket.OPEN)
      wsRef.current.send(JSON.stringify(data))
  }, [])

  return { connected, send }
}
