const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '/api').replace(/\/$/, '')

export interface ApiErrorPayload {
  success: false
  message?: string
  errors?: {
    formErrors?: string[]
    fieldErrors?: Record<string, string[]>
  }
}

export class ApiError extends Error {
  readonly status: number
  readonly fieldErrors: Record<string, string[]>
  readonly formErrors: string[]

  constructor(
    message: string,
    status: number,
    fieldErrors: Record<string, string[]> = {},
    formErrors: string[] = [],
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fieldErrors = fieldErrors
    this.formErrors = formErrors
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  token?: string,
): Promise<T> {
  const headers = new Headers(options.headers)
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (token) headers.set('Authorization', `Bearer ${token}`)

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers })
  } catch {
    throw new ApiError('Unable to reach CloudJudge. Check your connection and try again.', 0)
  }

  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new ApiError(
      response.ok
        ? 'The server returned an unreadable response. Please try again.'
        : 'The server could not complete your request. Please try again.',
      response.status,
    )
  }

  if (!response.ok) {
    const error = body as Partial<ApiErrorPayload>
    const message = typeof error.message === 'string'
      ? error.message
      : 'The request could not be completed. Please try again.'
    throw new ApiError(
      message,
      response.status,
      error.errors?.fieldErrors ?? {},
      error.errors?.formErrors ?? [],
    )
  }

  return body as T
}
