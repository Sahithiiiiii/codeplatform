import type { ReactNode } from 'react'

interface SubmitButtonProps {
  loading: boolean
  children: ReactNode
}

export function SubmitButton({ loading, children }: SubmitButtonProps) {
  return (
    <button className="button button-primary" type="submit" disabled={loading}>
      {loading && <span className="button-spinner" aria-hidden="true" />}
      {loading ? 'Please wait…' : children}
    </button>
  )
}
