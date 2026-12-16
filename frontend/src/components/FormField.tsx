import type { InputHTMLAttributes } from 'react'

interface FormFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
}

export function FormField({ label, id, error, ...inputProps }: FormFieldProps) {
  const inputId = id ?? inputProps.name
  const errorId = `${inputId}-error`
  return (
    <div className="form-field">
      <label className="form-label" htmlFor={inputId}>{label}</label>
      <input
        {...inputProps}
        id={inputId}
        className="form-input"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
      />
      {error && <span className="field-error" id={errorId}>{error}</span>}
    </div>
  )
}
