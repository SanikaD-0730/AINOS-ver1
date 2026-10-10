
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

  return (
    <div className="app-shell">
      {/* Sidebar */}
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
          <div className="status-dot" />
          <div>
            <strong>System online</strong>
            <span>UI preview mode</span>
          </div>
        </div>
      </aside>

      {/* Main content */}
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
                  : `Explore your ${activePage.toLowerCase()} workspace.`}
              </p>
            </div>

            <span className="preview-badge">● Preview</span>
          </div>

          {/* Overview page */}
          {activePage === 'Overview' ? (
            <>
              <div className="section-heading">
                <h2>System overview</h2>
                <span>Development environment</span>
              </div>

              <div className="stats-grid">
                <article className="stat-card">
                  <span className="stat-label">AI Agents</span>
                  <strong>0</strong>
                  <span className="stat-note">
                    No agents connected yet
                  </span>
                </article>

                <article className="stat-card">
                  <span className="stat-label">MCP Connections</span>
                  <strong>0</strong>
                  <span className="stat-note">
                    Awaiting configuration
                  </span>
                </article>

                <article className="stat-card">
                  <span className="stat-label">Active Tasks</span>
                  <strong>0</strong>
                  <span className="stat-note">
                    No tasks running
                  </span>
                </article>
              </div>
            </>
          ) : (
            /* Other navigation pages */
            <section className="workspace-card">
              <div className="workspace-icon">✳</div>

              <div>
                <h2>
                  {activePage === 'AI Agents' &&
                    'Agent workspace'}

                  {activePage === 'MCP Connections' &&
                    'MCP connection workspace'}

                  {activePage === 'Activity Logs' &&
                    'Activity history'}
                </h2>

                <p>
                  {activePage === 'AI Agents' &&
                    'Agent management will be added when the backend interface is ready.'}

                  {activePage === 'MCP Connections' &&
                    'Connection configuration and server status will be integrated with the MCP backend.'}

                  {activePage === 'Activity Logs' &&
                    'System events and execution logs will appear here after integration.'}
                </p>

                <span className="connection-label">
                  <span className="small-dot" />
                  UI prototype — no backend connected
                </span>
              </div>
            </section>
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