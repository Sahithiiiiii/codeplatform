import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { authApi } from '../api/auth'
import type { AuthUser, LoginCredentials, RegisterCredentials } from '../api/auth'
import { ApiError } from '../api/client'
import { AuthContext, TOKEN_KEY } from './auth-context'

function getStoredToken(): string | null {
  return window.localStorage.getItem(TOKEN_KEY)
}

function storeToken(token: string | null) {
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token)
    else window.localStorage.removeItem(TOKEN_KEY)
  } catch {
    throw new Error('Your browser could not save the session. Check your storage settings and try again.')
  }
}

function isInvalidSession(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 401 || error.status === 404)
}

function sessionFailureMessage(error: unknown): string {
  if (error instanceof Error && !(error instanceof ApiError)) return error.message
  if (error instanceof ApiError && error.status === 0) return error.message
  return 'The authentication service is temporarily unavailable. Please try again.'
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [sessionError, setSessionError] = useState<string | null>(null)
  const [retryCount, setRetryCount] = useState(0)

  useEffect(() => {
    let active = true
    void Promise.resolve()
      .then(() => getStoredToken())
      .then((savedToken) => {
        if (!active || !savedToken) return
        return authApi.getCurrentUser(savedToken)
          .then((currentUser) => {
            if (!active) return
            setToken(savedToken)
            setUser(currentUser)
          })
          .catch((error: unknown) => {
            if (!active) return
            if (isInvalidSession(error)) {
              try {
                storeToken(null)
              } catch (storageError) {
                setSessionError(sessionFailureMessage(storageError))
              }
            } else {
              setSessionError(sessionFailureMessage(error))
            }
          })
      })
      .catch((error: unknown) => {
        if (active) setSessionError(sessionFailureMessage(error))
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => { active = false }
  }, [retryCount])

  const login = useCallback(async (credentials: LoginCredentials) => {
    const response = await authApi.login(credentials)
    storeToken(response.token)
    setToken(response.token)
    setUser(response.user)
    setSessionError(null)
  }, [])

  const register = useCallback(async (credentials: RegisterCredentials) => {
    const response = await authApi.register(credentials)
    storeToken(response.token)
    setToken(response.token)
    setUser(response.user)
    setSessionError(null)
  }, [])

  const logout = useCallback(() => {
    storeToken(null)
    setToken(null)
    setUser(null)
    setSessionError(null)
    window.history.replaceState({}, '', '/login')
    window.dispatchEvent(new Event('cloudjudge:navigate'))
  }, [])

  const retrySession = useCallback(() => {
    setSessionError(null)
    setIsLoading(true)
    setRetryCount((count) => count + 1)
  }, [])

  const value = useMemo(
    () => ({ user, token, isLoading, sessionError, login, register, logout, retrySession }),
    [user, token, isLoading, sessionError, login, register, logout, retrySession],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
