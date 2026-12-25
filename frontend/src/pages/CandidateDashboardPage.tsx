import { useEffect, useMemo, useState } from 'react'
import { assessmentsApi } from '../api/assessments'
import type { AssessmentParticipation, ParticipationStatus, PublishedAssessment } from '../api/assessments'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/useAuth'
import { AssessmentCard } from '../components/AssessmentCard'
import { AppLink } from '../components/AppLink'
import { Brand } from '../components/Brand'
import { FormAlert } from '../components/FormAlert'

function getLoadError(error: unknown): string {
  if (error instanceof ApiError && error.status === 401) {
    return 'Your session has expired. Sign out and sign in again to view assessments.'
  }
  if (error instanceof Error) return error.message
  return 'Published assessments could not be loaded. Please try again.'
}

function isAssessmentStartAvailable(assessment: PublishedAssessment): boolean {
  const now = Date.now()
  return (!assessment.startsAt || new Date(assessment.startsAt).getTime() <= now)
    && (!assessment.endsAt || new Date(assessment.endsAt).getTime() > now)
}

export function CandidateDashboardPage() {
  const { user, token, logout } = useAuth()
  const [assessments, setAssessments] = useState<PublishedAssessment[]>([])
  const [participations, setParticipations] = useState<AssessmentParticipation[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [retryCount, setRetryCount] = useState(0)
  const [joiningId, setJoiningId] = useState<string | null>(null)
  const [localStatuses, setLocalStatuses] = useState<Record<string, ParticipationStatus>>({})

  useEffect(() => {
    if (!token) return
    let active = true
    void Promise.all([
      assessmentsApi.listPublished(token),
      assessmentsApi.listMine(token),
    ])
      .then(([items, joined]) => {
        if (!active) return
        setAssessments(items)
        setParticipations(joined)
        setLocalStatuses(Object.fromEntries(joined.map(({ assessmentId, status }) => [assessmentId, status])))
      })
      .catch((cause: unknown) => {
        if (active) setError(getLoadError(cause))
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => { active = false }
  }, [token, retryCount])

  const scoreByAssessment = useMemo(
    () => Object.fromEntries(participations.map(({ assessmentId, totalScore }) => [assessmentId, totalScore])),
    [participations],
  )

  const statusByAssessment = useMemo(() => ({
    ...Object.fromEntries(participations.map(({ assessmentId, status }) => [assessmentId, status])),
    ...localStatuses,
  }), [localStatuses, participations])

  async function joinAssessment(assessmentId: string) {
    if (!token || joiningId) return
    setJoiningId(assessmentId)
    setError(null)
    try {
      const participation = await assessmentsApi.join(assessmentId, token)
      setLocalStatuses((current) => ({ ...current, [assessmentId]: participation.status }))
    } catch (cause) {
      setError(getLoadError(cause))
    } finally {
      setJoiningId(null)
    }
  }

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
          <nav className="top-nav-links" aria-label="Candidate navigation">
            <AppLink className="text-link is-active" to="/candidate">Assessments</AppLink>
            <AppLink className="text-link" to="/candidate/practice">Practice</AppLink>
            <AppLink className="text-link" to="/candidate/submissions">History</AppLink>
            <AppLink className="text-link" to="/candidate/analytics">Analytics</AppLink>
          </nav>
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
                <AssessmentCard
                  key={assessment.id}
                  assessment={assessment}
                  participationStatus={statusByAssessment[assessment.id]}
                  isJoining={joiningId === assessment.id}
                  onJoin={(assessmentId) => void joinAssessment(assessmentId)}
                />
              ))}
            </div>
          )}
        </section>

        <section className="candidate-section candidate-my-assessments" aria-labelledby="my-assessments-heading">
          <div className="candidate-section-heading">
            <div>
              <div className="eyebrow">Your activity</div>
              <h2 id="my-assessments-heading">My assessments</h2>
              <p>Your current participation status and assessment access.</p>
            </div>
          </div>
          {isLoading ? (
            <div className="candidate-state" aria-live="polite">
              <div className="spinner" aria-hidden="true" />
              <p>Loading your participation…</p>
            </div>
          ) : assessments.filter(({ id }) => statusByAssessment[id]).length === 0 ? (
            <div className="candidate-empty-state">
              <h3>No joined assessments</h3>
              <p>Join a published assessment to see it here.</p>
            </div>
          ) : (
            <div className="candidate-my-assessment-list">
              {assessments
                .filter(({ id }) => statusByAssessment[id])
                .map((assessment) => {
                  const status = statusByAssessment[assessment.id]
                  if (!status) return null
                  const scheduleAllowsStart = isAssessmentStartAvailable(assessment)
                  const firstProblemId = assessment.problems[0]?.problem.id
                  const canOpen = Boolean(firstProblemId)
                    && (status === 'IN_PROGRESS' || (status === 'REGISTERED' && scheduleAllowsStart))

                  return (
                    <article className="candidate-my-assessment-row" key={`joined-${assessment.id}`}>
                      <div>
                        <h3>{assessment.title}</h3>
                        <p>
                          {assessment.problems.length} {assessment.problems.length === 1 ? 'problem' : 'problems'}
                          {typeof scoreByAssessment[assessment.id] === 'number' && ` · ${scoreByAssessment[assessment.id]} pts`}
                        </p>
                      </div>
                      <span className="assessment-status-badge assessment-status-published">
                        {status.replace('_', ' ').toLowerCase()}
                      </span>
                      <div className="candidate-my-assessment-actions">
                        <AppLink
                          className="text-link"
                          to={`/candidate/assessments/${assessment.id}/leaderboard`}
                        >
                          Leaderboard
                        </AppLink>
                        {canOpen && firstProblemId ? (
                          <AppLink
                            className="button button-secondary"
                            to={`/candidate/assessments/${assessment.id}/problems/${firstProblemId}`}
                          >
                            {status === 'IN_PROGRESS' ? 'Continue' : 'Start'}
                          </AppLink>
                        ) : (
                          <span className="candidate-my-assessment-note">
                            {status === 'REGISTERED'
                              ? scheduleAllowsStart ? 'No problems available' : 'Not currently available'
                              : status === 'SUBMITTED' ? 'Submitted' : 'Timed out'}
                          </span>
                        )}
                      </div>
                    </article>
                  )
                })}
            </div>
          )}
        </section>
      </section>
    </main>
  )
}
