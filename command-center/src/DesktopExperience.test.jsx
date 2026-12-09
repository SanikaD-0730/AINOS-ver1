import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.mock('./services/api', () => ({
  api: {
    getHealth: vi.fn(),
    getPuneWeather: vi.fn(),
    getControlCenter: vi.fn(),
    getSystemOverview: vi.fn(),
    getWifiNetworks: vi.fn(),
    connectWifi: vi.fn(),
    disconnectWifi: vi.fn(),
    toggleBluetooth: vi.fn(),
    scanBluetooth: vi.fn(),
    connectBluetooth: vi.fn(),
    setBrightness: vi.fn(),
    setVolume: vi.fn(),
  },
}))

import { api } from './services/api'
import DesktopExperience from './DesktopExperience'

const MOCK_CONTROL_STATE = {
  os: 'Windows 11',
  wifi: { supported: true, enabled: true, state: 'Connected', ssid: 'Sanika', signal_percent: 95, authentication: 'WPA2-Personal' },
  bluetooth: { supported: true, enabled: false, state: 'Off', devices: [{ id: 'Bluetooth#test', name: 'Test Headphones', paired: true, connected: false, kind: 'classic' }] },
  brightness: { supported: true, level: 60, min: 0, max: 100 },
  volume: { supported: true, level: 45, muted: false },
  battery: { supported: true, percent: 61, status: 'On battery' },
  internet: { online: true, status: 'Internet connected' },
}

beforeEach(() => {
  vi.resetAllMocks()
  api.getHealth.mockResolvedValue({ status: 'ok', service: 'ainos-backend' })
  api.getControlCenter.mockResolvedValue(structuredClone(MOCK_CONTROL_STATE))
  api.getSystemOverview.mockResolvedValue({
    hostname: 'JARVIS-DEV',
    os_name: 'Windows 11',
    cpu: { usage_percent: 18 },
    memory: { percent: 54 },
    disk: { percent: 42 },
  })
  api.getPuneWeather.mockResolvedValue({
    available: true,
    location: 'Pune',
    region: 'Maharashtra, India',
    temperature_c: 32.0,
    feels_like_c: 32.9,
    humidity_percent: 28,
    wind_speed_10m: 5.0,
    wind_speed_kmh: 5.0,
    condition: 'Clear sky',
    icon: '☀',
    updated_at: '2026-12-09T13:30:00+05:30',
    cached: false,
    stale: false,
  })
  api.getWifiNetworks.mockResolvedValue({
    supported: true,
    status: MOCK_CONTROL_STATE.wifi,
    networks: [
      { ssid: 'Sanika', signal_percent: 95, authentication: 'WPA2-Personal', is_saved: true, is_connected: true },
      { ssid: 'LabWiFi', signal_percent: 62, authentication: 'WPA2-Personal', is_saved: false, is_connected: false },
    ],
  })
  api.setBrightness.mockImplementation(async (level) => ({ supported: true, level, min: 0, max: 100 }))
  api.setVolume.mockImplementation(async ({ level, muted }) => ({
    supported: true,
    level: level ?? 45,
    muted: muted ?? false,
  }))
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('DesktopExperience System Control Center & Pune Weather', () => {
  it('displays LISA time-based greeting and skips intro to desktop', async () => {
    render(<DesktopExperience />)
    expect(screen.getByText(/I’m LISA\. Your desktop is ready\./i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Skip intro/i }))
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'LISA welcome' })).not.toBeInTheDocument()
    })
  })

  it('replaces old system menu shortcuts with system controls and toggles open/closed', async () => {
    render(<DesktopExperience />)

    const menu = await screen.findByRole('region', { name: 'AINOS system control center' })
    expect(menu).toBeInTheDocument()
    expect(menu).not.toHaveTextContent('Downloads')
    expect(menu).not.toHaveTextContent('Videos')

    // Preserves desktop shortcuts and dock apps
    expect(screen.getByRole('button', { name: 'Open Overview' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open AI Agents' })).toBeInTheDocument()

    const trigger = screen.getByRole('button', { name: /AINOS/i })
    fireEvent.click(trigger)
    expect(screen.queryByRole('region', { name: 'AINOS system control center' })).not.toBeInTheDocument()

    fireEvent.click(trigger)
    expect(await screen.findByRole('region', { name: 'AINOS system control center' })).toBeInTheDocument()
  })

  it('displays live Pune weather and handles offline state honestly', async () => {
    render(<DesktopExperience />)
    expect(await screen.findByText(/PUNE, MAHARASHTRA/i)).toBeInTheDocument()
    expect(await screen.findByText(/Clear sky/i)).toBeInTheDocument()
    expect(screen.getByText(/32°C/)).toBeInTheDocument()

    cleanup()
    api.getPuneWeather.mockResolvedValueOnce({
      available: false,
      error: 'Unable to reach weather service',
    })
    render(<DesktopExperience />)
    expect(await screen.findByText(/Weather\s*unavailable/i)).toBeInTheDocument()
  })

  it('toggles dark mode and restores original sunset theme', async () => {
    const { container } = render(<DesktopExperience />)
    const root = container.firstChild
    expect(root).not.toHaveClass('theme-dark')

    const toggle = await screen.findByRole('switch', { name: 'Toggle dark mode' })
    fireEvent.click(toggle)
    expect(root).toHaveClass('theme-dark')

    fireEvent.click(toggle)
    expect(root).not.toHaveClass('theme-dark')
  })

  it('supports Wi-Fi scan, volume mute/reset, and brightness reset', async () => {
    render(<DesktopExperience />)
    await screen.findByText(/Sanika · 95%/i)

    fireEvent.click(screen.getByRole('button', { name: /Wi-Fi/i }))
    expect(await screen.findByText('LabWiFi')).toBeInTheDocument()

    const muteBtn = screen.getByRole('button', { name: 'Mute' })
    fireEvent.click(muteBtn)
    await waitFor(() => expect(api.setVolume).toHaveBeenCalledWith({ muted: true }))

    const resetBtns = screen.getAllByRole('button', { name: 'Reset' })
    fireEvent.click(resetBtns[0])
    await waitFor(() => expect(api.setBrightness).toHaveBeenCalledWith(60))
  })

  it('displays distinct Online, Offline, Unsupported, and Permission required states', async () => {
    render(<DesktopExperience />)
    expect(await screen.findByText('Online')).toBeInTheDocument()

    cleanup()
    api.getControlCenter.mockResolvedValue({
      ...MOCK_CONTROL_STATE,
      brightness: { supported: false, level: null, status_type: 'unsupported', error: 'External monitor unsupported' },
      volume: { supported: false, level: null, status_type: 'permission_required', error: 'Audio permission denied' },
    })
    render(<DesktopExperience />)
    expect(await screen.findByText('Unsupported')).toBeInTheDocument()
    expect(await screen.findByText('Permission required')).toBeInTheDocument()

    cleanup()
    api.getHealth.mockRejectedValue(new TypeError('Failed to fetch'))
    render(<DesktopExperience />)
    expect(await screen.findByText(/System service is offline/i)).toBeInTheDocument()
  })
})
