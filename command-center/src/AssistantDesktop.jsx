import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './services/api'

const EMPTY_DEVICE = {
  hostname: 'This device',
  os_name: navigator.userAgentData?.platform || navigator.platform || 'Browser device',
  architecture: 'Browser',
  processor: 'Detailed metrics need the local system service',
  cpu: { usage_percent: null, logical_cores: navigator.hardwareConcurrency || null },
  memory: { percent: null, used_bytes: null, total_bytes: null },
  disk: { percent: null, used_bytes: null, total_bytes: null },
  network: { receive_bytes_per_sec: null, send_bytes_per_sec: null },
  processes: [],
}

const INITIAL_CHAT = [{
  id: 'welcome',
  from: 'lisa',
  text: 'Hello! I am LISA, your Linux Intelligent System Assistant. How can I help you today?',
}]

function formatBytes(value) {
  if (!Number.isFinite(value) || value < 0) return 'Unavailable'
  if (value < 1024) return value + ' B'
  const units = ['KB', 'MB', 'GB', 'TB']
  let amount = value / 1024
  let unit = 0
  while (amount >= 1024 && unit < units.length - 1) {
    amount /= 1024
    unit += 1
  }
  return amount.toFixed(amount >= 10 ? 0 : 1) + ' ' + units[unit]
}

function formatRate(value) {
  if (!Number.isFinite(value) || value < 0) return 'Unavailable'
  const megabits = value * 8 / 1_000_000
  return megabits.toFixed(megabits >= 10 ? 0 : 1) + ' Mbps'
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return 'Unavailable'
  const hours = Math.floor(seconds / 3600)
  const days = Math.floor(hours / 24)
  const minutes = Math.floor((seconds % 3600) / 60)
  if (days) return days + 'd ' + (hours % 24) + 'h'
  if (hours) return hours + 'h ' + minutes + 'm'
  return minutes + 'm'
}

function toPercent(value) {
  return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : null
}

function PanelHeader({ icon, title, status }) {
  return (
    <div className="panel-heading">
      <div className="panel-heading-title">
        <span className="panel-icon" aria-hidden="true">{icon}</span>
        <h2>{title}</h2>
        {status && <span className="panel-status">{status}</span>}
      </div>
      <div className="window-controls" aria-hidden="true"><span>−</span><span>□</span><span>×</span></div>
    </div>
  )
}

function Gauge({ label, value, center, detail }) {
  const percent = toPercent(value)
  return (
    <div className="gauge" aria-label={label + ': ' + (center || (percent === null ? 'Unavailable' : Math.round(percent) + '%'))}>
      <div className="gauge-ring" style={{ '--gauge-value': (percent ?? 0) + '%' }}>
        <strong>{center || (percent === null ? '—' : Math.round(percent) + '%')}</strong>
      </div>
      <span className="gauge-label">{label}</span>
      <small>{detail}</small>
    </div>
  )
}

function MetricRow({ label, value, percent, tone = 'blue' }) {
  const width = toPercent(percent) ?? 0
  return (
    <div className="monitor-metric">
      <div className="monitor-metric-label"><span>{label}</span><strong>{value}</strong></div>
      <div className={'meter meter-' + tone}><span style={{ width: width + '%' }} /></div>
    </div>
  )
}

function getSafeCommandOutput(command, device, agentStatus, mcpStatus) {
  const normalized = command.trim().toLowerCase()
  if (normalized === 'help') {
    return [
      'Available read-only commands:',
      '  neofetch       device summary',
      '  systeminfo     CPU, memory, disk and OS details',
      '  uptime         device uptime',
      '  agent status   demo agent state',
      '  mcp status     demo MCP state',
      '  date           local date and time',
      '  clear          clear this terminal view',
    ]
  }
  if (normalized === 'date') return [new Date().toString()]
  if (normalized === 'uptime') return ['System uptime: ' + formatDuration(device?.uptime_seconds)]
  if (normalized === 'agent status') return ['Demo Research Agent: ' + agentStatus]
  if (normalized === 'mcp status') return ['Demo MCP Server: ' + mcpStatus]
  if (normalized === 'neofetch' || normalized === 'systeminfo') {
    const cpu = device?.processor || 'Unavailable'
    const cores = device?.cpu?.logical_cores ? device.cpu.logical_cores + ' logical cores' : 'core count unavailable'
    const memory = device?.memory?.total_bytes ? formatBytes(device.memory.total_bytes) : 'Unavailable'
    const disk = device?.disk?.total_bytes ? formatBytes(device.disk.total_bytes) : 'Unavailable'
    return [
      '       .--.         OS: ' + (device?.os_name || 'Unavailable'),
      '      |o_o |        Host: ' + (device?.hostname || 'Unavailable'),
      '      |:_/ |        CPU: ' + cpu,
      '     //   \\ \\       Cores: ' + cores,
      '    (|     | )      Memory: ' + memory,
      '   /\\_   _/\\        Disk: ' + disk,
      '   \\___)=(___/      Terminal: AINOS safe console',
    ]
  }
  if (normalized.startsWith('echo ')) return [command.slice(5)]
  return ['Command not in the safe demo allowlist. Type help to see supported commands.']
}

function AssistantDesktop() {
  const lisaZoneRef = useRef(null)
  const lisaAvatarRef = useRef(null)
  const dragRef = useRef(null)
  const recognitionRef = useRef(null)
  const terminalInputRef = useRef(null)
  const logEndRef = useRef(null)
  const [now, setNow] = useState(() => new Date())
  const [device, setDevice] = useState(EMPTY_DEVICE)
  const [backendStatus, setBackendStatus] = useState('Checking')
  const [deviceMetricsAvailable, setDeviceMetricsAvailable] = useState(false)
  const [agentStatus, setAgentStatus] = useState('Idle')
  const [mcpStatus, setMcpStatus] = useState('Disconnected')
  const [logs, setLogs] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('ainos-activities') || '[]')
      return Array.isArray(saved) ? saved : []
    } catch {
      return []
    }
  })
  const [terminalRows, setTerminalRows] = useState([])
  const [terminalInput, setTerminalInput] = useState('')
  const [chatMessages, setChatMessages] = useState(INITIAL_CHAT)
  const [chatInput, setChatInput] = useState('')
  const [voiceStatus, setVoiceStatus] = useState('Voice ready')
  const [isListening, setIsListening] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [lisaPosition, setLisaPosition] = useState({ x: 50, y: 52 })
  const [isDraggingLisa, setIsDraggingLisa] = useState(false)
  const [notice, setNotice] = useState('')
  const [dialog, setDialog] = useState(null)

  const addLog = useCallback((message, level = 'INFO') => {
    const entry = {
      id: Date.now() + '-' + Math.random().toString(16).slice(2),
      message,
      level,
      time: new Date().toLocaleTimeString(),
    }
    setLogs((previous) => {
      const updated = [entry, ...previous].slice(0, 40)
      try {
        localStorage.setItem('ainos-activities', JSON.stringify(updated))
      } catch {
        // The dashboard remains usable when browser storage is disabled.
      }
      return updated
    })
  }, [])

  const refreshDashboard = useCallback(async () => {
    const results = await Promise.allSettled([
      api.getHealth(),
      api.getSystemOverview(),
      api.getAgents(),
      api.getMcpConnections(),
    ])
    const health = results[0]
    const system = results[1]
    const agents = results[2]
    const connections = results[3]

    setBackendStatus(health.status === 'fulfilled' && health.value?.status === 'ok' ? 'Online' : 'Offline')
    if (system.status === 'fulfilled') {
      setDevice(system.value)
      setDeviceMetricsAvailable(Boolean(system.value?.metrics_available))
    } else {
      setDevice(EMPTY_DEVICE)
      setDeviceMetricsAvailable(false)
    }
    if (agents.status === 'fulfilled') {
      const agent = (agents.value?.agents || []).find((item) => item.id === 'demo-research-agent')
      if (agent?.status) setAgentStatus(agent.status)
    }
    if (connections.status === 'fulfilled') {
      const connection = (connections.value?.connections || []).find((item) => item.id === 'demo-mcp')
      if (connection?.status) setMcpStatus(connection.status)
    }
    return system.status === 'fulfilled' ? system.value : null
  }, [])

  useEffect(() => {
    const clockTimer = window.setInterval(() => setNow(new Date()), 1000)
    const metricsTimer = window.setInterval(() => { void refreshDashboard() }, 5000)
    void refreshDashboard()
    return () => {
      window.clearInterval(clockTimer)
      window.clearInterval(metricsTimer)
    }
  }, [refreshDashboard])

  useEffect(() => {
    logEndRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [logs])

  useEffect(() => () => {
    recognitionRef.current?.stop()
    if ('speechSynthesis' in window) window.speechSynthesis.cancel()
  }, [])

  const showNotice = useCallback((message) => {
    setNotice(message)
    window.setTimeout(() => setNotice(''), 3600)
  }, [])

  const clampLisaPosition = useCallback((position) => {
    const zone = lisaZoneRef.current?.getBoundingClientRect()
    const avatar = lisaAvatarRef.current?.getBoundingClientRect()
    if (!zone?.width || !zone?.height || !avatar?.width || !avatar?.height) {
      return {
        x: Math.max(8, Math.min(92, position.x)),
        y: Math.max(8, Math.min(92, position.y)),
      }
    }
    const halfWidth = avatar.width / 2 / zone.width * 100
    const halfHeight = avatar.height / 2 / zone.height * 100
    return {
      x: Math.max(halfWidth, Math.min(100 - halfWidth, position.x)),
      y: Math.max(halfHeight, Math.min(100 - halfHeight, position.y)),
    }
  }, [])

  const speakResponse = useCallback((text) => {
    if (!('speechSynthesis' in window) || typeof window.SpeechSynthesisUtterance !== 'function') {
      setVoiceStatus('Speech output is not supported in this browser')
      return
    }
    window.speechSynthesis.cancel()
    const utterance = new window.SpeechSynthesisUtterance(text)
    utterance.onstart = () => { setIsSpeaking(true); setVoiceStatus('Lisa is speaking') }
    utterance.onend = () => { setIsSpeaking(false); setVoiceStatus('Voice ready') }
    utterance.onerror = () => { setIsSpeaking(false); setVoiceStatus('Speech output stopped') }
    window.speechSynthesis.speak(utterance)
  }, [])

  const handleLisaRequest = useCallback(async (rawText, speak = false) => {
    const text = rawText.trim()
    if (!text) return
    setChatMessages((previous) => [...previous, {
      id: Date.now() + '-user',
      from: 'user',
      text,
    }].slice(-12))
    const query = text.toLowerCase()
    let answer = ''

    if (query.includes('time')) {
      answer = 'The time is ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + '.'
    } else if (query.includes('open terminal') || query.includes('terminal')) {
      terminalInputRef.current?.focus()
      answer = 'The AINOS terminal is ready. It only accepts the safe demo commands shown by typing help.'
    } else if (query.includes('move lisa') || query.includes('move yourself')) {
      const step = 12
      setLisaPosition((position) => {
        const next = { ...position }
        if (query.includes('left')) next.x = Math.max(12, position.x - step)
        else if (query.includes('right')) next.x = Math.min(88, position.x + step)
        else if (query.includes('up')) next.y = Math.max(14, position.y - step)
        else if (query.includes('down')) next.y = Math.min(84, position.y + step)
        return clampLisaPosition(next)
      })
      answer = 'I moved. You can also drag my hologram with your pointer or use the arrow keys when it is focused.'
    } else if (query.includes('system') || query.includes('cpu') || query.includes('memory') || query.includes('device')) {
      const current = await refreshDashboard()
      const cpu = current?.cpu?.usage_percent
      const ram = current?.memory?.percent
      answer = Number.isFinite(cpu) && Number.isFinite(ram)
        ? 'Device status: CPU ' + Math.round(cpu) + ' percent, memory ' + Math.round(ram) + ' percent. The System Monitor shows the full device details.'
        : 'I can identify this browser device, but live CPU, memory, disk and network readings need the local AINOS system service.'
    } else if (query.includes('run agent')) {
      try {
        const result = await api.runAgent('demo-research-agent', { task: text })
        if (result.agent?.status) setAgentStatus(result.agent.status)
        answer = result.message || 'The demo agent was started.'
        addLog(answer)
      } catch (error) {
        answer = 'The demo agent could not be reached: ' + error.message
        addLog(answer, 'WARN')
      }
    } else if (query.includes('pause agent')) {
      try {
        const result = await api.pauseAgent('demo-research-agent')
        if (result.agent?.status) setAgentStatus(result.agent.status)
        answer = result.message || 'The demo agent was paused.'
        addLog(answer)
      } catch (error) {
        answer = 'The demo agent could not be paused: ' + error.message
        addLog(answer, 'WARN')
      }
    } else if (query.includes('stop agent')) {
      try {
        const result = await api.stopAgent('demo-research-agent')
        if (result.agent?.status) setAgentStatus(result.agent.status)
        answer = result.message || 'The demo agent was stopped.'
        addLog(answer)
      } catch (error) {
        answer = 'The demo agent could not be stopped: ' + error.message
        addLog(answer, 'WARN')
      }
    } else if (query.includes('connect mcp')) {
      try {
        const result = await api.connectMcp('demo-mcp')
        if (result.connection?.status) setMcpStatus(result.connection.status)
        answer = result.message || 'The demo MCP connection was enabled.'
        addLog(answer)
      } catch (error) {
        answer = 'The demo MCP connection could not be changed: ' + error.message
        addLog(answer, 'WARN')
      }
    } else if (query.includes('disconnect mcp')) {
      try {
        const result = await api.disconnectMcp('demo-mcp')
        if (result.connection?.status) setMcpStatus(result.connection.status)
        answer = result.message || 'The demo MCP connection was disconnected.'
        addLog(answer)
      } catch (error) {
        answer = 'The demo MCP connection could not be changed: ' + error.message
        addLog(answer, 'WARN')
      }
    } else {
      answer = 'I heard you. I can report device status, open the terminal, tell the time, move around the desktop, and control the demo agent or MCP connection. Connect an AI model for open-ended answers.'
    }

    setChatMessages((previous) => [...previous, {
      id: Date.now() + '-lisa',
      from: 'lisa',
      text: answer,
    }].slice(-12))
    if (speak) speakResponse(answer)
    else setVoiceStatus('Voice ready')
    addLog('LISA handled: ' + text)
  }, [addLog, clampLisaPosition, refreshDashboard, speakResponse])

  const toggleVoiceRecognition = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop()
      recognitionRef.current = null
      setIsListening(false)
      setVoiceStatus('Voice input stopped')
      return
    }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Recognition) {
      setVoiceStatus('Voice input is unavailable. Use Chrome or Edge on localhost or HTTPS.')
      return
    }
    try {
      const recognition = new Recognition()
      recognition.lang = 'en-US'
      recognition.interimResults = false
      recognition.maxAlternatives = 1
      recognition.onstart = () => { setIsListening(true); setVoiceStatus('Listening…') }
      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || ''
        setVoiceStatus('Heard: ' + transcript)
        void handleLisaRequest(transcript, true)
      }
      recognition.onerror = (event) => {
        setIsListening(false)
        setVoiceStatus(event.error === 'not-allowed' ? 'Microphone permission was denied' : 'Voice input error: ' + event.error)
      }
      recognition.onend = () => {
        setIsListening(false)
        recognitionRef.current = null
      }
      recognitionRef.current = recognition
      recognition.start()
    } catch {
      setIsListening(false)
      recognitionRef.current = null
      setVoiceStatus('Could not start voice input. Check microphone permission.')
    }
  }

  const submitChat = (event) => {
    event.preventDefault()
    const message = chatInput
    setChatInput('')
    void handleLisaRequest(message)
  }

  const submitTerminal = (event) => {
    event.preventDefault()
    const command = terminalInput.trim()
    if (!command) return
    setTerminalInput('')
    addLog('Terminal command: ' + command)
    if (command.toLowerCase() === 'clear') {
      setTerminalRows([])
      return
    }
    const lines = getSafeCommandOutput(command, device, agentStatus, mcpStatus)
    setTerminalRows((previous) => [...previous, { id: Date.now(), command, lines }].slice(-8))
  }

  const moveLisa = (event) => {
    if (!dragRef.current || !lisaZoneRef.current) return
    const rect = lisaZoneRef.current.getBoundingClientRect()
    const dx = ((event.clientX - dragRef.current.startX) / rect.width) * 100
    const dy = ((event.clientY - dragRef.current.startY) / rect.height) * 100
    setLisaPosition(clampLisaPosition({
      x: Math.max(8, Math.min(92, dragRef.current.startPosition.x + dx)),
      y: Math.max(8, Math.min(92, dragRef.current.startPosition.y + dy)),
    }))
  }

  const startLisaDrag = (event) => {
    if (event.button !== 0) return
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      startPosition: lisaPosition,
    }
    setIsDraggingLisa(true)
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  const endLisaDrag = (event) => {
    dragRef.current = null
    setIsDraggingLisa(false)
    event.currentTarget.releasePointerCapture?.(event.pointerId)
  }

  const moveLisaWithKeys = (event) => {
    const changes = {
      ArrowLeft: [-4, 0],
      ArrowRight: [4, 0],
      ArrowUp: [0, -4],
      ArrowDown: [0, 4],
    }
    const change = changes[event.key]
    if (!change) return
    event.preventDefault()
    setLisaPosition((position) => clampLisaPosition({
      x: Math.max(8, Math.min(92, position.x + change[0])),
      y: Math.max(8, Math.min(92, position.y + change[1])),
    }))
  }

  const refreshDeviceShortcut = async () => {
    const data = await refreshDashboard()
    addLog('Device information refreshed')
    showNotice(data ? 'Device readings refreshed. Installing OS updates needs native integration.' : 'Local system service is unavailable')
  }

  const clearCacheShortcut = () => {
    const confirmed = window.confirm('Clear the AINOS local activity history stored in this browser?')
    if (!confirmed) return
    setLogs([])
    try {
      localStorage.removeItem('ainos-activities')
    } catch {
      // Ignore unavailable browser storage.
    }
    addLog('AINOS activity history cleared')
    showNotice('AINOS local activity history cleared')
  }

  const exportBackup = () => {
    const backup = {
      product: 'AINOS',
      exportedAt: new Date().toISOString(),
      activities: logs,
      demoAgentStatus: agentStatus,
      demoMcpStatus: mcpStatus,
    }
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'ainos-local-backup.json'
    link.click()
    URL.revokeObjectURL(url)
    addLog('AINOS local backup downloaded')
    showNotice('AINOS activity backup downloaded')
  }

  const openSystemInfo = () => {
    setDialog({
      title: 'Device information',
      body: [
        'Host: ' + (device?.hostname || 'This device'),
        'Operating system: ' + (device?.os_name || EMPTY_DEVICE.os_name),
        'Architecture: ' + (device?.architecture || 'Unavailable'),
        'Processor: ' + (device?.processor || 'Unavailable'),
        'Logical cores: ' + (device?.cpu?.logical_cores || 'Unavailable'),
        'System metrics: ' + (deviceMetricsAvailable ? 'Live through local AINOS service' : 'Unavailable until the local system service is running'),
      ],
    })
  }

  const cpuPercent = device?.cpu?.usage_percent
  const memoryPercent = device?.memory?.percent
  const diskPercent = device?.disk?.percent
  const networkReceive = device?.network?.receive_bytes_per_sec
  const networkSend = device?.network?.send_bytes_per_sec
  const networkTotalMbps = Number.isFinite(networkReceive) && Number.isFinite(networkSend)
    ? (networkReceive + networkSend) * 8 / 1_000_000
    : null
  const currentClock = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  const fullDate = now.toLocaleDateString([], { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })
  const terminalSystemSummary = [
    'AINOS · LISA WORKSTATION',
    'OS: ' + (device?.os_name || EMPTY_DEVICE.os_name),
    'Host: ' + (device?.hostname || 'This device'),
    'CPU: ' + (device?.processor || 'Unavailable'),
    'Memory: ' + (device?.memory?.total_bytes ? formatBytes(device.memory.total_bytes) : 'Unavailable'),
    'Uptime: ' + formatDuration(device?.uptime_seconds),
    'Terminal: read-only demo console',
  ].join('\n')

  return (
    <main className="assistant-desktop">
      <div className="neon-city" aria-hidden="true">
        <div className="city-haze" />
        <div className="city-buildings"><span /><span /><span /><span /><span /><span /><span /></div>
        <div className="city-lights" />
      </div>

      <header className="desktop-topbar">
        <div className="topbar-brand"><span className="brand-orbit">◉</span><span>AINOS</span><small>LISA WORKSTATION</small></div>
        <time className="desktop-clock">{currentClock}</time>
        <div className="topbar-status">
          <span className={'connection-light ' + (backendStatus === 'Online' ? 'online' : '')} />
          <span>{backendStatus === 'Online' ? 'SYSTEM ONLINE' : backendStatus === 'Checking' ? 'CONNECTING' : 'LOCAL MODE'}</span>
          <span className="topbar-divider" />
          <span>{fullDate}</span>
        </div>
      </header>

      <section className="lisa-zone" ref={lisaZoneRef} aria-label="Movable Lisa assistant">
        <div
          ref={lisaAvatarRef}
          className={'lisa-avatar ' + (isDraggingLisa ? 'is-dragging' : '') + (isListening ? ' is-listening' : '') + (isSpeaking ? ' is-speaking' : '')}
          style={{ left: lisaPosition.x + '%', top: lisaPosition.y + '%' }}
          role="group"
          tabIndex={0}
          aria-label="Lisa hologram"
          aria-roledescription="draggable assistant"
          onPointerDown={startLisaDrag}
          onPointerMove={moveLisa}
          onPointerUp={endLisaDrag}
          onPointerCancel={endLisaDrag}
          onKeyDown={moveLisaWithKeys}
        >
          <div className="holo-rings" aria-hidden="true"><span /><span /><span /></div>
          <div className="holo-person" aria-hidden="true">
            <img className="lisa-portrait" src="/lisa-hologram.png" alt="" draggable="false" />
          </div>
          <strong className="lisa-name">LISA</strong>
          <span className="lisa-role">AI DESKTOP ASSISTANT</span>
          <span className="drag-hint">DRAG TO MOVE</span>
        </div>
      </section>

      <section className="panel overview-panel" aria-label="System overview">
        <PanelHeader icon="◉" title="SYSTEM OVERVIEW" status={deviceMetricsAvailable ? 'LIVE' : 'DEVICE INFO'} />
        <div className="gauge-grid">
          <Gauge label="CPU" value={cpuPercent} detail={device?.cpu?.frequency_mhz ? (device.cpu.frequency_mhz / 1000).toFixed(1) + ' GHz' : 'Usage'} />
          <Gauge label="RAM" value={memoryPercent} detail={device?.memory?.used_bytes ? formatBytes(device.memory.used_bytes) + ' / ' + formatBytes(device.memory.total_bytes) : 'Memory usage'} />
          <Gauge label="DISK" value={diskPercent} detail={device?.disk?.used_bytes ? formatBytes(device.disk.used_bytes) + ' / ' + formatBytes(device.disk.total_bytes) : 'Storage usage'} />
          <Gauge label="NET" value={networkTotalMbps === null ? null : Math.min(100, networkTotalMbps / 10)} center={networkTotalMbps === null ? '—' : networkTotalMbps.toFixed(1)} detail={networkTotalMbps === null ? 'Traffic unavailable' : 'Mbps total'} />
        </div>
        <div className="device-caption">
          <span>{device?.hostname || 'This device'}</span>
          <span>{device?.os_name || EMPTY_DEVICE.os_name} · {device?.architecture || 'Browser'}</span>
        </div>
        {!deviceMetricsAvailable && <p className="metrics-note">Run the local AINOS system service for live CPU, memory, disk, network and process readings.</p>}
      </section>

      <section className="panel terminal-panel" aria-label="Safe terminal">
        <PanelHeader icon=">_" title="TERMINAL" status="READ ONLY" />
        <div className="terminal-screen">
          <p className="terminal-command"><span>lisa@ainos:~$</span> neofetch</p>
          <pre>{terminalSystemSummary}</pre>
          {terminalRows.map((row) => (
            <div className="terminal-result" key={row.id}>
              <p className="terminal-command"><span>lisa@ainos:~$</span> {row.command}</p>
              <pre>{row.lines.join('\n')}</pre>
            </div>
          ))}
          <div className="terminal-current" />
        </div>
        <form className="terminal-form" onSubmit={submitTerminal}>
          <label className="terminal-prompt" htmlFor="terminal-command">lisa@ainos:~$</label>
          <input
            id="terminal-command"
            ref={terminalInputRef}
            value={terminalInput}
            onChange={(event) => setTerminalInput(event.target.value)}
            aria-label="Enter a safe terminal command"
            placeholder="type help"
            autoComplete="off"
            spellCheck="false"
          />
          <button type="submit" aria-label="Run terminal command">↵</button>
        </form>
      </section>

      <section className="panel logs-panel" aria-label="Real-time activity logs">
        <PanelHeader icon="⌁" title="REAL-TIME LOGS" status="LOCAL" />
        <div className="log-list" aria-live="polite">
          {logs.length ? logs.slice(0, 5).map((entry) => (
            <p className="log-line" key={entry.id}>
              <time>{entry.time}</time><b className={'log-level ' + String(entry.level || 'INFO').toLowerCase()}>[{entry.level || 'INFO'}]</b><span>{entry.message}</span>
            </p>
          )) : <p className="log-empty">LISA is ready. Dashboard events will appear here.</p>}
          <div ref={logEndRef} />
        </div>
      </section>

      <section className="panel chat-panel" aria-label="LISA chat interface">
        <PanelHeader icon="✦" title="AI CHAT INTERFACE" status="LISA" />
        <div className="chat-messages" aria-live="polite">
          {chatMessages.map((message) => (
            <div className={'chat-bubble ' + message.from} key={message.id}>
              {message.from === 'lisa' && <span className="bubble-speaker">LISA</span>}
              <p>{message.text}</p>
            </div>
          ))}
        </div>
        <div className="chat-suggestions">
          <button type="button" onClick={() => void handleLisaRequest('Show system status')}>System status</button>
          <button type="button" onClick={() => void handleLisaRequest('Open terminal')}>Open terminal</button>
        </div>
        <form className="chat-form" onSubmit={submitChat}>
          <input value={chatInput} onChange={(event) => setChatInput(event.target.value)} placeholder="Ask LISA anything..." aria-label="Message LISA" />
          <button className={'voice-button ' + (isListening ? 'listening' : '')} type="button" onClick={toggleVoiceRecognition} aria-label={isListening ? 'Stop voice recognition' : 'Start voice recognition'}>{isListening ? '■' : '●'}</button>
          <button className="send-button" type="submit" aria-label="Send message">➤</button>
        </form>
        <p className="voice-status" role="status">{voiceStatus}</p>
      </section>

      <section className="panel code-panel" aria-label="System health code example">
        <PanelHeader icon="{ }" title="CODE SNIPPET" status="PYTHON" />
        <pre className="code-content"><code>
          <span className="code-purple">from</span> <span className="code-blue">psutil</span> <span className="code-purple">import</span> cpu_percent, virtual_memory
          {'\n\n'}
          <span className="code-purple">def</span> <span className="code-blue">system_health</span>():
          {'\n'}    cpu = cpu_percent(interval=<span className="code-green">0.1</span>)
          {'\n'}    memory = virtual_memory()
          {'\n'}    <span className="code-purple">return</span> {'{'}<span className="code-pink">"cpu"</span>: cpu,
          {'\n'}            <span className="code-pink">"memory"</span>: memory.percent{'}'}
        </code></pre>
      </section>

      <section className="panel shortcuts-panel" aria-label="AINOS shortcuts">
        <PanelHeader icon="✧" title="SHORTCUTS" />
        <div className="shortcut-grid">
          <button type="button" onClick={refreshDeviceShortcut}><span>⟳</span><small>Update<br />System</small></button>
          <button type="button" onClick={clearCacheShortcut}><span>♧</span><small>Clean<br />Cache</small></button>
          <button type="button" onClick={openSystemInfo}><span>▣</span><small>System<br />Info</small></button>
          <button type="button" onClick={exportBackup}><span>▤</span><small>Smart<br />Backup</small></button>
        </div>
      </section>

      <aside className="panel monitor-panel" aria-label="System monitor">
        <PanelHeader icon="⌁" title="SYSTEM MONITOR" />
        <p className="monitor-section-label">PERFORMANCE</p>
        <MetricRow label="CPU Usage" value={Number.isFinite(cpuPercent) ? Math.round(cpuPercent) + '%' : '—'} percent={cpuPercent} />
        <MetricRow label="RAM Usage" value={Number.isFinite(memoryPercent) ? Math.round(memoryPercent) + '%' : '—'} percent={memoryPercent} tone="purple" />
        <MetricRow label="Disk Usage" value={Number.isFinite(diskPercent) ? Math.round(diskPercent) + '%' : '—'} percent={diskPercent} tone="gold" />
        <div className="network-rate">
          <span>Network</span>
          <strong>{networkReceive === null || networkReceive === undefined ? '—' : '↓ ' + formatRate(networkReceive)}</strong>
          <small>{networkSend === null || networkSend === undefined ? 'Traffic unavailable' : '↑ ' + formatRate(networkSend)}</small>
        </div>
        <div className="processes">
          <p className="monitor-section-label">PROCESSES</p>
          {device?.processes?.length ? device.processes.slice(0, 6).map((process, index) => (
            <div className="process-row" key={process.name + '-' + index}><span>{process.name}</span><small>{Number.isFinite(process.memory_percent) ? process.memory_percent.toFixed(1) + '%' : ''}</small></div>
          )) : <p className="no-processes">Process list appears when local metrics are available.</p>}
        </div>
      </aside>

      {notice && <div className="desktop-notice" role="status">{notice}</div>}

      {dialog && (
        <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null) }}>
          <section className="device-dialog" role="dialog" aria-modal="true" aria-labelledby="device-dialog-title">
            <div className="dialog-heading"><h2 id="device-dialog-title">{dialog.title}</h2><button type="button" onClick={() => setDialog(null)} aria-label="Close dialog">×</button></div>
            <div className="dialog-copy">{dialog.body.map((line) => <p key={line}>{line}</p>)}</div>
            <button className="dialog-confirm" type="button" onClick={() => setDialog(null)}>Close</button>
          </section>
        </div>
      )}
    </main>
  )
}

export default AssistantDesktop

