import type { PublishedAssessment } from '../api/assessments'

interface AssessmentCardProps {
  assessment: PublishedAssessment
}

type ScheduleState = 'UPCOMING' | 'OPEN' | 'ENDED'

function getScheduleState(assessment: PublishedAssessment): ScheduleState {
  const now = Date.now()
  if (assessment.endsAt && new Date(assessment.endsAt).getTime() <= now) return 'ENDED'
  if (assessment.startsAt && new Date(assessment.startsAt).getTime() > now) return 'UPCOMING'
  return 'OPEN'
}

function formatDate(value: string | null): string {
  if (!value) return 'Not specified'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Not specified'
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(date)
}

export function AssessmentCard({ assessment }: AssessmentCardProps) {
  const scheduleState = getScheduleState(assessment)
  const scheduleLabel = {
    UPCOMING: 'Upcoming',
    OPEN: 'In schedule',
    ENDED: 'Ended',
  }[scheduleState]

  return (
    <article className="candidate-assessment-card">
      <div className="candidate-assessment-card-top">
        <div className="candidate-assessment-badges">
          <span className="assessment-status-badge assessment-status-published">Published</span>
          <span className={`assessment-schedule-badge assessment-schedule-${scheduleState.toLowerCase()}`}>
            {scheduleLabel}
          </span>
        </div>
        <span className="assessment-problem-count">
          {assessment.problems.length} {assessment.problems.length === 1 ? 'problem' : 'problems'}
        </span>
      </div>

      <h3>{assessment.title}</h3>
      <p className="candidate-assessment-description">
        {assessment.description?.trim() || 'No description provided.'}
      </p>

      <dl className="assessment-schedule">
        <div>
          <dt>Starts</dt>
          <dd>{formatDate(assessment.startsAt)}</dd>
        </div>
        <div>
          <dt>Ends</dt>
          <dd>{formatDate(assessment.endsAt)}</dd>
        </div>
      </dl>

      <div className="candidate-join-unavailable">
        <span aria-hidden="true">i</span>
        <p>Joining is unavailable because the backend does not currently expose a candidate join endpoint.</p>
      </div>
      <button
        className="button button-secondary assessment-join-disabled"
        type="button"
        disabled
        aria-label={`Join ${assessment.title} unavailable`}
      >
        Join unavailable
      </button>
    </article>
  )
}
