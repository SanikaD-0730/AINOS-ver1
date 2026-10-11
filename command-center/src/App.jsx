
import { useEffect, useState } from 'react'
import './App.css'
import Sidebar from './components/Sidebar'
import AgentControls from './components/AgentControls'
import ActivityLog from './components/ActivityLog'

const ACTIVITY_STORAGE_KEY = 'ainos-activity-logs'
const AGENT_STATUS_STORAGE_KEY = 'ainos-agent-status'
const MCP_STATUS_STORAGE_KEY = 'ainos-mcp-status'

function loadActivities() {
  try {
    const savedActivities = localStorage.getItem(ACTIVITY_STORAGE_KEY)

    if (!savedActivities) return []

    const parsedActivities = JSON.parse(savedActivities)
    return Array.isArray(parsedActivities) ? parsedActivities : []
  } catch (error) {
    console.error('Could not load AINOS activity logs:', error)
    return []
  }
}

function loadStoredValue(key, fallback, allowedValues) {
  try {
    const savedValue = localStorage.getItem(key)

    return allowedValues.includes(savedValue)
      ? savedValue
      : fallback
  } catch (error) {
    console.error(`Could not load ${key}:`, error)
    return fallback
  }
}

function App() {
  const [activePage, setActivePage] = useState('Overview')

  const [agentStatus, setAgentStatus] = useState(() =>
    loadStoredValue(
      AGENT_STATUS_STORAGE_KEY,
      'Idle',
      ['Idle', 'Running', 'Paused', 'Stopped']
    )
  )

  const [isConnected, setIsConnected] = useState(() =>
    loadStoredValue(
      MCP_STATUS_STORAGE_KEY,
      'false',
      ['true', 'false']
    ) === 'true'
  )

  const [activities, setActivities] = useState(loadActivities)

  // Persist activity logs
  useEffect(() => {
    try {
      localStorage.setItem(
        ACTIVITY_STORAGE_KEY,
        JSON.stringify(activities)
      )
    } catch (error) {
      console.error('Could not save AINOS activity logs:', error)
    }
  }, [activities])

  // Persist agent and MCP demo states
  useEffect(() => {
    try {
      localStorage.setItem(AGENT_STATUS_STORAGE_KEY, agentStatus)
      localStorage.setItem(MCP_STATUS_STORAGE_KEY, String(isConnected))
    } catch (error) {
      console.error('Could not save AINOS dashboard state:', error)
    }
  }, [agentStatus, isConnected])

  const addActivity = (message, type = 'info') => {
    setActivities((previous) =>
      [
        {
          id: Date.now() + Math.random(),
          message,
          type,
          time: new Date().toLocaleTimeString(),
        },
        ...previous,
      ].slice(0, 50)
    )
  }

  // Demo agent controls
  const runAgent = () => {
    setAgentStatus('Running')
    addActivity('Demo Research Agent started', 'success')
  }

  const pauseAgent = () => {
    setAgentStatus('Paused')
    addActivity('Demo Research Agent paused', 'warning')
  }

  const stopAgent = () => {
    setAgentStatus('Stopped')
    addActivity('Demo Research Agent stopped', 'warning')
  }

  // Demo MCP connection toggle
  const toggleConnection = () => {
    const nextStatus = !isConnected
    setIsConnected(nextStatus)

    addActivity(
      nextStatus
        ? 'Demo MCP connection enabled in the UI'
        : 'Demo MCP connection disabled in the UI',
      nextStatus ? 'success' : 'warning'
    )
  }

  // Clear activity logs with confirmation
  const clearActivityLogs = () => {
    if (activities.length === 0) return

    const confirmed = window.confirm(
      'Are you sure you want to clear all activity logs? This action cannot be undone.'
    )

    if (confirmed) setActivities([])
  }

  // Reset all demo state
  const resetDemo = () => {
    const confirmed = window.confirm(
      'Reset the AINOS demo? This will set the agent to Idle, disconnect the demo MCP connection, and clear all activity logs.'
    )

    if (!confirmed) return

    setAgentStatus('Idle')
    setIsConnected(false)
    setActivities([])
    setActivePage('Overview')
  }

  // Reusable clickable System Health card
  const healthCard = ({
    label,
    value,
    note,
    destination,
    isOnline = false,
    showDot = false,
  }) => (
    <button
      type="button"
      className="health-card health-card-button"
      onClick={() => setActivePage(destination)}
      aria-label={`${label}: ${value}. Open ${destination}`}
      title={`Open ${destination}`}
    >
      <span className="stat-label">{label}</span>

      <strong
        className={`health-value ${isOnline ? 'online' : 'neutral'}`}
      >
        {showDot && (
          <span className="health-dot" aria-hidden="true" />
        )}
        {value}
      </strong>

      <span className="stat-note">{note}</span>
      <span className="health-card-link" aria-hidden="true">
        View details →
      </span>
    </button>
  )

  return (
    <div className="app-shell">
      <Sidebar
        activePage={activePage}
        setActivePage={setActivePage}
        isConnected={isConnected}
      />

      <main className="main-content">
        {/* TOP BAR */}
        <header className="topbar">
          <div>
            <span className="breadcrumb">Workspace /</span>
            <strong>{activePage}</strong>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="action-button danger reset-demo-button"
              onClick={resetDemo}
            >
              Reset Demo
            </button>

            <div
              className="user-avatar"
              role="img"
              aria-label="User profile"
              title="User profile"
            >
              V
            </div>
          </div>
        </header>

        <section className="dashboard">
          {/* WELCOME */}
          <div className="welcome">
            <div>
              <span className="eyebrow">COMMAND CENTER</span>

              <h1>
                {activePage === 'Overview'
                  ? 'Welcome to AINOS'
                  : activePage}
              </h1>

              <p>
                {activePage === 'Overview'
                  ? 'Your AI workspace, organized in one place.'
                  : `Manage your ${activePage.toLowerCase()} workspace.`}
              </p>
            </div>

            <span className="preview-badge">◉ Frontend Demo</span>
          </div>

          {/* OVERVIEW */}
          {activePage === 'Overview' && (
            <>
              <div className="section-heading">
                <h2>System overview</h2>
                <span>Live UI state</span>
              </div>

              <div className="stats-grid">
                <article className="stat-card">
                  <span className="stat-label">AI Agents</span>
                  <strong>1</strong>
                  <span className="stat-note">
                    One demo agent registered
                  </span>
                </article>

                <article className="stat-card">
                  <span className="stat-label">MCP Connections</span>
                  <strong>{isConnected ? 1 : 0}</strong>
                  <span className="stat-note">
                    {isConnected
                      ? 'Demo connection enabled'
                      : 'No server connection established'}
                  </span>
                </article>

                <article className="stat-card">
                  <span className="stat-label">Active Tasks</span>
                  <strong>{agentStatus === 'Running' ? 1 : 0}</strong>
                  <span className="stat-note">
                    Agent status: {agentStatus}
                  </span>
                </article>
              </div>

              {/* CLICKABLE SYSTEM HEALTH */}
              <div className="content-panel system-health-panel">
                <div className="section-heading">
                  <h2>System Health</h2>
                  <span>Click a card to explore</span>
                </div>

                <div className="system-health-grid">
                  {healthCard({
                    label: 'Frontend',
                    value: 'Online',
                    note: 'Dashboard is rendered',
                    destination: 'Overview',
                    isOnline: true,
                    showDot: true,
                  })}

                  {healthCard({
                    label: 'Agent Status',
                    value: agentStatus,
                    note: 'Demo Research Agent',
                    destination: 'AI Agents',
                    isOnline: agentStatus === 'Running',
                  })}

                  {healthCard({
                    label: 'MCP Status',
                    value: isConnected ? 'Demo Connected' : 'Disconnected',
                    note: isConnected
                      ? 'UI simulation only'
                      : 'No real server connected',
                    destination: 'MCP Connections',
                    isOnline: isConnected,
                  })}

                  {healthCard({
                    label: 'Activity Logs',
                    value: String(activities.length),
                    note: 'Events stored in this browser',
                    destination: 'Activity Logs',
                  })}
                </div>
              </div>

              {/* AGENT CONTROLS */}
              <div className="content-panel">
                <div className="section-heading">
                  <h2>Agent controls</h2>
                  <span>Demo agent</span>
                </div>

                <AgentControls
                  agentStatus={agentStatus}
                  onRun={runAgent}
                  onPause={pauseAgent}
                  onStop={stopAgent}
                  description="Sample agent for testing dashboard interactions."
                />
              </div>

              {/* RECENT ACTIVITY */}
              <div className="content-panel">
                <div className="section-heading">
                  <h2>Recent activity</h2>

                  <button
                    type="button"
                    className="text-button"
                    onClick={() => setActivePage('Activity Logs')}
                  >
                    View all →
                  </button>
                </div>

                <ActivityLog activities={activities} limit={3} />
              </div>
            </>
          )}

          {/* AI AGENTS */}
          {activePage === 'AI Agents' && (
            <div className="content-panel">
              <div className="section-heading">
                <h2>Agent management</h2>
                <span>1 demo agent</span>
              </div>

              <AgentControls
                agentStatus={agentStatus}
                onRun={runAgent}
                onPause={pauseAgent}
                onStop={stopAgent}
                description="Demonstrates state changes and activity feedback."
              />
            </div>
          )}

          {/* MCP CONNECTIONS */}
          {activePage === 'MCP Connections' && (
            <div className="content-panel">
              <div className="section-heading">
                <h2>Connection management</h2>
                <span>Simulation only</span>
              </div>

              <div className="agent-card">
                <div className="agent-info">
                  <div className="workspace-icon" aria-hidden="true">
                    ⌘
                  </div>

                  <div>
                    <h3>Demo MCP Server</h3>
                    <p>
                      This control changes the UI state only. It does not
                      connect to an actual MCP server.
                    </p>
                  </div>
                </div>

                <span
                  className={`state-badge ${
                    isConnected ? 'connected' : 'disconnected'
                  }`}
                  role="status"
                  aria-live="polite"
                >
                  {isConnected ? 'Connected (demo)' : 'Disconnected'}
                </span>

                <div className="action-buttons">
                  <button
                    type="button"
                    className={`action-button ${
                      isConnected ? 'danger' : 'primary'
                    }`}
                    onClick={toggleConnection}
                  >
                    {isConnected ? 'Disconnect' : 'Connect demo'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ACTIVITY LOGS */}
          {activePage === 'Activity Logs' && (
            <div className="content-panel">
              <div className="section-heading">
                <h2>Activity history</h2>

                <button
                  type="button"
                  className="text-button"
                  onClick={clearActivityLogs}
                  disabled={activities.length === 0}
                  aria-label="Clear all activity logs"
                >
                  Clear logs
                </button>
              </div>

              <ActivityLog activities={activities} />
            </div>
          )}

          <footer className="dashboard-footer">
            AINOS · Desktop UI development
            <span>Frontend prototype</span>
          </footer>
        </section>
      </main>
    </div>
  )
}

export default App