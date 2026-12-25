import { apiRequest } from './client'

export type SubmissionLanguage = 'PYTHON' | 'JAVA' | 'CPP'
export type SubmissionStatus = 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED'
export type SubmissionVerdict =
  | 'ACCEPTED'
  | 'WRONG_ANSWER'
  | 'TIME_LIMIT_EXCEEDED'
  | 'RUNTIME_ERROR'
  | 'COMPILATION_ERROR'
  | 'INTERNAL_ERROR'

export interface SubmissionStatusResult {
  id: string
  problem: {
    id: string
    title: string
  }
  language: SubmissionLanguage
  status: SubmissionStatus
  verdict: string | null
  executionTimeMs: number | null
  memoryUsedMb: number | null
  createdAt: string
  errorMessage: string | null
}

export interface SubmissionHistoryItem {
  id: string
  language: SubmissionLanguage
  status: SubmissionStatus
  verdict: SubmissionVerdict | null
  executionTimeMs: number | null
  memoryUsedMb: number | null
  assessmentId: string | null
  createdAt: string
  problem: {
    id: string
    title: string
    slug: string
    difficulty: 'EASY' | 'MEDIUM' | 'HARD'
  }
  assessment: {
    id: string
    title: string
  } | null
  user?: {
    id: string
    name: string
  }
}

export interface SubmissionHistoryResponse {
  success: true
  submissions: SubmissionHistoryItem[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

export interface SubmissionHistoryQuery {
  page?: number
  limit?: number
  problemId?: string
  assessmentId?: string
  userId?: string
  practiceOnly?: boolean
  language?: SubmissionLanguage
  status?: SubmissionStatus
  verdict?: SubmissionVerdict
}

interface CreateSubmissionResponse {
  success: true
  submission: {
    id: string
    status: SubmissionStatus
  }
}

interface SubmissionStatusResponse {
  success: true
  submission: SubmissionStatusResult
}

export const submissionsApi = {
  async create(
    input: {
      problemId: string
      language: SubmissionLanguage
      sourceCode: string
      assessmentId?: string
    },
    token: string,
  ): Promise<CreateSubmissionResponse['submission']> {
    const response = await apiRequest<CreateSubmissionResponse>(
      '/submissions',
      { method: 'POST', body: JSON.stringify(input) },
      token,
    )
    return response.submission
  },

  async get(id: string, token: string): Promise<SubmissionStatusResult> {
    const response = await apiRequest<SubmissionStatusResponse>(
      `/submissions/${encodeURIComponent(id)}`,
      {},
      token,
    )
    return response.submission
  },

  async list(
    query: SubmissionHistoryQuery,
    token: string,
  ): Promise<SubmissionHistoryResponse> {
    const params = new URLSearchParams()
    if (query.page) params.set('page', String(query.page))
    if (query.limit) params.set('limit', String(query.limit))
    if (query.problemId) params.set('problemId', query.problemId)
    if (query.assessmentId) params.set('assessmentId', query.assessmentId)
    if (query.userId) params.set('userId', query.userId)
    if (query.practiceOnly !== undefined) params.set('practiceOnly', String(query.practiceOnly))
    if (query.language) params.set('language', query.language)
    if (query.status) params.set('status', query.status)
    if (query.verdict) params.set('verdict', query.verdict)

    const qs = params.toString()
    return apiRequest<SubmissionHistoryResponse>(
      `/submissions${qs ? `?${qs}` : ''}`,
      {},
      token,
    )
  },
}
