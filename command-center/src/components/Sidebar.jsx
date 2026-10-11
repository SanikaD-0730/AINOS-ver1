
const navigationItems = [
  { label: 'Overview', icon: '⌂' },
  { label: 'AI Agents', icon: '◈' },
  { label: 'MCP Connections', icon: '⌘' },
  { label: 'Activity Logs', icon: '▤' },
]

function Sidebar({ activePage, setActivePage, isConnected }) {
  return (
    <aside className="sidebar" aria-label="Main sidebar">
      <div className="brand">
        <div className="brand-icon" aria-hidden="true">
          A
        </div>

        <div>
          <h2>AINOS</h2>
          <span>AI Operating System</span>
        </div>
      </div>

      <p className="nav-heading" id="navigation-heading">
        WORKSPACE
      </p>

      <nav
        className="navigation"
        aria-labelledby="navigation-heading"
      >
        {navigationItems.map((item) => {
          const isActive = activePage === item.label

          return (
            <button
              key={item.label}
              type="button"
              className={`nav-item ${isActive ? 'active' : ''}`}
              onClick={() => setActivePage(item.label)}
              aria-current={isActive ? 'page' : undefined}
              aria-label={item.label}
              title={item.label}
            >
              <span className="nav-icon" aria-hidden="true">
                {item.icon}
              </span>

              <span className="nav-label">
                {item.label}
              </span>
            </button>
          )
        })}
      </nav>

      <div className="sidebar-bottom">
        <span
          className={`status-dot ${isConnected ? 'connected' : ''}`}
          aria-hidden="true"
        />

        <div>
          <strong>
            {isConnected
              ? 'Demo connected'
              : 'No backend connected'}
          </strong>

          <span>
            {isConnected
              ? 'UI simulation enabled'
              : 'Frontend prototype'}
          </span>
        </div>
      </div>
    </aside>
  )
}

export default Sidebar