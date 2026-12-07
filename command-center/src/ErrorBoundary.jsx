import { Component } from 'react'

class ErrorBoundary extends Component {
  constructor(props) {
    super(props)

    this.state = {
      hasError: false,
    }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error, errorInfo) {
    console.error('AINOS dashboard error:', error, errorInfo)
  }

  handleRetry = () => {
    this.setState({ hasError: false })
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="desktop-shell">
          <header className="shell-topbar">
            <span className="activities-button">Activities</span>
            <span className="shell-clock">AINOS Recovery</span>
            <span className="shell-indicators" aria-label="Recovery screen">
              <span aria-hidden="true">!</span>
            </span>
          </header>

          <main className="desktop-stage">
            <section
              className="application-window"
              aria-label="AINOS recovery"
            >
              <div className="application-window-titlebar">
                <div className="window-controls" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
                <span>AINOS · Recovery</span>
                <span className="window-title-spacer" />
              </div>

              <div className="application-window-body">
                <section className="welcome-panel" role="alert">
                  <div>
                    <p className="eyebrow">AINOS · RECOVERY</p>
                    <h2>Something went wrong</h2>
                    <p>
                      The dashboard encountered an unexpected error. You can
                      try rendering it again.
                    </p>
                    <button
                      type="button"
                      className="button button-primary"
                      onClick={this.handleRetry}
                    >
                      Try again
                    </button>
                  </div>
                </section>
              </div>
            </section>
          </main>
        </div>
      )
    }

    return this.props.children
  }
}

export default ErrorBoundary