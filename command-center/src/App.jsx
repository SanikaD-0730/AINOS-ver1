
import { useState } from 'react'
import './App.css'

const navigation = [
  { icon: '⌂', label: 'Overview' },
  { icon: '◈', label: 'AI Agents' },
  { icon: '⌘', label: 'MCP Connections' },
  { icon: '▤', label: 'Activity Logs' },
]

function App() {
  const [activePage, setActivePage] = useState('Overview')

  // Demo agent state
  const [agentStatus, setAgentStatus] = useState('Idle')

  // No real MCP server is connected yet
  const [isConnected, setIsConnected] = useState(false)

  // Store recent actions in React state
  const [activities, setActivities] = useState([])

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

  const statusClass = (status) =>
    status.toLowerCase().replace(/\s+/g, '-')

  const renderActivities = (limit) => {
    const visibleActivities = activities.slice(
      0,
      limit ?? activities.length
    )

    if (visibleActivities.length === 0) {
      return (
        <p className="empty-state">
          No activity yet. Try an action to see it recorded here.
        </p>
      )
    }

    return (
      <div className="activity-list">
        {visibleActivities.map((activity) => (
          <article className="activity-item" key={activity.id}>
            <span
              className={`activity-dot ${activity.type}`}
            />
            <div className="activity-details">
              <p>{activity.message}</p>
              <span>{activity.time}</span>
            </div>
          </article>
        ))}
      </div>
    )
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">A</div>
          <div>
            <h2>AINOS</h2>
            <span>AI Operating System</span>
          </div>
        </div>

        <div className="nav-heading">WORKSPACE</div>

        <nav className="navigation">
          {navigation.map((item) => (
            <button
              className={`nav-item ${
                activePage === item.label ? 'active' : ''
              }`}
              key={item.label}
              type="button"
              onClick={() => setActivePage(item.label)}
            >
              <span className="nav-icon">{item.icon}</span>
              {item.label}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <span
            className={`status-dot ${
              isConnected ? 'connected' : ''
            }`}
          />
          <div>
            <strong>
              {isConnected ? 'Demo connected' : 'No backend connected'}
            </strong>
            <span>Frontend preview mode</span>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <span className="breadcrumb">Workspace /</span>
            <strong>{activePage}</strong>
          </div>
          <div className="user-avatar">V</div>
        </header>

        <section className="dashboard">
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

              <div className="content-panel">
                <div className="section-heading">
                  <h2>Agent controls</h2>
                  <span>Demo agent</span>
                </div>

                <div className="agent-card">
                  <div className="agent-info">
                    <div className="workspace-icon">◈</div>
                    <div>
                      <h3>Demo Research Agent</h3>
                      <p>
                        Sample agent for testing dashboard interactions.
                      </p>
                    </div>
                  </div>

                  <span
                    className={`state-badge ${statusClass(agentStatus)}`}
                  >
                    {agentStatus}
                  </span>

                  <div className="action-buttons">
                    <button
                      className="action-button primary"
                      onClick={runAgent}
                      disabled={agentStatus === 'Running'}
                    >
                      Run
                    </button>
                    <button
                      className="action-button"
                      onClick={pauseAgent}
                      disabled={agentStatus !== 'Running'}
                    >
                      Pause
                    </button>
                    <button
                      className="action-button danger"
                      onClick={stopAgent}
                      disabled={
                        agentStatus === 'Idle' ||
                        agentStatus === 'Stopped'
                      }
                    >
                      Stop
                    </button>
                  </div>
                </div>
              </div>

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
                {renderActivities(3)}
              </div>
            </>
          )}

          {activePage === 'AI Agents' && (
            <div className="content-panel">
              <div className="section-heading">
                <h2>Agent management</h2>
                <span>1 demo agent</span>
              </div>

              <div className="agent-card">
                <div className="agent-info">
                  <div className="workspace-icon">◈</div>
                  <div>
                    <h3>Demo Research Agent</h3>
                    <p>
                      Demonstrates state changes and activity feedback.
                    </p>
                  </div>
                </div>

                <span
                  className={`state-badge ${statusClass(agentStatus)}`}
                >
                  {agentStatus}
                </span>

                <div className="action-buttons">
                  <button
                    className="action-button primary"
                    onClick={runAgent}
                    disabled={agentStatus === 'Running'}
                  >
                    Run
                  </button>
                  <button
                    className="action-button"
                    onClick={pauseAgent}
                    disabled={agentStatus !== 'Running'}
                  >
                    Pause
                  </button>
                  <button
                    className="action-button danger"
                    onClick={stopAgent}
                    disabled={
                      agentStatus === 'Idle' ||
                      agentStatus === 'Stopped'
                    }
                  >
                    Stop
                  </button>
                </div>
              </div>
            </div>
          )}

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
                  {isConnected ? 'Connected (demo)' : 'Disconnected'}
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
              {renderActivities()}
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