import { useEffect, useState } from 'react'
import { assessmentsApi } from '../api/assessments'
import type {
  AdminAssessment,
  AssessmentParticipantsResponse,
  AssessmentStatus,
} from '../api/assessments'
import { problemsApi } from '../api/problems'
import type { ProblemSummary } from '../api/problems'
import { useAuth } from '../auth/useAuth'
import { AppLink } from '../components/AppLink'
import { Brand } from '../components/Brand'
import { FormAlert } from '../components/FormAlert'

const basePath = '/admin/assessments'

function navigate(path: string) {
  window.history.pushState({}, '', path)
  window.dispatchEvent(new Event('cloudjudge:navigate'))
}

function toLocalDateTimeInput(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function fromLocalDateTimeInput(value: string): string | undefined {
  if (!value.trim()) return undefined
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

function formatDate(value: string | null): string {
  if (!value) return 'Unscheduled'
  const d = new Date(value)
  return Number.isNaN(d.getTime())
    ? '—'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(d)
}

function AdminHeader({ active }: { active: 'assessments' }) {
  const { user, logout } = useAuth()
  return (
    <header className="dashboard-header">
      <AppLink className="brand-link" to="/admin"><Brand /></AppLink>
      <div className="dashboard-user">
        <nav className="top-nav-links" aria-label="Administrator navigation">
          <AppLink className="text-link" to="/admin">Overview</AppLink>
          <AppLink className="text-link" to="/admin/problems">Problems</AppLink>
          <AppLink className={`text-link ${active === 'assessments' ? 'is-active' : ''}`} to="/admin/assessments">Assessments</AppLink>
          <AppLink className="text-link" to="/admin/submissions">Submissions</AppLink>
        </nav>
        <span className="dashboard-user-name">{user?.name}</span>
        <button className="button button-secondary" type="button" onClick={logout}>Sign out</button>
      </div>
    </header>
  )
}

function AssessmentsList() {
  const { token } = useAuth()
  const [assessments, setAssessments] = useState<AdminAssessment[]>([])
  const [statusFilter, setStatusFilter] = useState<AssessmentStatus | 'ALL'>('ALL')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)

  useEffect(() => {
    if (!token) return
    let active = true
    void assessmentsApi.listAdmin(token, {
      page,
      limit: 20,
      status: statusFilter === 'ALL' ? undefined : statusFilter,
    })
      .then((res) => {
        if (!active) return
        setAssessments(res.assessments)
        setTotalPages(res.pagination.totalPages)
        setError(null)
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Failed to load assessments.')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => { active = false }
  }, [page, refreshTick, statusFilter, token])

  async function publish(id: string) {
    if (!token || busyId) return
    setBusyId(id)
    setError(null)
    try {
      await assessmentsApi.publish(id, token)
      setRefreshTick((t) => t + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to publish assessment.')
    } finally {
      setBusyId(null)
    }
  }

  async function cancel(id: string) {
    if (!token || busyId) return
    setBusyId(id)
    setError(null)
    try {
      await assessmentsApi.cancel(id, token)
      setRefreshTick((t) => t + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to cancel assessment.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <main className="dashboard-shell">
      <AdminHeader active="assessments" />
      <section className="problem-content">
        <div className="problem-page-heading problem-list-heading">
          <div>
            <div className="eyebrow">Administrator workspace</div>
            <h1>Assessments</h1>
            <p>Create, schedule, publish, cancel, and monitor coding assessments.</p>
          </div>
          <AppLink className="button button-primary problem-create-link" to={`${basePath}/new`}>
            + Create assessment
          </AppLink>
        </div>

        <div className="difficulty-filters" style={{ marginBottom: 16 }}>
          {(['ALL', 'DRAFT', 'PUBLISHED', 'CANCELLED'] as const).map((status) => (
            <button
              key={status}
              type="button"
              className={`filter-chip${statusFilter === status ? ' filter-chip-active' : ''}`}
              aria-pressed={statusFilter === status}
              onClick={() => { setIsLoading(true); setPage(1); setStatusFilter(status) }}
            >
              {status === 'ALL' ? 'All statuses' : status}
            </button>
          ))}
        </div>

        {error && <FormAlert message={error} />}
        {isLoading ? (
          <div className="problem-state"><div className="spinner" /><p>Loading assessments…</p></div>
        ) : !error && assessments.length === 0 ? (
          <div className="problem-empty">
            <h2>No assessments found</h2>
            <p>Create your first assessment to get started.</p>
          </div>
        ) : !error && (
          <>
            <div className="problem-table-wrap">
              <table className="problem-table">
                <thead>
                  <tr>
                    <th scope="col">Assessment</th>
                    <th scope="col">Status</th>
                    <th scope="col">Schedule</th>
                    <th scope="col">Activity</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {assessments.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <strong>{a.title}</strong>
                        <span className="problem-slug">{a._count.problems} problems</span>
                      </td>
                      <td>
                        <span className={`assessment-status-pill is-${a.status.toLowerCase()}`}>
                          {a.status}
                        </span>
                      </td>
                      <td className="problem-created">
                        <div>Start: {formatDate(a.startsAt)}</div>
                        <div>End: {formatDate(a.endsAt)}</div>
                      </td>
                      <td className="problem-created">
                        <div>{a._count.participants} participants</div>
                        <div>{a._count.submissions} submissions</div>
                      </td>
                      <td>
                        <div className="admin-row-actions">
                          {a.status !== 'CANCELLED' && (
                            <AppLink className="text-button" to={`${basePath}/${a.id}/edit`}>Edit</AppLink>
                          )}
                          {a.status === 'DRAFT' && (
                            <button className="text-button" type="button" disabled={busyId === a.id} onClick={() => void publish(a.id)}>
                              Publish
                            </button>
                          )}
                          <AppLink className="text-button" to={`${basePath}/${a.id}/participants`}>Participants</AppLink>
                          <AppLink className="text-button" to={`${basePath}/${a.id}/leaderboard`}>Leaderboard</AppLink>
                          {a.status !== 'CANCELLED' && (
                            <button className="text-button is-danger-text" type="button" disabled={busyId === a.id} onClick={() => void cancel(a.id)}>
                              Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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

function AssessmentForm({ assessmentId }: { assessmentId?: string }) {
  const { token } = useAuth()
  const isEdit = Boolean(assessmentId)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [startsAt, setStartsAt] = useState('')
  const [endsAt, setEndsAt] = useState('')
  const [status, setStatus] = useState<AssessmentStatus>('DRAFT')
  const [selected, setSelected] = useState<Array<{ problemId: string; points: number }>>([])
  const [catalog, setCatalog] = useState<ProblemSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!token) return
    let active = true
    const loadProblems = problemsApi.list(token)
    const loadAssessment = assessmentId ? assessmentsApi.getById(assessmentId, token) : Promise.resolve(null)
    const loadStatus = assessmentId ? assessmentsApi.listAdmin(token, { limit: 50 }) : Promise.resolve(null)

    void Promise.all([loadProblems, loadAssessment, loadStatus])
      .then(([problems, assessment, adminList]) => {
        if (!active) return
        setCatalog(problems)
        if (assessment) {
          setTitle(assessment.title)
          setDescription(assessment.description ?? '')
          setStartsAt(toLocalDateTimeInput(assessment.startsAt))
          setEndsAt(toLocalDateTimeInput(assessment.endsAt))
          setSelected(
            assessment.problems.map((p) => ({ problemId: p.problem.id, points: p.points })),
          )
          const match = adminList?.assessments.find((item) => item.id === assessment.id)
          if (match) setStatus(match.status)
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Failed to load assessment form.')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => { active = false }
  }, [assessmentId, token])

  const problemsLocked = isEdit && status !== 'DRAFT'

  function addProblem(problemId: string) {
    if (!problemId || selected.some((s) => s.problemId === problemId)) return
    setSelected((prev) => [...prev, { problemId, points: 100 }])
  }

  function removeProblem(problemId: string) {
    setSelected((prev) => prev.filter((s) => s.problemId !== problemId))
  }

  function updatePoints(problemId: string, points: number) {
    setSelected((prev) =>
      prev.map((s) => (s.problemId === problemId ? { ...s, points } : s)),
    )
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!token || isSaving) return
    if (title.trim().length < 3) {
      setError('Title must be at least 3 characters.')
      return
    }
    if (!problemsLocked && selected.length === 0) {
      setError('Add at least one problem to the assessment.')
      return
    }
    setIsSaving(true)
    setError(null)
    try {
      const startIso = fromLocalDateTimeInput(startsAt)
      const endIso = fromLocalDateTimeInput(endsAt)
      if (isEdit && assessmentId) {
        await assessmentsApi.update(assessmentId, {
          title: title.trim(),
          description: description.trim() || null,
          startsAt: startIso ?? null,
          endsAt: endIso ?? null,
          ...(problemsLocked
            ? {}
            : {
                problems: selected.map((item, idx) => ({
                  problemId: item.problemId,
                  points: item.points,
                  position: idx + 1,
                })),
              }),
        }, token)
      } else {
        await assessmentsApi.create({
          title: title.trim(),
          ...(description.trim() ? { description: description.trim() } : {}),
          ...(startIso ? { startsAt: startIso } : {}),
          ...(endIso ? { endsAt: endIso } : {}),
          problems: selected.map((item, idx) => ({
            problemId: item.problemId,
            points: item.points,
            position: idx + 1,
          })),
        }, token)
      }
      navigate(basePath)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save assessment.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <main className="dashboard-shell">
      <AdminHeader active="assessments" />
      <section className="problem-content">
        <button className="text-button problem-back-link" type="button" onClick={() => navigate(basePath)}>← All assessments</button>
        <h1>{isEdit ? 'Edit assessment' : 'Create assessment'}</h1>
        {problemsLocked && (
          <p className="workspace-run-note">This assessment is {status}. Title, description, and schedule can be updated, while problems are locked.</p>
        )}
        {error && <FormAlert message={error} />}
        {isLoading ? (
          <div className="problem-state"><div className="spinner" /><p>Loading…</p></div>
        ) : (
          <form className="admin-assessment-form" onSubmit={(e) => void handleSubmit(e)}>
            <label className="history-filter-field">
              <span>Title</span>
              <input className="form-input" value={title} onChange={(e) => setTitle(e.target.value)} required minLength={3} maxLength={150} />
            </label>
            <label className="history-filter-field">
              <span>Description (optional)</span>
              <textarea className="workspace-input-area" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
            </label>
            <div className="admin-schedule-grid">
              <label className="history-filter-field">
                <span>Starts at (optional)</span>
                <input className="form-input" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
              </label>
              <label className="history-filter-field">
                <span>Ends at (optional)</span>
                <input className="form-input" type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
              </label>
            </div>

            <div className="problem-panel">
              <h2>Problems ({selected.length})</h2>
              {!problemsLocked && (
                <select
                  className="form-input"
                  defaultValue=""
                  onChange={(e) => { addProblem(e.target.value); e.target.value = '' }}
                >
                  <option value="">+ Add problem from problem bank…</option>
                  {catalog
                    .filter((p) => !selected.some((s) => s.problemId === p.id))
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} ({p.difficulty})
                      </option>
                    ))}
                </select>
              )}
              {selected.length === 0 ? (
                <p className="problem-muted">No problems attached yet.</p>
              ) : (
                <div className="admin-selected-problems">
                  {selected.map((item, idx) => {
                    const meta = catalog.find((p) => p.id === item.problemId)
                    return (
                      <div className="admin-selected-problem-row" key={item.problemId}>
                        <span>#{idx + 1}</span>
                        <strong>{meta?.title ?? item.problemId}</strong>
                        <label className="admin-points-field">
                          Points
                          <input
                            type="number"
                            min={1}
                            value={item.points}
                            disabled={problemsLocked}
                            onChange={(e) => updatePoints(item.problemId, Math.max(1, Number(e.target.value) || 1))}
                          />
                        </label>
                        {!problemsLocked && (
                          <button type="button" className="text-button is-danger-text" onClick={() => removeProblem(item.problemId)}>
                            Remove
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="admin-form-actions">
              <button type="button" className="button button-secondary" onClick={() => navigate(basePath)}>Cancel</button>
              <button type="submit" className="button button-primary" disabled={isSaving}>
                {isSaving ? 'Saving…' : isEdit ? 'Save changes' : 'Create draft'}
              </button>
            </div>
          </form>
        )}
      </section>
    </main>
  )
}

function ParticipantsView({ assessmentId }: { assessmentId: string }) {
  const { token } = useAuth()
  const [data, setData] = useState<AssessmentParticipantsResponse | null>(null)
  const [page, setPage] = useState(1)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!token) return
    let active = true
    void assessmentsApi.getParticipants(assessmentId, token, page, 25)
      .then((res) => { if (active) { setData(res); setError(null) } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Failed to load participants.') })
      .finally(() => { if (active) setIsLoading(false) })
    return () => { active = false }
  }, [assessmentId, page, token])

  return (
    <main className="dashboard-shell">
      <AdminHeader active="assessments" />
      <section className="problem-content">
        <button className="text-button problem-back-link" type="button" onClick={() => navigate(basePath)}>← All assessments</button>
        <div className="problem-page-heading problem-list-heading">
          <div>
            <div className="eyebrow">Participants</div>
            <h1>{data?.assessment.title ?? 'Assessment participants'}</h1>
            {data && <p>{data.pagination.total} participants · {data.assessment.totalPoints} total points</p>}
          </div>
          <AppLink className="button button-secondary" to={`${basePath}/${assessmentId}/leaderboard`}>View leaderboard</AppLink>
        </div>

        {error && <FormAlert message={error} />}
        {isLoading ? (
          <div className="problem-state"><div className="spinner" /><p>Loading participants…</p></div>
        ) : !error && data && data.participants.length === 0 ? (
          <div className="problem-empty"><h2>No participants yet</h2><p>Candidates will appear here after joining.</p></div>
        ) : !error && data && (
          <>
            <div className="problem-table-wrap">
              <table className="problem-table">
                <thead>
                  <tr>
                    <th scope="col">Candidate</th>
                    <th scope="col">Status</th>
                    <th scope="col">Solved</th>
                    <th scope="col">Score</th>
                    <th scope="col">Submissions</th>
                    <th scope="col">Started</th>
                    <th scope="col">Submitted</th>
                  </tr>
                </thead>
                <tbody>
                  {data.participants.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <strong>{p.name}</strong>
                        <span className="problem-slug">{p.email}</span>
                      </td>
                      <td>
                        <span className={`workspace-status workspace-status-${p.status.toLowerCase()}`}>
                          {p.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td>{p.solvedCount} / {data.assessment.problemCount}</td>
                      <td><strong>{p.totalScore}</strong></td>
                      <td>{p.submissionCount}</td>
                      <td className="problem-created">{formatDate(p.startedAt)}</td>
                      <td className="problem-created">{formatDate(p.submittedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data.pagination.totalPages > 1 && (
              <div className="leaderboard-pagination">
                <button className="button button-secondary" type="button" disabled={page <= 1} onClick={() => { setIsLoading(true); setPage((p) => p - 1) }}>Previous</button>
                <span>Page {page} of {data.pagination.totalPages}</span>
                <button className="button button-secondary" type="button" disabled={page >= data.pagination.totalPages} onClick={() => { setIsLoading(true); setPage((p) => p + 1) }}>Next</button>
              </div>
            )}
          </>
        )}
      </section>
    </main>
  )
}

export function AdminAssessmentsPage({ pathname }: { pathname: string }) {
  const { user } = useAuth()
  if (user?.role !== 'ADMIN') {
    return <main className="session-state"><h1>Administrator access required</h1></main>
  }

  const parts = pathname.split('/').filter(Boolean)
  if (parts.length === 3 && parts[2] === 'new') return <AssessmentForm />
  if (parts.length === 4 && parts[3] === 'edit') return <AssessmentForm key={parts[2]} assessmentId={parts[2]} />
  if (parts.length === 4 && parts[3] === 'participants') return <ParticipantsView key={parts[2]} assessmentId={parts[2]} />
  return <AssessmentsList />
}
