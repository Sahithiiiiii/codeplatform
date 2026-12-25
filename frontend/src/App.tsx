import { useEffect, useState } from 'react'
import { AuthProvider } from './auth/AuthContext'
import { useAuth } from './auth/useAuth'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'
import { DashboardPage } from './pages/DashboardPage'
import { AdminProblemsPage } from './pages/AdminProblemsPage'
import { AdminAssessmentsPage } from './pages/AdminAssessmentsPage'
import { AdminSubmissionsPage } from './pages/AdminSubmissionsPage'
import { CandidateDashboardPage } from './pages/CandidateDashboardPage'
import { CandidateWorkspacePage } from './pages/CandidateWorkspacePage'
import { LeaderboardPage } from './pages/LeaderboardPage'
import { PracticeCatalogPage } from './pages/PracticeCatalogPage'
import { PracticeWorkspacePage } from './pages/PracticeWorkspacePage'
import { SubmissionHistoryPage } from './pages/SubmissionHistoryPage'
import { CandidateAnalyticsPage } from './pages/CandidateAnalyticsPage'
import { AdminAnalyticsPage } from './pages/AdminAnalyticsPage'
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
  const workspaceRoute = pathname.match(
    /^\/candidate\/assessments\/([^/]+)\/problems\/([^/]+)$/,
  )
  const candidateLeaderboardRoute = pathname.match(
    /^\/candidate\/assessments\/([^/]+)\/leaderboard$/,
  )
  const adminLeaderboardRoute = pathname.match(
    /^\/admin\/assessments\/([^/]+)\/leaderboard$/,
  )
  const practiceWorkspaceRoute = pathname.match(
    /^\/candidate\/practice\/([^/]+)$/,
  )
  const isPracticeCatalogRoute = pathname === '/candidate/practice'
  const isSubmissionHistoryRoute = pathname === '/candidate/submissions'
  const isCandidateAnalyticsRoute = pathname === '/candidate/analytics'
  const isAdminAnalyticsRoute = pathname === '/admin/analytics'
  const isWorkspaceRoute = workspaceRoute !== null
  const isCandidateLeaderboardRoute = candidateLeaderboardRoute !== null
  const isAdminLeaderboardRoute = adminLeaderboardRoute !== null
  const isPracticeWorkspaceRoute = practiceWorkspaceRoute !== null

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
    if (user?.role === 'ADMIN') {
      if (
        pathname !== '/admin'
        && !pathname.startsWith('/admin/problems')
        && !pathname.startsWith('/admin/assessments')
        && pathname !== '/admin/submissions'
        && !isAdminAnalyticsRoute
        && !isAdminLeaderboardRoute
      ) {
        window.history.replaceState({}, '', '/admin')
      }
      return
    }

    if (user?.role === 'CANDIDATE') {
      if (
        pathname !== '/candidate'
        && !isWorkspaceRoute
        && !isCandidateLeaderboardRoute
        && !isPracticeCatalogRoute
        && !isPracticeWorkspaceRoute
        && !isSubmissionHistoryRoute
        && !isCandidateAnalyticsRoute
      ) {
        window.history.replaceState({}, '', '/candidate')
      }
      return
    }

    if (pathname !== '/' && pathname !== '/login' && pathname !== '/register') {
      window.history.replaceState({}, '', '/login')
    }
  }, [
    pathname,
    user,
    isWorkspaceRoute,
    isCandidateLeaderboardRoute,
    isAdminLeaderboardRoute,
    isPracticeCatalogRoute,
    isPracticeWorkspaceRoute,
    isSubmissionHistoryRoute,
    isCandidateAnalyticsRoute,
    isAdminAnalyticsRoute,
  ])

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
    if (user.role === 'ADMIN') {
      if (pathname.startsWith('/admin/problems')) {
        return <AdminProblemsPage pathname={pathname} />
      }
      if (adminLeaderboardRoute) {
        return <LeaderboardPage key={adminLeaderboardRoute[1]} assessmentId={adminLeaderboardRoute[1]} />
      }
      if (pathname.startsWith('/admin/assessments')) {
        return <AdminAssessmentsPage pathname={pathname} />
      }
      if (pathname === '/admin/submissions') {
        return <AdminSubmissionsPage />
      }
      if (isAdminAnalyticsRoute) {
        return <AdminAnalyticsPage />
      }
    }
    if (user.role === 'CANDIDATE') {
      if (candidateLeaderboardRoute) {
        return <LeaderboardPage key={candidateLeaderboardRoute[1]} assessmentId={candidateLeaderboardRoute[1]} />
      }
      if (isCandidateAnalyticsRoute) {
        return <CandidateAnalyticsPage />
      }
      if (isSubmissionHistoryRoute) {
        return <SubmissionHistoryPage />
      }
      if (practiceWorkspaceRoute) {
        return <PracticeWorkspacePage key={practiceWorkspaceRoute[1]} problemId={practiceWorkspaceRoute[1]} />
      }
      if (isPracticeCatalogRoute) {
        return <PracticeCatalogPage />
      }
      if (workspaceRoute) {
        return (
          <CandidateWorkspacePage
            key={`${workspaceRoute[1]}:${workspaceRoute[2]}`}
            assessmentId={workspaceRoute[1]}
            problemId={workspaceRoute[2]}
          />
        )
      }
      return <CandidateDashboardPage />
    }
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
