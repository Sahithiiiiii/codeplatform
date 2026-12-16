interface BrandProps {
  footer?: boolean
}

export function Brand({ footer = false }: BrandProps) {
  return (
    <div className={`brand-lockup${footer ? ' brand-lockup-footer' : ''}`}>
      <span className="brand-symbol" aria-hidden="true">C</span>
      <span>CloudJudge</span>
    </div>
  )
}
