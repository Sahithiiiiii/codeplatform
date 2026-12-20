import { apiRequest } from './client'

export type AssessmentDifficulty = 'EASY' | 'MEDIUM' | 'HARD'
export type ParticipationStatus = 'REGISTERED' | 'IN_PROGRESS' | 'SUBMITTED' | 'TIMED_OUT'

export interface AssessmentParticipation {
  id: string
  assessmentId: string
  status: ParticipationStatus
  totalScore: number
  startedAt: string | null
  submittedAt: string | null
  createdAt: string
  updatedAt: string
  assessment: {
    id: string
    title: string
    description: string | null
    startsAt: string | null
    endsAt: string | null
    _count: {
      problems: number
    }
  }
}

export interface PublishedAssessment {
  id: string
  title: string
  description: string | null
  startsAt: string | null
  endsAt: string | null
  createdAt: string
  problems: Array<{
    points: number
    position: number
    problem: {
      id: string
      title: string
      slug: string
      difficulty: AssessmentDifficulty
    }
  }>
  _count: {
    participants: number
  }
}

interface PublishedAssessmentsResponse {
  success: true
  assessments: PublishedAssessment[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

interface MyAssessmentsResponse {
  success: true
  participations: AssessmentParticipation[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

interface ParticipationResponse {
  success: true
  participation: Pick<AssessmentParticipation, 'id' | 'assessmentId' | 'status' | 'totalScore' | 'createdAt'>
    & Partial<Pick<AssessmentParticipation, 'startedAt' | 'submittedAt' | 'updatedAt'>>
}

export const assessmentsApi = {
  async listPublished(token: string): Promise<PublishedAssessment[]> {
    const assessments: PublishedAssessment[] = []
    let page = 1
    let totalPages = 1

    while (page <= totalPages) {
      const response = await apiRequest<PublishedAssessmentsResponse>(
        `/assessments?page=${page}&limit=50`,
        {},
        token,
      )
      assessments.push(...response.assessments)
      totalPages = response.pagination.totalPages
      page += 1
    }

    return assessments
  },

  async listMine(token: string): Promise<AssessmentParticipation[]> {
    const participations: AssessmentParticipation[] = []
    let page = 1
    let totalPages = 1

    while (page <= totalPages) {
      const response = await apiRequest<MyAssessmentsResponse>(
        `/assessments/my?page=${page}&limit=50`,
        {},
        token,
      )
      participations.push(...response.participations)
      totalPages = response.pagination.totalPages
      page += 1
    }

    return participations
  },

  async join(assessmentId: string, token: string): Promise<ParticipationResponse['participation']> {
    const response = await apiRequest<ParticipationResponse>(
      `/assessments/${encodeURIComponent(assessmentId)}/join`,
      { method: 'POST' },
      token,
    )
    return response.participation
  },

  async start(assessmentId: string, token: string): Promise<ParticipationResponse['participation']> {
    const response = await apiRequest<ParticipationResponse>(
      `/assessments/${encodeURIComponent(assessmentId)}/start`,
      { method: 'POST' },
      token,
    )
    return response.participation
  },
}
