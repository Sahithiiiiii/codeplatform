import { useEffect, useState } from 'react'
import { assessmentsApi } from '../api/assessments'
import type { AssessmentLeaderboardResponse } from '../api/assessments'
import { useAuth } from '../auth/useAuth'
import { AppLink } from '../components/AppLink'
import { Brand } from '../components/Brand'
import { FormAlert } from '../components/FormAlert'

function formatTimestamp(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

interface LeaderboardPageProps {
  assessmentId: string
}

export function LeaderboardPage({ assessmentId }: LeaderboardPageProps) {
  const { user, token, logout } = useAuth()
  const [data, setData] = useState<AssessmentLeaderboardResponse | null>(null)
  const [page, setPage] = useState(1)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)

  useEffect(() => {
    if (!token) return
    let active = true
    void assessmentsApi.getLeaderboard(assessmentId, token, page, 25)
      .then((response) => {
        if (active) {
          setData(response)
          setError(null)
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load leaderboard.')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => { active = false }
  }, [assessmentId, page, refreshTick, token])

  const backPath = user?.role === 'ADMIN' ? '/admin' : '/candidate'

  return (
    <main className="dashboard-shell">
      <header className="dashboard-header">
        <AppLink className="brand-link" to={backPath}><Brand /></AppLink>
        <div className="dashboard-user">
          <span className="dashboard-user-name">{user?.name}</span>
          <button className="button button-secondary" type="button" onClick={logout}>Sign out</button>
        </div>
      </header>

      <section className="problem-content">
        <div className="problem-page-heading problem-list-heading">
          <div>
            <AppLink className="text-link" to={backPath}>← Back to dashboard</AppLink>
            <div className="eyebrow" style={{ marginTop: 12 }}>Assessment standings</div>
            <h1>{data?.assessment.title ?? 'Leaderboard'}</h1>
            {data && (
              <p>
                {data.assessment.problemCount} problems · {data.assessment.totalPoints} total points · Ranked by score, then earliest last accepted submission.
              </p>
            )}
          </div>
          <button
            className="button button-secondary"
            type="button"
            onClick={() => {
              setIsLoading(true)
              setRefreshTick((tick) => tick + 1)
            }}
          >
            Refresh
          </button>
        </div>

        {error && <FormAlert message={error} />}

        {data?.myEntry && (
          <div className="leaderboard-my-card">
            <span>Your rank</span>
            <strong>#{data.myEntry.rank}</strong>
            <span>Score</span>
            <strong>{data.myEntry.totalScore} / {data.assessment.totalPoints}</strong>
            <span>Solved</span>
            <strong>{data.myEntry.solvedCount} / {data.assessment.problemCount}</strong>
            <span>Status</span>
            <strong className="leaderboard-status-text">{data.myEntry.status.replace('_', ' ')}</strong>
          </div>
        )}

        {isLoading ? (
          <div className="problem-state"><div className="spinner" /><p>Loading standings…</p></div>
        ) : !error && data && data.leaderboard.length === 0 ? (
          <div className="problem-empty">
            <h2>No participants yet</h2>
            <p>Standings will appear as soon as candidates join and submit solutions.</p>
          </div>
        ) : !error && data && (
          <>
            <div className="problem-table-wrap">
              <table className="problem-table">
                <thead>
                  <tr>
                    <th scope="col">Rank</th>
                    <th scope="col">Candidate</th>
                    <th scope="col">Status</th>
                    <th scope="col">Solved</th>
                    <th scope="col">Score</th>
                    <th scope="col">Last accepted</th>
                  </tr>
                </thead>
                <tbody>
                  {data.leaderboard.map((entry) => (
                    <tr
                      key={entry.participantId}
                      className={entry.userId === user?.id ? 'leaderboard-row-me' : undefined}
                    >
                      <td><strong>#{entry.rank}</strong></td>
                      <td>
                        {entry.name}
                        {entry.userId === user?.id && <span className="leaderboard-you-tag">You</span>}
                      </td>
                      <td>
                        <span className={`workspace-status workspace-status-${entry.status.toLowerCase()}`}>
                          {entry.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td>{entry.solvedCount} / {data.assessment.problemCount}</td>
                      <td><strong>{entry.totalScore}</strong></td>
                      <td className="problem-created">{formatTimestamp(entry.lastAcceptedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {data.pagination.totalPages > 1 && (
              <div className="leaderboard-pagination">
                <button
                  className="button button-secondary"
                  type="button"
                  disabled={page <= 1}
                  onClick={() => { setIsLoading(true); setPage((p) => p - 1) }}
                >
                  Previous
                </button>
                <span>Page {data.pagination.page} of {data.pagination.totalPages}</span>
                <button
                  className="button button-secondary"
                  type="button"
                  disabled={page >= data.pagination.totalPages}
                  onClick={() => { setIsLoading(true); setPage((p) => p + 1) }}
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </main>
  )
}
