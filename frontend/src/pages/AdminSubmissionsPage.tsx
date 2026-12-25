import { useEffect, useState } from 'react'
import { submissionsApi } from '../api/submissions'
import type {
  SubmissionHistoryItem,
  SubmissionLanguage,
  SubmissionVerdict,
} from '../api/submissions'
import { useAuth } from '../auth/useAuth'
import { AppLink } from '../components/AppLink'
import { Brand } from '../components/Brand'
import { FormAlert } from '../components/FormAlert'
import { SubmissionHistoryTable } from '../components/SubmissionHistoryTable'

type ContextFilter = 'ALL' | 'PRACTICE' | 'ASSESSMENT'

export function AdminSubmissionsPage() {
  const { user, token, logout } = useAuth()
  const [submissions, setSubmissions] = useState<SubmissionHistoryItem[]>([])
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [contextFilter, setContextFilter] = useState<ContextFilter>('ALL')
  const [language, setLanguage] = useState<SubmissionLanguage | 'ALL'>('ALL')
  const [verdict, setVerdict] = useState<SubmissionVerdict | 'ALL'>('ALL')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)

  useEffect(() => {
    if (!token || user?.role !== 'ADMIN') return
    let active = true
    void submissionsApi.list({
      page,
      limit: 25,
      practiceOnly: contextFilter === 'ALL' ? undefined : contextFilter === 'PRACTICE',
      language: language === 'ALL' ? undefined : language,
      verdict: verdict === 'ALL' ? undefined : verdict,
    }, token)
      .then((res) => {
        if (!active) return
        setSubmissions(res.submissions)
        setTotalPages(res.pagination.totalPages)
        setTotal(res.pagination.total)
        setError(null)
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Failed to load submissions.')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => { active = false }
  }, [contextFilter, language, page, refreshTick, token, user?.role, verdict])

  return (
    <main className="dashboard-shell">
      <header className="dashboard-header">
        <AppLink className="brand-link" to="/admin"><Brand /></AppLink>
        <div className="dashboard-user">
          <nav className="top-nav-links" aria-label="Administrator navigation">
            <AppLink className="text-link" to="/admin">Overview</AppLink>
            <AppLink className="text-link" to="/admin/problems">Problems</AppLink>
            <AppLink className="text-link" to="/admin/assessments">Assessments</AppLink>
            <AppLink className="text-link is-active" to="/admin/submissions">Submissions</AppLink>
          </nav>
          <span className="dashboard-user-name">{user?.name}</span>
          <button className="button button-secondary" type="button" onClick={logout}>Sign out</button>
        </div>
      </header>

      <section className="problem-content">
        <div className="problem-page-heading problem-list-heading">
          <div>
            <div className="eyebrow">Platform monitoring</div>
            <h1>All submissions</h1>
            <p>Inspect submission verdicts, execution times, and status across all candidates.</p>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {!isLoading && !error && <span className="assessment-total">{total} total</span>}
            <button
              className="button button-secondary"
              type="button"
              onClick={() => { setIsLoading(true); setRefreshTick((t) => t + 1) }}
            >
              Refresh
            </button>
          </div>
        </div>

        <div className="history-filters">
          <label className="history-filter-field">
            <span>Context</span>
            <select
              value={contextFilter}
              onChange={(e) => { setIsLoading(true); setPage(1); setContextFilter(e.target.value as ContextFilter) }}
            >
              <option value="ALL">All submissions</option>
              <option value="ASSESSMENT">Assessments only</option>
              <option value="PRACTICE">Practice only</option>
            </select>
          </label>
          <label className="history-filter-field">
            <span>Language</span>
            <select
              value={language}
              onChange={(e) => { setIsLoading(true); setPage(1); setLanguage(e.target.value as SubmissionLanguage | 'ALL') }}
            >
              <option value="ALL">All languages</option>
              <option value="PYTHON">Python</option>
              <option value="JAVA">Java</option>
              <option value="CPP">C++</option>
            </select>
          </label>
          <label className="history-filter-field">
            <span>Verdict</span>
            <select
              value={verdict}
              onChange={(e) => { setIsLoading(true); setPage(1); setVerdict(e.target.value as SubmissionVerdict | 'ALL') }}
            >
              <option value="ALL">All verdicts</option>
              <option value="ACCEPTED">Accepted</option>
              <option value="WRONG_ANSWER">Wrong Answer</option>
              <option value="TIME_LIMIT_EXCEEDED">Time Limit Exceeded</option>
              <option value="RUNTIME_ERROR">Runtime Error</option>
              <option value="COMPILATION_ERROR">Compilation Error</option>
              <option value="INTERNAL_ERROR">Internal Error</option>
            </select>
          </label>
        </div>

        {error && <FormAlert message={error} />}
        {isLoading ? (
          <div className="problem-state"><div className="spinner" /><p>Loading submissions…</p></div>
        ) : !error && (
          <>
            <SubmissionHistoryTable submissions={submissions} showCandidate />
            {totalPages > 1 && (
              <div className="leaderboard-pagination">
                <button className="button button-secondary" type="button" disabled={page <= 1} onClick={() => { setIsLoading(true); setPage((p) => p - 1) }}>Previous</button>
                <span>Page {page} of {totalPages}</span>
                <button className="button button-secondary" type="button" disabled={page >= totalPages} onClick={() => { setIsLoading(true); setPage((p) => p + 1) }}>Next</button>
              </div>
            )}
          </>
        )}
      </section>
    </main>
  )
}
