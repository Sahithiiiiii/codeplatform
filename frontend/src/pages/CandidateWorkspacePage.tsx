import { useEffect, useMemo, useState } from 'react'
import { assessmentsApi } from '../api/assessments'
import type {
  ParticipationStatus,
  PublishedAssessment,
} from '../api/assessments'
import { problemsApi } from '../api/problems'
import type { ProblemDetails } from '../api/problems'
import { submissionsApi } from '../api/submissions'
import type {
  SubmissionLanguage,
  SubmissionStatusResult,
} from '../api/submissions'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/useAuth'
import { AppLink } from '../components/AppLink'
import { Brand } from '../components/Brand'
import { FormAlert } from '../components/FormAlert'

const languages: Array<{ value: SubmissionLanguage; label: string }> = [
  { value: 'PYTHON', label: 'Python' },
  { value: 'JAVA', label: 'Java' },
  { value: 'CPP', label: 'C++' },
]

const starterTemplates: Record<SubmissionLanguage, string> = {
  PYTHON: 'import sys\n\n\ndef main():\n    data = sys.stdin.read().strip()\n    # Write your solution here\n    print(data)\n\n\nif __name__ == "__main__":\n    main()\n',
  JAVA: 'import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner scanner = new Scanner(System.in);\n        // Write your solution here\n        if (scanner.hasNextLine()) {\n            System.out.println(scanner.nextLine());\n        }\n        scanner.close();\n    }\n}\n',
  CPP: '#include <iostream>\n#include <string>\n\nint main() {\n    std::string input;\n    std::getline(std::cin, input);\n    // Write your solution here\n    std::cout << input << std::endl;\n    return 0;\n}\n',
}

function workspaceCodeKey(assessmentId: string, problemId: string, language: SubmissionLanguage) {
  return `cloudjudge.workspace.${assessmentId}.${problemId}.${language}`
}

function workspaceLanguageKey(assessmentId: string) {
  return `cloudjudge.workspace.${assessmentId}.language`
}

function isSubmissionLanguage(value: string | null): value is SubmissionLanguage {
  return value === 'PYTHON' || value === 'JAVA' || value === 'CPP'
}

function loadSavedCode(assessmentId: string, problemId: string, language: SubmissionLanguage): string {
  return window.localStorage.getItem(workspaceCodeKey(assessmentId, problemId, language))
    ?? starterTemplates[language]
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return 'The workspace could not be loaded. Please try again.'
}

function formatDeadline(value: string | null): string {
  if (!value) return 'No scheduled deadline'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'No scheduled deadline'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

interface CandidateWorkspacePageProps {
  assessmentId: string
  problemId: string
}

export function CandidateWorkspacePage({ assessmentId, problemId }: CandidateWorkspacePageProps) {
  const { user, token } = useAuth()
  const [assessment, setAssessment] = useState<PublishedAssessment | null>(null)
  const [participationStatus, setParticipationStatus] = useState<ParticipationStatus | null>(null)
  const [problem, setProblem] = useState<ProblemDetails | null>(null)
  const [language, setLanguage] = useState<SubmissionLanguage>('PYTHON')
  const [sourceCode, setSourceCode] = useState(starterTemplates.PYTHON)
  const [customInput, setCustomInput] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isStarting, setIsStarting] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)
  const [persistenceError, setPersistenceError] = useState<string | null>(null)
  const [clockNow, setClockNow] = useState(0)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submissionId, setSubmissionId] = useState<string | null>(null)
  const [submission, setSubmission] = useState<SubmissionStatusResult | null>(null)
  const [submissionError, setSubmissionError] = useState<string | null>(null)
  const [pollingError, setPollingError] = useState<string | null>(null)
  const [pollRetry, setPollRetry] = useState(0)

  useEffect(() => {
    if (!token || user?.role !== 'CANDIDATE') return
    let active = true

    void Promise.all([
      assessmentsApi.listPublished(token),
      assessmentsApi.listMine(token),
    ])
      .then(async ([published, participations]) => {
        if (!active) return
        const foundAssessment = published.find((item) => item.id === assessmentId)
        const participation = participations.find((item) => item.assessmentId === assessmentId)
        if (!foundAssessment) {
          throw new Error('This assessment is not available.')
        }
        if (!participation) {
          throw new Error('Join this assessment from your candidate dashboard before opening its workspace.')
        }
        if (!foundAssessment.problems.some((item) => item.problem.id === problemId)) {
          throw new Error('This problem is not part of the selected assessment.')
        }
        let nextStatus = participation.status
        const now = Date.now()
        const startsAt = foundAssessment.startsAt ? new Date(foundAssessment.startsAt).getTime() : null
        const endsAt = foundAssessment.endsAt ? new Date(foundAssessment.endsAt).getTime() : null
        if (
          participation.status === 'REGISTERED'
          && (startsAt === null || now >= startsAt)
          && (endsAt === null || now < endsAt)
        ) {
          setIsStarting(true)
          try {
            const started = await assessmentsApi.start(assessmentId, token)
            nextStatus = started.status
          } catch (error) {
            if (active) setStartError(getErrorMessage(error))
          } finally {
            if (active) setIsStarting(false)
          }
        }
        if (!active) return
        let savedLanguage: SubmissionLanguage = 'PYTHON'
        try {
          const storedLanguage = window.localStorage.getItem(workspaceLanguageKey(assessmentId))
          if (isSubmissionLanguage(storedLanguage)) savedLanguage = storedLanguage
          setLanguage(savedLanguage)
          setSourceCode(loadSavedCode(assessmentId, problemId, savedLanguage))
          setPersistenceError(null)
        } catch (error) {
          setLanguage('PYTHON')
          setSourceCode(starterTemplates.PYTHON)
          setPersistenceError(`Local code could not be restored: ${getErrorMessage(error)}`)
        }
        setAssessment(foundAssessment)
        setParticipationStatus(nextStatus)
        const details = await problemsApi.get(problemId, token)
        if (active) setProblem(details)
      })
      .catch((error: unknown) => {
        if (active) setLoadError(getErrorMessage(error))
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => { active = false }
  }, [assessmentId, problemId, token, user?.role])

  useEffect(() => {
    const initialTimer = window.setTimeout(() => setClockNow(Date.now()), 0)
    const timer = window.setInterval(() => setClockNow(Date.now()), 1000)
    return () => {
      window.clearTimeout(initialTimer)
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    if (!submissionId || !token || !submission || submission.status === 'COMPLETED' || submission.status === 'FAILED') {
      return
    }
    const activeSubmissionId = submissionId
    const activeToken = token
    let active = true
    let timer: number | undefined

    async function poll() {
      try {
        const result = await submissionsApi.get(activeSubmissionId, activeToken)
        if (!active) return
        setSubmission(result)
        setPollingError(null)
        if (result.status !== 'COMPLETED' && result.status !== 'FAILED') {
          timer = window.setTimeout(() => { void poll() }, 1500)
        }
      } catch (error) {
        if (active) setPollingError(getErrorMessage(error))
      }
    }

    timer = window.setTimeout(() => { void poll() }, 1200)
    return () => {
      active = false
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [pollRetry, submission, submissionId, token])

  const selectedAssessmentProblem = useMemo(
    () => assessment?.problems.find((item) => item.problem.id === problemId) ?? null,
    [assessment, problemId],
  )

  const deadlinePassed = Boolean(
    assessment?.endsAt && clockNow >= new Date(assessment.endsAt).getTime(),
  )
  const startsAt = assessment?.startsAt ? new Date(assessment.startsAt).getTime() : null
  const notStartedYet = startsAt !== null && clockNow < startsAt
  const canWork = participationStatus === 'IN_PROGRESS' && !deadlinePassed
  const submissionPending = Boolean(
    submissionId && (!submission || (submission.status !== 'COMPLETED' && submission.status !== 'FAILED')),
  )

  function navigateToProblem(nextProblemId: string) {
    const path = `/candidate/assessments/${assessmentId}/problems/${nextProblemId}`
    window.history.pushState({}, '', path)
    window.dispatchEvent(new Event('cloudjudge:navigate'))
  }

  function changeLanguage(nextLanguage: SubmissionLanguage) {
    setLanguage(nextLanguage)
    if (!assessment) return
    try {
      setSourceCode(loadSavedCode(assessmentId, problemId, nextLanguage))
      setPersistenceError(null)
    } catch (error) {
      setSourceCode(starterTemplates[nextLanguage])
      setPersistenceError(`Local code could not be restored: ${getErrorMessage(error)}`)
    }
    try {
      window.localStorage.setItem(workspaceLanguageKey(assessmentId), nextLanguage)
    } catch (error) {
      setPersistenceError(`Selected language could not be saved locally: ${getErrorMessage(error)}`)
    }
  }

  function updateSourceCode(nextCode: string) {
    setSourceCode(nextCode)
    if (!assessment) return
    try {
      window.localStorage.setItem(
        workspaceCodeKey(assessmentId, problemId, language),
        nextCode,
      )
      setPersistenceError(null)
    } catch (error) {
      setPersistenceError(`Code could not be saved locally: ${getErrorMessage(error)}`)
    }
  }

  async function retryStarting() {
    if (!token || isStarting) return
    setIsStarting(true)
    setStartError(null)
    try {
      const participation = await assessmentsApi.start(assessmentId, token)
      setParticipationStatus(participation.status)
    } catch (error) {
      setStartError(getErrorMessage(error))
    } finally {
      setIsStarting(false)
    }
  }

  async function submitSolution() {
    if (!token || !assessment || !selectedAssessmentProblem || !canWork || isSubmitting || submissionPending) return
    setIsSubmitting(true)
    setSubmissionError(null)
    setPollingError(null)
    setSubmission(null)
    setSubmissionId(null)
    try {
      const created = await submissionsApi.create({
        problemId,
        language,
        sourceCode,
        assessmentId,
      }, token)
      setSubmissionId(created.id)
      setSubmission({
        id: created.id,
        problem: { id: problemId, title: selectedAssessmentProblem.problem.title },
        language,
        status: created.status,
        verdict: null,
        executionTimeMs: null,
        memoryUsedMb: null,
        createdAt: new Date().toISOString(),
        errorMessage: null,
      })
    } catch (error) {
      setSubmissionError(error instanceof ApiError ? error.message : getErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  if (user?.role !== 'CANDIDATE') {
    return <main className="session-state"><h1>Candidate access required</h1></main>
  }

  if (isLoading) {
    return <main className="candidate-state workspace-loading"><div className="spinner" /><p>Opening your assessment workspace…</p></main>
  }

  if (loadError || !assessment || !selectedAssessmentProblem || !problem) {
    return (
      <main className="workspace-error">
        <FormAlert message={loadError ?? 'The selected problem could not be loaded.'} />
        <AppLink className="button button-secondary" to="/candidate">Back to assessments</AppLink>
      </main>
    )
  }

  return (
    <main className="coding-workspace">
      <header className="workspace-header">
        <AppLink className="workspace-brand" to="/candidate"><Brand /></AppLink>
        <div className="workspace-assessment-title">
          <span>{assessment.title}</span>
          <span className={`workspace-status workspace-status-${participationStatus?.toLowerCase() ?? 'unknown'}`}>
            {participationStatus?.replace('_', ' ') ?? 'Checking status'}
          </span>
        </div>
        <div className={`workspace-deadline ${deadlinePassed ? 'is-expired' : ''}`}>
          <span>{deadlinePassed ? 'Deadline passed' : 'Deadline'}</span>
          <strong>{formatDeadline(assessment.endsAt)}</strong>
        </div>
        <button className="button button-secondary workspace-exit" type="button" onClick={() => {
          window.history.pushState({}, '', '/candidate')
          window.dispatchEvent(new Event('cloudjudge:navigate'))
        }}>
          Exit workspace
        </button>
      </header>

      <div className="workspace-layout">
        <aside className="workspace-problem-panel">
          <div className="workspace-panel-heading">
            <div className="eyebrow">Assessment problems</div>
            <strong>{assessment.problems.length} total</strong>
          </div>
          <nav className="workspace-problem-list" aria-label="Assessment problems">
            {assessment.problems.map(({ problem: item, position }) => (
              <button
                type="button"
                key={item.id}
                className={`workspace-problem-item ${item.id === problemId ? 'is-selected' : ''}`}
                onClick={() => navigateToProblem(item.id)}
              >
                <span className="workspace-problem-number">{String(position).padStart(2, '0')}</span>
                <span className="workspace-problem-name">{item.title}</span>
                <span className={`difficulty-badge difficulty-${item.difficulty.toLowerCase()}`}>{item.difficulty}</span>
              </button>
            ))}
          </nav>
          <section className="workspace-description">
            <div className="workspace-description-heading">
              <span>Problem description</span>
              <span>{selectedAssessmentProblem.points} pts</span>
            </div>
            <h1>{problem.title}</h1>
            <div className="workspace-description-text">{problem.description}</div>
          </section>
        </aside>

        <section className="workspace-editor-panel" aria-label="Code editor">
          <div className="workspace-editor-toolbar">
            <div className="workspace-file-label"><span className="workspace-file-dot" /> solution</div>
            <label className="workspace-language">
              <span>Language</span>
              <select value={language} onChange={(event) => changeLanguage(event.target.value as SubmissionLanguage)}>
                {languages.map((option) => (
                  <option value={option.value} key={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
          </div>
          <textarea
            className="workspace-code-editor"
            aria-label={`${languages.find((item) => item.value === language)?.label} source code`}
            value={sourceCode}
            onChange={(event) => updateSourceCode(event.target.value)}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            disabled={!canWork}
          />
          {persistenceError && <p className="workspace-persistence-warning" role="status">{persistenceError}</p>}
          <div className="workspace-editor-footer">
            <span>Saved locally · never submitted automatically</span>
            <button
              className="button button-primary workspace-submit-button"
              type="button"
              disabled={!canWork || isSubmitting || submissionPending}
              onClick={() => void submitSolution()}
            >
              {isSubmitting ? 'Submitting…' : submissionPending ? 'Evaluating…' : 'Submit solution'}
            </button>
          </div>
        </section>

        <section className="workspace-bottom-panel" aria-label="Execution and submission results">
          <div className="workspace-custom-input">
            <div className="workspace-bottom-heading">
              <div>
                <span className="eyebrow">Try your code</span>
                <h2>Custom input</h2>
              </div>
              <button className="button button-secondary workspace-run-button" type="button" disabled>
                Run code
              </button>
            </div>
            <textarea
              className="workspace-input-area"
              value={customInput}
              onChange={(event) => setCustomInput(event.target.value)}
              placeholder="Enter input for a local run…"
              aria-label="Custom input"
              spellCheck={false}
              disabled={!canWork}
            />
            <p className="workspace-run-note">Custom-input execution is not available yet. This input is not sent to the submission runner.</p>
          </div>
          <div className="workspace-results">
            <div className="workspace-bottom-heading">
              <div>
                <span className="eyebrow">Latest submission</span>
                <h2>Execution results</h2>
              </div>
              {submission && <span className={`submission-state submission-state-${submission.status.toLowerCase()}`}>{submission.status}</span>}
            </div>
            {submissionError && <FormAlert message={submissionError} />}
            {pollingError && (
              <div className="workspace-poll-error">
                <p>{pollingError}</p>
                <button className="text-button" type="button" onClick={() => {
                  setPollingError(null)
                  setPollRetry((count) => count + 1)
                }}>Retry status check</button>
              </div>
            )}
            {!submission && !submissionError && <p className="workspace-results-empty">Submit your solution to see its evaluation here.</p>}
            {submission && (
              <div className="workspace-result-content" aria-live="polite">
                {(submission.status === 'QUEUED' || submission.status === 'RUNNING') && (
                  <p className="workspace-queued-message">
                    {submission.status === 'QUEUED' ? 'Your solution is queued for evaluation.' : 'Your solution is being evaluated.'}
                  </p>
                )}
                {(submission.status === 'COMPLETED' || submission.status === 'FAILED') && (
                  <>
                    <div className={`workspace-verdict ${submission.verdict === 'ACCEPTED' ? 'is-accepted' : 'is-rejected'}`}>
                      {submission.verdict?.replaceAll('_', ' ') ?? submission.status}
                    </div>
                    <div className="workspace-result-metrics">
                      <span>Execution time <strong>{submission.executionTimeMs === null ? '—' : `${submission.executionTimeMs} ms`}</strong></span>
                    </div>
                    {submission.errorMessage && <p className="workspace-safe-error">{submission.errorMessage}</p>}
                  </>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {isStarting && <div className="workspace-toast" role="status">Starting assessment…</div>}
      {startError && participationStatus === 'REGISTERED' && !notStartedYet && !deadlinePassed && (
        <div className="workspace-start-error" role="alert">
          <span>{startError}</span>
          <button className="text-button" type="button" onClick={() => void retryStarting()}>Try again</button>
        </div>
      )}
      {!canWork && !isStarting && (
        <div className="workspace-locked-banner" role="status">
          {participationStatus === 'SUBMITTED'
            ? 'This assessment has already been submitted.'
            : participationStatus === 'TIMED_OUT' || deadlinePassed
              ? 'The assessment deadline has passed. Your saved code is still available in this browser.'
              : notStartedYet
                ? 'This assessment has not started yet.'
                : participationStatus === 'REGISTERED'
                  ? 'Your participation is registered and ready to start.'
                  : 'This assessment is not currently editable.'}
          {participationStatus === 'REGISTERED' && !notStartedYet && !deadlinePassed && (
            <button className="text-button" type="button" onClick={() => void retryStarting()}>
              Start assessment
            </button>
          )}
        </div>
      )}
    </main>
  )
}
