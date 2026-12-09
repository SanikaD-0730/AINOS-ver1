import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './services/api'
import SystemControlPanel from './components/SystemControlPanel.jsx'

const MODULES = [
  { id: 'overview', label: 'Overview', icon: '◉', description: 'System overview, device details, and performance status.' },
  { id: 'agents', label: 'AI Agents', icon: '✧', description: 'Your AI agents will appear here. Agent controls will connect to the backend later.' },
  { id: 'mcp', label: 'MCP Connections', icon: '⌘', description: 'Manage MCP servers and connected tools when the backend is connected.' },
  { id: 'activity', label: 'Activity Logs', icon: '▤', description: 'Recent activity and LISA events will be listed here.' },
]

const FEMALE_VOICE_NAMES = /\b(female|zira|aria|jenny|samantha|hazel|susan|sara|joanna|karen|ava|emma|amy|sonia|libby|natasha|salli|kendra|kimberly|heera|priya|serena|victoria|allison|eva|tessa|moira|fiona|catherine|june|luna)\b/i

function getLisaIntroVoice() {
  const voices = window.speechSynthesis.getVoices()
  const englishVoices = voices.filter((voice) => /^en([_-]|$)/i.test(voice.lang))
  return englishVoices.find((voice) => FEMALE_VOICE_NAMES.test(voice.name) && voice.localService)
    || englishVoices.find((voice) => FEMALE_VOICE_NAMES.test(voice.name))
    || voices.find((voice) => FEMALE_VOICE_NAMES.test(voice.name))
    || englishVoices[0]
    || voices[0]
    || null
}

function getTimeGreeting(date = new Date()) {
  const hour = date.getHours()
  if (hour >= 5 && hour < 12) return 'Good morning'
  if (hour >= 12 && hour < 17) return 'Good afternoon'
  if (hour >= 17 && hour < 22) return 'Good evening'
  return 'Good night'
}

function LisaWelcome({ greeting, leaving, onSkip }) {
  return (
    <section className={'lisa-welcome' + (leaving ? ' is-leaving' : '')} aria-label="LISA welcome">
      <div className="welcome-sunset" />
      <div className="welcome-glow" />
      <img className="welcome-portrait" src="/lisa-hologram.png" alt="LISA, the AINOS assistant" />
      <div className="welcome-copy">
        <span className="welcome-overline">AINOS PERSONAL ASSISTANT</span>
        <h1>Welcome to AINOS</h1>
        <p>{greeting}, I’m LISA. Your desktop is ready.</p>
        <span className="welcome-sound" aria-hidden="true"><i /><i /><i /><i /><i /></span>
      </div>
      <button className="skip-intro" type="button" onClick={onSkip}>Skip intro <span aria-hidden="true">↗</span></button>
    </section>
  )
}

function SunsetDesktop({ className = '', darkMode, onToggleDarkMode }) {
  const [now, setNow] = useState(() => new Date())
  const [systemMenuOpen, setSystemMenuOpen] = useState(true)
  const [activeModule, setActiveModule] = useState(null)
  const [voiceState, setVoiceState] = useState('idle')
  const [voiceMessage, setVoiceMessage] = useState('Tap the orb to speak with LISA')
  const [notice, setNotice] = useState('')
  const [backendStatus, setBackendStatus] = useState('connecting')
  const [backendError, setBackendError] = useState('')
  const [controlState, setControlState] = useState(null)
  const [systemOverview, setSystemOverview] = useState(null)
  const [weatherState, setWeatherState] = useState({
    loading: true,
    available: false,
    data: null,
    error: '',
  })
  const recognitionRef = useRef(null)
  const noticeTimerRef = useRef(null)
  const didMountMenuRef = useRef(false)

  const refreshSystemData = useCallback(async () => {
    try {
      const health = await api.getHealth()
      if (health?.status !== 'ok') {
        setBackendStatus('error')
        setBackendError('Backend health check returned unexpected status.')
        return
      }
      setBackendStatus('online')
      setBackendError('')
    } catch (err) {
      const isHttpError = err?.message && /status \d+/i.test(err.message)
      setBackendStatus(isHttpError ? 'error' : 'offline')
      setBackendError(err?.message || 'Backend service is not reachable.')
      return
    }

    const [ccRes, ovRes] = await Promise.allSettled([
      api.getControlCenter(),
      api.getSystemOverview(),
    ])
    if (ccRes.status === 'fulfilled') setControlState(ccRes.value)
    if (ovRes.status === 'fulfilled') setSystemOverview(ovRes.value)
    if (ccRes.status === 'rejected' && ovRes.status === 'rejected') {
      setBackendStatus('error')
      setBackendError(ccRes.reason?.message || 'System control endpoints failed.')
    }
  }, [])

  const refreshWeather = useCallback(async (force = false) => {
    try {
      const data = await api.getPuneWeather(force)
      if (data?.available) {
        setWeatherState({ loading: false, available: true, data, error: data.error || '' })
      } else {
        setWeatherState({
          loading: false,
          available: false,
          data: null,
          error: data?.error || 'Live weather unavailable.',
        })
      }
    } catch (err) {
      setWeatherState((prev) => ({
        loading: false,
        available: Boolean(prev.data),
        data: prev.data,
        error: prev.data
          ? `Refresh failed (${err.message}). Showing last cached reading.`
          : 'Weather service unavailable (backend offline).',
      }))
    }
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    const sysInit = window.setTimeout(() => { void refreshSystemData() }, 0)
    const weatherInit = window.setTimeout(() => { void refreshWeather(false) }, 0)
    const weatherPoll = window.setInterval(() => { void refreshWeather(false) }, 600_000)
    const sysPoll = window.setInterval(() => { void refreshSystemData() }, 15_000)
    return () => {
      window.clearInterval(timer)
      window.clearTimeout(sysInit)
      window.clearTimeout(weatherInit)
      window.clearInterval(weatherPoll)
      window.clearInterval(sysPoll)
    }
  }, [refreshSystemData, refreshWeather])

  useEffect(() => {
    if (!didMountMenuRef.current) {
      didMountMenuRef.current = true
      return undefined
    }
    if (!systemMenuOpen) return undefined
    const refreshOnOpen = window.setTimeout(() => { void refreshSystemData() }, 0)
    return () => window.clearTimeout(refreshOnOpen)
  }, [systemMenuOpen, refreshSystemData])

  useEffect(() => () => {
    recognitionRef.current?.stop()
    window.speechSynthesis?.cancel()
    window.clearTimeout(noticeTimerRef.current)
  }, [])

  const showNotice = (message) => {
    setNotice(message)
    window.clearTimeout(noticeTimerRef.current)
    noticeTimerRef.current = window.setTimeout(() => setNotice(''), 2600)
  }

  const speak = (message) => {
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(message)
    utterance.rate = 0.96
    utterance.pitch = 1.04
    utterance.onend = () => setVoiceState('idle')
    window.speechSynthesis.speak(utterance)
  }

  const openModule = (id) => {
    const module = MODULES.find((item) => item.id === id)
    if (!module) return
    setActiveModule(module)
    setSystemMenuOpen(false)
  }

  const openUtility = (label, description) => {
    setActiveModule({ id: 'utility', label, icon: '▣', description })
    setSystemMenuOpen(false)
  }

  const handleVoiceCommand = (transcript) => {
    const normalized = transcript.toLowerCase()
    const module = MODULES.find((item) => normalized.includes(item.label.toLowerCase()))
    if (module || normalized.includes('system overview')) {
      const target = module || MODULES[0]
      openModule(target.id)
      setVoiceMessage('Opening ' + target.label)
      speak('Opening ' + target.label)
      setVoiceState('speaking')
      return
    }
    setVoiceMessage('I heard: “' + transcript + '”')
    speak('I heard you. Connect the AINOS backend to give me more abilities.')
    setVoiceState('speaking')
  }

  const toggleVoice = () => {
    if (voiceState === 'listening') {
      recognitionRef.current?.stop()
      setVoiceState('idle')
      setVoiceMessage('Listening stopped')
      return
    }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Recognition) {
      setVoiceMessage('Voice recognition is not available in this browser')
      showNotice('Try a browser with speech recognition support.')
      return
    }
    try {
      const recognition = new Recognition()
      recognition.lang = navigator.language || 'en-US'
      recognition.interimResults = false
      recognition.onstart = () => { setVoiceState('listening'); setVoiceMessage('Listening… speak a module name') }
      recognition.onresult = (event) => handleVoiceCommand(event.results[0][0].transcript)
      recognition.onerror = () => { setVoiceState('idle'); setVoiceMessage('Voice input stopped'); showNotice('LISA could not hear a command. Try again.') }
      recognition.onend = () => setVoiceState((current) => current === 'listening' ? 'idle' : current)
      recognitionRef.current = recognition
      recognition.start()
    } catch {
      setVoiceState('idle')
      setVoiceMessage('Tap to try voice input again')
    }
  }

  const dateParts = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: '2-digit', month: 'short' }).formatToParts(now)
  const day = dateParts.find((part) => part.type === 'day')?.value || '08'
  const dateLine = dateParts.filter((part) => ['weekday', 'month'].includes(part.type)).map((part) => part.value).join(' · ').toUpperCase()
  const currentTime = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

  return (
    <main className={'sunset-desktop ' + className} aria-label="AINOS desktop">
      <div className="sunset-sky" aria-hidden="true"><div className="sunset-cloud cloud-one" /><div className="sunset-cloud cloud-two" /><div className="sunset-city" /><div className="sunset-ground" /></div>

      <header className="desktop-bar">
        <div className="workspace-switcher" aria-label="Desktop workspace">
          {[1, 2, 3, 4].map((workspace) => <button key={workspace} type="button" className={workspace === 1 ? 'workspace active' : 'workspace'} aria-label={'Workspace ' + workspace} onClick={() => showNotice('Workspace ' + workspace)}>{workspace}</button>)}
        </div>
        <time className="bar-clock">{currentTime}</time>
        <div className="bar-actions">
          <span
            className={'bar-indicator is-' + backendStatus}
            title={
              backendStatus === 'online'
                ? 'Backend online'
                : backendStatus === 'connecting'
                  ? 'Connecting to backend…'
                  : backendStatus === 'error'
                    ? (backendError || 'Backend error')
                    : 'Backend offline'
            }
          >
            ●
          </span>
          <button className="system-menu-trigger" type="button" aria-expanded={systemMenuOpen} aria-controls="ainos-system-menu" onClick={() => setSystemMenuOpen((open) => !open)}><span className="menu-mark">A</span><span>AINOS</span><span aria-hidden="true">⌄</span></button>
        </div>
      </header>

      <section className="weather-widget" aria-label="Date and weather">
        <div className="weather-date"><strong>{day}</strong><span>{dateLine}</span></div>
        <div className="weather-separator" />
        <div className="weather-place-row">
          <span className="weather-place">PUNE, MAHARASHTRA</span>
          <button
            type="button"
            className="weather-refresh"
            aria-label="Refresh Pune weather"
            title="Refresh weather"
            onClick={() => {
              setWeatherState((prev) => ({ ...prev, loading: true }))
              void refreshWeather(true)
            }}
          >
            ↻
          </button>
        </div>
        {weatherState.loading && !weatherState.data ? (
          <>
            <h1>Loading Pune<br />weather…</h1>
            <small>Connecting to weather provider</small>
          </>
        ) : weatherState.available && weatherState.data ? (
          <>
            <h1>
              <span className="weather-icon" aria-hidden="true">{weatherState.data.icon}</span>{' '}
              {weatherState.data.condition},<br />
              {Math.round(weatherState.data.temperature_c)}°C
            </h1>
            <div className="weather-meta">
              <span>
                Feels like {Number.isFinite(weatherState.data.feels_like_c) ? `${Math.round(weatherState.data.feels_like_c)}°C` : '—'}
              </span>
              <span>
                Wind {Number.isFinite(weatherState.data.wind_speed_kmh) ? `${Math.round(weatherState.data.wind_speed_kmh)} km/h` : '—'}
              </span>
              <span>
                Humidity {Number.isFinite(weatherState.data.humidity_percent) ? `${Math.round(weatherState.data.humidity_percent)}%` : '—'}
              </span>
            </div>
            <small>
              Updated{' '}
              {weatherState.data.updated_at
                ? new Date(weatherState.data.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : 'recently'}
              {weatherState.data.stale ? ' · Cached (offline)' : weatherState.data.cached ? ' · Cached' : ' · Live'}
            </small>
            {weatherState.error && <small className="weather-warn">{weatherState.error}</small>}
          </>
        ) : (
          <>
            <h1>Weather<br />unavailable</h1>
            <small className="weather-warn">{weatherState.error || 'Connect backend for live Pune weather.'}</small>
          </>
        )}
      </section>

      <section className={'voice-orb voice-' + voiceState} aria-label="LISA voice panel">
        <div className="voice-orbit orbit-a" /><div className="voice-orbit orbit-b" />
        <span className="voice-title">LISA · AUDIO</span>
        <button className="voice-action" type="button" onClick={toggleVoice} aria-label={voiceState === 'listening' ? 'Stop voice input' : 'Start voice input'}><span aria-hidden="true">{voiceState === 'listening' ? '■' : voiceState === 'speaking' ? '♫' : '●'}</span></button>
        <span className="voice-status" aria-live="polite">{voiceMessage}</span>
        <div className="audio-wave" aria-hidden="true">{Array.from({ length: 9 }, (_, index) => <i key={index} />)}</div>
      </section>

      <section className="desktop-shortcuts" aria-label="Desktop shortcuts">
        <button type="button" onClick={() => openModule('overview')}><span>▣</span><small>Computer</small></button>
        <button type="button" onClick={() => openUtility('File System', 'The file browser window is ready. Connect the local service to browse device files.')}><span>▰</span><small>File System</small></button>
        <button type="button" onClick={() => openUtility('Network', 'Network details and controls will appear here when the local service is connected.')}><span>◉</span><small>Network</small></button>
        <button type="button" onClick={() => openModule('activity')}><span>▤</span><small>Activity</small></button>
      </section>

      {systemMenuOpen && (
        <SystemControlPanel
          backendStatus={backendStatus}
          backendError={backendError}
          controlState={controlState}
          onControlStateChange={setControlState}
          systemOverview={systemOverview}
          darkMode={darkMode}
          onToggleDarkMode={onToggleDarkMode}
          currentTime={currentTime}
          onRefreshAll={refreshSystemData}
        />
      )}

      {activeModule && <section className="module-window" role="dialog" aria-modal="false" aria-labelledby="active-module-title">
        <header><span className="module-window-icon">{activeModule.icon}</span><h2 id="active-module-title">{activeModule.label}</h2><button type="button" aria-label="Close module" onClick={() => setActiveModule(null)}>×</button></header>
        <p>{activeModule.description}</p>
        {activeModule.id === 'overview' && (
          <div className="local-metrics">
            <span>CPU <b>{Number.isFinite(systemOverview?.cpu?.usage_percent) ? `${Math.round(systemOverview.cpu.usage_percent)}%` : '—'}</b></span>
            <span>RAM <b>{Number.isFinite(systemOverview?.memory?.percent) ? `${Math.round(systemOverview.memory.percent)}%` : '—'}</b></span>
            <span>Disk <b>{Number.isFinite(systemOverview?.disk?.percent) ? `${Math.round(systemOverview.disk.percent)}%` : '—'}</b></span>
            <small>
              {backendStatus === 'online' && systemOverview?.hostname
                ? `${systemOverview.hostname} · ${systemOverview.os_name}`
                : 'Live device details will appear when the backend is connected.'}
            </small>
          </div>
        )}
        {activeModule.id !== 'overview' && <div className="module-placeholder">Preview mode · Connect the backend later</div>}
      </section>}

      <nav className="desktop-dock" aria-label="AINOS modules">
        {MODULES.map((module) => <button key={module.id} type="button" className={activeModule?.id === module.id ? 'dock-app active' : 'dock-app'} aria-label={'Open ' + module.label} title={module.label} onClick={() => openModule(module.id)}><span aria-hidden="true">{module.icon}</span><small>{module.label}</small></button>)}
      </nav>
      {notice && <div className="desktop-toast" role="status">{notice}</div>}
    </main>
  )
}

export default function DesktopExperience() {
  const [greeting] = useState(() => getTimeGreeting())
  const [darkMode, setDarkMode] = useState(false)
  const [phase, setPhase] = useState('welcome')
  const phaseRef = useRef('welcome')
  const timers = useRef([])

  const enterDesktop = useCallback(() => {
    if (phaseRef.current !== 'welcome') return
    phaseRef.current = 'leaving'
    window.speechSynthesis?.cancel()
    setPhase('leaving')
    timers.current.push(window.setTimeout(() => { phaseRef.current = 'desktop'; setPhase('desktop') }, 850))
  }, [])

  useEffect(() => {
    let utterance
    let voicesTimer
    const speakWelcome = () => {
      if (utterance || phaseRef.current !== 'welcome') return
      utterance = new SpeechSynthesisUtterance(`Welcome to AINOS. ${greeting}, I’m Lisa. Your desktop is ready.`)
      const preferredVoice = getLisaIntroVoice()
      if (preferredVoice) utterance.voice = preferredVoice
      utterance.rate = 0.92
      utterance.pitch = 1.08
      utterance.onend = () => timers.current.push(window.setTimeout(enterDesktop, 450))
      window.speechSynthesis.speak(utterance)
    }
    if ('speechSynthesis' in window) {
      if (window.speechSynthesis.getVoices().length) speakWelcome()
      else {
        window.speechSynthesis.addEventListener('voiceschanged', speakWelcome, { once: true })
        voicesTimer = window.setTimeout(speakWelcome, 900)
      }
    }
    timers.current.push(window.setTimeout(enterDesktop, 5200))
    return () => {
      window.clearTimeout(voicesTimer)
      window.speechSynthesis?.removeEventListener('voiceschanged', speakWelcome)
      timers.current.forEach(window.clearTimeout)
      window.speechSynthesis?.cancel()
    }
  }, [enterDesktop, greeting])

  return (
    <div className={'experience-root' + (darkMode ? ' theme-dark' : '')}>
      <SunsetDesktop
        className={phase === 'welcome' ? 'desktop-waiting' : 'desktop-revealed'}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((prev) => !prev)}
      />
      {phase !== 'desktop' && <LisaWelcome greeting={greeting} leaving={phase === 'leaving'} onSkip={enterDesktop} />}
    </div>
  )
}
