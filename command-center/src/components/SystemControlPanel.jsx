import { useCallback, useState } from 'react'
import { api } from '../services/api'

const DEFAULT_FALLBACK_LEVEL = 50

const BACKEND_STATUS_LABELS = {
  online: 'Online',
  connecting: 'Connecting',
  offline: 'Offline',
  error: 'Error',
}

function formatSignalLabel(signal) {
  if (!Number.isFinite(signal)) return ''
  if (signal >= 75) return 'Strong'
  if (signal >= 45) return 'Fair'
  return 'Weak'
}

function getSubsystemStateLabel(backendStatus, item) {
  if (backendStatus === 'connecting') return 'Connecting…'
  if (backendStatus === 'offline') return 'Offline'
  if (backendStatus === 'error') return 'Error'
  if (!item) return 'Checking…'
  if (item.status_type === 'permission_required') return 'Permission required'
  if (!item.supported || item.status_type === 'unsupported') return 'Unsupported'
  if (item.status_type === 'error') return 'Error'
  return null
}

export default function SystemControlPanel({
  backendStatus,
  backendError,
  controlState,
  onControlStateChange,
  systemOverview,
  darkMode,
  onToggleDarkMode,
  currentTime,
  onRefreshAll,
}) {
  const [wifiOpen, setWifiOpen] = useState(false)
  const [wifiNetworks, setWifiNetworks] = useState([])
  const [wifiScanning, setWifiScanning] = useState(false)
  const [wifiConnectingSsid, setWifiConnectingSsid] = useState(null)
  const [selectedSsid, setSelectedSsid] = useState(null)
  const [wifiPassword, setWifiPassword] = useState('')
  const [wifiMessage, setWifiMessage] = useState('')
  const [wifiError, setWifiError] = useState('')

  const [btOpen, setBtOpen] = useState(false)
  const [btBusy, setBtBusy] = useState(false)
  const [btConnectingId, setBtConnectingId] = useState(null)
  const [btMessage, setBtMessage] = useState('')
  const [btError, setBtError] = useState('')

  const [brightnessDraft, setBrightnessDraft] = useState(null)
  const [brightnessBusy, setBrightnessBusy] = useState(false)
  const [brightnessMsg, setBrightnessMsg] = useState('')
  const [capturedBrightness, setCapturedBrightness] = useState(() => (
    controlState?.brightness?.supported && Number.isFinite(controlState.brightness.level)
      ? controlState.brightness.level
      : null
  ))

  const [volumeDraft, setVolumeDraft] = useState(null)
  const [volumeBusy, setVolumeBusy] = useState(false)
  const [volumeMsg, setVolumeMsg] = useState('')
  const [capturedVolume, setCapturedVolume] = useState(() => (
    controlState?.volume?.supported && Number.isFinite(controlState.volume.level)
      ? { level: controlState.volume.level, muted: Boolean(controlState.volume.muted) }
      : null
  ))

  const backendOnline = backendStatus === 'online'
  const wifi = controlState?.wifi
  const bt = controlState?.bluetooth
  const brightness = controlState?.brightness
  const volume = controlState?.volume
  const battery = controlState?.battery
  const internet = controlState?.internet

  const handleWifiScan = useCallback(async () => {
    if (!backendOnline) {
      setWifiError(backendStatus === 'connecting' ? 'Connecting to backend…' : 'Backend offline.')
      return
    }
    setWifiScanning(true)
    setWifiError('')
    setWifiMessage('')
    try {
      const res = await api.getWifiNetworks()
      if (res.status) {
        onControlStateChange((prev) => (prev ? { ...prev, wifi: res.status } : prev))
      }
      setWifiNetworks(Array.isArray(res.networks) ? res.networks : [])
      if (res.error) setWifiError(res.error)
    } catch (err) {
      setWifiError(err.message || 'Unable to scan Wi-Fi networks.')
    } finally {
      setWifiScanning(false)
    }
  }, [backendOnline, backendStatus, onControlStateChange])

  const handleToggleWifiPanel = () => {
    const next = !wifiOpen
    setWifiOpen(next)
    if (next) setBtOpen(false)
    if (next && backendOnline) {
      void handleWifiScan()
    }
  }

  const handleToggleBtPanel = () => {
    const next = !btOpen
    setBtOpen(next)
    if (next) setWifiOpen(false)
  }

  const handleWifiConnect = async (ssid, passwordToSend = null) => {
    setWifiConnectingSsid(ssid)
    setWifiError('')
    setWifiMessage('')
    try {
      const res = await api.connectWifi(ssid, passwordToSend)
      if (res.status) {
        onControlStateChange((prev) => (prev ? { ...prev, wifi: res.status } : prev))
      }
      if (res.connected) {
        setWifiMessage(res.message || `Connected to ${ssid}.`)
        setSelectedSsid(null)
        setWifiPassword('')
        void handleWifiScan()
        void onRefreshAll?.()
      } else if (res.requires_password) {
        setSelectedSsid(ssid)
        setWifiError(res.message || 'Password required.')
      } else {
        setWifiError(res.message || `Could not connect to ${ssid}.`)
      }
    } catch (err) {
      setWifiError(err.message || 'Wi-Fi connection failed.')
    } finally {
      setWifiConnectingSsid(null)
      setWifiPassword('')
    }
  }

  const handleWifiDisconnect = async () => {
    setWifiConnectingSsid('__disconnect__')
    setWifiError('')
    setWifiMessage('')
    try {
      const res = await api.disconnectWifi()
      if (res.status) {
        onControlStateChange((prev) => (prev ? { ...prev, wifi: res.status } : prev))
      }
      if (res.disconnected) {
        setWifiMessage(res.message || 'Disconnected.')
      } else {
        setWifiError(res.message || 'Could not disconnect Wi-Fi.')
      }
    } catch (err) {
      setWifiError(err.message || 'Disconnect failed.')
    } finally {
      setWifiConnectingSsid(null)
    }
  }

  const handleBluetoothToggle = async () => {
    if (!backendOnline || !bt?.supported) return
    setBtBusy(true)
    setBtError('')
    setBtMessage('')
    try {
      const res = await api.toggleBluetooth(!bt.enabled)
      onControlStateChange((prev) => (prev ? { ...prev, bluetooth: res } : prev))
      if (res.error) setBtError(res.error)
      else setBtMessage(res.enabled ? 'Bluetooth enabled.' : 'Bluetooth turned off.')
    } catch (err) {
      setBtError(err.message || 'Failed to toggle Bluetooth.')
    } finally {
      setBtBusy(false)
    }
  }

  const handleBluetoothScan = async () => {
    if (!backendOnline) {
      setBtError('Backend offline.')
      return
    }
    setBtBusy(true)
    setBtError('')
    setBtMessage('')
    try {
      const res = await api.scanBluetooth()
      onControlStateChange((prev) => (prev ? { ...prev, bluetooth: res } : prev))
      if (res.error) setBtError(res.error)
      else setBtMessage(`Found ${(res.devices || []).length} device(s).`)
    } catch (err) {
      setBtError(err.message || 'Bluetooth scan failed.')
    } finally {
      setBtBusy(false)
    }
  }

  const handleBluetoothConnect = async (device) => {
    setBtConnectingId(device.id)
    setBtError('')
    setBtMessage('')
    try {
      const res = await api.connectBluetooth(device.id)
      if (res.connected) {
        setBtMessage(res.message || `Connected to ${device.name}.`)
      } else {
        setBtError(res.message || `Could not connect to ${device.name}.`)
      }
      const refreshed = await api.getControlCenter()
      onControlStateChange(refreshed)
    } catch (err) {
      setBtError(err.message || 'Bluetooth connection failed.')
    } finally {
      setBtConnectingId(null)
    }
  }

  const commitBrightness = async (nextLevel) => {
    if (!backendOnline || !brightness?.supported) return
    if (capturedBrightness === null && Number.isFinite(brightness.level)) {
      setCapturedBrightness(brightness.level)
    }
    setBrightnessBusy(true)
    setBrightnessMsg('')
    try {
      const res = await api.setBrightness(nextLevel)
      onControlStateChange((prev) => (prev ? { ...prev, brightness: res } : prev))
      setBrightnessDraft(null)
      if (res.error) setBrightnessMsg(res.error)
    } catch (err) {
      setBrightnessDraft(null)
      setBrightnessMsg(err.message || 'Failed to set brightness.')
    } finally {
      setBrightnessBusy(false)
    }
  }

  const handleResetBrightness = () => {
    const baseline = capturedBrightness ?? (Number.isFinite(brightness?.level) ? brightness.level : null)
    if (capturedBrightness === null && baseline !== null) setCapturedBrightness(baseline)
    const target = baseline !== null ? baseline : DEFAULT_FALLBACK_LEVEL
    void commitBrightness(target)
  }

  const commitVolume = async (payload) => {
    if (!backendOnline || !volume?.supported) return
    if (capturedVolume === null && Number.isFinite(volume.level)) {
      setCapturedVolume({ level: volume.level, muted: Boolean(volume.muted) })
    }
    setVolumeBusy(true)
    setVolumeMsg('')
    try {
      const res = await api.setVolume(payload)
      onControlStateChange((prev) => (prev ? { ...prev, volume: res } : prev))
      setVolumeDraft(null)
      if (res.error) setVolumeMsg(res.error)
    } catch (err) {
      setVolumeDraft(null)
      setVolumeMsg(err.message || 'Failed to adjust volume.')
    } finally {
      setVolumeBusy(false)
    }
  }

  const handleResetVolume = () => {
    const baseline = capturedVolume ?? (
      Number.isFinite(volume?.level) ? { level: volume.level, muted: Boolean(volume.muted) } : null
    )
    if (capturedVolume === null && baseline !== null) setCapturedVolume(baseline)
    const target = baseline || { level: DEFAULT_FALLBACK_LEVEL, muted: false }
    void commitVolume(target)
  }

  const displayedBrightness = brightnessDraft ?? (Number.isFinite(brightness?.level) ? brightness.level : 50)
  const displayedVolume = volumeDraft ?? (Number.isFinite(volume?.level) ? volume.level : 50)
  const btDevices = Array.isArray(bt?.devices) ? bt.devices : []
  const cpuPct = systemOverview?.cpu?.usage_percent
  const ramPct = systemOverview?.memory?.percent

  const wifiFallbackLabel = getSubsystemStateLabel(backendStatus, wifi)
  const btFallbackLabel = getSubsystemStateLabel(backendStatus, bt)
  const brightnessFallbackLabel = getSubsystemStateLabel(backendStatus, brightness)
  const volumeFallbackLabel = getSubsystemStateLabel(backendStatus, volume)

  return (
    <section
      className="system-menu-popover control-center-panel"
      id="ainos-system-menu"
      aria-label="AINOS system control center"
    >
      {/* GNOME-inspired Quick Settings Header */}
      <div className="gnome-cc-header">
        <div className="gnome-cc-title">
          <span className="gnome-cc-battery-pill" title={battery?.status || 'Power status'}>
            {battery?.supported ? `${battery.power_plugged ? '⚡' : '🔋'} ${battery.percent}%` : '🔌 AC'}
          </span>
          <span className="gnome-cc-label">System Settings</span>
        </div>
        <div className="gnome-cc-header-right">
          <span
            className={'gnome-status-pill is-' + backendStatus}
            title={backendError || `Backend ${BACKEND_STATUS_LABELS[backendStatus] || backendStatus}`}
          >
            <i aria-hidden="true" />
            {BACKEND_STATUS_LABELS[backendStatus] || 'Offline'}
          </span>
          <button
            type="button"
            className="gnome-icon-btn"
            aria-label="Refresh system status"
            title="Refresh system controls"
            onClick={() => void onRefreshAll?.()}
          >
            ↻
          </button>
        </div>
      </div>

      {backendStatus !== 'online' && (
        <p className={'gnome-banner is-' + backendStatus}>
          {backendStatus === 'connecting'
            ? 'Connecting to local AINOS system service…'
            : backendStatus === 'error'
              ? (backendError || 'System service returned an error.')
              : 'System service is offline. Start FastAPI on port 8000 for live OS controls.'}
        </p>
      )}

      {/* Sliders: Brightness & Speaker Volume (GNOME Quick Settings rows) */}
      <div className="gnome-sliders">
        <div className="gnome-slider-row">
          <span className="gnome-slider-icon" aria-hidden="true">☀</span>
          <div className="gnome-slider-main">
            <div className="gnome-slider-meta">
              <span>Brightness</span>
              <strong>
                {brightnessFallbackLabel || `${displayedBrightness}%`}
              </strong>
            </div>
            {brightness?.supported && backendOnline ? (
              <input
                type="range"
                min="0"
                max="100"
                value={displayedBrightness}
                aria-label="Display brightness"
                disabled={brightnessBusy}
                onChange={(e) => setBrightnessDraft(Number(e.target.value))}
                onMouseUp={(e) => void commitBrightness(Number(e.currentTarget.value))}
                onTouchEnd={(e) => void commitBrightness(Number(e.currentTarget.value))}
                onKeyUp={(e) => void commitBrightness(Number(e.currentTarget.value))}
              />
            ) : (
              <p className="gnome-inline-note">
                {brightnessFallbackLabel === 'Offline'
                  ? 'Requires local backend.'
                  : (brightness?.error || 'Brightness control unavailable.')}
              </p>
            )}
            {brightnessMsg && <p className="cc-status err">{brightnessMsg}</p>}
          </div>
          <button
            type="button"
            className="gnome-chip-btn"
            onClick={handleResetBrightness}
            disabled={!backendOnline || !brightness?.supported || brightnessBusy}
            title={capturedBrightness !== null ? `Reset to ${capturedBrightness}%` : 'Reset to default (50%)'}
          >
            Reset
          </button>
        </div>

        <div className="gnome-slider-row">
          <button
            type="button"
            className={'gnome-slider-icon-btn' + (volume?.muted ? ' is-muted' : '')}
            onClick={() => void commitVolume({ muted: !volume?.muted })}
            disabled={!backendOnline || !volume?.supported || volumeBusy}
            aria-label={volume?.muted ? 'Unmute speaker' : 'Mute speaker'}
            title={volume?.muted ? 'Unmute' : 'Mute'}
          >
            {volume?.muted ? '🔇' : '🔊'}
          </button>
          <div className="gnome-slider-main">
            <div className="gnome-slider-meta">
              <span>Speaker Volume</span>
              <strong>
                {volumeFallbackLabel || (volume?.muted ? `Muted (${displayedVolume}%)` : `${displayedVolume}%`)}
              </strong>
            </div>
            {volume?.supported && backendOnline ? (
              <input
                type="range"
                min="0"
                max="100"
                value={displayedVolume}
                aria-label="System speaker volume"
                disabled={volumeBusy}
                onChange={(e) => setVolumeDraft(Number(e.target.value))}
                onMouseUp={(e) => void commitVolume({ level: Number(e.currentTarget.value), muted: false })}
                onTouchEnd={(e) => void commitVolume({ level: Number(e.currentTarget.value), muted: false })}
                onKeyUp={(e) => void commitVolume({ level: Number(e.currentTarget.value), muted: false })}
              />
            ) : (
              <p className="gnome-inline-note">
                {volumeFallbackLabel === 'Offline'
                  ? 'Requires local backend.'
                  : (volume?.error || 'System audio endpoint unavailable.')}
              </p>
            )}
            {volumeMsg && <p className="cc-status err">{volumeMsg}</p>}
          </div>
          <div className="gnome-slider-btns">
            <button
              type="button"
              className={'gnome-chip-btn' + (volume?.muted ? ' is-active' : '')}
              onClick={() => void commitVolume({ muted: !volume?.muted })}
              disabled={!backendOnline || !volume?.supported || volumeBusy}
            >
              {volume?.muted ? 'Unmute' : 'Mute'}
            </button>
            <button
              type="button"
              className="gnome-chip-btn"
              onClick={handleResetVolume}
              disabled={!backendOnline || !volume?.supported || volumeBusy}
              title={capturedVolume ? `Reset to ${capturedVolume.level}%` : 'Reset to default (50%)'}
            >
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* Quick Toggle Pills: Wi-Fi, Bluetooth, Dark Mode */}
      <div className="gnome-pill-grid">
        <div className={'gnome-pill' + (wifi?.state?.toLowerCase() === 'connected' ? ' is-active' : '')}>
          <button
            type="button"
            className="gnome-pill-btn"
            onClick={handleToggleWifiPanel}
            aria-expanded={wifiOpen}
          >
            <span className="gnome-pill-icon" aria-hidden="true">📶</span>
            <span className="gnome-pill-copy">
              <strong>Wi-Fi</strong>
              <small>
                {wifiFallbackLabel
                  || (wifi?.ssid ? `${wifi.ssid} · ${wifi.signal_percent ?? '—'}%` : (wifi?.state || 'Disconnected'))}
              </small>
            </span>
            <span className="gnome-pill-arrow" aria-hidden="true">{wifiOpen ? '⌄' : '›'}</span>
          </button>
        </div>

        <div className={'gnome-pill' + (bt?.enabled ? ' is-active' : '')}>
          <button
            type="button"
            className="gnome-pill-btn"
            onClick={handleToggleBtPanel}
            aria-expanded={btOpen}
          >
            <span className="gnome-pill-icon" aria-hidden="true">ᛒ</span>
            <span className="gnome-pill-copy">
              <strong>Bluetooth</strong>
              <small>
                {btFallbackLabel
                  || (bt?.enabled ? `On · ${btDevices.filter((d) => d.connected).length} connected` : 'Off')}
              </small>
            </span>
            <span className="gnome-pill-arrow" aria-hidden="true">{btOpen ? '⌄' : '›'}</span>
          </button>
        </div>

        <div className={'gnome-pill gnome-pill-wide' + (darkMode ? ' is-active' : '')}>
          <button
            type="button"
            role="switch"
            aria-checked={darkMode}
            aria-label="Toggle dark mode"
            className="gnome-pill-btn"
            onClick={onToggleDarkMode}
          >
            <span className="gnome-pill-icon" aria-hidden="true">☾</span>
            <span className="gnome-pill-copy">
              <strong>Dark Mode</strong>
              <small>{darkMode ? 'Dark desktop style active' : 'Default AINOS theme'}</small>
            </span>
            <span className="gnome-switch-indicator" aria-hidden="true">
              {darkMode ? 'On' : 'Off'}
            </span>
          </button>
        </div>
      </div>

      {/* Expandable Wi-Fi Subpanel */}
      {wifiOpen && (
        <div className="gnome-subpanel" aria-label="Wi-Fi networks">
          <div className="gnome-subpanel-head">
            <span>{wifi?.ssid ? `Connected: ${wifi.ssid}` : (wifi?.state || 'Wi-Fi Networks')}</span>
            <div className="cc-drawer-actions">
              {wifi?.ssid && (
                <button
                  type="button"
                  className="gnome-chip-btn danger"
                  onClick={handleWifiDisconnect}
                  disabled={wifiConnectingSsid === '__disconnect__'}
                >
                  Disconnect
                </button>
              )}
              <button
                type="button"
                className="gnome-chip-btn"
                onClick={handleWifiScan}
                disabled={wifiScanning || !backendOnline}
              >
                {wifiScanning ? 'Scanning…' : 'Scan'}
              </button>
            </div>
          </div>

          {wifiMessage && <p className="cc-status ok">{wifiMessage}</p>}
          {wifiError && <p className="cc-status err">{wifiError}</p>}

          {!wifi?.supported && backendOnline ? (
            <p className="cc-empty">{wifi?.error || 'No Wi-Fi adapter detected.'}</p>
          ) : wifiNetworks.length === 0 ? (
            <p className="cc-empty">
              {wifiScanning ? 'Scanning nearby networks…' : 'No nearby Wi-Fi networks listed yet.'}
            </p>
          ) : (
            <ul className="cc-list">
              {wifiNetworks.slice(0, 8).map((net) => {
                const needsInput = selectedSsid === net.ssid
                const isBusy = wifiConnectingSsid === net.ssid
                return (
                  <li key={net.ssid} className="cc-list-item">
                    <div className="cc-list-row">
                      <div className="cc-list-info">
                        <strong>{net.ssid}</strong>
                        <small>
                          {net.signal_percent}% ({formatSignalLabel(net.signal_percent)}) · {net.authentication || 'Secured'}
                          {net.is_saved ? ' · Saved' : ''}
                        </small>
                      </div>
                      {net.is_connected ? (
                        <span className="cc-pill">Connected</span>
                      ) : (
                        <button
                          type="button"
                          className="gnome-chip-btn"
                          disabled={Boolean(wifiConnectingSsid)}
                          onClick={() => {
                            const isOpen = (net.authentication || '').toLowerCase().includes('open')
                            if (net.is_saved || isOpen) {
                              void handleWifiConnect(net.ssid)
                            } else {
                              setSelectedSsid(needsInput ? null : net.ssid)
                              setWifiPassword('')
                              setWifiError('')
                            }
                          }}
                        >
                          {isBusy ? 'Connecting…' : 'Connect'}
                        </button>
                      )}
                    </div>

                    {needsInput && (
                      <form
                        className="cc-pw-form"
                        onSubmit={(e) => {
                          e.preventDefault()
                          void handleWifiConnect(net.ssid, wifiPassword)
                        }}
                      >
                        <input
                          type="password"
                          value={wifiPassword}
                          onChange={(e) => setWifiPassword(e.target.value)}
                          placeholder="Network password"
                          aria-label={`Password for ${net.ssid}`}
                          autoComplete="off"
                          required
                        />
                        <button type="submit" className="gnome-chip-btn primary" disabled={isBusy || !wifiPassword}>
                          Join
                        </button>
                      </form>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}

      {/* Expandable Bluetooth Subpanel */}
      {btOpen && (
        <div className="gnome-subpanel" aria-label="Bluetooth devices">
          <div className="gnome-subpanel-head">
            <span>{bt?.supported ? `Bluetooth · ${bt.state}` : 'Bluetooth'}</span>
            <div className="cc-drawer-actions">
              <button
                type="button"
                className="gnome-chip-btn"
                onClick={handleBluetoothToggle}
                disabled={btBusy || !backendOnline || !bt?.supported}
              >
                {bt?.enabled ? 'Turn Off' : 'Turn On'}
              </button>
              <button
                type="button"
                className="gnome-chip-btn"
                onClick={handleBluetoothScan}
                disabled={btBusy || !backendOnline || !bt?.enabled}
              >
                {btBusy ? 'Scanning…' : 'Scan'}
              </button>
            </div>
          </div>

          {btMessage && <p className="cc-status ok">{btMessage}</p>}
          {btError && <p className="cc-status err">{btError}</p>}

          {!bt?.supported && backendOnline ? (
            <p className="cc-empty">{bt?.error || 'Bluetooth radio unavailable.'}</p>
          ) : !bt?.enabled ? (
            <p className="cc-empty">Turn on Bluetooth to scan and pair nearby devices.</p>
          ) : btDevices.length === 0 ? (
            <p className="cc-empty">No Bluetooth devices discovered. Click Scan to search.</p>
          ) : (
            <ul className="cc-list">
              {btDevices.slice(0, 8).map((dev) => (
                <li key={dev.id} className="cc-list-item">
                  <div className="cc-list-row">
                    <div className="cc-list-info">
                      <strong>{dev.name}</strong>
                      <small>
                        {dev.connected ? 'Connected' : dev.paired ? 'Paired' : 'Available'} · {dev.kind?.toUpperCase()}
                      </small>
                    </div>
                    {dev.connected ? (
                      <span className="cc-pill">Connected</span>
                    ) : (
                      <button
                        type="button"
                        className="gnome-chip-btn"
                        disabled={Boolean(btConnectingId)}
                        onClick={() => void handleBluetoothConnect(dev)}
                      >
                        {btConnectingId === dev.id ? 'Working…' : (dev.paired ? 'Connect' : 'Pair')}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Footer Status Strip: Battery, Network/Internet, System/Time */}
      <div className="gnome-cc-footer">
        <div className="gnome-stat">
          <span>Battery</span>
          <strong>
            {battery?.supported ? `${battery.percent}% · ${battery.status}` : (battery?.status || 'Unavailable')}
          </strong>
        </div>
        <div className="gnome-stat">
          <span>Network</span>
          <strong>
            {internet ? internet.status : (navigator.onLine ? 'Browser online' : 'Offline')}
          </strong>
        </div>
        <div className="gnome-stat">
          <span>System</span>
          <strong>
            {Number.isFinite(cpuPct) && Number.isFinite(ramPct)
              ? `CPU ${Math.round(cpuPct)}% · RAM ${Math.round(ramPct)}%`
              : currentTime}
          </strong>
        </div>
      </div>
    </section>
  )
}
