
function AgentControls({
  agentStatus,
  onRun,
  onPause,
  onStop,
  description,
}) {
  const statusClass = agentStatus
    .toLowerCase()
    .replace(/\s+/g, '-')

  return (
    <div className="agent-card">
      <div className="agent-info">
        <div className="workspace-icon">◈</div>

        <div>
          <h3>Demo Research Agent</h3>
          <p>{description}</p>
        </div>
      </div>

      <span className={`state-badge ${statusClass}`}>
        {agentStatus}
      </span>

      <div className="action-buttons">
        <button
          className="action-button primary"
          onClick={onRun}
          disabled={agentStatus === 'Running'}
        >
          Run
        </button>

        <button
          className="action-button"
          onClick={onPause}
          disabled={agentStatus !== 'Running'}
        >
          Pause
        </button>

        <button
          className="action-button danger"
          onClick={onStop}
          disabled={
            agentStatus === 'Idle' ||
            agentStatus === 'Stopped'
          }
        >
          Stop
        </button>
      </div>
    </div>
  )
}

export default AgentControls