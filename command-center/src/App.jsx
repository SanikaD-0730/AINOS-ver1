
import { useCallback, useEffect, useState } from 'react'
import { api } from './services/api'
import './App.css'

const AGENT_ID = 'demo-research-agent'
const MCP_CONNECTION_ID = 'demo-mcp'

const initialAgent = {
  id: AGENT_ID,
  name: 'Demo Research Agent',
  status: 'Idle',
}

const initialConnection = {
  id: MCP_CONNECTION_ID,
  name: 'Demo MCP Server',
  status: 'Disconnected',
  mode: 'demo',
}

function App() {
  const [activePage, setActivePage] = useState('Overview')
  const [backendStatus, setBackendStatus] = useState('Checking...')
  const [agent, setAgent] = useState(initialAgent)
  const [connection, setConnection] = useState(initialConnection)
  const [activities, setActivities] = useState(() => {
    try {
      const saved = localStorage.getItem('ainos-activities')
      return saved ? JSON.parse(saved) : []
    } catch {
      return []
    }
  })
  const [isAgentLoading, setIsAgentLoading] = useState(false)
  const [isMcpLoading, setIsMcpLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  const isConnected = connection.status === 'Connected'

  const addActivity = useCallback((message) => {
    const activity = {
      id: `${Date.now()}-${Math.random()}`,
      message,
      time: new Date().toLocaleTimeString(),
    }

    setActivities((previous) => {
      const updated = [activity, ...previous].slice(0, 50)

      try {
        localStorage.setItem('ainos-activities', JSON.stringify(updated))
      } catch {
        // The dashboard continues to work if browser storage is unavailable.
      }

      return updated
    })
  }, [])

  const refreshBackend = useCallback(async () => {
    try {
      const [healthResult, agentsResult, connectionsResult] =
        await Promise.all([
          api.getHealth(),
          api.getAgents(),
          api.getMcpConnections(),
        ])

      setBackendStatus(
        healthResult.status === 'ok' ? 'Online' : 'Offline'
      )

      const agents = agentsResult.agents || []
      const currentAgent = agents.find((item) => item.id === AGENT_ID)

      if (currentAgent) {
        setAgent(currentAgent)
      }

      const connections = connectionsResult.connections || []
      const currentConnection = connections.find(
        (item) => item.id === MCP_CONNECTION_ID
      )

      if (currentConnection) {
        setConnection(currentConnection)
      }

      setErrorMessage('')
    } catch {
      setBackendStatus('Offline')
      setErrorMessage('Unable to communicate with the AINOS backend.')
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    async function loadBackend() {
      try {
        const [healthResult, agentsResult, connectionsResult] =
          await Promise.all([
            api.getHealth(),
            api.getAgents(),
            api.getMcpConnections(),
          ])

        if (cancelled) return

        setBackendStatus(
          healthResult.status === 'ok' ? 'Online' : 'Offline'
        )

        const currentAgent = (agentsResult.agents || []).find(
          (item) => item.id === AGENT_ID
        )

        if (currentAgent) {
          setAgent(currentAgent)
        }

        const currentConnection = (
          connectionsResult.connections || []
        ).find((item) => item.id === MCP_CONNECTION_ID)

        if (currentConnection) {
          setConnection(currentConnection)
        }
      } catch {
        if (!cancelled) {
          setBackendStatus('Offline')
          setErrorMessage(
            'Unable to communicate with the AINOS backend. Check that FastAPI is running.'
          )
        }
      }
    }

    loadBackend()

    return () => {
      cancelled = true
    }
  }, [])

  const runAgent = async () => {
    setIsAgentLoading(true)
    setErrorMessage('')

    try {
      const result = await api.runAgent(AGENT_ID, {
        task: 'Started from the AINOS dashboard',
      })

      if (result.agent) {
        setAgent(result.agent)
      }

      addActivity(result.message || 'Demo Research Agent started.')
    } catch (error) {
      setErrorMessage(error.message)
      addActivity(`Agent start failed: ${error.message}`)
    } finally {
      setIsAgentLoading(false)
    }
  }

  const pauseAgent = async () => {
    setIsAgentLoading(true)
    setErrorMessage('')

    try {
      const result = await api.pauseAgent(AGENT_ID)

      if (result.agent) {
        setAgent(result.agent)
      }

      addActivity(result.message || 'Demo Research Agent paused.')
    } catch (error) {
      setErrorMessage(error.message)
    } finally {
      setIsAgentLoading(false)
    }
  }

  const stopAgent = async () => {
    setIsAgentLoading(true)
    setErrorMessage('')

    try {
      const result = await api.stopAgent(AGENT_ID)

      if (result.agent) {
        setAgent(result.agent)
      }

      addActivity(result.message || 'Demo Research Agent stopped.')
    } catch (error) {
      setErrorMessage(error.message)
    } finally {
      setIsAgentLoading(false)
    }
  }

  const toggleConnection = async () => {
    setIsMcpLoading(true)
    setErrorMessage('')

    try {
      const result = isConnected
        ? await api.disconnectMcp(MCP_CONNECTION_ID)
        : await api.connectMcp(MCP_CONNECTION_ID)

      if (result.connection) {
        setConnection(result.connection)
      }

      // Show the backend's success message in the activity history.
      const fallbackMessage = isConnected
        ? 'Demo MCP Server disconnected.'
        : 'Demo MCP Server connected.'

      addActivity(result.message || fallbackMessage)
    } catch (error) {
      setErrorMessage(error.message)
      addActivity(`MCP connection failed: ${error.message}`)
    } finally {
      setIsMcpLoading(false)
    }
  }

  const resetDemo = async () => {
    const confirmed = window.confirm(
      'Reset the AINOS demo? The agent will be stopped, the MCP demo disconnected, and the activity history cleared.'
    )

    if (!confirmed) return

    setIsAgentLoading(true)
    setIsMcpLoading(true)
    setErrorMessage('')

    try {
      const results = await Promise.allSettled([
        api.stopAgent(AGENT_ID),
        api.disconnectMcp(MCP_CONNECTION_ID),
      ])

      if (results[0].status === 'fulfilled') {
        setAgent(results[0].value.agent || {
          ...initialAgent,
          status: 'Stopped',
        })
      } else {
        setAgent({ ...initialAgent, status: 'Stopped' })
      }

      if (results[1].status === 'fulfilled') {
        setConnection(
          results[1].value.connection || initialConnection
        )
      } else {
        setConnection(initialConnection)
      }

      setActivities([])

      try {
        localStorage.removeItem('ainos-activities')
      } catch {
        // Ignore browser storage errors.
      }

      addActivity('Demo agent stopped during dashboard reset')

      if (results.some((result) => result.status === 'rejected')) {
        setErrorMessage(
          'The demo was reset locally, but one or more backend actions failed.'
        )
      }
    } finally {
      setIsAgentLoading(false)
      setIsMcpLoading(false)
    }

    setActivePage('Overview')
  }

  const openActivityLogs = () => {
    setActivePage('Activity Logs')
  }

  return (
    <div className="app-container">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">A</div>
          <div>
            <h2>AINOS</h2>
            <p>AI-Native OS</p>
          </div>
        </div>

        <p className="nav-label">WORKSPACE</p>

        <nav className="navigation" aria-label="Main navigation">
          {['Overview', 'AI Agents', 'MCP Connections', 'Activity Logs'].map(
            (page) => (
              <button
                key={page}
                type="button"
                className={`nav-item ${activePage === page ? 'active' : ''}`}
                onClick={() => setActivePage(page)}
              >
                {page}
              </button>
            )
          )}
        </nav>

        <div className="sidebar-footer">
          <span
            className={`status-dot ${
              backendStatus === 'Online' ? 'online' : ''
            }`}
          />
          Backend: {backendStatus}
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <p className="eyebrow">AINOS COMMAND CENTER</p>
            <h1>
              {activePage === 'Overview'
                ? 'Welcome to AINOS'
                : activePage === 'AI Agents'
                  ? 'Agent management'
                  : activePage === 'MCP Connections'
                    ? 'MCP Connections'
                    : 'Activity Logs'}
              </h1>
          </div>

          <button
            type="button"
            className="button button-secondary"
            onClick={resetDemo}
            disabled={isAgentLoading || isMcpLoading}
          >
            Reset Demo
          </button>
        </header>

        {errorMessage && (
          <div className="error-banner" role="alert">
            {errorMessage}
            <button
              type="button"
              onClick={() => setErrorMessage('')}
              aria-label="Dismiss error"
            >
              ×
            </button>
          </div>
        )}

        {activePage === 'Overview' && (
          <>
            <section className="welcome-panel">
              <div>
                <p className="eyebrow">SYSTEM DASHBOARD</p>
                <h2>Your AI workspace, in one place.</h2>
                <p>
                  Monitor demo agents, manage MCP connections, and
                  review recent system activity.
                </p>
              </div>
              <div className="welcome-symbol" aria-hidden="true">
                ◈
              </div>
            </section>
            <h2 className="section-title">System overview</h2>
            <section className="stats-grid" aria-label="System overview">
              <article className="dashboard-card">
                <p className="card-label">BACKEND</p>
                <h2>{backendStatus}</h2>
                <p>FastAPI service</p>
              </article>

              <article className="dashboard-card">
                <p className="card-label">AI AGENT</p>
                <h2>{agent.status}</h2>
                <p>Agent status: {agent.status}</p>
              </article>

              <article className="dashboard-card">
                <p className="card-label">MCP SERVER</p>
                <h2>{isConnected ? 'Connected' : 'Disconnected'}</h2>
                <p>{isConnected ? 'Demo connection active' : 'No demo connection established'}</p>
              </article>

              <button
                type="button"
                className="dashboard-card activity-card"
                onClick={openActivityLogs}
                aria-label={`Activity Logs: ${activities.length}. Open Activity Logs`}
              >
                <p className="card-label">ACTIVITY</p>
                <h2>{activities.length}</h2>
                <p>Open Activity Logs</p>
              </button>
            </section>

            <section className="content-section">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">CONTROL CENTER</p>
                  <h2>System Health</h2>
                </div>
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={refreshBackend}
                >
                  Refresh
                </button>
              </div>

              <div className="dashboard-card">
                <div className="item-heading">
                  <div>
                    <h3>Demo Research Agent</h3>
                    <p>Backend-managed demo agent</p>
                  </div>
                  <span className="status-pill" role="status">
                    {agent.status}
                  </span>
                </div>

                <div className="button-row">
                  <button
                    type="button"
                    className="button button-primary"
                    onClick={runAgent}
                    disabled={isAgentLoading || agent.status === 'Running'}
                    aria-label="Run demo research agent"
                  >
                    Run Agent
                  </button>
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={pauseAgent}
                    disabled={isAgentLoading || agent.status !== 'Running'}
                    aria-label="Pause demo research agent"
                  >
                    Pause Agent
                  </button>
                  <button
                    type="button"
                    className="button button-danger"
                    onClick={stopAgent}
                    disabled={isAgentLoading || agent.status === 'Stopped'}
                    aria-label="Stop demo research agent"
                  >
                    Stop Agent
                  </button>
                </div>
              </div>
            </section>

            <section className="content-section">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">RECENT EVENTS</p>
                  <h2>Recent Activity</h2>
                </div>
                <button
                  type="button"
                  className="text-button"
                  onClick={openActivityLogs}
                >
                  View all
                </button>
              </div>

              <ActivityList activities={activities.slice(0, 5)} />
            </section>
          </>
        )}

        {activePage === 'AI Agents' && (
          <section className="content-section">
            <div className="dashboard-card">
              <div className="item-heading">
                <div>
                  <h2>Demo Research Agent</h2>
                  <p>Agent ID: {AGENT_ID}</p>
                </div>
                <span className="status-pill" role="status">
                  {agent.status}
                </span>
              </div>

              <p>
                Control the demo agent through the FastAPI backend.
                These controls update its simulated state.
              </p>

              <div className="button-row">
                <button
                  type="button"
                  className="button button-primary"
                  onClick={runAgent}
                  disabled={isAgentLoading || agent.status === 'Running'}
                  aria-label="Run demo research agent"
                >
                  Run Agent
                </button>
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={pauseAgent}
                  disabled={isAgentLoading || agent.status !== 'Running'}
                  aria-label="Pause demo research agent"
                >
                  Pause Agent
                </button>
                <button
                  type="button"
                  className="button button-danger"
                  onClick={stopAgent}
                  disabled={isAgentLoading || agent.status === 'Stopped'}
                  aria-label="Stop demo research agent"
                >
                  Stop Agent
                </button>
              </div>
            </div>
          </section>
        )}

        {activePage === 'MCP Connections' && (
          <section className="content-section">
            <div className="dashboard-card">
              <div className="item-heading">
                <div>
                  <p className="eyebrow">MODEL CONTEXT PROTOCOL</p>
                  <h2>Demo MCP Server</h2>
                  <p>Connection ID: {MCP_CONNECTION_ID}</p>
                </div>
                <span className="status-pill" role="status">
                  {isConnected ? 'Connected (demo)' : 'Disconnected'}
                </span>
              </div>

              <p>
                This is a simulated connection and does not contact a
                real MCP server.
              </p>

              <div className="button-row">
                <button
                  type="button"
                  className="button button-primary"
                  onClick={toggleConnection}
                  disabled={isMcpLoading || isConnected}
                  aria-label="Connect demo"
                >
                  Connect demo
                </button>
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={toggleConnection}
                  disabled={isMcpLoading || !isConnected}
                  aria-label="Disconnect demo"
                >
                  Disconnect demo
                </button>
              </div>
            </div>
            <div className="content-section">
            <div className="section-heading">
              <h2>Recent Activity</h2>
            </div>

            <ActivityList activities={activities.slice(0, 5)} />
          </div>
          </section>
        )}

        {activePage === 'Activity Logs' && (
          <section className="content-section">
            <div className="section-heading">
              <div>
                <p className="eyebrow">AUDIT TRAIL</p>
                <h2>Activity history</h2>
              </div>
              <button
                type="button"
                className="button button-secondary"
                onClick={() => {
                  setActivities([])
                  localStorage.removeItem('ainos-activities')
                }}
              >
                Clear Logs
              </button>
            </div>

            <ActivityList activities={activities} />
          </section>
        )}

        <footer className="app-footer">
          AINOS Command Center · Development Demo
        </footer>
      </main>
    </div>
  )
}

function ActivityList({ activities }) {
  if (activities.length === 0) {
    return (
      <div className="dashboard-card empty-state">
        <p>No activity recorded yet.</p>
      </div>
    )
  }

  return (
    <div className="activity-list">
      {activities.map((activity) => (
        <article className="dashboard-card activity-item" key={activity.id}>
          <span className="activity-indicator" aria-hidden="true" />
          <div>
            <p>{activity.message}</p>
            <span className="activity-time">{activity.time}</span>
          </div>
        </article>
      ))}
    </div>
  )
}

export default App