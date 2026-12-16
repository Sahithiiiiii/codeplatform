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
          <span className="dashboard-user-name">{user.name}</span>
          <button className="button button-secondary" type="button" onClick={logout}>Sign out</button>
        </div>
      </header>
      <section className="dashboard-main">
        <div className="eyebrow">{isAdmin ? 'Administrator workspace' : 'Candidate workspace'}</div>
        <h1>{isAdmin ? 'Welcome, ' : 'You’re all set, '}{user.name.split(' ')[0]}.</h1>
        <p>
          {isAdmin
            ? 'Your CloudJudge administrator dashboard is ready for the next step.'
            : 'Your CloudJudge candidate dashboard is ready for the next step.'}
        </p>
        <div className="dashboard-card">
          <div className="dashboard-card-icon" aria-hidden="true">{isAdmin ? '⌘' : '✓'}</div>
          <div>
            <h2>Your workspace is ready</h2>
            <p>
              {isAdmin
                ? 'Assessment management tools will be available here as the platform grows.'
                : 'Assessment details and candidate tools will appear here when they are available.'}
            </p>
            {isAdmin && (
              <AppLink className="text-link dashboard-action" to="/admin/problems">
                Manage problems
              </AppLink>
            )}
          </div>
        </div>
      </section>
    </main>
  )
}
