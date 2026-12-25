import { apiRequest } from './client'

export type AssessmentDifficulty = 'EASY' | 'MEDIUM' | 'HARD'
export type AssessmentStatus = 'DRAFT' | 'PUBLISHED' | 'CANCELLED'
export type ParticipationStatus = 'REGISTERED' | 'IN_PROGRESS' | 'SUBMITTED' | 'TIMED_OUT'

export interface AdminAssessment {
  id: string
  title: string
  description: string | null
  status: AssessmentStatus
  startsAt: string | null
  endsAt: string | null
  createdAt: string
  updatedAt: string
  createdBy: { id: string; name: string }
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
    submissions: number
    problems: number
  }
}

export interface AdminAssessmentProblemInput {
  problemId: string
  points: number
  position: number
}

export interface CreateAssessmentPayload {
  title: string
  description?: string
  startsAt?: string
  endsAt?: string
  problems: AdminAssessmentProblemInput[]
}

export interface UpdateAssessmentPayload {
  title?: string
  description?: string | null
  startsAt?: string | null
  endsAt?: string | null
  problems?: AdminAssessmentProblemInput[]
}

export interface AssessmentParticipantRow {
  id: string
  userId: string
  name: string
  email: string
  status: ParticipationStatus
  totalScore: number
  solvedCount: number
  submissionCount: number
  lastAcceptedAt: string | null
  startedAt: string | null
  submittedAt: string | null
  joinedAt: string
}

export interface AssessmentParticipantsResponse {
  success: true
  assessment: {
    id: string
    title: string
    status: AssessmentStatus
    startsAt: string | null
    endsAt: string | null
    totalPoints: number
    problemCount: number
  }
  participants: AssessmentParticipantRow[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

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

export interface LeaderboardEntry {
  rank: number
  participantId: string
  userId: string
  name: string
  status: ParticipationStatus
  totalScore: number
  solvedCount: number
  lastAcceptedAt: string | null
  startedAt: string | null
  submittedAt: string | null
}

export interface AssessmentLeaderboardResponse {
  success: true
  assessment: {
    id: string
    title: string
    status: string
    startsAt: string | null
    endsAt: string | null
    totalPoints: number
    problemCount: number
  }
  leaderboard: LeaderboardEntry[]
  myEntry: LeaderboardEntry | null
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

  async getById(assessmentId: string, token: string): Promise<PublishedAssessment> {
    const response = await apiRequest<{ success: true; assessment: PublishedAssessment }>(
      `/assessments/${encodeURIComponent(assessmentId)}`,
      {},
      token,
    )
    return response.assessment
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

  async submit(assessmentId: string, token: string): Promise<ParticipationResponse['participation']> {
    const response = await apiRequest<ParticipationResponse>(
      `/assessments/${encodeURIComponent(assessmentId)}/submit`,
      { method: 'POST' },
      token,
    )
    return response.participation
  },

  async getLeaderboard(
    assessmentId: string,
    token: string,
    page = 1,
    limit = 25,
  ): Promise<AssessmentLeaderboardResponse> {
    return apiRequest<AssessmentLeaderboardResponse>(
      `/assessments/${encodeURIComponent(assessmentId)}/leaderboard?page=${page}&limit=${limit}`,
      {},
      token,
    )
  },

  async listAdmin(
    token: string,
    query: { page?: number; limit?: number; status?: AssessmentStatus } = {},
  ): Promise<{
    assessments: AdminAssessment[]
    pagination: { page: number; limit: number; total: number; totalPages: number }
  }> {
    const params = new URLSearchParams()
    if (query.page) params.set('page', String(query.page))
    if (query.limit) params.set('limit', String(query.limit))
    if (query.status) params.set('status', query.status)
    const qs = params.toString()
    return apiRequest(
      `/assessments/admin${qs ? `?${qs}` : ''}`,
      {},
      token,
    )
  },

  async create(payload: CreateAssessmentPayload, token: string): Promise<PublishedAssessment> {
    const response = await apiRequest<{ success: true; assessment: PublishedAssessment }>(
      '/assessments',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    )
    return response.assessment
  },

  async update(
    assessmentId: string,
    payload: UpdateAssessmentPayload,
    token: string,
  ): Promise<PublishedAssessment> {
    const response = await apiRequest<{ success: true; assessment: PublishedAssessment }>(
      `/assessments/${encodeURIComponent(assessmentId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token,
    )
    return response.assessment
  },

  async publish(assessmentId: string, token: string): Promise<void> {
    await apiRequest(
      `/assessments/${encodeURIComponent(assessmentId)}/publish`,
      { method: 'PATCH' },
      token,
    )
  },

  async cancel(assessmentId: string, token: string): Promise<void> {
    await apiRequest(
      `/assessments/${encodeURIComponent(assessmentId)}/cancel`,
      { method: 'PATCH' },
      token,
    )
  },

  async getParticipants(
    assessmentId: string,
    token: string,
    page = 1,
    limit = 25,
  ): Promise<AssessmentParticipantsResponse> {
    return apiRequest<AssessmentParticipantsResponse>(
      `/assessments/${encodeURIComponent(assessmentId)}/participants?page=${page}&limit=${limit}`,
      {},
      token,
    )
  },
}
