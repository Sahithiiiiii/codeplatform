import { useEffect, useState } from 'react'
import Editor from '@monaco-editor/react'
import { problemsApi } from '../api/problems'
import type { ProblemDetails } from '../api/problems'
import { runsApi } from '../api/runs'
import type { CustomRunRecord } from '../api/runs'
import { submissionsApi } from '../api/submissions'
import type {
  SubmissionHistoryItem,
  SubmissionLanguage,
  SubmissionStatusResult,
} from '../api/submissions'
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

const starterTemplates: Record<SubmissionLanguage, string> = {
  PYTHON: 'import sys\n\n\ndef main():\n    data = sys.stdin.read().strip()\n    # Write your solution here\n    print(data)\n\n\nif __name__ == "__main__":\n    main()\n',
  JAVA: 'import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner scanner = new Scanner(System.in);\n        // Write your solution here\n        if (scanner.hasNextLine()) {\n            System.out.println(scanner.nextLine());\n        }\n        scanner.close();\n    }\n}\n',
  CPP: '#include <iostream>\n#include <string>\n\nint main() {\n    std::string input;\n    std::getline(std::cin, input);\n    // Write your solution here\n    std::cout << input << std::endl;\n    return 0;\n}\n',
}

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

const MAX_BYTES = 50_000
const utf8Encoder = new TextEncoder()

function codeKey(userId: string, problemId: string, language: SubmissionLanguage) {
  return `cloudjudge.practice.${userId}.${problemId}.${language}`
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

export function PracticeWorkspacePage({ problemId }: { problemId: string }) {
  const { user, token } = useAuth()
  const [problem, setProblem] = useState<ProblemDetails | null>(null)
  const [language, setLanguage] = useState<SubmissionLanguage>('PYTHON')
  const [sourceCode, setSourceCode] = useState(starterTemplates.PYTHON)
  const [customInput, setCustomInput] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [isRunning, setIsRunning] = useState(false)
  const [customRunId, setCustomRunId] = useState<string | null>(null)
  const [customRun, setCustomRun] = useState<CustomRunRecord | null>(null)
  const [customRunError, setCustomRunError] = useState<string | null>(null)

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submissionId, setSubmissionId] = useState<string | null>(null)
  const [submission, setSubmission] = useState<SubmissionStatusResult | null>(null)
  const [submissionError, setSubmissionError] = useState<string | null>(null)

  const [resultsTab, setResultsTab] = useState<'latest' | 'history'>('latest')
  const [history, setHistory] = useState<SubmissionHistoryItem[]>([])
  const [historyTick, setHistoryTick] = useState(0)

  useEffect(() => {
    if (!token || !user) return
    let active = true
    void problemsApi.get(problemId, token)
      .then((details) => {
        if (!active) return
        setProblem(details)
        const saved = window.localStorage.getItem(codeKey(user.id, problemId, 'PYTHON'))
        setSourceCode(saved ?? starterTemplates.PYTHON)
        if (details.testCases[0]) {
          setCustomInput(details.testCases[0].input)
        }
      })
      .catch((cause: unknown) => {
        if (active) setLoadError(cause instanceof Error ? cause.message : 'Problem could not be loaded.')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => { active = false }
  }, [problemId, token, user])

  useEffect(() => {
    if (!token || resultsTab !== 'history') return
    let active = true
    void submissionsApi.list({ problemId, practiceOnly: true, limit: 15 }, token)
      .then((res) => {
        if (active) setHistory(res.submissions)
      })
      .catch(() => {})
    return () => { active = false }
  }, [historyTick, problemId, resultsTab, token])

  useEffect(() => {
    if (!submissionId || !token || !submission || submission.status === 'COMPLETED' || submission.status === 'FAILED') {
      return
    }
    let active = true
    let timer: number | undefined
    let attempt = 0

    async function poll() {
      try {
        const result = await submissionsApi.get(submissionId!, token!)
        if (!active) return
        setSubmission(result)
        if (result.status === 'COMPLETED' || result.status === 'FAILED') {
          setHistoryTick((t) => t + 1)
          return
        }
        attempt += 1
        timer = window.setTimeout(() => { void poll() }, Math.min(1200 + attempt * 300, 3000))
      } catch (err) {
        if (active) setSubmissionError(err instanceof Error ? err.message : 'Status check failed.')
      }
    }

    timer = window.setTimeout(() => { void poll() }, 1200)
    return () => {
      active = false
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [submission, submissionId, token])

  useEffect(() => {
    if (!customRunId || !token || !customRun || customRun.status === 'COMPLETED' || customRun.status === 'FAILED') {
      return
    }
    let active = true
    let timer: number | undefined
    let attempt = 0

    async function poll() {
      try {
        const result = await runsApi.get(customRunId!, token!)
        if (!active) return
        setCustomRun(result)
        if (result.status !== 'COMPLETED' && result.status !== 'FAILED') {
          attempt += 1
          timer = window.setTimeout(() => { void poll() }, Math.min(1000 + attempt * 250, 2500))
        }
      } catch (err) {
        if (!active) return
        setCustomRunError(err instanceof Error ? err.message : 'Custom run check failed.')
        setCustomRunId(null)
      }
    }

    timer = window.setTimeout(() => { void poll() }, 1000)
    return () => {
      active = false
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [customRun, customRunId, token])

  function changeLanguage(nextLanguage: SubmissionLanguage) {
    setLanguage(nextLanguage)
    if (!user) return
    const saved = window.localStorage.getItem(codeKey(user.id, problemId, nextLanguage))
    setSourceCode(saved ?? starterTemplates[nextLanguage])
  }

  function updateCode(nextCode: string) {
    setSourceCode(nextCode)
    if (!user) return
    try {
      window.localStorage.setItem(codeKey(user.id, problemId, language), nextCode)
    } catch {
      // Ignore storage quota/privacy mode failures; editor state stays in memory.
    }
  }

  const submissionPending = Boolean(
    submissionId && (!submission || (submission.status !== 'COMPLETED' && submission.status !== 'FAILED')),
  )
  const customRunPending = Boolean(
    customRunId && (!customRun || (customRun.status !== 'COMPLETED' && customRun.status !== 'FAILED')),
  )

  async function runCustomInput() {
    if (!token || isRunning || customRunPending) return
    if (sourceCode.trim().length === 0) {
      setCustomRunError('Write some code before running a custom input.')
      return
    }
    if (utf8Encoder.encode(sourceCode).byteLength > MAX_BYTES || utf8Encoder.encode(customInput).byteLength > MAX_BYTES) {
      setCustomRunError('Source code or custom input exceeds the 50,000-byte limit.')
      return
    }
    setIsRunning(true)
    setCustomRunError(null)
    setCustomRun(null)
    setCustomRunId(null)
    try {
      const created = await runsApi.create({ language, sourceCode, stdin: customInput }, token)
      setCustomRunId(created.id)
      setCustomRun({
        id: created.id,
        language,
        status: created.status,
        createdAt: new Date().toISOString(),
        result: null,
        errorMessage: null,
      })
    } catch (err) {
      setCustomRunError(err instanceof ApiError ? err.message : 'Could not start custom run.')
    } finally {
      setIsRunning(false)
    }
  }

  async function submitPractice() {
    if (!token || !problem || isSubmitting || submissionPending) return
    if (sourceCode.trim().length === 0) {
      setSubmissionError('Write some code before submitting.')
      return
    }
    setIsSubmitting(true)
    setSubmissionError(null)
    setSubmission(null)
    setSubmissionId(null)
    setResultsTab('latest')
    try {
      const created = await submissionsApi.create({ problemId, language, sourceCode }, token)
      setSubmissionId(created.id)
      setSubmission({
        id: created.id,
        problem: { id: problemId, title: problem.title },
        language,
        status: created.status,
        verdict: null,
        executionTimeMs: null,
        memoryUsedMb: null,
        createdAt: new Date().toISOString(),
        errorMessage: null,
      })
    } catch (err) {
      setSubmissionError(err instanceof ApiError ? err.message : 'Could not submit solution.')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isLoading) {
    return <main className="candidate-state workspace-loading"><div className="spinner" /><p>Opening practice problem…</p></main>
  }

  if (loadError || !problem) {
    return (
      <main className="workspace-error">
        <FormAlert message={loadError ?? 'Problem could not be loaded.'} />
        <AppLink className="button button-secondary" to="/candidate/practice">Back to practice catalog</AppLink>
      </main>
    )
  }

  return (
    <main className="coding-workspace">
      <header className="workspace-header">
        <AppLink className="workspace-brand" to="/candidate/practice"><Brand /></AppLink>
        <div className="workspace-assessment-title">
          <span>{problem.title}</span>
          <span className={`difficulty-badge difficulty-${problem.difficulty.toLowerCase()}`}>{problem.difficulty}</span>
          <span className="context-badge is-practice">Practice mode</span>
        </div>
        <div className="workspace-header-actions">
          <AppLink className="button button-secondary workspace-exit" to="/candidate/practice">
            All problems
          </AppLink>
        </div>
      </header>

      <div className="workspace-layout">
        <aside className="workspace-problem-panel">
          <section className="workspace-description">
            <div className="workspace-description-heading">
              <span>Problem description</span>
              <span>{problem.timeLimitMs} ms · {problem.memoryLimitMb} MB</span>
            </div>
            <h1>{problem.title}</h1>
            <div className="workspace-description-text">{problem.description}</div>
            {problem.testCases.length > 0 && (
              <div className="practice-sample-cases">
                <h3>Sample test cases</h3>
                {problem.testCases.map((tc) => (
                  <div className="visible-test-case" key={tc.id}>
                    <strong>Sample {tc.position}</strong>
                    <div className="visible-case-values">
                      <div><span>Input</span><pre>{tc.input}</pre></div>
                      <div><span>Expected output</span><pre>{tc.expectedOutput}</pre></div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>

        <section className="workspace-editor-panel" aria-label="Code editor">
          <div className="workspace-editor-toolbar">
            <div className="workspace-file-label"><span className="workspace-file-dot" /> practice</div>
            <label className="workspace-language">
              <span>Language</span>
              <select value={language} onChange={(e) => changeLanguage(e.target.value as SubmissionLanguage)}>
                {languages.map((opt) => (
                  <option value={opt.value} key={opt.value}>{opt.label}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="workspace-monaco-container">
            <Editor
              height="100%"
              width="100%"
              theme="vs-dark"
              language={languages.find((l) => l.value === language)?.monacoLanguage}
              path={`cloudjudge-practice://${user?.id ?? 'anon'}/${problemId}.${language.toLowerCase()}`}
              value={sourceCode}
              onChange={(val) => updateCode(val ?? '')}
              options={{ ...editorOptions, ariaLabel: 'Practice source code' }}
              loading={<div className="workspace-editor-loading" role="status">Loading code editor…</div>}
            />
          </div>
          <div className="workspace-editor-footer">
            <span>Practice submission · does not affect assessment scores</span>
            <button
              className="button button-primary workspace-submit-button"
              type="button"
              disabled={isSubmitting || submissionPending}
              onClick={() => void submitPractice()}
            >
              {isSubmitting ? 'Submitting…' : submissionPending ? 'Evaluating…' : 'Submit solution'}
            </button>
          </div>
        </section>

        <section className="workspace-bottom-panel">
          <div className="workspace-custom-input">
            <div className="workspace-bottom-heading">
              <div>
                <span className="eyebrow">Try your code</span>
                <h2>Custom input</h2>
              </div>
              <button
                className="button button-secondary workspace-run-button"
                type="button"
                disabled={isRunning || customRunPending}
                onClick={() => void runCustomInput()}
              >
                {isRunning ? 'Starting…' : customRunPending ? 'Running…' : 'Run code'}
              </button>
            </div>
            <textarea
              className="workspace-input-area"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder="Enter custom stdin…"
              aria-label="Custom input"
              spellCheck={false}
            />
            {customRunError && <FormAlert message={customRunError} />}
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
                {customRun.status === 'COMPLETED' && customRun.result && (
                  <>
                    {customRun.result.stdout && (
                      <div className="workspace-output-block"><span>stdout</span><pre>{customRun.result.stdout}</pre></div>
                    )}
                    {customRun.result.stderr && (
                      <div className="workspace-output-block is-stderr">
                        <span>{customRun.result.compilationError !== null ? 'compiler output' : 'stderr'}</span>
                        <pre>{customRun.result.stderr}</pre>
                      </div>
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
                  Latest result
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
            </div>

            {resultsTab === 'latest' ? (
              <>
                {submissionError && <FormAlert message={submissionError} />}
                {!submission && !submissionError && (
                  <p className="workspace-results-empty">Submit your practice solution to evaluate it against all testcases.</p>
                )}
                {submission && (
                  <div className="workspace-result-content" aria-live="polite">
                    {(submission.status === 'QUEUED' || submission.status === 'RUNNING') && (
                      <p className="workspace-queued-message">
                        {submission.status === 'QUEUED' ? 'Queued for evaluation…' : 'Evaluating against testcases…'}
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
              <SubmissionHistoryTable submissions={history} showProblem={false} showContext={false} compact />
            )}
          </div>
        </section>
      </div>
    </main>
  )
}
