import type { PublishedAssessment } from '../api/assessments'
import type { ParticipationStatus } from '../api/assessments'
import { AppLink } from './AppLink'

interface AssessmentCardProps {
  assessment: PublishedAssessment
  participationStatus?: ParticipationStatus
  isJoining?: boolean
  onJoin: (assessmentId: string) => void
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

export function AssessmentCard({
  assessment,
  participationStatus,
  isJoining = false,
  onJoin,
}: AssessmentCardProps) {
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

      {participationStatus && (
        <p className="assessment-participation-status">
          Your status: <strong>{participationStatus.replace('_', ' ').toLowerCase()}</strong>
        </p>
      )}
      {!participationStatus ? (
        <button
          className="button button-primary assessment-join-disabled"
          type="button"
          disabled={isJoining || scheduleState === 'ENDED'}
          onClick={() => onJoin(assessment.id)}
        >
          {isJoining ? 'Joining…' : scheduleState === 'ENDED' ? 'Assessment ended' : 'Join assessment'}
        </button>
      ) : participationStatus === 'REGISTERED' && scheduleState === 'OPEN' && assessment.problems.length > 0 ? (
        <AppLink
          className="button button-primary assessment-join-disabled"
          to={`/candidate/assessments/${assessment.id}/problems/${assessment.problems[0]?.problem.id ?? ''}`}
          aria-disabled={assessment.problems.length === 0}
        >
          Open workspace
        </AppLink>
      ) : participationStatus === 'IN_PROGRESS' && assessment.problems.length > 0 ? (
        <AppLink
          className="button button-primary assessment-join-disabled"
          to={`/candidate/assessments/${assessment.id}/problems/${assessment.problems[0].problem.id}`}
        >
          Continue assessment
        </AppLink>
      ) : (
        <button className="button button-secondary assessment-join-disabled" type="button" disabled>
          {participationStatus === 'REGISTERED' && scheduleState === 'OPEN'
            ? 'No problems available'
            : participationStatus === 'REGISTERED'
            ? scheduleState === 'UPCOMING' ? 'Opens at scheduled time' : 'Assessment ended'
            : participationStatus === 'IN_PROGRESS'
              ? 'No problems available'
              : participationStatus === 'SUBMITTED' ? 'Assessment submitted' : 'Assessment timed out'}
        </button>
      )}
    </article>
  )
}
