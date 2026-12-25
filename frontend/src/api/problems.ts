import { apiRequest } from './client'

export type ProblemDifficulty = 'EASY' | 'MEDIUM' | 'HARD'

export interface ProblemTopicRef {
  id: string
  name: string
  slug: string
}

export interface ProblemSummary {
  id: string
  title: string
  slug: string
  description: string
  difficulty: ProblemDifficulty
  timeLimitMs: number
  memoryLimitMb: number
  createdAt: string
  topics?: ProblemTopicRef[]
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
  inputFormat?: string | null
  outputFormat?: string | null
  constraints?: string | null
  starterCode?: Partial<Record<'PYTHON' | 'JAVA' | 'CPP', string>> | null
  testCases: Array<{
    id: string
    input: string
    expectedOutput: string
    position: number
  }>
}

export interface AdminProblemDetails extends Omit<ProblemSummary, 'createdAt'> {
  inputFormat?: string | null
  outputFormat?: string | null
  constraints?: string | null
  starterCode?: Partial<Record<'PYTHON' | 'JAVA' | 'CPP', string>> | null
  testCases: ProblemTestCaseDetails[]
}

export interface ProblemInput {
  title: string
  slug: string
  description: string
  inputFormat?: string | null
  outputFormat?: string | null
  constraints?: string | null
  starterCode?: Partial<Record<'PYTHON' | 'JAVA' | 'CPP', string>> | null
  topicIds?: string[]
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
  pagination?: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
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

  async listPaginated(
    query: {
      page?: number
      limit?: number
      difficulty?: ProblemDifficulty
      topic?: string
      search?: string
    },
    token: string,
  ): Promise<{
    problems: ProblemSummary[]
    pagination: { page: number; limit: number; total: number; totalPages: number }
  }> {
    const params = new URLSearchParams()
    if (query.page) params.set('page', String(query.page))
    if (query.limit) params.set('limit', String(query.limit))
    if (query.difficulty) params.set('difficulty', query.difficulty)
    if (query.topic) params.set('topic', query.topic)
    if (query.search?.trim()) params.set('search', query.search.trim())
    const qs = params.toString()
    const response = await apiRequest<ProblemListResponse>(
      `/problems${qs ? `?${qs}` : ''}`,
      {},
      token,
    )
    return {
      problems: response.problems,
      pagination: response.pagination ?? {
        page: query.page ?? 1,
        limit: query.limit ?? response.problems.length,
        total: response.problems.length,
        totalPages: 1,
      },
    }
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
