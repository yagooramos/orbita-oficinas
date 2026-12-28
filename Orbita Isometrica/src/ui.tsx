import { Sprite } from './WorldArt'
import { useEffect, useRef, type ReactNode, type ButtonHTMLAttributes } from 'react'
import { X, Coffee, Hourglass, CircleCheck, CircleDashed, Terminal } from 'lucide-react'
import { aiName, useLive } from './live'
import { providerName, type Agent, type Status } from './model.ts'

export function IconButton({
  label,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={'icon ' + (props.className || '')}
    >
      {children}
    </button>
  )
}
export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 42 36" aria-hidden="true" fill="none">
      <g transform="rotate(-27 21 18)">
        <ellipse cx="21" cy="18" rx="20" ry="6" stroke="#ad98fa" strokeWidth="2.7" />
        <circle cx="21" cy="18" r="13.8" fill="#aa90ff" />
        <path d="M7.3 17q0-12 14-13q11 1 13 10Q19 11 7.3 17" fill="#d3c4ff" />
        <path d="M9 24Q22 26 34 21Q30 33 19 32Q12 30 9 24" fill="#8360ec" />
        <path d="M1 18a20 6 0 0 0 40 0" stroke="#18162d" strokeWidth="4.3" />
        <path d="M1 17.5a20 6 0 0 0 40 0" stroke="#e1d7ff" strokeWidth="2.4" />
      </g>
      <path
        d="M36 0l1 3 3 1-3 1-1 3-1-3-3-1 3-1zM6 3l.8 2.2L9 6l-2.2.8L6 9l-.8-2.2L3 6l2.2-.8z"
        fill="#ffda91"
      />
    </svg>
  )
}
export function Portrait({ agent, size = 48 }: { agent: Agent; size?: number }) {
  return (
    <span aria-hidden="true" className={'portrait p-' + agent.provider} style={{ width: size, height: size }}>
      <Sprite agent={agent} />
    </span>
  )
}
export function Source({ agent }: { agent: Agent }) {
  const live = useLive()
  const ia = live?.agentes[agent.id]?.ia
  return (
    <span className="source">
      {live && ia !== 'claude' ? (
        ia ? <Terminal aria-hidden="true" /> : <CircleDashed aria-hidden="true" />
      ) : live || agent.provider === 'claude' ? (
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="#fa976e">
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} d="M9 1L11 0L10.6 10.5H9.4Z" transform={'rotate(' + i * 30 + ' 10 10)'} />
          ))}
        </svg>
      ) : (
        <svg aria-hidden="true" viewBox="0 0 24 18" fill="#96d64b">
          <path
            fillRule="evenodd"
            d="M0 9Q5 3 10 3V0H24V18H10V16Q4 15 0 9ZM10 5Q6 5 3 9Q6 14 10 14V12Q7 11 6 9Q8 7 10 7V5ZM10 5Q15 4 19 9Q15 13 10 12V14Q16 15 22 9Q17 2 10 3V5ZM10 7V12L12 9L15 11L17 9Q14 6 10 7Z"
          />
        </svg>
      )}
      {live ? aiName(live, agent.id) : providerName[agent.provider]}
    </span>
  )
}
export function EventIcon({ state }: { state: Status }) {
  const Icon = state === 'working' ? CircleCheck : state === 'idle' ? Coffee : Hourglass
  return (
    <span className={'eventicon ' + state}>
      <Icon size={16} />
    </span>
  )
}
export function Modal({
  title,
  children,
  close,
  wide = false,
}: {
  title: string
  children: ReactNode
  close: () => void
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <section>
        <header className="line">
          <h2>{title}</h2>
          <IconButton label="Cerrar" onClick={close}>
            <X />
          </IconButton>
        </header>
        {children}
      </section>
    </dialog>
  )
}
export function Toggle({
  label,
  active,
  change,
  children,
}: {
  label: string
  active: boolean
  change: () => void
  children?: ReactNode
}) {
  return (
    <button className="toggle line" role="switch" aria-checked={active} onClick={change}>
      <span>
        {label}
        {children && <small>{children}</small>}
      </span>
      <span className="switch" />
    </button>
  )
}
