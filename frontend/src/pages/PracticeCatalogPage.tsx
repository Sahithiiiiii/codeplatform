import { useEffect, useState } from 'react'
import { problemsApi } from '../api/problems'
import type { ProblemDifficulty, ProblemSummary } from '../api/problems'
import { useAuth } from '../auth/useAuth'
import { AppLink } from '../components/AppLink'
import { Brand } from '../components/Brand'
import { FormAlert } from '../components/FormAlert'

const difficulties: Array<ProblemDifficulty | 'ALL'> = ['ALL', 'EASY', 'MEDIUM', 'HARD']

export function PracticeCatalogPage() {
  const { user, token, logout } = useAuth()
  const [problems, setProblems] = useState<ProblemSummary[]>([])
  const [search, setSearch] = useState('')
  const [difficulty, setDifficulty] = useState<ProblemDifficulty | 'ALL'>('ALL')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!token) return
    let active = true
    const timer = window.setTimeout(() => {
      void problemsApi.listPaginated({
        page,
        limit: 15,
        difficulty: difficulty === 'ALL' ? undefined : difficulty,
        search,
      }, token)
        .then((res) => {
          if (!active) return
          setProblems(res.problems)
          setTotalPages(res.pagination.totalPages)
          setTotal(res.pagination.total)
          setError(null)
        })
        .catch((cause: unknown) => {
          if (active) setError(cause instanceof Error ? cause.message : 'Problems could not be loaded.')
        })
        .finally(() => {
          if (active) setIsLoading(false)
        })
    }, 150)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [difficulty, page, search, token])

  return (
    <main className="dashboard-shell">
      <header className="dashboard-header">
        <AppLink className="brand-link" to="/candidate"><Brand /></AppLink>
        <div className="dashboard-user">
          <nav className="top-nav-links" aria-label="Candidate navigation">
            <AppLink className="text-link" to="/candidate">Assessments</AppLink>
            <AppLink className="text-link is-active" to="/candidate/practice">Practice</AppLink>
            <AppLink className="text-link" to="/candidate/submissions">History</AppLink>
          </nav>
          <span className="dashboard-user-name">{user?.name}</span>
          <button className="button button-secondary" type="button" onClick={logout}>Sign out</button>
        </div>
      </header>

      <section className="problem-content">
        <div className="problem-page-heading problem-list-heading">
          <div>
            <div className="eyebrow">Independent practice</div>
            <h1>Problem bank</h1>
            <p>Sharpen your DSA skills anytime. Practice submissions never affect assessment scores.</p>
          </div>
          {!isLoading && !error && <span className="assessment-total">{total} problems</span>}
        </div>

        <div className="problem-list-tools">
          <input
            className="form-input problem-search"
            type="search"
            aria-label="Search practice problems"
            placeholder="Search by title or description…"
            value={search}
            onChange={(event) => {
              setIsLoading(true)
              setPage(1)
              setSearch(event.target.value)
            }}
          />
          <div className="difficulty-filters" aria-label="Filter by difficulty">
            {difficulties.map((level) => (
              <button
                key={level}
                type="button"
                className={`filter-chip${difficulty === level ? ' filter-chip-active' : ''}`}
                aria-pressed={difficulty === level}
                onClick={() => {
                  setIsLoading(true)
                  setPage(1)
                  setDifficulty(level)
                }}
              >
                {level === 'ALL' ? 'All levels' : `${level.charAt(0)}${level.slice(1).toLowerCase()}`}
              </button>
            ))}
          </div>
        </div>

        {error && <FormAlert message={error} />}
        {isLoading ? (
          <div className="problem-state"><div className="spinner" /><p>Loading problems…</p></div>
        ) : !error && problems.length === 0 ? (
          <div className="problem-empty">
            <h2>No matching problems</h2>
            <p>Try adjusting your search or difficulty filter.</p>
          </div>
        ) : !error && (
          <>
            <div className="problem-table-wrap">
              <table className="problem-table">
                <thead>
                  <tr>
                    <th scope="col">Problem</th>
                    <th scope="col">Difficulty</th>
                    <th scope="col">Limits</th>
                    <th scope="col"><span className="sr-only">Action</span></th>
                  </tr>
                </thead>
                <tbody>
                  {problems.map((problem) => (
                    <tr key={problem.id}>
                      <td>
                        <AppLink className="problem-title-link" to={`/candidate/practice/${problem.id}`}>
                          {problem.title}
                        </AppLink>
                        <span className="problem-slug">{problem.slug}</span>
                      </td>
                      <td>
                        <span className={`difficulty-badge difficulty-${problem.difficulty.toLowerCase()}`}>
                          {problem.difficulty}
                        </span>
                      </td>
                      <td className="problem-limits">{problem.timeLimitMs} ms · {problem.memoryLimitMb} MB</td>
                      <td className="problem-row-actions">
                        <AppLink className="button button-secondary" to={`/candidate/practice/${problem.id}`}>
                          Solve
                        </AppLink>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {totalPages > 1 && (
              <div className="leaderboard-pagination">
                <button
                  className="button button-secondary"
                  type="button"
                  disabled={page <= 1}
                  onClick={() => { setIsLoading(true); setPage((p) => p - 1) }}
                >
                  Previous
                </button>
                <span>Page {page} of {totalPages}</span>
                <button
                  className="button button-secondary"
                  type="button"
                  disabled={page >= totalPages}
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
