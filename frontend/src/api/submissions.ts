import { apiRequest } from './client'

export type SubmissionLanguage = 'PYTHON' | 'JAVA' | 'CPP'
export type SubmissionStatus = 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED'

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
      assessmentId: string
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
}
