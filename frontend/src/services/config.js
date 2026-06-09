const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1'])
const LOOPBACK_PATTERN = /(^|\/\/)(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::|\/|$)/i

function trimTrailingSlash(value) {
  return value.replace(/\/+$/, '')
}

function isAbsoluteUrl(value) {
  return /^[a-z][a-z\d+\-.]*:\/\//i.test(value)
}

function getHostname(value) {
  try {
    return new URL(value).hostname
  } catch {
    return null
  }
}

function isLocalUrl(value) {
  const hostname = getHostname(value)
  return hostname ? LOCAL_HOSTNAMES.has(hostname) : LOOPBACK_PATTERN.test(value)
}

function sameOriginWebSocketBaseUrl() {
  const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws'
  return `${protocol}://${window.location.host}/api`
}

function resolveRelativeWebSocketBaseUrl(value) {
  const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws'
  return `${protocol}://${window.location.host}${normalizePath(value)}`
}

function resolvePublicBaseUrl(name, configuredValue, fallbackValue, options = {}) {
  const configured = configuredValue?.trim()

  if (import.meta.env.PROD && !configured) {
    throw new Error(`${name} is required for production deployments`)
  }

  const fallback = typeof fallbackValue === 'function' ? fallbackValue() : fallbackValue
  const resolved = trimTrailingSlash(configured || fallback)

  if (import.meta.env.PROD && options.requireAbsolute && !isAbsoluteUrl(resolved)) {
    throw new Error(`${name} must be an absolute URL in production`)
  }

  if (import.meta.env.PROD && isLocalUrl(resolved)) {
    throw new Error(`${name} must not point to localhost in production`)
  }

  return resolved
}

function toWebSocketBaseUrl(value) {
  if (!isAbsoluteUrl(value)) return resolveRelativeWebSocketBaseUrl(value)
  if (value.startsWith('https://')) return value.replace(/^https:\/\//, 'wss://')
  if (value.startsWith('http://')) return value.replace(/^http:\/\//, 'ws://')
  return value
}

export function normalizePath(path) {
  return path.startsWith('/') ? path : `/${path}`
}

export const API_BASE_URL = resolvePublicBaseUrl(
  'VITE_API_BASE_URL',
  import.meta.env.VITE_API_BASE_URL,
  '/api',
  { requireAbsolute: true }
)

export function getWebSocketBaseUrl() {
  const baseUrl = resolvePublicBaseUrl(
    'VITE_WS_BASE_URL',
    import.meta.env.VITE_WS_BASE_URL,
    sameOriginWebSocketBaseUrl,
    { requireAbsolute: true }
  )

  return toWebSocketBaseUrl(baseUrl)
}
