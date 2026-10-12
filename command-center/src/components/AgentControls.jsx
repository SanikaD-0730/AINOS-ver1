
function AgentControls({
  agentStatus,
  onRun,
  onPause,
  onStop,
  description,
  disabled = false,
}) {
  const statusClass = agentStatus
    .toLowerCase()
    .replace(/\s+/g, '-')

  const statusDescriptions = {
    Idle: 'Ready to start',
    Running: 'Agent is currently running',
    Paused: 'Agent execution is paused',
    Stopped: 'Agent has been stopped',
  }

  const canRun = agentStatus !== 'Running' && !disabled
  const canPause = agentStatus === 'Running' && !disabled
  const canStop =
    ['Running', 'Paused'].includes(agentStatus) && !disabled

  return (
    <div className="agent-card">
      <div className="agent-info">
        <div className="workspace-icon" aria-hidden="true">
          ◈
        </div>

        <div>
          <h3>Demo Research Agent</h3>
          <p>{description}</p>
        </div>
      </div>

      <div className="agent-status">
        <span
          className={`state-badge ${statusClass}`}
          role="status"
          aria-live="polite"
        >
          <span className="state-indicator" aria-hidden="true" />
          {agentStatus}
        </span>

        <span className="status-description">
          {statusDescriptions[agentStatus] ??
            'Agent status unavailable'}
        </span>
      </div>

      <div className="action-buttons">
        <button
          type="button"
          className="action-button primary"
          onClick={onRun}
          disabled={!canRun}
          aria-label="Run demo research agent"
        >
          {disabled && agentStatus !== 'Running'
            ? 'Please wait…'
            : agentStatus === 'Running'
              ? 'Running…'
              : '▶ Run'}
        </button>

        <button
          type="button"
          className="action-button"
          onClick={onPause}
          disabled={!canPause}
          aria-label="Pause demo research agent"
        >
          ⏸ Pause
        </button>

        <button
          type="button"
          className="action-button danger"
          onClick={onStop}
          disabled={!canStop}
          aria-label="Stop demo research agent"
        >
          ■ Stop
        </button>
      </div>
    </div>
  )
}

export default AgentControls