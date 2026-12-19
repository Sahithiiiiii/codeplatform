import { useEffect, useState } from 'react'
import { assessmentsApi } from '../api/assessments'
import type { PublishedAssessment } from '../api/assessments'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/useAuth'
import { AssessmentCard } from '../components/AssessmentCard'
import { Brand } from '../components/Brand'
import { FormAlert } from '../components/FormAlert'

function getLoadError(error: unknown): string {
  if (error instanceof ApiError && error.status === 401) {
    return 'Your session has expired. Sign out and sign in again to view assessments.'
  }
  if (error instanceof Error) return error.message
  return 'Published assessments could not be loaded. Please try again.'
}

export function CandidateDashboardPage() {
  const { user, token, logout } = useAuth()
  const [assessments, setAssessments] = useState<PublishedAssessment[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [retryCount, setRetryCount] = useState(0)

  useEffect(() => {
    if (!token) return
    let active = true
    void assessmentsApi.listPublished(token)
      .then((items) => {
        if (active) setAssessments(items)
      })
      .catch((cause: unknown) => {
        if (active) setError(getLoadError(cause))
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => { active = false }
  }, [token, retryCount])

  if (user?.role !== 'CANDIDATE') {
    return (
      <main className="session-state">
        <h1>Candidate access required</h1>
        <p>This dashboard is only available to candidate accounts.</p>
        <button className="button button-secondary" type="button" onClick={logout}>Sign out</button>
      </main>
    )
  }

  return (
    <main className="dashboard-shell candidate-dashboard-shell">
      <header className="dashboard-header">
        <Brand />
        <div className="dashboard-user">
          <span className="dashboard-user-name">{user.name}</span>
          <button className="button button-secondary" type="button" onClick={logout}>Sign out</button>
        </div>
      </header>

      <section className="candidate-dashboard-main">
        <div className="candidate-welcome">
          <div className="eyebrow">Candidate workspace</div>
          <h1>Welcome back, {user.name.split(' ')[0]}.</h1>
          <p>Discover published assessments and keep track of your assessment activity.</p>
        </div>

        <section className="candidate-section" aria-labelledby="available-assessments-heading">
          <div className="candidate-section-heading">
            <div>
              <div className="eyebrow">Explore</div>
              <h2 id="available-assessments-heading">Published assessments</h2>
              <p>Only assessments published by administrators are listed here.</p>
            </div>
            {!isLoading && !error && (
              <span className="assessment-total">{assessments.length} published</span>
            )}
          </div>

          {error && (
            <div className="candidate-error-state">
              <FormAlert message={error} />
              <button
                className="button button-secondary"
                type="button"
                onClick={() => {
                  setError(null)
                  setIsLoading(true)
                  setRetryCount((count) => count + 1)
                }}
              >
                Try again
              </button>
            </div>
          )}

          {isLoading ? (
            <div className="candidate-state" aria-live="polite">
              <div className="spinner" aria-hidden="true" />
              <p>Loading published assessments…</p>
            </div>
          ) : !error && assessments.length === 0 ? (
            <div className="candidate-empty-state">
              <div className="candidate-empty-icon" aria-hidden="true">◇</div>
              <h3>No published assessments yet</h3>
              <p>Check back later when an administrator publishes an assessment.</p>
            </div>
          ) : !error && (
            <div className="candidate-assessment-grid">
              {assessments.map((assessment) => (
                <AssessmentCard key={assessment.id} assessment={assessment} />
              ))}
            </div>
          )}
        </section>

        <section className="candidate-section candidate-my-assessments" aria-labelledby="my-assessments-heading">
          <div className="candidate-section-heading">
            <div>
              <div className="eyebrow">Your activity</div>
              <h2 id="my-assessments-heading">My assessments</h2>
              <p>Joined assessments and participation status will appear here.</p>
            </div>
          </div>
          <div className="candidate-api-limitation">
            <span className="candidate-limitation-icon" aria-hidden="true">i</span>
            <div>
              <h3>Participation data is not available yet</h3>
              <p>
                The backend has no candidate-specific participation listing or join route. Because of that,
                this dashboard cannot determine whether you are REGISTERED, IN_PROGRESS, SUBMITTED, or TIMED_OUT.
                It will not start, submit, or end an assessment automatically.
              </p>
            </div>
          </div>
        </section>
      </section>
    </main>
  )
}
