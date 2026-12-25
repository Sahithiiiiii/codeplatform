import { useEffect, useMemo, useState } from 'react'
import Editor from '@monaco-editor/react'
import { assessmentsApi } from '../api/assessments'
import type {
  ParticipationStatus,
  PublishedAssessment,
} from '../api/assessments'
import { problemsApi } from '../api/problems'
import type { ProblemDetails } from '../api/problems'
import { submissionsApi } from '../api/submissions'
import type {
  SubmissionHistoryItem,
  SubmissionLanguage,
  SubmissionStatusResult,
} from '../api/submissions'
import { runsApi } from '../api/runs'
import type { CustomRunRecord } from '../api/runs'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/useAuth'
import { AppLink } from '../components/AppLink'
import { Brand } from '../components/Brand'
import { FormAlert } from '../components/FormAlert'
import { SubmissionHistoryTable } from '../components/SubmissionHistoryTable'

const languages: Array<{ value: SubmissionLanguage; label: string; monacoLanguage: string }> = [
  { value: 'PYTHON', label: 'Python', monacoLanguage: 'python' },
  { value: 'JAVA', label: 'Java', monacoLanguage: 'java' },
  { value: 'CPP', label: 'C++', monacoLanguage: 'cpp' },
]

const editorOptions = {
  automaticLayout: true,
  fontSize: 14,
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  lineNumbers: 'on' as const,
  minimap: { enabled: true },
  padding: { top: 16, bottom: 16 },
  scrollBeyondLastLine: false,
  tabSize: 4,
  wordWrap: 'on' as const,
}

const starterTemplates: Record<SubmissionLanguage, string> = {
  PYTHON: 'import sys\n\n\ndef main():\n    data = sys.stdin.read().strip()\n    # Write your solution here\n    print(data)\n\n\nif __name__ == "__main__":\n    main()\n',
  JAVA: 'import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner scanner = new Scanner(System.in);\n        // Write your solution here\n        if (scanner.hasNextLine()) {\n            System.out.println(scanner.nextLine());\n        }\n        scanner.close();\n    }\n}\n',
  CPP: '#include <iostream>\n#include <string>\n\nint main() {\n    std::string input;\n    std::getline(std::cin, input);\n    // Write your solution here\n    std::cout << input << std::endl;\n    return 0;\n}\n',
}

function workspaceCodeKey(
  userId: string,
  assessmentId: string,
  problemId: string,
  language: SubmissionLanguage,
) {
  return `cloudjudge.workspace.${userId}.${assessmentId}.${problemId}.${language}`
}

function workspaceLanguageKey(userId: string, assessmentId: string) {
  return `cloudjudge.workspace.${userId}.${assessmentId}.language`
}

function isSubmissionLanguage(value: string | null): value is SubmissionLanguage {
  return value === 'PYTHON' || value === 'JAVA' || value === 'CPP'
}

function loadSavedCode(
  userId: string,
  assessmentId: string,
  problemId: string,
  language: SubmissionLanguage,
): string {
  return window.localStorage.getItem(workspaceCodeKey(userId, assessmentId, problemId, language))
    ?? starterTemplates[language]
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return 'The workspace could not be loaded. Please try again.'
}

const MAX_CUSTOM_RUN_BYTES = 50_000
const utf8Encoder = new TextEncoder()

function getByteLength(value: string): number {
  return utf8Encoder.encode(value).byteLength
}

function getRunStatusLabel(run: CustomRunRecord): string {
  if (run.status !== 'COMPLETED' || !run.result) return run.status
  if (run.result.compilationTimedOut) return 'Compilation timed out'
  if (run.result.compilationError !== null) return 'Compilation error'
  if (run.result.outputLimitExceeded) return 'Output limit exceeded'
  if (run.result.timedOut) return 'Time limit exceeded'
  if (run.result.exitCode !== 0) return 'Runtime error'
  return 'Completed'
}

function isRunError(run: CustomRunRecord): boolean {
  if (run.status === 'FAILED') return true
  if (run.status !== 'COMPLETED' || !run.result) return false
  return (
    run.result.compilationTimedOut
    || run.result.compilationError !== null
    || run.result.outputLimitExceeded
    || run.result.timedOut
    || run.result.exitCode !== 0
  )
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
  const [isRunning, setIsRunning] = useState(false)
  const [customRunId, setCustomRunId] = useState<string | null>(null)
  const [customRun, setCustomRun] = useState<CustomRunRecord | null>(null)
  const [customRunError, setCustomRunError] = useState<string | null>(null)
  const [customRunPollError, setCustomRunPollError] = useState<string | null>(null)
  const [customRunPollRetry, setCustomRunPollRetry] = useState(0)
  const [isFinishing, setIsFinishing] = useState(false)
  const [confirmFinish, setConfirmFinish] = useState(false)
  const [finishError, setFinishError] = useState<string | null>(null)
  const [resultsTab, setResultsTab] = useState<'latest' | 'history'>('latest')
  const [historyItems, setHistoryItems] = useState<SubmissionHistoryItem[]>([])
  const [historyTick, setHistoryTick] = useState(0)

  useEffect(() => {
    if (!token || user?.role !== 'CANDIDATE') return
    const userId = user.id
    let active = true

    void Promise.all([
      assessmentsApi.getById(assessmentId, token),
      assessmentsApi.listMine(token),
    ])
      .then(async ([foundAssessment, participations]) => {
        if (!active) return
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
          const storedLanguage = window.localStorage.getItem(workspaceLanguageKey(userId, assessmentId))
          if (isSubmissionLanguage(storedLanguage)) savedLanguage = storedLanguage
          setLanguage(savedLanguage)
          setSourceCode(loadSavedCode(userId, assessmentId, problemId, savedLanguage))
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
  }, [assessmentId, problemId, token, user?.id, user?.role])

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
    let attempt = 0

    async function poll() {
      try {
        const result = await submissionsApi.get(activeSubmissionId, activeToken)
        if (!active) return
        setSubmission(result)
        setPollingError(null)
        if (result.status !== 'COMPLETED' && result.status !== 'FAILED') {
          attempt += 1
          const delay = Math.min(1200 + attempt * 300, 3000)
          timer = window.setTimeout(() => { void poll() }, delay)
        } else {
          setHistoryTick((t) => t + 1)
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

  useEffect(() => {
    if (!token || resultsTab !== 'history') return
    let active = true
    void submissionsApi.list({ assessmentId, problemId, limit: 15 }, token)
      .then((res) => {
        if (active) setHistoryItems(res.submissions)
      })
      .catch(() => {})
    return () => { active = false }
  }, [assessmentId, historyTick, problemId, resultsTab, token])

  useEffect(() => {
    if (!customRunId || !token || !customRun || customRun.status === 'COMPLETED' || customRun.status === 'FAILED') {
      return
    }
    const activeRunId = customRunId
    const activeToken = token
    let active = true
    let timer: number | undefined
    let attempt = 0

    async function poll() {
      try {
        const result = await runsApi.get(activeRunId, activeToken)
        if (!active) return
        setCustomRun(result)
        setCustomRunPollError(null)
        if (result.status !== 'COMPLETED' && result.status !== 'FAILED') {
          attempt += 1
          const delay = Math.min(1000 + attempt * 250, 2500)
          timer = window.setTimeout(() => { void poll() }, delay)
        }
      } catch (error) {
        if (!active) return
        if (error instanceof ApiError && error.status === 404) {
          setCustomRunError('This custom run result has expired or is no longer available.')
          setCustomRun(null)
          setCustomRunId(null)
          return
        }
        setCustomRunPollError(getErrorMessage(error))
      }
    }

    timer = window.setTimeout(() => { void poll() }, 1000)
    return () => {
      active = false
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [customRun, customRunId, customRunPollRetry, token])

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
  const customRunPending = Boolean(
    customRunId && (!customRun || (customRun.status !== 'COMPLETED' && customRun.status !== 'FAILED')),
  )

  function navigateToProblem(nextProblemId: string) {
    const path = `/candidate/assessments/${assessmentId}/problems/${nextProblemId}`
    window.history.pushState({}, '', path)
    window.dispatchEvent(new Event('cloudjudge:navigate'))
  }

  function changeLanguage(nextLanguage: SubmissionLanguage) {
    setLanguage(nextLanguage)
    if (!assessment || !user) return
    try {
      setSourceCode(loadSavedCode(user.id, assessmentId, problemId, nextLanguage))
      setPersistenceError(null)
    } catch (error) {
      setSourceCode(starterTemplates[nextLanguage])
      setPersistenceError(`Local code could not be restored: ${getErrorMessage(error)}`)
    }
    try {
      window.localStorage.setItem(workspaceLanguageKey(user.id, assessmentId), nextLanguage)
    } catch (error) {
      setPersistenceError(`Selected language could not be saved locally: ${getErrorMessage(error)}`)
    }
  }

  function updateSourceCode(nextCode: string) {
    setSourceCode(nextCode)
    if (!assessment || !user) return
    try {
      window.localStorage.setItem(
        workspaceCodeKey(user.id, assessmentId, problemId, language),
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

  async function finishAssessment() {
    if (!token || !canWork || isFinishing) return
    setIsFinishing(true)
    setFinishError(null)
    try {
      const updated = await assessmentsApi.submit(assessmentId, token)
      setParticipationStatus(updated.status)
      setConfirmFinish(false)
    } catch (error) {
      setFinishError(getErrorMessage(error))
      if (error instanceof ApiError && error.status === 409) {
        setConfirmFinish(false)
      }
    } finally {
      setIsFinishing(false)
    }
  }

  async function runCustomInput() {
    if (!token || !canWork || isRunning || customRunPending) return
    if (sourceCode.trim().length === 0) {
      setCustomRunError('Write some code before running a custom input.')
      return
    }
    if (getByteLength(sourceCode) > MAX_CUSTOM_RUN_BYTES) {
      setCustomRunError('Source code exceeds the 50,000-byte custom-run limit.')
      return
    }
    if (getByteLength(customInput) > MAX_CUSTOM_RUN_BYTES) {
      setCustomRunError('Custom input exceeds the 50,000-byte limit.')
      return
    }
    setIsRunning(true)
    setCustomRunError(null)
    setCustomRunPollError(null)
    setCustomRun(null)
    setCustomRunId(null)
    try {
      const created = await runsApi.create({
        language,
        sourceCode,
        stdin: customInput,
      }, token)
      setCustomRunId(created.id)
      setCustomRun({
        id: created.id,
        language,
        status: created.status,
        createdAt: new Date().toISOString(),
        result: null,
        errorMessage: null,
      })
    } catch (error) {
      setCustomRunError(error instanceof ApiError ? error.message : getErrorMessage(error))
    } finally {
      setIsRunning(false)
    }
  }

  async function submitSolution() {
    if (!token || !assessment || !selectedAssessmentProblem || !canWork || isSubmitting || submissionPending) return
    setIsSubmitting(true)
    setSubmissionError(null)
    setPollingError(null)
    setSubmission(null)
    setSubmissionId(null)
    setResultsTab('latest')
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
        <div className="workspace-header-actions">
          <AppLink
            className="text-link workspace-leaderboard-link"
            to={`/candidate/assessments/${assessmentId}/leaderboard`}
          >
            Leaderboard
          </AppLink>
          {canWork && !confirmFinish && (
            <button
              className="button button-secondary workspace-finish-button"
              type="button"
              onClick={() => { setFinishError(null); setConfirmFinish(true) }}
            >
              Finish assessment
            </button>
          )}
          {canWork && confirmFinish && (
            <div className="workspace-finish-confirm" role="group" aria-label="Confirm finish assessment">
              <button
                className="button button-primary workspace-finish-button"
                type="button"
                disabled={isFinishing}
                onClick={() => void finishAssessment()}
              >
                {isFinishing ? 'Finishing…' : 'Confirm finish'}
              </button>
              <button
                className="button button-secondary workspace-finish-button"
                type="button"
                disabled={isFinishing}
                onClick={() => setConfirmFinish(false)}
              >
                Cancel
              </button>
            </div>
          )}
          <button className="button button-secondary workspace-exit" type="button" onClick={() => {
            window.history.pushState({}, '', '/candidate')
            window.dispatchEvent(new Event('cloudjudge:navigate'))
          }}>
            Exit workspace
          </button>
        </div>
      </header>
      {finishError && (
        <div className="workspace-start-error" role="alert">
          <span>{finishError}</span>
          <button className="text-button" type="button" onClick={() => setFinishError(null)}>Dismiss</button>
        </div>
      )}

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
          <div className={`workspace-monaco-container ${!canWork ? 'is-read-only' : ''}`}>
            <Editor
              height="100%"
              width="100%"
              theme="vs-dark"
              language={languages.find((item) => item.value === language)?.monacoLanguage}
              path={`cloudjudge://${user.id}/${assessmentId}/${problemId}.${language.toLowerCase()}`}
              value={sourceCode}
              onChange={(value) => updateSourceCode(value ?? '')}
              options={{ ...editorOptions, ariaLabel: 'Solution source code', readOnly: !canWork }}
              loading={<div className="workspace-editor-loading" role="status">Loading code editor…</div>}
            />
          </div>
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
              <button
                className="button button-secondary workspace-run-button"
                type="button"
                disabled={!canWork || isRunning || customRunPending}
                onClick={() => void runCustomInput()}
              >
                {isRunning ? 'Starting…' : customRunPending ? 'Running…' : 'Run code'}
              </button>
            </div>
            <textarea
              className="workspace-input-area"
              value={customInput}
              onChange={(event) => setCustomInput(event.target.value)}
              placeholder="Enter custom stdin to test your code…"
              aria-label="Custom input"
              spellCheck={false}
              disabled={!canWork}
            />
            <p className="workspace-run-note">Runs in an isolated sandbox without creating a submission or changing your score.</p>
            {customRunError && <FormAlert message={customRunError} />}
            {customRunPollError && (
              <div className="workspace-poll-error">
                <p>{customRunPollError}</p>
                <button className="text-button" type="button" onClick={() => {
                  setCustomRunPollError(null)
                  setCustomRunPollRetry((count) => count + 1)
                }}>Retry status check</button>
              </div>
            )}
            {customRun && (
              <div className="workspace-run-output" aria-live="polite">
                <div className="workspace-run-output-header">
                  <span className={`workspace-run-badge ${isRunError(customRun) ? 'is-error' : customRun.status === 'COMPLETED' ? 'is-ok' : 'is-pending'}`}>
                    {getRunStatusLabel(customRun)}
                  </span>
                  {customRun.result && (
                    <span className="workspace-run-metrics">
                      {customRun.result.executionTimeMs !== null ? `${customRun.result.executionTimeMs} ms` : '—'}
                      {customRun.result.exitCode !== null ? ` · exit ${customRun.result.exitCode}` : ''}
                    </span>
                  )}
                </div>
                {(customRun.status === 'QUEUED' || customRun.status === 'RUNNING') && (
                  <p className="workspace-queued-message">
                    {customRun.status === 'QUEUED' ? 'Your custom run is queued…' : 'Executing your code…'}
                  </p>
                )}
                {customRun.status === 'FAILED' && (
                  <p className="workspace-safe-error">{customRun.errorMessage ?? 'Custom run failed.'}</p>
                )}
                {customRun.status === 'COMPLETED' && customRun.result && (
                  <>
                    {customRun.result.outputLimitExceeded && (
                      <p className="workspace-safe-error">Output limit exceeded (1 MB combined limit). Output may be truncated.</p>
                    )}
                    {customRun.result.stdout && (
                      <div className="workspace-output-block">
                        <span>stdout</span>
                        <pre>{customRun.result.stdout}</pre>
                      </div>
                    )}
                    {customRun.result.stderr && (
                      <div className="workspace-output-block is-stderr">
                        <span>{customRun.result.compilationError !== null ? 'compiler output' : 'stderr'}</span>
                        <pre>{customRun.result.stderr}</pre>
                      </div>
                    )}
                    {!customRun.result.stdout && !customRun.result.stderr && !customRun.result.outputLimitExceeded && (
                      <p className="workspace-run-note">Program produced no output.</p>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
          <div className="workspace-results">
            <div className="workspace-bottom-heading">
              <div className="workspace-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={resultsTab === 'latest'}
                  className={`workspace-tab ${resultsTab === 'latest' ? 'is-active' : ''}`}
                  onClick={() => setResultsTab('latest')}
                >
                  Execution results
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={resultsTab === 'history'}
                  className={`workspace-tab ${resultsTab === 'history' ? 'is-active' : ''}`}
                  onClick={() => { setResultsTab('history'); setHistoryTick((t) => t + 1) }}
                >
                  History
                </button>
              </div>
              {resultsTab === 'latest' && submission && <span className={`submission-state submission-state-${submission.status.toLowerCase()}`}>{submission.status}</span>}
            </div>
            {resultsTab === 'latest' ? (
              <>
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
              </>
            ) : (
              <SubmissionHistoryTable submissions={historyItems} showProblem={false} showContext={false} compact />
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
