interface FormAlertProps {
  message: string
}

export function FormAlert({ message }: FormAlertProps) {
  return (
    <div className="form-alert" role="alert">
      <span className="form-alert-icon" aria-hidden="true">!</span>
      <span>{message}</span>
    </div>
  )
}
