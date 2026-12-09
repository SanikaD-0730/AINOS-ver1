
const API_BASE_URL = (
  import.meta.env.VITE_AINOS_API_URL || 'http://localhost:8000'
).replace(/\/+$/, '')

async function fetchWithTimeout(url, options, timeoutMs) {
  if (!timeoutMs || typeof AbortController === 'undefined') {
    return fetch(url, options)
  }
  const controller = new AbortController()
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } finally {
    globalThis.clearTimeout(timer)
  }
}

async function request(endpoint, options = {}) {
  const { timeoutMs = 8000, ...fetchOptions } = options
  const headers = {
    Accept: 'application/json',
    ...(fetchOptions.body ? { 'Content-Type': 'application/json' } : {}),
    ...fetchOptions.headers,
  }

  let response
  try {
    response = await fetchWithTimeout(`${API_BASE_URL}${endpoint}`, {
      ...fetchOptions,
      headers,
    }, timeoutMs)
  } catch (networkError) {
    if (API_BASE_URL.includes('localhost')) {
      const fallbackUrl = API_BASE_URL.replace('localhost', '127.0.0.1')
      try {
        response = await fetchWithTimeout(`${fallbackUrl}${endpoint}`, {
          ...fetchOptions,
          headers,
        }, timeoutMs)
      } catch {
        throw networkError
      }
    } else {
      throw networkError
    }
  }

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`

    try {
      const data = await response.json()
      message = data.detail || data.message || message
    } catch {
      // Keep the original status-based error message.
    }

    throw new Error(message)
  }

  if (response.status === 204) {
    return null
  }

  return response.json()
}

export const api = {
  getHealth() {
    return request('/health')
  },

  getSystemOverview() {
    return request('/system/overview')
  },

  getAgents() {
    return request('/agents')
  },

  runAgent(agentId, payload = {}) {
    return request(`/agents/${encodeURIComponent(agentId)}/run`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  pauseAgent(agentId) {
    return request(`/agents/${encodeURIComponent(agentId)}/pause`, {
      method: 'POST',
    })
  },

  stopAgent(agentId) {
    return request(`/agents/${encodeURIComponent(agentId)}/stop`, {
      method: 'POST',
    })
  },

  getMcpConnections() {
    return request('/mcp/connections')
  },

  connectMcp(connectionId) {
    return request(
      `/mcp/connections/${encodeURIComponent(connectionId)}/connect`,
      { method: 'POST' }
    )
  },

  disconnectMcp(connectionId) {
    return request(
      `/mcp/connections/${encodeURIComponent(connectionId)}/disconnect`,
      { method: 'POST' }
    )
  },

  getPuneWeather(refresh = false) {
    return request(`/weather/current${refresh ? '?refresh=true' : ''}`, { timeoutMs: 10000 })
  },

  getControlCenter() {
    return request('/system/control-center', { timeoutMs: 12000 })
  },

  getWifiNetworks() {
    return request('/system/wifi/networks', { timeoutMs: 12000 })
  },

  connectWifi(ssid, password) {
    const payload = password ? { ssid, password } : { ssid }
    return request('/system/wifi/connect', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 20000,
    })
  },

  disconnectWifi() {
    return request('/system/wifi/disconnect', { method: 'POST', timeoutMs: 10000 })
  },

  toggleBluetooth(enabled) {
    return request('/system/bluetooth/toggle', {
      method: 'POST',
      body: JSON.stringify({ enabled }),
      timeoutMs: 15000,
    })
  },

  scanBluetooth() {
    return request('/system/bluetooth/scan', { method: 'POST', timeoutMs: 25000 })
  },

  connectBluetooth(deviceId) {
    return request('/system/bluetooth/connect', {
      method: 'POST',
      body: JSON.stringify({ device_id: deviceId }),
      timeoutMs: 25000,
    })
  },

  setBrightness(level) {
    return request('/system/brightness', {
      method: 'POST',
      body: JSON.stringify({ level }),
      timeoutMs: 10000,
    })
  },

  setVolume(payload) {
    return request('/system/volume', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 10000,
    })
  },
}

export { API_BASE_URL }
