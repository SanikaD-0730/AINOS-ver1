
const navigation = [
  { icon: 'O', label: 'Overview' },
  { icon: 'AI', label: 'AI Agents' },
  { icon: 'M', label: 'MCP Connections' },
  { icon: 'L', label: 'Activity Logs' },
]

function Sidebar({ activePage, setActivePage, isConnected }) {
  return (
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
            {isConnected
              ? 'Demo connected'
              : 'No backend connected'}
          </strong>
          <span>Frontend preview mode</span>
        </div>
      </div>
    </aside>
  )
}

export default Sidebar