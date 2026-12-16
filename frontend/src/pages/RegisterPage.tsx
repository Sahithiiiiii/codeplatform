import { useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError } from '../api/client'
import type { RegisterCredentials } from '../api/auth'
import { useAuth } from '../auth/useAuth'
import { AppLink } from '../components/AppLink'
import { AuthLayout } from '../components/AuthLayout'
import { FormAlert } from '../components/FormAlert'
import { FormField } from '../components/FormField'
import { SubmitButton } from '../components/SubmitButton'

type RegistrationField = keyof RegisterCredentials

export function RegisterPage() {
  const { register } = useAuth()
  const [values, setValues] = useState<RegisterCredentials>({ name: '', email: '', password: '' })
  const [errors, setErrors] = useState<Partial<Record<RegistrationField, string>>>({})
  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const credentials = { ...values, name: values.name.trim(), email: values.email.trim() }
    const nextErrors: typeof errors = {}
    if (credentials.name.length < 2) nextErrors.name = 'Name must be at least 2 characters.'
    else if (credentials.name.length > 50) nextErrors.name = 'Name must be 50 characters or fewer.'
    if (!credentials.email) nextErrors.email = 'Enter your email address.'
    else if (credentials.email.length > 254) nextErrors.email = 'Email must be 254 characters or fewer.'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(credentials.email)) nextErrors.email = 'Enter a valid email address.'
    if (credentials.password.length < 8) nextErrors.password = 'Password must be at least 8 characters.'
    else if (credentials.password.length > 72) nextErrors.password = 'Password must be 72 characters or fewer.'
    setErrors(nextErrors)
    setFormError('')
    if (Object.keys(nextErrors).length) return

    setIsSubmitting(true)
    try {
      await register(credentials)
    } catch (error) {
      if (error instanceof ApiError) {
        setErrors({
          name: error.fieldErrors.name?.[0],
          email: error.fieldErrors.email?.[0],
          password: error.fieldErrors.password?.[0],
        })
        setFormError(error.message)
      } else {
        setFormError(error instanceof Error ? error.message : 'Registration failed. Please try again.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout>
      <header className="auth-heading">
        <div className="eyebrow">Get started</div>
        <h2>Create your account</h2>
        <p>Join CloudJudge and get ready for your next assessment.</p>
      </header>
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {formError && <FormAlert message={formError} />}
        <FormField
          label="Full name"
          name="name"
          type="text"
          autoComplete="name"
          placeholder="Your name"
          value={values.name}
          error={errors.name}
          onChange={(event) => {
            setValues({ ...values, name: event.target.value })
            setErrors({ ...errors, name: undefined })
            setFormError('')
          }}
          minLength={2}
          maxLength={50}
          required
        />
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
          maxLength={254}
          required
        />
        <FormField
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          placeholder="At least 8 characters"
          value={values.password}
          error={errors.password}
          onChange={(event) => {
            setValues({ ...values, password: event.target.value })
            setErrors({ ...errors, password: undefined })
            setFormError('')
          }}
          minLength={8}
          maxLength={72}
          required
        />
        <SubmitButton loading={isSubmitting}>Create account</SubmitButton>
      </form>
      <p className="auth-switch">
        Already have an account? <AppLink to="/login" className="text-link">Sign in</AppLink>
      </p>
      <p className="auth-note">Registration creates a candidate account. Admin access is managed separately.</p>
    </AuthLayout>
  )
}
