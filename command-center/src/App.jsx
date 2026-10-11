
import { useState } from 'react'
import './App.css'
import Sidebar from './components/Sidebar'
import AgentControls from './components/AgentControls'
import ActivityLog from './components/ActivityLog'

function App() {
  const [activePage, setActivePage] = useState('Overview')
  const [agentStatus, setAgentStatus] = useState('Idle')
  const [isConnected, setIsConnected] = useState(false)
  const [activities, setActivities] = useState([])

  // Record recent dashboard actions
  const addActivity = (message, type = 'info') => {
    setActivities((previous) => [
      {
        id: Date.now() + Math.random(),
        message,
        type,
        time: new Date().toLocaleTimeString(),
      },
      ...previous,
    ].slice(0, 50))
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

  // Simulated MCP connection toggle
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

  return (
    <div className="app-shell">
      <Sidebar
        activePage={activePage}
        setActivePage={setActivePage}
        isConnected={isConnected}
      />

      <main className="main-content">
        <header className="topbar">
          <div>
            <span className="breadcrumb">Workspace /</span>
            <strong>{activePage}</strong>
          </div>

          <div className="user-avatar">V</div>
        </header>

        <section className="dashboard">
          {/* Page heading */}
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

            <span className="preview-badge">
              ◉ Frontend Demo
            </span>
          </div>

          {/* Overview page */}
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
                  <span className="stat-label">
                    MCP Connections
                  </span>
                  <strong>{isConnected ? 1 : 0}</strong>
                  <span className="stat-note">
                    {isConnected
                      ? 'Demo connection enabled'
                      : 'No server connection established'}
                  </span>
                </article>

                <article className="stat-card">
                  <span className="stat-label">Active Tasks</span>
                  <strong>
                    {agentStatus === 'Running' ? 1 : 0}
                  </strong>
                  <span className="stat-note">
                    Agent status: {agentStatus}
                  </span>
                </article>
              </div>

              {/* Agent controls */}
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

              {/* Recent activity */}
              <div className="content-panel">
                <div className="section-heading">
                  <h2>Recent activity</h2>

                  <button
                    className="text-button"
                    onClick={() => setActivePage('Activity Logs')}
                  >
                    View all →
                  </button>
                </div>

                <ActivityLog
                  activities={activities}
                  limit={3}
                />
              </div>
            </>
          )}

          {/* AI Agents page */}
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

          {/* MCP Connections page */}
          {activePage === 'MCP Connections' && (
            <div className="content-panel">
              <div className="section-heading">
                <h2>Connection management</h2>
                <span>Simulation only</span>
              </div>

              <div className="agent-card">
                <div className="agent-info">
                  <div className="workspace-icon">⌘</div>

                  <div>
                    <h3>Demo MCP Server</h3>
                    <p>
                      This control changes the UI state only. It does
                      not connect to an actual MCP server.
                    </p>
                  </div>
                </div>

                <span
                  className={`state-badge ${
                    isConnected ? 'connected' : 'disconnected'
                  }`}
                >
                  {isConnected
                    ? 'Connected (demo)'
                    : 'Disconnected'}
                </span>

                <div className="action-buttons">
                  <button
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

          {/* Activity Logs page */}
          {activePage === 'Activity Logs' && (
            <div className="content-panel">
              <div className="section-heading">
                <h2>Activity history</h2>

                <button
                  className="text-button"
                  onClick={() => setActivities([])}
                  disabled={activities.length === 0}
                >
                  Clear logs
                </button>
              </div>

              <ActivityLog activities={activities} />
            </div>
          )}

          {/* Footer */}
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