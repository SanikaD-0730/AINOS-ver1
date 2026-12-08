
const API_BASE_URL = (
  import.meta.env.VITE_AINOS_API_URL || 'http://localhost:8000'
).replace(/\/+$/, '')

async function request(endpoint, options = {}) {
  const headers = {
    Accept: 'application/json',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...options.headers,
  }

  let response
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    })
  } catch (networkError) {
    if (API_BASE_URL.includes('localhost')) {
      const fallbackUrl = API_BASE_URL.replace('localhost', '127.0.0.1')
      try {
        response = await fetch(`${fallbackUrl}${endpoint}`, {
          ...options,
          headers,
        })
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
}

export { API_BASE_URL }
