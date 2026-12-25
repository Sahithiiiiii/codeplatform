import { useEffect, useState } from 'react'
import { analyticsApi } from '../api/analytics'
import type {
  CandidateAnalytics,
  ProblemRecommendation,
  TopicProficiencyLevel,
} from '../api/analytics'
import { useAuth } from '../auth/useAuth'
import { AppLink } from '../components/AppLink'
import { Brand } from '../components/Brand'
import { FormAlert } from '../components/FormAlert'

const PROFICIENCY_LABEL: Record<TopicProficiencyLevel, string> = {
  INSUFFICIENT_DATA: 'Needs more data',
  WEAK: 'Weak',
  DEVELOPING: 'Developing',
  STRONG: 'Strong',
}

const CATEGORY_LABEL: Record<ProblemRecommendation['category'], string> = {
  PREREQUISITE: 'Prerequisite',
  WEAK_TOPIC: 'Weak topic',
  UNDER_PRACTICED: 'Explore',
  LEVEL_UP: 'Level up',
}

export function CandidateAnalyticsPage() {
  const { user, token, logout } = useAuth()
  const [analytics, setAnalytics] = useState<CandidateAnalytics | null>(null)
  const [recommendations, setRecommendations] = useState<ProblemRecommendation[]>([])
  const [recEngine, setRecEngine] = useState<'ai' | 'rule-based'>('rule-based')
  const [recModel, setRecModel] = useState<string | null>(null)
  const [weeklyFocus, setWeeklyFocus] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!token) return
    let active = true
    void Promise.all([
      analyticsApi.getCandidateAnalytics(token),
      analyticsApi.getRecommendations(token, 6),
    ])
      .then(([stats, recRes]) => {
        if (!active) return
        setAnalytics(stats)
        setRecommendations(recRes.recommendations)
        setRecEngine(recRes.engine)
        setRecModel(recRes.model)
        setWeeklyFocus(recRes.weeklyFocus)
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : 'Unable to load analytics.')
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => { active = false }
  }, [token])

  if (user?.role !== 'CANDIDATE') return null

  const maxActivity = Math.max(
    1,
    ...(analytics?.recentActivity.map((d) => d.attempts) ?? [1]),
  )

  return (
    <main className="dashboard-shell">
      <header className="dashboard-header">
        <Brand />
        <div className="dashboard-user">
          <nav className="top-nav-links" aria-label="Candidate navigation">
            <AppLink className="text-link" to="/candidate">Assessments</AppLink>
            <AppLink className="text-link" to="/candidate/practice">Practice</AppLink>
            <AppLink className="text-link" to="/candidate/submissions">History</AppLink>
            <AppLink className="text-link is-active" to="/candidate/analytics">Analytics</AppLink>
          </nav>
          <span className="dashboard-user-name">{user.name}</span>
          <button className="button button-secondary" type="button" onClick={logout}>Sign out</button>
        </div>
      </header>

      <section className="dashboard-main">
        <div className="eyebrow">Candidate insights</div>
        <h1>Performance &amp; Recommendations</h1>
        <p>Track topic proficiency and get explainable next-step practice recommendations.</p>

        {error && <FormAlert message={error} />}

        {isLoading ? (
          <p>Loading your analytics…</p>
        ) : analytics ? (
          <>
            <div className="admin-hub-grid" style={{ marginBottom: '1.5rem' }}>
              <div className="dashboard-card">
                <div>
                  <div className="eyebrow">Problems solved</div>
                  <h2 style={{ fontSize: '2rem', margin: '0.25rem 0' }}>{analytics.summary.solvedProblems}</h2>
                  <p>
                    Easy {analytics.summary.difficultyDistribution.EASY} ·
                    Medium {analytics.summary.difficultyDistribution.MEDIUM} ·
                    Hard {analytics.summary.difficultyDistribution.HARD}
                  </p>
                </div>
              </div>
              <div className="dashboard-card">
                <div>
                  <div className="eyebrow">Acceptance rate</div>
                  <h2 style={{ fontSize: '2rem', margin: '0.25rem 0' }}>{analytics.summary.acceptanceRate}%</h2>
                  <p>{analytics.summary.acceptedCount} accepted of {analytics.summary.totalAttempts} completed</p>
                </div>
              </div>
              <div className="dashboard-card">
                <div>
                  <div className="eyebrow">Topic threshold</div>
                  <h2 style={{ fontSize: '2rem', margin: '0.25rem 0' }}>{analytics.summary.minAttemptsForClassification}</h2>
                  <p>Minimum attempts required before marking a topic weak</p>
                </div>
              </div>
            </div>

            <div className="dashboard-card" style={{ marginBottom: '1.5rem', display: 'block' }}>
              <h2 style={{ marginBottom: '0.75rem' }}>Topic Proficiency</h2>
              {analytics.topics.length === 0 ? (
                <p>Submit solutions to tagged problems to unlock topic-by-topic insights.</p>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border, #e5e7eb)' }}>
                        <th style={{ padding: '0.5rem' }}>Topic</th>
                        <th style={{ padding: '0.5rem' }}>Proficiency</th>
                        <th style={{ padding: '0.5rem' }}>Attempts</th>
                        <th style={{ padding: '0.5rem' }}>Accepted</th>
                        <th style={{ padding: '0.5rem' }}>Rate</th>
                        <th style={{ padding: '0.5rem' }}>Solved</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analytics.topics.map((topic) => (
                        <tr key={topic.topicId} style={{ borderBottom: '1px solid var(--border, #f1f5f9)' }}>
                          <td style={{ padding: '0.5rem', fontWeight: 500 }}>{topic.name}</td>
                          <td style={{ padding: '0.5rem' }}>
                            <span className="status-badge">{PROFICIENCY_LABEL[topic.proficiency]}</span>
                          </td>
                          <td style={{ padding: '0.5rem' }}>{topic.attempts}</td>
                          <td style={{ padding: '0.5rem' }}>{topic.acceptedCount}</td>
                          <td style={{ padding: '0.5rem' }}>{topic.acceptanceRate}%</td>
                          <td style={{ padding: '0.5rem' }}>{topic.solvedProblems}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="dashboard-card" style={{ marginBottom: '1.5rem', display: 'block' }}>
              <h2 style={{ marginBottom: '0.75rem' }}>Recent 14-Day Activity</h2>
              {analytics.recentActivity.length === 0 ? (
                <p>No submissions in the last 14 days.</p>
              ) : (
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: '0.5rem', height: '120px' }}>
                  {analytics.recentActivity.map((day) => (
                    <div
                      key={day.date}
                      style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.25rem' }}
                      title={`${day.date}: ${day.accepted}/${day.attempts} accepted`}
                    >
                      <div
                        style={{
                          width: '100%',
                          maxWidth: '32px',
                          height: `${Math.max(8, Math.round((day.attempts / maxActivity) * 90))}px`,
                          background: 'var(--accent, #2563eb)',
                          borderRadius: '4px 4px 0 0',
                        }}
                      />
                      <span style={{ fontSize: '0.7rem', opacity: 0.75 }}>{day.date.slice(5)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="dashboard-card" style={{ display: 'block' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
                <h2 style={{ margin: 0 }}>Recommended Next Problems</h2>
                <span className="status-badge">
                  {recEngine === 'ai'
                    ? `AI Coach${recModel ? ` · ${recModel}` : ''}`
                    : 'Rule-based Coach'}
                </span>
              </div>
              {weeklyFocus && (
                <p style={{ margin: '0 0 1rem', padding: '0.65rem 0.9rem', borderRadius: '8px', background: 'rgba(37, 99, 235, 0.08)' }}>
                  <strong>Weekly Focus:</strong> {weeklyFocus}
                </p>
              )}
              {recommendations.length === 0 ? (
                <p>No unsolved problems remaining. Great work!</p>
              ) : (
                <div style={{ display: 'grid', gap: '0.75rem' }}>
                  {recommendations.map((rec) => (
                    <div
                      key={rec.problem.id}
                      style={{
                        padding: '0.9rem 1rem',
                        border: '1px solid var(--border, #e5e7eb)',
                        borderRadius: '8px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '1rem',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.25rem' }}>
                          <strong>{rec.problem.title}</strong>
                          <span className="status-badge">{rec.problem.difficulty}</span>
                          <span className="status-badge">{CATEGORY_LABEL[rec.category]}</span>
                        </div>
                        <p style={{ margin: 0, fontSize: '0.9rem' }}>{rec.reason}</p>
                        {rec.studyTip && (
                          <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem', opacity: 0.8 }}>
                            <strong>Tip:</strong> {rec.studyTip}
                          </p>
                        )}
                      </div>
                      <AppLink className="button button-secondary" to={`/candidate/practice/${rec.problem.id}`}>
                        Solve →
                      </AppLink>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : null}
      </section>
    </main>
  )
}
