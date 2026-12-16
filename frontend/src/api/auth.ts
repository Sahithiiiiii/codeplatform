import { apiRequest } from './client'

export type UserRole = 'ADMIN' | 'CANDIDATE'

export interface AuthUser {
  id: string
  name: string
  email: string
  role: UserRole
}

export interface CurrentUser extends AuthUser {
  createdAt: string
}

interface AuthResponse {
  success: true
  user: AuthUser
  token: string
}

export interface RegisterCredentials {
  name: string
  email: string
  password: string
}

export interface LoginCredentials {
  email: string
  password: string
}

function isAuthUser(value: unknown): value is AuthUser {
  if (typeof value !== 'object' || value === null) return false
  const user = value as Record<string, unknown>
  return typeof user.id === 'string'
    && typeof user.name === 'string'
    && typeof user.email === 'string'
    && (user.role === 'ADMIN' || user.role === 'CANDIDATE')
}

function isCurrentUser(value: unknown): value is CurrentUser {
  return isAuthUser(value)
    && 'createdAt' in value
    && typeof value.createdAt === 'string'
}

function assertAuthResponse(value: unknown): AuthResponse {
  if (typeof value !== 'object' || value === null) {
    throw new Error('CloudJudge returned an invalid authentication response.')
  }
  const response = value as Record<string, unknown>
  if (
    response.success !== true
    || typeof response.token !== 'string'
    || !response.token
    || !isAuthUser(response.user)
  ) {
    throw new Error('CloudJudge returned an invalid authentication response.')
  }
  return { success: true, token: response.token, user: response.user }
}

export const authApi = {
  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    const response = await apiRequest<unknown>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    })
    return assertAuthResponse(response)
  },

  async register(credentials: RegisterCredentials): Promise<AuthResponse> {
    const response = await apiRequest<unknown>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(credentials),
    })
    return assertAuthResponse(response)
  },

  async getCurrentUser(token: string): Promise<CurrentUser> {
    const response = await apiRequest<unknown>('/auth/me', {}, token)
    if (typeof response !== 'object' || response === null) {
      throw new Error('CloudJudge returned an invalid session response.')
    }
    const currentUserResponse = response as Record<string, unknown>
    if (
      currentUserResponse.success !== true
      || !isCurrentUser(currentUserResponse.user)
    ) {
      throw new Error('CloudJudge returned an invalid session response.')
    }
    return currentUserResponse.user
  },
}
