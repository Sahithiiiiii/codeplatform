import type { SubmissionHistoryItem } from '../api/submissions'
import { AppLink } from './AppLink'

function formatTime(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function verdictLabel(item: SubmissionHistoryItem): string {
  if (item.verdict) return item.verdict.replaceAll('_', ' ')
  return item.status
}

function verdictClass(item: SubmissionHistoryItem): string {
  if (item.verdict === 'ACCEPTED') return 'is-accepted'
  if (item.status === 'QUEUED' || item.status === 'RUNNING') return 'is-pending'
  return 'is-rejected'
}

interface SubmissionHistoryTableProps {
  submissions: SubmissionHistoryItem[]
  showProblem?: boolean
  showContext?: boolean
  showCandidate?: boolean
  compact?: boolean
}

export function SubmissionHistoryTable({
  submissions,
  showProblem = true,
  showContext = true,
  showCandidate = false,
  compact = false,
}: SubmissionHistoryTableProps) {
  if (submissions.length === 0) {
    return <p className="workspace-results-empty">No submissions found yet.</p>
  }

  return (
    <div className={compact ? 'history-compact-wrap' : 'problem-table-wrap'}>
      <table className={compact ? 'history-compact-table' : 'problem-table'}>
        <thead>
          <tr>
            {showCandidate && <th scope="col">Candidate</th>}
            {showProblem && <th scope="col">Problem</th>}
            {showContext && <th scope="col">Context</th>}
            <th scope="col">Language</th>
            <th scope="col">Verdict</th>
            <th scope="col">Time</th>
            <th scope="col">Submitted</th>
          </tr>
        </thead>
        <tbody>
          {submissions.map((item) => (
            <tr key={item.id}>
              {showCandidate && <td>{item.user?.name ?? '—'}</td>}
              {showProblem && (
                <td>
                  <AppLink
                    className="problem-title-link"
                    to={showCandidate ? `/admin/problems/${item.problem.id}` : `/candidate/practice/${item.problem.id}`}
                  >
                    {item.problem.title}
                  </AppLink>
                </td>
              )}
              {showContext && (
                <td>
                  <span className={`context-badge ${item.assessment ? 'is-assessment' : 'is-practice'}`}>
                    {item.assessment ? item.assessment.title : 'Practice'}
                  </span>
                </td>
              )}
              <td>{item.language}</td>
              <td>
                <span className={`history-verdict ${verdictClass(item)}`}>
                  {verdictLabel(item)}
                </span>
              </td>
              <td>{item.executionTimeMs === null ? '—' : `${item.executionTimeMs} ms`}</td>
              <td className="problem-created">{formatTime(item.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
