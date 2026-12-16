import type { ReactNode } from 'react'
import { Brand } from './Brand'

interface AuthLayoutProps {
  children: ReactNode
}

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <main className="auth-shell">
      <section className="brand-panel" aria-label="About CloudJudge">
        <div className="brand-top"><Brand /></div>
        <div className="brand-copy">
          <div className="eyebrow">A better way to evaluate</div>
          <h1>Great talent.<br /><span>Clear signal.</span></h1>
          <p className="brand-description">
            A thoughtful space for technical assessments, built to make every evaluation focused, fair, and insightful.
          </p>
          <div className="brand-points">
            <div className="brand-point"><span className="point-check">✓</span>Structured assessments</div>
            <div className="brand-point"><span className="point-check">✓</span>Meaningful evaluation</div>
          </div>
        </div>
        <div className="brand-footer">A more considered approach to technical hiring.</div>
      </section>
      <section className="auth-panel">
        <div className="auth-content">{children}</div>
      </section>
    </main>
  )
}
