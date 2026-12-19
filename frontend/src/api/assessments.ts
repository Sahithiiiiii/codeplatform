import { apiRequest } from './client'

export type AssessmentDifficulty = 'EASY' | 'MEDIUM' | 'HARD'
export type ParticipationStatus = 'REGISTERED' | 'IN_PROGRESS' | 'SUBMITTED' | 'TIMED_OUT'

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
}
