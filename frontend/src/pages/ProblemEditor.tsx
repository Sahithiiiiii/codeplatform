import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { problemsApi } from '../api/problems'
import { analyticsApi } from '../api/analytics'
import type { TopicSummary } from '../api/analytics'
import type {
  AdminProblemDetails,
  ProblemDifficulty,
  ProblemInput,
  ProblemPatch,
  ProblemTestCaseUpdate,
} from '../api/problems'
import { useAuth } from '../auth/useAuth'
import { AppLink } from '../components/AppLink'
import { FormAlert } from '../components/FormAlert'
import { FormField } from '../components/FormField'

interface ProblemEditorProps {
  problemId?: string
  onCancel: () => void
  onSaved: (id: string) => void
}

interface ProblemFormValues {
  title: string
  slug: string
  description: string
  inputFormat: string
  outputFormat: string
  constraints: string
  difficulty: ProblemDifficulty
  timeLimitMs: string
  memoryLimitMb: string
}

const initialValues: ProblemFormValues = {
  title: '',
  slug: '',
  description: '',
  inputFormat: '',
  outputFormat: '',
  constraints: '',
  difficulty: 'EASY',
  timeLimitMs: '2000',
  memoryLimitMb: '256',
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return 'The problem could not be saved. Please try again.'
}

function parseLimit(value: string, minimum: number, maximum: number): number | null {
  if (!/^\d+$/.test(value)) return null
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed >= minimum && parsed <= maximum
    ? parsed
    : null
}

function validate(values: ProblemFormValues, testCases: ProblemTestCaseUpdate[], requireTestCases: boolean) {
  const errors: Record<string, string> = {}
  if (values.title.trim().length < 3 || values.title.trim().length > 150) {
    errors.title = 'Enter a title between 3 and 150 characters.'
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(values.slug.trim()) || values.slug.trim().length > 160 || values.slug.trim().length < 3) {
    errors.slug = 'Use 3–160 lowercase letters or numbers separated by single hyphens.'
  }
  if (values.description.trim().length < 10) {
    errors.description = 'Description must be at least 10 characters.'
  }
  if (parseLimit(values.timeLimitMs, 100, 10000) === null) {
    errors.timeLimitMs = 'Enter a whole number from 100 to 10,000 ms.'
  }
  if (parseLimit(values.memoryLimitMb, 16, 1024) === null) {
    errors.memoryLimitMb = 'Enter a whole number from 16 to 1,024 MB.'
  }
  if (requireTestCases && testCases.length === 0) {
    errors.testCases = 'Add at least one test case.'
  } else if (testCases.some((testCase) => !Number.isInteger(testCase.position) || testCase.position < 1)) {
    errors.testCases = 'Every test case position must be a positive whole number.'
  } else if (new Set(testCases.map((testCase) => testCase.position)).size !== testCases.length) {
    errors.testCases = 'Test case positions must be unique.'
  }
  return errors
}

function toValues(problem: AdminProblemDetails): ProblemFormValues {
  return {
    title: problem.title,
    slug: problem.slug,
    description: problem.description,
    inputFormat: problem.inputFormat ?? '',
    outputFormat: problem.outputFormat ?? '',
    constraints: problem.constraints ?? '',
    difficulty: problem.difficulty,
    timeLimitMs: String(problem.timeLimitMs),
    memoryLimitMb: String(problem.memoryLimitMb),
  }
}

function toTestCases(problem: AdminProblemDetails): ProblemTestCaseUpdate[] {
  return problem.testCases
}

export function ProblemEditor({ problemId, onCancel, onSaved }: ProblemEditorProps) {
  const { token } = useAuth()
  const [values, setValues] = useState(initialValues)
  const [baseline, setBaseline] = useState<ProblemFormValues | null>(null)
  const [testCases, setTestCases] = useState<ProblemTestCaseUpdate[]>([
    { input: '', expectedOutput: '', isHidden: false, position: 1 },
  ])
  const [casesDirty, setCasesDirty] = useState(false)
  const [removedTestCaseIds, setRemovedTestCaseIds] = useState<string[]>([])
  const [availableTopics, setAvailableTopics] = useState<TopicSummary[]>([])
  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>([])
  const [topicsDirty, setTopicsDirty] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(Boolean(problemId))
  const [isSaving, setIsSaving] = useState(false)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    let active = true
    void analyticsApi.listTopics(token ?? undefined)
      .then((topics) => {
        if (active) setAvailableTopics(topics)
      })
      .catch(() => {
        // Non-blocking: admin can still edit problem even if topic list is unavailable.
      })
    return () => { active = false }
  }, [token])

  useEffect(() => {
    if (!problemId || !token) return
    let active = true
    void problemsApi.getForAdmin(problemId, token)
      .then((problem) => {
        if (!active) return
        const loadedValues = toValues(problem)
        setValues(loadedValues)
        setBaseline(loadedValues)
        setTestCases(toTestCases(problem))
        setSelectedTopicIds((problem.topics ?? []).map((t) => t.id))
        setTopicsDirty(false)
      })
      .catch((error: unknown) => {
        if (active) setLoadError(getErrorMessage(error))
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => { active = false }
  }, [problemId, token])

  function updateValue<K extends keyof ProblemFormValues>(key: K, value: ProblemFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }))
    setFieldErrors((current) => ({ ...current, [key]: '' }))
    setSuccessMessage(null)
  }

  function updateTestCase(index: number, update: Partial<ProblemTestCaseUpdate>) {
    setTestCases((current) => current.map((testCase, caseIndex) => (
      caseIndex === index ? { ...testCase, ...update } : testCase
    )))
    setCasesDirty(true)
    setFieldErrors((current) => ({ ...current, testCases: '' }))
    setSuccessMessage(null)
  }

  function addTestCase() {
    const nextPosition = testCases.reduce((maximum, testCase) => Math.max(maximum, testCase.position), 0) + 1
    setTestCases((current) => [
      ...current,
      { input: '', expectedOutput: '', isHidden: false, position: nextPosition },
    ])
    setCasesDirty(true)
    setSuccessMessage(null)
  }

  function removeTestCase(index: number) {
    const removedTestCaseId = testCases[index]?.id
    if (removedTestCaseId) {
      setRemovedTestCaseIds((current) => [...current, removedTestCaseId])
    }
    setTestCases((current) => current.filter((_, caseIndex) => caseIndex !== index))
    setCasesDirty(true)
    setFieldErrors((current) => ({ ...current, testCases: '' }))
    setSuccessMessage(null)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage(null)
    setSuccessMessage(null)

    if (!token) {
      setErrorMessage('Your session has expired. Sign in again to continue.')
      return
    }

    const errors = validate(values, testCases, !problemId || casesDirty)
    setFieldErrors(errors)
    if (Object.values(errors).some(Boolean)) return

    const input: ProblemInput = {
      title: values.title.trim(),
      slug: values.slug.trim(),
      description: values.description.trim(),
      inputFormat: values.inputFormat.trim() || null,
      outputFormat: values.outputFormat.trim() || null,
      constraints: values.constraints.trim() || null,
      difficulty: values.difficulty,
      timeLimitMs: Number(values.timeLimitMs),
      memoryLimitMb: Number(values.memoryLimitMb),
      topicIds: selectedTopicIds,
      testCases: testCases.map(({ input: testInput, expectedOutput, isHidden, position }) => ({
        input: testInput,
        expectedOutput,
        isHidden,
        position,
      })),
    }

    setIsSaving(true)
    try {
      if (!problemId) {
        const created = await problemsApi.create(input, token)
        onSaved(created.id)
        return
      }

      const patch: ProblemPatch = {}
      if (baseline) {
        if (values.title.trim() !== baseline.title) patch.title = input.title
        if (values.slug.trim() !== baseline.slug) patch.slug = input.slug
        if (values.description.trim() !== baseline.description) patch.description = input.description
        if (values.inputFormat.trim() !== baseline.inputFormat) patch.inputFormat = input.inputFormat
        if (values.outputFormat.trim() !== baseline.outputFormat) patch.outputFormat = input.outputFormat
        if (values.constraints.trim() !== baseline.constraints) patch.constraints = input.constraints
        if (values.difficulty !== baseline.difficulty) patch.difficulty = input.difficulty
        if (input.timeLimitMs !== Number(baseline.timeLimitMs)) patch.timeLimitMs = input.timeLimitMs
        if (input.memoryLimitMb !== Number(baseline.memoryLimitMb)) patch.memoryLimitMb = input.memoryLimitMb
      }
      if (casesDirty) {
        patch.testCases = testCases.map(({ id, input: testInput, expectedOutput, isHidden, position }) => ({
          id,
          input: testInput,
          expectedOutput,
          isHidden,
          position,
        }))
        if (removedTestCaseIds.length > 0) patch.removeTestCaseIds = removedTestCaseIds
      }
      if (topicsDirty) {
        patch.topicIds = selectedTopicIds
      }
      if (Object.keys(patch).length === 0) {
        setErrorMessage('No changes to save.')
        return
      }

      const updatedProblem = await problemsApi.update(problemId, patch, token)
      const updatedValues = toValues(updatedProblem)
      setValues(updatedValues)
      setSuccessMessage('Problem updated successfully.')
      setCasesDirty(false)
      setTopicsDirty(false)
      setBaseline(updatedValues)
      setTestCases(toTestCases(updatedProblem))
      setSelectedTopicIds((updatedProblem.topics ?? []).map((t) => t.id))
      setRemovedTestCaseIds([])
    } catch (error) {
      setErrorMessage(getErrorMessage(error))
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoading) {
    return <main className="problem-state"><div className="spinner" /><p>Loading problem…</p></main>
  }

  if (loadError) {
    return (
      <main className="problem-state">
        <FormAlert message={loadError} />
        <button className="button button-secondary" type="button" onClick={onCancel}>Back to problems</button>
      </main>
    )
  }

  return (
    <main className="dashboard-shell">
      <header className="dashboard-header">
        <AppLink className="brand-link" to="/admin"><span className="brand-symbol">C</span><span>CloudJudge</span></AppLink>
        <button className="button button-secondary" type="button" onClick={onCancel}>Back to problems</button>
      </header>
      <section className="problem-content problem-editor-content">
        <div className="problem-page-heading">
          <div className="eyebrow">Problem management</div>
          <h1>{problemId ? 'Edit problem' : 'Create a problem'}</h1>
          <p>Define the prompt, execution limits, and test cases used to evaluate submissions.</p>
        </div>

        <form className="problem-form" onSubmit={(event) => void submit(event)} noValidate>
          {errorMessage && <FormAlert message={errorMessage} />}
          {successMessage && <div className="success-alert" role="status">{successMessage}</div>}
          <section className="problem-panel">
            <h2>Problem details</h2>
            <div className="problem-form-grid">
              <FormField
                label="Title"
                name="title"
                value={values.title}
                maxLength={150}
                placeholder="e.g. Two Sum"
                error={fieldErrors.title}
                onChange={(event) => updateValue('title', event.target.value)}
              />
              <FormField
                label="Slug"
                name="slug"
                value={values.slug}
                maxLength={160}
                placeholder="e.g. two-sum"
                error={fieldErrors.slug}
                onChange={(event) => updateValue('slug', event.target.value)}
              />
              <div className="form-field">
                <label className="form-label" htmlFor="difficulty">Difficulty</label>
                <select
                  className="form-input problem-select"
                  id="difficulty"
                  value={values.difficulty}
                  onChange={(event) => updateValue('difficulty', event.target.value as ProblemDifficulty)}
                >
                  <option value="EASY">Easy</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HARD">Hard</option>
                </select>
              </div>
              <FormField
                label="Time limit (ms)"
                name="timeLimitMs"
                type="number"
                min={100}
                max={10000}
                step={1}
                value={values.timeLimitMs}
                error={fieldErrors.timeLimitMs}
                onChange={(event) => updateValue('timeLimitMs', event.target.value)}
              />
              <FormField
                label="Memory limit (MB)"
                name="memoryLimitMb"
                type="number"
                min={16}
                max={1024}
                step={1}
                value={values.memoryLimitMb}
                error={fieldErrors.memoryLimitMb}
                onChange={(event) => updateValue('memoryLimitMb', event.target.value)}
              />
              <div className="form-field problem-description-field">
                <label className="form-label" htmlFor="description">Description</label>
                <textarea
                  className="form-input problem-textarea"
                  id="description"
                  value={values.description}
                  minLength={10}
                  placeholder="Explain the task, requirements, and expected behavior."
                  aria-invalid={Boolean(fieldErrors.description)}
                  aria-describedby={fieldErrors.description ? 'description-error' : undefined}
                  onChange={(event) => updateValue('description', event.target.value)}
                />
                {fieldErrors.description && <span className="field-error" id="description-error">{fieldErrors.description}</span>}
              </div>
              <div className="form-field problem-description-field">
                <label className="form-label" htmlFor="inputFormat">Input format (optional)</label>
                <textarea
                  className="form-input problem-textarea"
                  id="inputFormat"
                  rows={2}
                  value={values.inputFormat}
                  placeholder="Describe the stdin format."
                  onChange={(event) => updateValue('inputFormat', event.target.value)}
                />
              </div>
              <div className="form-field problem-description-field">
                <label className="form-label" htmlFor="outputFormat">Output format (optional)</label>
                <textarea
                  className="form-input problem-textarea"
                  id="outputFormat"
                  rows={2}
                  value={values.outputFormat}
                  placeholder="Describe the expected stdout format."
                  onChange={(event) => updateValue('outputFormat', event.target.value)}
                />
              </div>
              <div className="form-field problem-description-field">
                <label className="form-label" htmlFor="constraints">Constraints (optional)</label>
                <textarea
                  className="form-input problem-textarea"
                  id="constraints"
                  rows={2}
                  value={values.constraints}
                  placeholder="e.g. 1 <= n <= 10^5"
                  onChange={(event) => updateValue('constraints', event.target.value)}
                />
              </div>
            </div>
          </section>

          {availableTopics.length > 0 && (
            <section className="problem-panel">
              <h2>DSA Topics</h2>
              <p>Tag this problem with up to 10 topics for practice filtering and analytics.</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.75rem' }}>
                {availableTopics.map((topic) => {
                  const checked = selectedTopicIds.includes(topic.id)
                  return (
                    <label
                      key={topic.id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        padding: '0.35rem 0.65rem',
                        borderRadius: '999px',
                        border: '1px solid var(--border, #d1d5db)',
                        cursor: 'pointer',
                        fontSize: '0.85rem',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setTopicsDirty(true)
                          setSuccessMessage(null)
                          setSelectedTopicIds((current) =>
                            current.includes(topic.id)
                              ? current.filter((id) => id !== topic.id)
                              : current.length < 10
                                ? [...current, topic.id]
                                : current,
                          )
                        }}
                      />
                      <span>{topic.name}</span>
                    </label>
                  )
                })}
              </div>
            </section>
          )}

          <section className="problem-panel">
            <div className="test-case-heading">
              <div>
                <h2>Test cases</h2>
                <p>Visible and hidden cases are included. Remove a case explicitly to delete it.</p>
              </div>
              <button className="button button-secondary" type="button" onClick={addTestCase}>Add test case</button>
            </div>

            {fieldErrors.testCases && <p className="field-error" role="alert">{fieldErrors.testCases}</p>}

            {testCases.map((testCase, index) => (
              <article className="test-case-card" key={testCase.id ?? `new-${index}`}>
                <div className="test-case-card-heading">
                  <h3>Test case {index + 1}</h3>
                  <button
                    className="text-button text-button-danger"
                    type="button"
                    onClick={() => removeTestCase(index)}
                    aria-label={`Remove test case ${index + 1}`}
                  >
                    Remove
                  </button>
                </div>
                <div className="test-case-fields">
                  <div className="form-field">
                    <label className="form-label" htmlFor={`case-${index}-input`}>Input</label>
                    <textarea
                      className="form-input problem-textarea code-textarea"
                      id={`case-${index}-input`}
                      value={testCase.input}
                      onChange={(event) => updateTestCase(index, { input: event.target.value })}
                      spellCheck={false}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label" htmlFor={`case-${index}-output`}>Expected output</label>
                    <textarea
                      className="form-input problem-textarea code-textarea"
                      id={`case-${index}-output`}
                      value={testCase.expectedOutput}
                      onChange={(event) => updateTestCase(index, { expectedOutput: event.target.value })}
                      spellCheck={false}
                    />
                  </div>
                  <FormField
                    label="Position"
                    name={`case-${index}-position`}
                    type="number"
                    min={1}
                    step={1}
                    value={String(testCase.position)}
                    onChange={(event) => updateTestCase(index, { position: Number(event.target.value) })}
                  />
                  <label className="visibility-toggle">
                    <input
                      type="checkbox"
                      checked={testCase.isHidden}
                      onChange={(event) => updateTestCase(index, { isHidden: event.target.checked })}
                    />
                    Hidden test case
                  </label>
                </div>
              </article>
            ))}
          </section>

          <div className="problem-form-actions">
            <button className="button button-secondary" type="button" onClick={onCancel}>Cancel</button>
            <button
              className="button button-primary problem-submit"
              type="submit"
              disabled={isSaving}
            >
              {isSaving && <span className="button-spinner" aria-hidden="true" />}
              {isSaving ? 'Saving…' : problemId ? 'Save changes' : 'Create problem'}
            </button>
          </div>
        </form>
      </section>
    </main>
  )
}
