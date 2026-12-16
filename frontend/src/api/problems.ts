import { apiRequest } from './client'

export type ProblemDifficulty = 'EASY' | 'MEDIUM' | 'HARD'

export interface ProblemSummary {
  id: string
  title: string
  slug: string
  description: string
  difficulty: ProblemDifficulty
  timeLimitMs: number
  memoryLimitMb: number
  createdAt: string
}

export interface ProblemTestCaseInput {
  input: string
  expectedOutput: string
  isHidden: boolean
  position: number
}

export interface ProblemTestCaseUpdate extends ProblemTestCaseInput {
  id?: string
}

export interface ProblemTestCaseDetails extends ProblemTestCaseInput {
  id: string
}

export interface ProblemDetails extends Omit<ProblemSummary, 'createdAt'> {
  testCases: Array<{
    id: string
    input: string
    expectedOutput: string
    position: number
  }>
}

export interface AdminProblemDetails extends Omit<ProblemSummary, 'createdAt'> {
  testCases: ProblemTestCaseDetails[]
}

export interface ProblemInput {
  title: string
  slug: string
  description: string
  difficulty: ProblemDifficulty
  timeLimitMs: number
  memoryLimitMb: number
  testCases: ProblemTestCaseInput[]
}

export type ProblemPatch = Partial<Omit<ProblemInput, 'testCases'>> & {
  testCases?: ProblemTestCaseUpdate[]
  removeTestCaseIds?: string[]
}

interface ProblemListResponse {
  success: true
  count: number
  problems: ProblemSummary[]
}

interface ProblemResponse<T> {
  success: true
  message?: string
  problem: T
}

export const problemsApi = {
  async list(token: string): Promise<ProblemSummary[]> {
    const response = await apiRequest<ProblemListResponse>('/problems', {}, token)
    return response.problems
  },

  async get(id: string, token: string): Promise<ProblemDetails> {
    const response = await apiRequest<ProblemResponse<ProblemDetails>>(
      `/problems/${encodeURIComponent(id)}`,
      {},
      token,
    )
    return response.problem
  },

  async getForAdmin(id: string, token: string): Promise<AdminProblemDetails> {
    const response = await apiRequest<ProblemResponse<AdminProblemDetails>>(
      `/problems/admin/${encodeURIComponent(id)}`,
      {},
      token,
    )
    return response.problem
  },

  async create(problem: ProblemInput, token: string): Promise<ProblemSummary> {
    const response = await apiRequest<ProblemResponse<ProblemSummary>>(
      '/problems',
      { method: 'POST', body: JSON.stringify(problem) },
      token,
    )
    return response.problem
  },

  async update(id: string, problem: ProblemPatch, token: string): Promise<AdminProblemDetails> {
    const response = await apiRequest<ProblemResponse<AdminProblemDetails>>(
      `/problems/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(problem) },
      token,
    )
    return response.problem
  },
}
