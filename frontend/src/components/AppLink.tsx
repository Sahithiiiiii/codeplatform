import type { AnchorHTMLAttributes, MouseEvent, ReactNode } from 'react'

interface AppLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  to: string
  children: ReactNode
}

export function AppLink({ to, onClick, children, ...props }: AppLinkProps) {
  function navigate(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event)
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return
    }
    event.preventDefault()
    window.history.pushState({}, '', to)
    window.dispatchEvent(new Event('cloudjudge:navigate'))
  }

  return <a href={to} onClick={navigate} {...props}>{children}</a>
}
