import { apiRequest } from './client'
import type { SubmissionLanguage } from './submissions'

export type CustomRunStatus = 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED'

export interface CustomRunResult {
  stdout: string
  stderr: string
  exitCode: number | null
  executionTimeMs: number | null
  timedOut: boolean
  outputLimitExceeded: boolean
  compilationError: string | null
  compilationTimedOut: boolean
}

export interface CustomRunRecord {
  id: string
  language: SubmissionLanguage
  status: CustomRunStatus
  createdAt: string
  result: CustomRunResult | null
  errorMessage: string | null
}

interface CreateCustomRunResponse {
  success: true
  run: {
    id: string
    status: CustomRunStatus
  }
}

interface GetCustomRunResponse {
  success: true
  run: CustomRunRecord
}

export const runsApi = {
  async create(
    input: {
      language: SubmissionLanguage
      sourceCode: string
      stdin: string
    },
    token: string,
  ): Promise<CreateCustomRunResponse['run']> {
    const response = await apiRequest<CreateCustomRunResponse>(
      '/runs',
      { method: 'POST', body: JSON.stringify(input) },
      token,
    )
    return response.run
  },

  async get(id: string, token: string): Promise<CustomRunRecord> {
    const response = await apiRequest<GetCustomRunResponse>(
      `/runs/${encodeURIComponent(id)}`,
      {},
      token,
    )
    return response.run
  },
}
