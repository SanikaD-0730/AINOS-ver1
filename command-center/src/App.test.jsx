import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

vi.mock('./services/api', () => ({
  api: {
    getHealth: vi.fn(),
    getAgents: vi.fn(),
    runAgent: vi.fn(),
    pauseAgent: vi.fn(),
    stopAgent: vi.fn(),
    getMcpConnections: vi.fn(),
    connectMcp: vi.fn(),
    disconnectMcp: vi.fn(),
  },
}))

import { api } from './services/api'
import App from './App'

const demoAgent = {
  id: 'demo-research-agent',
  name: 'Demo Research Agent',
  status: 'Idle',
}

const demoConnection = {
  id: 'demo-mcp',
  name: 'Demo MCP Server',
  status: 'Disconnected',
  mode: 'demo',
}

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.restoreAllMocks()
})

beforeEach(() => {
  vi.resetAllMocks()

  api.getHealth.mockResolvedValue({ status: 'ok' })

  api.getAgents.mockResolvedValue({
    agents: [{ ...demoAgent }],
    count: 1,
  })

  api.getMcpConnections.mockResolvedValue({
    connections: [{ ...demoConnection }],
    count: 1,
  })

  api.runAgent.mockResolvedValue({
    message: 'Demo Research Agent started.',
    agent: { ...demoAgent, status: 'Running' },
    mode: 'demo',
  })

  api.pauseAgent.mockResolvedValue({
    message: 'Demo Research Agent paused.',
    agent: { ...demoAgent, status: 'Paused' },
    mode: 'demo',
  })

  api.stopAgent.mockResolvedValue({
    message: 'Demo Research Agent stopped.',
    agent: { ...demoAgent, status: 'Stopped' },
    mode: 'demo',
  })

  api.connectMcp.mockResolvedValue({
    message: 'Demo MCP Server connected.',
    connection: {
      ...demoConnection,
      status: 'Connected',
    },
    mode: 'demo',
  })

  api.disconnectMcp.mockResolvedValue({
    message: 'Demo MCP Server disconnected.',
    connection: { ...demoConnection },
    mode: 'demo',
  })
})

async function renderDashboard() {
  render(<App />)
  await screen.findByText('Backend: Online')
}

async function runAgent() {
  fireEvent.click(
    screen.getByRole('button', {
      name: 'Run demo research agent',
    })
  )

  await screen.findByText('Demo Research Agent started.')
}

async function openMcpConnections() {
  fireEvent.click(
    screen.getByRole('button', { name: 'MCP Connections' })
  )

  await screen.findByRole('button', { name: 'Connect demo' })
}

describe('AINOS Dashboard', () => {
  it('renders the dashboard heading', async () => {
    await renderDashboard()

    expect(
      screen.getByRole('heading', { name: 'Welcome to AINOS' })
    ).toBeInTheDocument()
  })

  it('shows the system overview and health section', async () => {
    await renderDashboard()

    expect(
      screen.getByRole('heading', { name: 'System overview' })
    ).toBeInTheDocument()

    expect(
      screen.getByRole('heading', { name: 'System Health' })
    ).toBeInTheDocument()
  })

  it('shows the Reset Demo button', async () => {
    await renderDashboard()

    expect(
      screen.getByRole('button', { name: 'Reset Demo' })
    ).toBeInTheDocument()
  })

  it('opens and closes the workspace overview', async () => {
    await renderDashboard()

    fireEvent.click(screen.getByRole('button', { name: 'Activities' }))

    expect(
      screen.getByRole('region', { name: 'Workspace overview' })
    ).toBeInTheDocument()
    expect(screen.getByText('Workspace 2')).toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'Return to AINOS Overview' })
    )

    expect(
      screen.getByRole('heading', { name: 'Welcome to AINOS' })
    ).toBeInTheDocument()
  })

  it('filters the app grid and opens the selected module', async () => {
    await renderDashboard()

    fireEvent.click(
      screen.getByRole('button', { name: 'Show Applications' })
    )

    const search = screen.getByRole('searchbox', {
      name: 'Search applications',
    })
    fireEvent.change(search, { target: { value: 'MCP' } })

    expect(
      screen.getByRole('button', { name: 'MCP Connections' })
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'AI Agents' })
    ).not.toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'MCP Connections' })
    )

    expect(
      await screen.findByRole('button', { name: 'Connect demo' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'MCP Connections' })
    ).toBeInTheDocument()
  })

  it('navigates to the AI Agents page', async () => {
    await renderDashboard()

    fireEvent.click(
      screen.getByRole('button', { name: 'AI Agents' })
    )

    expect(
      screen.getByRole('heading', { name: 'Agent management' })
    ).toBeInTheDocument()
  })

  it('runs the agent through the backend API', async () => {
    await renderDashboard()
    await runAgent()

    expect(api.runAgent).toHaveBeenCalledWith(
      'demo-research-agent',
      { task: 'Started from the AINOS dashboard' }
    )

    expect(screen.getByRole('status')).toHaveTextContent('Running')

    expect(
      screen.getByRole('button', {
        name: 'Pause demo research agent',
      })
    ).toBeEnabled()
  })

  it('pauses the agent through the backend API', async () => {
    await renderDashboard()
    await runAgent()

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Pause demo research agent',
      })
    )

    await screen.findByText('Demo Research Agent paused.')

    expect(api.pauseAgent).toHaveBeenCalledWith('demo-research-agent')
    expect(screen.getByRole('status')).toHaveTextContent('Paused')
  })

  it('stops the agent through the backend API', async () => {
    await renderDashboard()
    await runAgent()

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Stop demo research agent',
      })
    )

    await screen.findByText('Demo Research Agent stopped.')

    expect(api.stopAgent).toHaveBeenCalledWith('demo-research-agent')
    expect(screen.getByRole('status')).toHaveTextContent('Stopped')
  })

  it('connects the MCP server through the backend API', async () => {
    await renderDashboard()
    await openMcpConnections()

    expect(
      screen.getByText(/simulated connection/i)
    ).toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'Connect demo' })
    )

    await screen.findByText('Demo MCP Server connected.')

    expect(api.connectMcp).toHaveBeenCalledWith('demo-mcp')
    expect(screen.getByRole('status')).toHaveTextContent(
      'Connected (demo)'
    )

    expect(
      screen.getByRole('button', { name: 'Disconnect demo' })
    ).toBeInTheDocument()
  })

  it('disconnects the MCP server through the backend API', async () => {
    await renderDashboard()
    await openMcpConnections()

    fireEvent.click(
      screen.getByRole('button', { name: 'Connect demo' })
    )

    await screen.findByText('Demo MCP Server connected.')

    fireEvent.click(
      screen.getByRole('button', { name: 'Disconnect demo' })
    )

    await screen.findByText('Demo MCP Server disconnected.')

    expect(api.connectMcp).toHaveBeenCalledWith('demo-mcp')
    expect(api.disconnectMcp).toHaveBeenCalledWith('demo-mcp')

    expect(screen.getByRole('status')).toHaveTextContent('Disconnected')

    expect(
      screen.getByRole('button', { name: 'Connect demo' })
    ).toBeInTheDocument()
  })

  it('resets the dashboard when the user confirms', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)

    await renderDashboard()
    await runAgent()
    await openMcpConnections()

    fireEvent.click(
      screen.getByRole('button', { name: 'Connect demo' })
    )

    await screen.findByText('Demo MCP Server connected.')

    fireEvent.click(
      screen.getByRole('button', { name: 'Reset Demo' })
    )

    await screen.findByText('Demo agent stopped during dashboard reset')

    expect(window.confirm).toHaveBeenCalledOnce()
    expect(api.stopAgent).toHaveBeenCalledWith('demo-research-agent')
    expect(api.disconnectMcp).toHaveBeenCalledWith('demo-mcp')

    expect(
      screen.getByRole('heading', { name: 'Welcome to AINOS' })
    ).toBeInTheDocument()

    expect(
      screen.getByText('Agent status: Stopped')
    ).toBeInTheDocument()

    expect(
      screen.getByText('No demo connection established')
    ).toBeInTheDocument()

    expect(
      screen.queryByText('Demo Research Agent started.')
    ).not.toBeInTheDocument()
  })

  it('does not reset the dashboard when the user cancels', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false)

    await renderDashboard()
    await runAgent()

    fireEvent.click(
      screen.getByRole('button', { name: 'Reset Demo' })
    )

    expect(window.confirm).toHaveBeenCalledOnce()

    expect(
      screen.getByText('Agent status: Running')
    ).toBeInTheDocument()

    expect(
      screen.getByText('Demo Research Agent started.')
    ).toBeInTheDocument()

    expect(api.stopAgent).not.toHaveBeenCalled()
    expect(api.disconnectMcp).not.toHaveBeenCalled()
  })

  it('opens Activity Logs from the System Health card', async () => {
    await renderDashboard()

    fireEvent.click(
      screen.getByRole('button', {
        name: /Activity Logs: 0\. Open Activity Logs/,
      })
    )

    expect(
      screen.getByRole('heading', { name: 'Activity history' })
    ).toBeInTheDocument()
  })
})