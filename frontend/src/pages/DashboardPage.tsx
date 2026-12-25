import { useAuth } from '../auth/useAuth'
import { Brand } from '../components/Brand'
import { AppLink } from '../components/AppLink'

export function DashboardPage() {
  const { user, logout } = useAuth()
  if (!user) return null

  const isAdmin = user.role === 'ADMIN'
  return (
    <main className="dashboard-shell">
      <header className="dashboard-header">
        <Brand />
        <div className="dashboard-user">
          {isAdmin && (
            <nav className="top-nav-links" aria-label="Administrator navigation">
              <AppLink className="text-link is-active" to="/admin">Overview</AppLink>
              <AppLink className="text-link" to="/admin/problems">Problems</AppLink>
              <AppLink className="text-link" to="/admin/assessments">Assessments</AppLink>
              <AppLink className="text-link" to="/admin/submissions">Submissions</AppLink>
              <AppLink className="text-link" to="/admin/analytics">Analytics</AppLink>
            </nav>
          )}
          <span className="dashboard-user-name">{user.name}</span>
          <button className="button button-secondary" type="button" onClick={logout}>Sign out</button>
        </div>
      </header>
      <section className="dashboard-main">
        <div className="eyebrow">{isAdmin ? 'Administrator workspace' : 'Candidate workspace'}</div>
        <h1>{isAdmin ? 'Welcome, ' : 'You’re all set, '}{user.name.split(' ')[0]}.</h1>
        <p>
          {isAdmin
            ? 'Manage coding problems, schedule assessments, monitor submissions, and inspect leaderboards.'
            : 'Your CloudJudge candidate dashboard is ready.'}
        </p>
        {isAdmin && (
          <div className="admin-hub-grid">
            <div className="dashboard-card">
              <div className="dashboard-card-icon" aria-hidden="true">⌘</div>
              <div>
                <h2>Problem Bank</h2>
                <p>Create, edit, and organize coding problems with visible and hidden testcases.</p>
                <AppLink className="text-link dashboard-action" to="/admin/problems">Manage problems →</AppLink>
              </div>
            </div>
            <div className="dashboard-card">
              <div className="dashboard-card-icon" aria-hidden="true">◷</div>
              <div>
                <h2>Assessments</h2>
                <p>Create drafts, assign problems & points, set schedules, publish, and monitor participants.</p>
                <AppLink className="text-link dashboard-action" to="/admin/assessments">Manage assessments →</AppLink>
              </div>
            </div>
            <div className="dashboard-card">
              <div className="dashboard-card-icon" aria-hidden="true">≡</div>
              <div>
                <h2>Submissions</h2>
                <p>Monitor live candidate and practice submissions across Python, Java, and C++.</p>
                <AppLink className="text-link dashboard-action" to="/admin/submissions">View submissions →</AppLink>
              </div>
            </div>
            <div className="dashboard-card">
              <div className="dashboard-card-icon" aria-hidden="true">◔</div>
              <div>
                <h2>Analytics</h2>
                <p>Track completion rates, hardest problems, topic failure rates, and score distribution.</p>
                <AppLink className="text-link dashboard-action" to="/admin/analytics">View analytics →</AppLink>
              </div>
            </div>
          </div>
        )}
      </section>
    </main>
  )
}
