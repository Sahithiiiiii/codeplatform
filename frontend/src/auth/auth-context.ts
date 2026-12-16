import { createContext } from 'react'
import type { AuthUser, LoginCredentials, RegisterCredentials } from '../api/auth'

export const TOKEN_KEY = 'cloudjudge.auth.token'

export interface AuthContextValue {
  user: AuthUser | null
  token: string | null
  isLoading: boolean
  sessionError: string | null
  login: (credentials: LoginCredentials) => Promise<void>
  register: (credentials: RegisterCredentials) => Promise<void>
  logout: () => void
  retrySession: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)
