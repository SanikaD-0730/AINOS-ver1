
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import App from './App'

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('AINOS Dashboard', () => {
  it('renders the dashboard heading', () => {
    render(<App />)

    expect(
      screen.getByRole('heading', { name: 'Welcome to AINOS' })
    ).toBeInTheDocument()
  })

  it('shows the system overview and health section', () => {
    render(<App />)

    expect(
      screen.getByRole('heading', { name: 'System overview' })
    ).toBeInTheDocument()

    expect(
      screen.getByRole('heading', { name: 'System Health' })
    ).toBeInTheDocument()
  })

  it('shows the Reset Demo button', () => {
    render(<App />)

    expect(
      screen.getByRole('button', { name: 'Reset Demo' })
    ).toBeInTheDocument()
  })

  it('navigates to the AI Agents page', () => {
    render(<App />)

    fireEvent.click(
      screen.getByRole('button', { name: 'AI Agents' })
    )

    expect(
      screen.getByRole('heading', { name: 'Agent management' })
    ).toBeInTheDocument()
  })

  it('runs the demo agent and updates its status', () => {
    render(<App />)

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Run demo research agent',
      })
    )

    expect(screen.getByRole('status')).toHaveTextContent('Running')

    expect(
      screen.getByText('Demo Research Agent started')
    ).toBeInTheDocument()

    expect(
      screen.getByRole('button', {
        name: 'Pause demo research agent',
      })
    ).toBeEnabled()
  })

  it('pauses the demo agent', () => {
    render(<App />)

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Run demo research agent',
      })
    )

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Pause demo research agent',
      })
    )

    expect(screen.getByRole('status')).toHaveTextContent('Paused')

    expect(
      screen.getByText('Demo Research Agent paused')
    ).toBeInTheDocument()
  })

  it('stops the demo agent', () => {
    render(<App />)

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Run demo research agent',
      })
    )

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Stop demo research agent',
      })
    )

    expect(screen.getByRole('status')).toHaveTextContent('Stopped')

    expect(
      screen.getByText('Demo Research Agent stopped')
    ).toBeInTheDocument()
  })

  it('enables the demo MCP connection', () => {
    render(<App />)

    fireEvent.click(
      screen.getByRole('button', { name: 'MCP Connections' })
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Connect demo' })
    )

    expect(screen.getByRole('status')).toHaveTextContent(
      'Connected (demo)'
    )

    expect(
      screen.getByRole('button', { name: 'Disconnect' })
    ).toBeInTheDocument()

    expect(
      screen.getByText('UI simulation enabled')
    ).toBeInTheDocument()
  })

  it('disconnects the demo MCP connection', () => {
    render(<App />)

    fireEvent.click(
      screen.getByRole('button', { name: 'MCP Connections' })
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Connect demo' })
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Disconnect' })
    )

    expect(screen.getByRole('status')).toHaveTextContent(
      'Disconnected'
    )

    expect(
      screen.getByRole('button', { name: 'Connect demo' })
    ).toBeInTheDocument()
  })

  it('resets the demo when the user confirms', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)

    render(<App />)

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Run demo research agent',
      })
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'MCP Connections' })
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Connect demo' })
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Reset Demo' })
    )

    expect(window.confirm).toHaveBeenCalledOnce()

    expect(
      screen.getByRole('heading', { name: 'Welcome to AINOS' })
    ).toBeInTheDocument()

    expect(
      screen.getByText('Agent status: Idle')
    ).toBeInTheDocument()

    expect(
      screen.getByText('No server connection established')
    ).toBeInTheDocument()

    expect(
      screen.queryByText('Demo Research Agent started')
    ).not.toBeInTheDocument()
  })

  it('does not reset the demo when the user cancels', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false)

    render(<App />)

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Run demo research agent',
      })
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Reset Demo' })
    )

    expect(
      screen.getByText('Agent status: Running')
    ).toBeInTheDocument()

    expect(
      screen.getByText('Demo Research Agent started')
    ).toBeInTheDocument()
  })

  it('opens Activity Logs from the System Health card', () => {
    render(<App />)

    fireEvent.click(
      screen.getByRole('button', {
        name: /Activity Logs: 0\. Open Activity Logs/,
      })
    )

    expect(
      screen.getByRole('heading', { name: 'Activity history' })
    ).toBeInTheDocument()
  })
})