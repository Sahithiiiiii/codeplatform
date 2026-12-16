import { useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError } from '../api/client'
import type { LoginCredentials } from '../api/auth'
import { useAuth } from '../auth/useAuth'
import { AppLink } from '../components/AppLink'
import { AuthLayout } from '../components/AuthLayout'
import { FormAlert } from '../components/FormAlert'
import { FormField } from '../components/FormField'
import { SubmitButton } from '../components/SubmitButton'

export function LoginPage() {
  const { login } = useAuth()
  const [values, setValues] = useState<LoginCredentials>({ email: '', password: '' })
  const [errors, setErrors] = useState<Partial<Record<keyof LoginCredentials, string>>>({})
  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const email = values.email.trim()
    const nextErrors: typeof errors = {}
    if (!email) nextErrors.email = 'Enter your email address.'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) nextErrors.email = 'Enter a valid email address.'
    if (!values.password) nextErrors.password = 'Enter your password.'
    setErrors(nextErrors)
    setFormError('')
    if (Object.keys(nextErrors).length) return

    setIsSubmitting(true)
    try {
      await login({ email, password: values.password })
    } catch (error) {
      if (error instanceof ApiError) {
        setErrors({
          email: error.fieldErrors.email?.[0],
          password: error.fieldErrors.password?.[0],
        })
        setFormError(error.message)
      } else {
        setFormError(error instanceof Error ? error.message : 'Sign in failed. Please try again.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout>
      <header className="auth-heading">
        <div className="eyebrow">Welcome back</div>
        <h2>Sign in to your account</h2>
        <p>Use your CloudJudge account to continue.</p>
      </header>
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {formError && <FormAlert message={formError} />}
        <FormField
          label="Email address"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          value={values.email}
          error={errors.email}
          onChange={(event) => {
            setValues({ ...values, email: event.target.value })
            setErrors({ ...errors, email: undefined })
            setFormError('')
          }}
          required
        />
        <FormField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          value={values.password}
          error={errors.password}
          onChange={(event) => {
            setValues({ ...values, password: event.target.value })
            setErrors({ ...errors, password: undefined })
            setFormError('')
          }}
          required
        />
        <SubmitButton loading={isSubmitting}>Sign in</SubmitButton>
      </form>
      <p className="auth-switch">
        New to CloudJudge? <AppLink to="/register" className="text-link">Create an account</AppLink>
      </p>
      <p className="auth-note">Your account is protected with secure, encrypted authentication.</p>
    </AuthLayout>
  )
}
