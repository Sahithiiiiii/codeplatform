import { apiRequest } from './client'

export type TopicProficiencyLevel =
  | 'INSUFFICIENT_DATA'
  | 'WEAK'
  | 'DEVELOPING'
  | 'STRONG'

export interface TopicSummary {
  id: string
  name: string
  slug: string
  description: string | null
  problemCount: number
  prerequisites: Array<{ id: string; name: string; slug: string }>
}

export interface CandidateAnalytics {
  summary: {
    totalAttempts: number
    acceptedCount: number
    wrongAnswerCount: number
    acceptanceRate: number
    solvedProblems: number
    difficultyDistribution: {
      EASY: number
      MEDIUM: number
      HARD: number
    }
    minAttemptsForClassification: number
  }
  topics: Array<{
    topicId: string
    name: string
    slug: string
    attempts: number
    acceptedCount: number
    wrongAnswerCount: number
    acceptanceRate: number
    solvedProblems: number
    easySolved: number
    mediumSolved: number
    hardSolved: number
    lastAttemptAt: string | null
    proficiency: TopicProficiencyLevel
  }>
  recentActivity: Array<{
    date: string
    attempts: number
    accepted: number
  }>
}

export interface ProblemRecommendation {
  problem: {
    id: string
    title: string
    slug: string
    difficulty: 'EASY' | 'MEDIUM' | 'HARD'
    topics: Array<{ id: string; name: string; slug: string }>
  }
  category: 'PREREQUISITE' | 'WEAK_TOPIC' | 'UNDER_PRACTICED' | 'LEVEL_UP'
  matchedTopic: string | null
  score: number
  reason: string
  studyTip?: string | null
}

export interface RecommendationsResponse {
  engine: 'ai' | 'rule-based'
  model: string | null
  weeklyFocus: string | null
  recommendations: ProblemRecommendation[]
}

export interface AdminPlatformAnalytics {
  overview: {
    totalUsers: number
    totalCandidates: number
    totalAdmins: number
    activeCandidates30d: number
    totalProblems: number
    totalAssessments: number
    totalSubmissions: number
    acceptedSubmissions: number
    acceptanceRate: number
  }
  assessmentCompletion: Array<{
    id: string
    title: string
    participants: number
    submitted: number
    timedOut: number
    completionRate: number
  }>
  difficultProblems: Array<{
    id: string
    title: string
    difficulty: 'EASY' | 'MEDIUM' | 'HARD'
    attempts: number
    accepted: number
    acceptanceRate: number
  }>
  commonlyFailedTopics: Array<{
    topicId: string
    name: string
    attempts: number
    accepted: number
    wrongAnswers: number
    failureRate: number
  }>
  scoreDistribution: Array<{
    label: string
    count: number
  }>
}

export const analyticsApi = {
  async listTopics(token?: string): Promise<TopicSummary[]> {
    const res = await apiRequest<{ topics: TopicSummary[] }>('/topics', {}, token)
    return res.topics
  },

  async getCandidateAnalytics(token: string): Promise<CandidateAnalytics> {
    return apiRequest<CandidateAnalytics>('/analytics/me', {}, token)
  },

  async getRecommendations(token: string, limit = 6): Promise<RecommendationsResponse> {
    return apiRequest<RecommendationsResponse>(
      `/analytics/recommendations?limit=${encodeURIComponent(String(limit))}`,
      {},
      token,
    )
  },

  async getAdminAnalytics(token: string): Promise<AdminPlatformAnalytics> {
    return apiRequest<AdminPlatformAnalytics>('/analytics/admin', {}, token)
  },
}
