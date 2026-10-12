
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, API_BASE_URL } from './api'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('AINOS API service', () => {
  it('uses the configured default API URL', () => {
    expect(API_BASE_URL).toMatch(/^https?:\/\//)
  })

  it('fetches system health successfully', async () => {
    const healthData = { status: 'ok' }

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: vi.fn().mockResolvedValue(healthData),
      })
    )

    await expect(api.getHealth()).resolves.toEqual(healthData)

    expect(fetch).toHaveBeenCalledWith(
      `${API_BASE_URL}/health`,
      expect.objectContaining({
        headers: { Accept: 'application/json' },
      })
    )
  })

  it('fetches the agent list successfully', async () => {
    const agents = [{ id: 'demo-agent', name: 'Demo Agent' }]

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: vi.fn().mockResolvedValue(agents),
      })
    )

    await expect(api.getAgents()).resolves.toEqual(agents)
  })

  it('sends a POST request to run an agent', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: vi.fn().mockResolvedValue({ accepted: true }),
      })
    )

    await api.runAgent('demo-agent', { task: 'research' })

    expect(fetch).toHaveBeenCalledWith(
      `${API_BASE_URL}/agents/demo-agent/run`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ task: 'research' }),
      })
    )
  })

  it('returns null for a successful 204 response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 204,
      })
    )

    await expect(api.stopAgent('demo-agent')).resolves.toBeNull()
  })

  it('throws a useful message for a server error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: vi.fn().mockResolvedValue({
          detail: 'Backend unavailable',
        }),
      })
    )

    await expect(api.getHealth()).rejects.toThrow('Backend unavailable')
  })

  it('reports the HTTP status when the error response is not JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        json: vi.fn().mockRejectedValue(new Error('Invalid JSON')),
      })
    )

    await expect(api.getHealth()).rejects.toThrow(
      'Request failed with status 503'
    )
  })

  it('propagates network connection failures', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    )

    await expect(api.getHealth()).rejects.toThrow('Failed to fetch')
  })

  it('encodes special characters in agent IDs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: vi.fn().mockResolvedValue({ accepted: true }),
      })
    )

    await api.runAgent('agent/one')

    expect(fetch).toHaveBeenCalledWith(
      `${API_BASE_URL}/agents/agent%2Fone/run`,
      expect.any(Object)
    )
  })
})