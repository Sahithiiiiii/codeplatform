import { useEffect, useMemo, useState } from 'react'
import { problemsApi } from '../api/problems'
import type { AdminProblemDetails, ProblemDifficulty, ProblemSummary } from '../api/problems'
import { useAuth } from '../auth/useAuth'
import { AppLink } from '../components/AppLink'
import { FormAlert } from '../components/FormAlert'
import { ProblemEditor } from './ProblemEditor'

const problemsPath = '/admin/problems'
const difficulties: Array<ProblemDifficulty | 'ALL'> = ['ALL', 'EASY', 'MEDIUM', 'HARD']

function navigate(path: string) {
  window.history.pushState({}, '', path)
  window.dispatchEvent(new Event('cloudjudge:navigate'))
}

function formatCreatedAt(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Creation date unavailable'
    : `Created ${new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)}`
}

function difficultyLabel(difficulty: ProblemDifficulty): string {
  return `${difficulty.charAt(0)}${difficulty.slice(1).toLowerCase()}`
}

function routeFor(pathname: string): { view: 'list' | 'create' | 'details' | 'edit'; id?: string } {
  const parts = pathname.split('/').filter(Boolean)
  if (parts.length === 3 && parts[2] === 'new') return { view: 'create' }
  if (parts.length === 4 && parts[3] === 'edit') return { view: 'edit', id: parts[2] }
  if (parts.length === 3) return { view: 'details', id: parts[2] }
  return { view: 'list' }
}

function ProblemList() {
  const { token, logout } = useAuth()
  const [problems, setProblems] = useState<ProblemSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [difficulty, setDifficulty] = useState<ProblemDifficulty | 'ALL'>('ALL')
  const showCreatedMessage = new URLSearchParams(window.location.search).get('created') === '1'

  useEffect(() => {
    if (!token) return
    let active = true
    void problemsApi.list(token)
      .then((items) => {
        if (active) setProblems(items)
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Problems could not be loaded.')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => { active = false }
  }, [token])

  const filteredProblems = useMemo(() => {
    const query = search.trim().toLowerCase()
    return problems.filter((problem) => (
      (difficulty === 'ALL' || problem.difficulty === difficulty)
      && (!query || `${problem.title} ${problem.slug} ${problem.description}`.toLowerCase().includes(query))
    ))
  }, [problems, search, difficulty])

  return (
    <main className="dashboard-shell">
      <header className="dashboard-header">
        <AppLink className="brand-link" to="/admin"><span className="brand-symbol">C</span><span>CloudJudge</span></AppLink>
        <div className="dashboard-user">
          <span className="dashboard-user-name">Administrator</span>
          <button className="button button-secondary" type="button" onClick={logout}>Sign out</button>
        </div>
      </header>
      <section className="problem-content">
        <div className="problem-page-heading problem-list-heading">
          <div>
            <div className="eyebrow">Administrator workspace</div>
            <h1>Problems</h1>
            <p>Create, review, and maintain coding problems and their test cases.</p>
          </div>
          <AppLink className="button button-primary problem-create-link" to={`${problemsPath}/new`}>
            <span aria-hidden="true">+</span> Create problem
          </AppLink>
        </div>

        <div className="problem-list-tools">
          <input
            className="form-input problem-search"
            type="search"
            aria-label="Search problems"
            placeholder="Search title, slug, or description"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <div className="difficulty-filters" aria-label="Filter by difficulty">
            {difficulties.map((level) => (
              <button
                className={`filter-chip${difficulty === level ? ' filter-chip-active' : ''}`}
                key={level}
                type="button"
                aria-pressed={difficulty === level}
                onClick={() => setDifficulty(level)}
              >
                {level === 'ALL' ? 'All levels' : difficultyLabel(level)}
              </button>
            ))}
          </div>
        </div>

        {showCreatedMessage && <div className="success-alert problem-created-alert" role="status">Problem created successfully.</div>}
        {error && <FormAlert message={error} />}
        {isLoading ? (
          <div className="problem-state"><div className="spinner" /><p>Loading problems…</p></div>
        ) : !error && filteredProblems.length === 0 ? (
          <div className="problem-empty">
            <div className="problem-empty-icon" aria-hidden="true">⌕</div>
            <h2>{problems.length === 0 ? 'No problems yet' : 'No matching problems'}</h2>
            <p>
              {problems.length === 0
                ? 'Create your first problem to start building the problem library.'
                : 'Try a different search term or difficulty filter.'}
            </p>
            {problems.length === 0 && (
              <AppLink className="button button-primary problem-create-link" to={`${problemsPath}/new`}>
                Create first problem
              </AppLink>
            )}
          </div>
        ) : !error && (
          <div className="problem-table-wrap">
            <table className="problem-table">
              <thead>
                <tr>
                  <th scope="col">Problem</th>
                  <th scope="col">Difficulty</th>
                  <th scope="col">Limits</th>
                  <th scope="col">Created</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {filteredProblems.map((problem) => (
                  <tr key={problem.id}>
                    <td>
                      <AppLink className="problem-title-link" to={`${problemsPath}/${problem.id}`}>
                        {problem.title}
                      </AppLink>
                      <span className="problem-slug">{problem.slug}</span>
                    </td>
                    <td><span className={`difficulty-badge difficulty-${problem.difficulty.toLowerCase()}`}>{difficultyLabel(problem.difficulty)}</span></td>
                    <td className="problem-limits">{problem.timeLimitMs} ms · {problem.memoryLimitMb} MB</td>
                    <td className="problem-created">{formatCreatedAt(problem.createdAt)}</td>
                    <td className="problem-row-actions">
                      <AppLink className="text-button" to={`${problemsPath}/${problem.id}`}>View</AppLink>
                      <AppLink className="text-button" to={`${problemsPath}/${problem.id}/edit`}>Edit</AppLink>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  )
}

function ProblemDetailsView({ id, onBack }: { id: string; onBack: () => void }) {
  const { token, logout } = useAuth()
  const [problem, setProblem] = useState<AdminProblemDetails | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!token) return
    let active = true
    void problemsApi.getForAdmin(id, token)
      .then((result) => {
        if (active) setProblem(result)
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Problem details could not be loaded.')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => { active = false }
  }, [id, token])

  return (
    <main className="dashboard-shell">
      <header className="dashboard-header">
        <AppLink className="brand-link" to="/admin"><span className="brand-symbol">C</span><span>CloudJudge</span></AppLink>
        <div className="dashboard-user">
          <span className="dashboard-user-name">Administrator</span>
          <button className="button button-secondary" type="button" onClick={logout}>Sign out</button>
        </div>
      </header>
      <section className="problem-content">
        <button className="text-button problem-back-link" type="button" onClick={onBack}>← All problems</button>
        {isLoading ? (
          <div className="problem-state"><div className="spinner" /><p>Loading problem…</p></div>
        ) : error ? (
          <div className="problem-detail-error">
            <FormAlert message={error} />
            <p>The problem details endpoint must be available to view or edit a problem.</p>
          </div>
        ) : problem && (
          <>
            <div className="problem-detail-heading">
              <div>
                <div className="eyebrow">Problem details</div>
                <h1>{problem.title}</h1>
                <div className="problem-detail-meta">
                  <span className={`difficulty-badge difficulty-${problem.difficulty.toLowerCase()}`}>{difficultyLabel(problem.difficulty)}</span>
                  <span>{problem.timeLimitMs} ms</span>
                  <span>{problem.memoryLimitMb} MB</span>
                </div>
              </div>
              <AppLink className="button button-secondary" to={`${problemsPath}/${problem.id}/edit`}>Edit problem</AppLink>
            </div>
            <article className="problem-panel problem-detail-panel">
              <h2>Description</h2>
              <div className="problem-description-content">{problem.description}</div>
            </article>
            <section className="problem-panel">
              <h2>Test cases ({problem.testCases.length})</h2>
              {problem.testCases.length === 0 ? (
                <p className="problem-muted">There are no test cases configured.</p>
              ) : (
                <div className="visible-test-cases">
                  {problem.testCases.map((testCase) => (
                    <article className="visible-test-case" key={testCase.id}>
                      <h3>
                        Test case {testCase.position}{' '}
                        <span className={`difficulty-badge ${testCase.isHidden ? 'difficulty-hard' : 'difficulty-easy'}`}>
                          {testCase.isHidden ? 'Hidden' : 'Visible'}
                        </span>
                      </h3>
                      <div className="visible-case-values">
                        <div><span>Input</span><pre>{testCase.input}</pre></div>
                        <div><span>Expected output</span><pre>{testCase.expectedOutput}</pre></div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </section>
    </main>
  )
}

export function AdminProblemsPage({ pathname }: { pathname: string }) {
  const { user } = useAuth()
  const route = routeFor(pathname)

  if (user?.role !== 'ADMIN') {
    return (
      <main className="problem-state">
        <FormAlert message="Administrator access is required to manage problems." />
        <AppLink className="text-link" to="/candidate">Return to candidate workspace</AppLink>
      </main>
    )
  }

  if (route.view === 'create' || route.view === 'edit') {
    return (
      <ProblemEditor
        key={route.id ?? 'new'}
        problemId={route.view === 'edit' ? route.id : undefined}
        onCancel={() => navigate(problemsPath)}
        onSaved={() => navigate(`${problemsPath}?created=1`)}
      />
    )
  }

  if (route.view === 'details' && route.id) {
    return <ProblemDetailsView key={route.id} id={route.id} onBack={() => navigate(problemsPath)} />
  }

  return <ProblemList />
}
