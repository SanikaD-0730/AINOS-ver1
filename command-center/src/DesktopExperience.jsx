import { useCallback, useEffect, useRef, useState } from 'react'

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

function LisaWelcome({ leaving, onSkip }) {
  return (
    <section className={'lisa-welcome' + (leaving ? ' is-leaving' : '')} aria-label="LISA welcome">
      <div className="welcome-sunset" />
      <div className="welcome-glow" />
      <img className="welcome-portrait" src="/lisa-hologram.png" alt="LISA, the AINOS assistant" />
      <div className="welcome-copy">
        <span className="welcome-overline">AINOS PERSONAL ASSISTANT</span>
        <h1>Welcome to AINOS</h1>
        <p>Hello, I’m LISA. Your desktop is ready.</p>
        <span className="welcome-sound" aria-hidden="true"><i /><i /><i /><i /><i /></span>
      </div>
      <button className="skip-intro" type="button" onClick={onSkip}>Skip intro <span aria-hidden="true">↗</span></button>
    </section>
  )
}

function SunsetDesktop({ className = '' }) {
  const [now, setNow] = useState(() => new Date())
  const [systemMenuOpen, setSystemMenuOpen] = useState(true)
  const [activeModule, setActiveModule] = useState(null)
  const [voiceState, setVoiceState] = useState('idle')
  const [voiceMessage, setVoiceMessage] = useState('Tap the orb to speak with LISA')
  const [notice, setNotice] = useState('')
  const recognitionRef = useRef(null)
  const noticeTimerRef = useRef(null)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])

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
          <span className="bar-indicator" title="Local mode">●</span>
          <button className="system-menu-trigger" type="button" aria-expanded={systemMenuOpen} aria-controls="ainos-system-menu" onClick={() => setSystemMenuOpen((open) => !open)}><span className="menu-mark">A</span><span>AINOS</span><span aria-hidden="true">⌄</span></button>
        </div>
      </header>

      <section className="weather-widget" aria-label="Date and weather">
        <div className="weather-date"><strong>{day}</strong><span>{dateLine}</span></div>
        <div className="weather-separator" />
        <div className="weather-place">TODAY IN HAMBURG</div>
        <h1>Overcast clouds,<br />with 7°C</h1>
        <div className="weather-meta"><span>Feels like 5°C</span><span>Wind 6 km/h</span><span>Humidity 80%</span></div>
        <small>Weather preview</small>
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

      {systemMenuOpen && <section className="system-menu-popover" id="ainos-system-menu" aria-label="AINOS system menu">
        <div className="popover-heading"><span>AINOS</span><small>SYSTEM</small></div>
        <div className="popover-columns">
          <div>{['Home', 'Desktop', 'Documents', 'Music', 'Pictures', 'Videos', 'Downloads'].map((item, index) => <button key={item} type="button" onClick={() => index === 0 ? openModule('overview') : openUtility(item, item + ' is available in the local desktop preview. Connect the backend to browse device content.')}><span>{['⌂', '▦', '▤', '♫', '▧', '▣', '↓'][index]}</span>{item}</button>)}</div>
          <div>{[['Computer', '▣'], ['File System', '▰'], ['Network', '◉'], ['Settings', '⚙']].map(([item, icon]) => <button key={item} type="button" onClick={() => item === 'Computer' ? openModule('overview') : openUtility(item, item + ' controls will appear here when the local service is connected.')}><span>{icon}</span>{item}</button>)}</div>
        </div>
        <div className="popover-footer">LOCAL DESKTOP · BACKEND OFFLINE</div>
      </section>}

      {activeModule && <section className="module-window" role="dialog" aria-modal="false" aria-labelledby="active-module-title">
        <header><span className="module-window-icon">{activeModule.icon}</span><h2 id="active-module-title">{activeModule.label}</h2><button type="button" aria-label="Close module" onClick={() => setActiveModule(null)}>×</button></header>
        <p>{activeModule.description}</p>
        {activeModule.id === 'overview' && <div className="local-metrics"><span>CPU <b>—</b></span><span>RAM <b>—</b></span><span>Disk <b>—</b></span><small>Live device details will appear when the backend is connected.</small></div>}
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
      utterance = new SpeechSynthesisUtterance('Welcome to AINOS. I’m Lisa. Your desktop is ready.')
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
  }, [enterDesktop])

  return (
    <div className="experience-root">
      <SunsetDesktop className={phase === 'welcome' ? 'desktop-waiting' : 'desktop-revealed'} />
      {phase !== 'desktop' && <LisaWelcome leaving={phase === 'leaving'} onSkip={enterDesktop} />}
    </div>
  )
}
