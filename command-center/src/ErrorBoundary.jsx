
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
        <main className="error-fallback">
          <div className="error-card">
            <div className="error-icon" aria-hidden="true">
              !
            </div>

            <p className="error-eyebrow">AINOS · RECOVERY</p>

            <h1>Something went wrong</h1>

            <p>
              The dashboard encountered an unexpected error.
              You can try rendering it again.
            </p>

            <button
              type="button"
              className="action-button primary"
              onClick={this.handleRetry}
            >
              Try again
            </button>
          </div>
        </main>
      )
    }

    return this.props.children
  }
}

export default ErrorBoundary