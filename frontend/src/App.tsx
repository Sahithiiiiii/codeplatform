import { useEffect, useState } from 'react'
import { AuthProvider } from './auth/AuthContext'
import { useAuth } from './auth/useAuth'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'
import { DashboardPage } from './pages/DashboardPage'
import './App.css'

function AppContent() {
  const [pathname, setPathname] = useState(window.location.pathname)
  const {
    user,
    isLoading,
    sessionError,
    retrySession,
    logout,
  } = useAuth()

  useEffect(() => {
    const updatePath = () => setPathname(window.location.pathname)
    window.addEventListener('popstate', updatePath)
    window.addEventListener('cloudjudge:navigate', updatePath)
    return () => {
      window.removeEventListener('popstate', updatePath)
      window.removeEventListener('cloudjudge:navigate', updatePath)
    }
  }, [])

  useEffect(() => {
    if (user) {
      const destination = user.role === 'ADMIN' ? '/admin' : '/candidate'
      if (pathname !== destination) {
        window.history.replaceState({}, '', destination)
      }
      return
    }

    if (pathname !== '/' && pathname !== '/login' && pathname !== '/register') {
      window.history.replaceState({}, '', '/login')
    }
  }, [pathname, user])

  if (isLoading) {
    return (
      <main className="session-state" aria-live="polite">
        <div className="spinner" aria-hidden="true" />
        <p>Restoring your secure session…</p>
      </main>
    )
  }

  if (sessionError) {
    return (
      <main className="session-state">
        <div className="session-error-mark" aria-hidden="true">!</div>
        <h1>We couldn’t verify your session</h1>
        <p>{sessionError}</p>
        <div className="session-actions">
          <button className="button button-primary" onClick={retrySession}>Try again</button>
          <button className="button button-secondary" onClick={logout}>Sign out</button>
        </div>
      </main>
    )
  }

  if (user) {
    return <DashboardPage />
  }

  if (pathname === '/register') return <RegisterPage />
  return <LoginPage />
}

function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  )
}

export default App
