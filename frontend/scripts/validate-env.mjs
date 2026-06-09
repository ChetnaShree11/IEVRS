import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const REQUIRED_PUBLIC_URLS = [
  {
    name: 'VITE_API_BASE_URL',
    allowedProtocols: ['https:'],
    requiredSuffix: '/api',
  },
  {
    name: 'VITE_WS_BASE_URL',
    allowedProtocols: ['wss:'],
    requiredSuffix: '/api',
  },
]

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1'])
const ORIGINAL_ENV_KEYS = new Set(Object.keys(process.env))

function setFromEnvFile(key, value) {
  if (ORIGINAL_ENV_KEYS.has(key)) return
  process.env[key] = value
}

function stripQuotes(value) {
  const trimmed = value.trim()
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1)
  }
  return trimmed
}

function loadEnvFile(fileName) {
  const filePath = resolve(fileName)
  if (!existsSync(filePath)) return

  for (const line of readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue

    const separatorIndex = trimmed.indexOf('=')
    if (separatorIndex === -1) continue

    const key = trimmed.slice(0, separatorIndex).trim()
    const value = stripQuotes(trimmed.slice(separatorIndex + 1))

    if (key) setFromEnvFile(key, value)
  }
}

for (const fileName of ['.env', '.env.local', '.env.production', '.env.production.local']) {
  loadEnvFile(fileName)
}

function fail(message) {
  console.error(`Environment validation failed: ${message}`)
  process.exit(1)
}

for (const rule of REQUIRED_PUBLIC_URLS) {
  const value = process.env[rule.name]?.trim()

  if (!value) {
    fail(`${rule.name} is required for production builds`)
  }

  let url
  try {
    url = new URL(value)
  } catch {
    fail(`${rule.name} must be an absolute URL`)
  }

  if (!rule.allowedProtocols.includes(url.protocol)) {
    fail(`${rule.name} must use ${rule.allowedProtocols.join(' or ')}`)
  }

  if (LOOPBACK_HOSTS.has(url.hostname)) {
    fail(`${rule.name} must not point to localhost or another loopback host`)
  }

  if (!url.pathname.replace(/\/+$/, '').endsWith(rule.requiredSuffix)) {
    fail(`${rule.name} must end with ${rule.requiredSuffix}`)
  }
}
