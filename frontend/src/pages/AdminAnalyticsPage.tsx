import { useEffect, useState } from 'react'
import { analyticsApi } from '../api/analytics'
import type { AdminPlatformAnalytics } from '../api/analytics'
import { useAuth } from '../auth/useAuth'
import { AppLink } from '../components/AppLink'
import { Brand } from '../components/Brand'
import { FormAlert } from '../components/FormAlert'

export function AdminAnalyticsPage() {
  const { user, token, logout } = useAuth()
  const [data, setData] = useState<AdminPlatformAnalytics | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!token) return
    let active = true
    void analyticsApi
      .getAdminAnalytics(token)
      .then((res) => {
        if (active) setData(res)
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : 'Unable to load platform analytics.')
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => { active = false }
  }, [token])

  if (user?.role !== 'ADMIN') return null

  return (
    <main className="dashboard-shell">
      <header className="dashboard-header">
        <Brand />
        <div className="dashboard-user">
          <nav className="top-nav-links" aria-label="Administrator navigation">
            <AppLink className="text-link" to="/admin">Overview</AppLink>
            <AppLink className="text-link" to="/admin/problems">Problems</AppLink>
            <AppLink className="text-link" to="/admin/assessments">Assessments</AppLink>
            <AppLink className="text-link" to="/admin/submissions">Submissions</AppLink>
            <AppLink className="text-link is-active" to="/admin/analytics">Analytics</AppLink>
          </nav>
          <span className="dashboard-user-name">{user.name}</span>
          <button className="button button-secondary" type="button" onClick={logout}>Sign out</button>
        </div>
      </header>

      <section className="dashboard-main">
        <div className="eyebrow">Platform insights</div>
        <h1>Platform Analytics</h1>
        <p>Monitor candidate engagement, assessment completion, difficult problems, and topic failure rates.</p>

        {error && <FormAlert message={error} />}

        {isLoading ? (
          <p>Loading platform analytics…</p>
        ) : data ? (
          <>
            <div className="admin-hub-grid" style={{ marginBottom: '1.5rem' }}>
              <div className="dashboard-card">
                <div>
                  <div className="eyebrow">Candidates</div>
                  <h2 style={{ fontSize: '2rem', margin: '0.25rem 0' }}>{data.overview.totalCandidates}</h2>
                  <p>{data.overview.activeCandidates30d} active in last 30 days</p>
                </div>
              </div>
              <div className="dashboard-card">
                <div>
                  <div className="eyebrow">Submissions</div>
                  <h2 style={{ fontSize: '2rem', margin: '0.25rem 0' }}>{data.overview.totalSubmissions}</h2>
                  <p>{data.overview.acceptanceRate}% overall acceptance rate</p>
                </div>
              </div>
              <div className="dashboard-card">
                <div>
                  <div className="eyebrow">Content</div>
                  <h2 style={{ fontSize: '2rem', margin: '0.25rem 0' }}>{data.overview.totalProblems}</h2>
                  <p>Problems across {data.overview.totalAssessments} assessments</p>
                </div>
              </div>
            </div>

            <div className="dashboard-card" style={{ marginBottom: '1.5rem', display: 'block' }}>
              <h2>Assessment Completion</h2>
              {data.assessmentCompletion.length === 0 ? (
                <p>No published assessments yet.</p>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border, #e5e7eb)' }}>
                      <th style={{ padding: '0.5rem' }}>Assessment</th>
                      <th style={{ padding: '0.5rem' }}>Participants</th>
                      <th style={{ padding: '0.5rem' }}>Submitted</th>
                      <th style={{ padding: '0.5rem' }}>Timed Out</th>
                      <th style={{ padding: '0.5rem' }}>Completion</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.assessmentCompletion.map((a) => (
                      <tr key={a.id} style={{ borderBottom: '1px solid var(--border, #f1f5f9)' }}>
                        <td style={{ padding: '0.5rem' }}>{a.title}</td>
                        <td style={{ padding: '0.5rem' }}>{a.participants}</td>
                        <td style={{ padding: '0.5rem' }}>{a.submitted}</td>
                        <td style={{ padding: '0.5rem' }}>{a.timedOut}</td>
                        <td style={{ padding: '0.5rem' }}>{a.completionRate}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="admin-hub-grid" style={{ marginBottom: '1.5rem' }}>
              <div className="dashboard-card" style={{ display: 'block' }}>
                <h2>Hardest Problems</h2>
                {data.difficultProblems.length === 0 ? (
                  <p>No completed submissions yet.</p>
                ) : (
                  <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                    {data.difficultProblems.map((p) => (
                      <li key={p.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0' }}>
                        <span>{p.title} ({p.difficulty})</span>
                        <strong>{p.acceptanceRate}% ({p.accepted}/{p.attempts})</strong>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="dashboard-card" style={{ display: 'block' }}>
                <h2>Most Failed Topics</h2>
                {data.commonlyFailedTopics.length === 0 ? (
                  <p>No topic statistics yet.</p>
                ) : (
                  <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                    {data.commonlyFailedTopics.map((t) => (
                      <li key={t.topicId} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0' }}>
                        <span>{t.name}</span>
                        <strong>{t.failureRate}% fail ({t.attempts} attempts)</strong>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="dashboard-card" style={{ display: 'block' }}>
              <h2>Score Distribution</h2>
              <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                {data.scoreDistribution.map((b) => (
                  <div key={b.label} style={{ padding: '0.5rem 0.9rem', border: '1px solid var(--border, #e5e7eb)', borderRadius: '8px' }}>
                    <div className="eyebrow">{b.label}</div>
                    <strong>{b.count}</strong>
                  </div>
                ))}
              </div>
            </div>
          </>
        ) : null}
      </section>
    </main>
  )
}
