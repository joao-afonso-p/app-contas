import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CircleAlert, Pencil, Repeat, TriangleAlert, X } from 'lucide-react'
import { fmtEUR, fmtEURWhole, parseAmount } from '../lib/format'

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ')
}

// `coach` marca o cartão como alvo de uma visita guiada (ver components/Coach.tsx).
export function Card({ children, className, coach }: { children: ReactNode; className?: string; coach?: string }) {
  return (
    <div data-coach={coach} className={cx('rounded-2xl border border-border bg-surface p-4 shadow-sm', className)}>
      {children}
    </div>
  )
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{children}</h2>
      {right}
    </div>
  )
}

// Título de macro-secção (Despesas, Poupanças): acima das SectionTitle.
export function MacroTitle({ children }: { children: ReactNode }) {
  return (
    <div className="mb-1 mt-2 border-b border-border pb-2">
      <h2 className="text-lg font-black text-text">{children}</h2>
    </div>
  )
}

export function MetricCard({
  label, value, hint, tone = 'default', title, info,
}: {
  label: string
  value: string
  hint?: ReactNode
  tone?: 'default' | 'positive' | 'negative' | 'warn' | 'accent'
  title?: string
  // Explicação mostrada num ⓘ ao lado do label (funciona também em mobile, ao contrário do `title`).
  info?: ReactNode
}) {
  const tones = {
    default: 'text-text',
    positive: 'text-positive',
    negative: 'text-negative',
    warn: 'text-warn',
    accent: 'text-accent-strong',
  }
  return (
    <Card className="min-w-0" >
      <div className="flex items-center gap-1 text-xs font-medium text-muted" title={title}>
        {label}
        {info && <InfoHint label={`Sobre "${label}"`}>{info}</InfoHint>}
      </div>
      <div className={cx('tnum mt-1 truncate text-2xl font-bold lg:text-[1.75rem]', tones[tone])} title={title}>{value}</div>
      {hint && <div className="mt-1 text-xs text-muted">{hint}</div>}
    </Card>
  )
}

export function Button({
  children, onClick, variant = 'primary', size = 'md', disabled, type = 'button', className, title, 'aria-label': ariaLabel,
}: {
  title?: string
  children: ReactNode
  onClick?: () => void
  variant?: 'primary' | 'ghost' | 'danger' | 'soft'
  size?: 'sm' | 'md'
  disabled?: boolean
  type?: 'button' | 'submit'
  className?: string
  'aria-label'?: string
}) {
  const variants = {
    primary: 'bg-accent-strong text-white hover:opacity-90',
    soft: 'bg-accent-soft text-accent-strong hover:opacity-80',
    ghost: 'border border-border bg-surface text-text hover:bg-surface-2',
    danger: 'bg-negative/10 text-negative hover:bg-negative/20',
  }
  const sizes = { sm: 'px-2.5 py-1.5 text-xs', md: 'px-4 py-2 text-sm' }
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel}
      title={title}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold transition-all active:scale-[0.98] disabled:opacity-40',
        variants[variant], sizes[size], className,
      )}
    >
      {children}
    </button>
  )
}

// O padding vertical por defeito (py-2) só se aplica se o className não definir o seu
// (em Tailwind 4 duas classes py-* em conflito resolvem-se pela ordem do CSS, não da string).
const hasPy = (c?: string) => /(^|\s)py-/.test(c ?? '')

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cx(
        'w-full rounded-xl border border-border bg-surface px-3 text-sm text-text', !hasPy(props.className) && 'py-2',
        'placeholder:text-muted focus:border-accent focus:outline-none',
        props.className,
      )}
    />
  )
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cx(
        'app-select rounded-xl border border-border bg-surface px-3 text-sm text-text focus:border-accent focus:outline-none disabled:cursor-not-allowed disabled:opacity-50',
        !hasPy(props.className) && 'py-2',
        props.className,
      )}
    />
  )
}

export function Badge({
  children, tone = 'neutral', className,
}: { children: ReactNode; tone?: 'neutral' | 'accent' | 'goal' | 'warn' | 'negative'; className?: string }) {
  const tones = {
    neutral: 'bg-surface-2 text-muted',
    accent: 'bg-accent-soft text-accent-strong',
    goal: 'bg-goal-soft text-goal',
    warn: 'bg-warn-soft text-warn',
    negative: 'bg-negative/10 text-negative',
  }
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold', tones[tone], className)}>
      {children}
    </span>
  )
}

export function ProgressBar({
  pct, tone = 'accent', className, thin,
}: { pct: number; tone?: 'accent' | 'goal' | 'warn' | 'negative'; className?: string; thin?: boolean }) {
  const tones = {
    accent: 'bg-accent-strong',
    goal: 'bg-goal',
    warn: 'bg-warn',
    negative: 'bg-negative',
  }
  return (
    <div className={cx(thin ? 'h-1' : 'h-2', 'w-full overflow-hidden rounded-full bg-surface-2', className)}>
      <div
        className={cx('h-full rounded-full transition-all duration-500', tones[tone])}
        style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
      />
    </div>
  )
}

export function Modal({
  open, onClose, title, children, wide, action,
}: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean | 'xl'; action?: ReactNode }) {
  if (!open) return null
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className={cx(
          'fade-up max-h-[80vh] w-full overflow-y-auto rounded-2xl bg-surface p-5 shadow-xl',
          wide === 'xl' ? 'sm:max-w-4xl' : wide ? 'sm:max-w-3xl' : 'sm:max-w-md',
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-bold">{title}</h3>
          <div className="flex items-center gap-1">
            {action}
            <button onClick={onClose} className="rounded-lg p-1 text-muted hover:bg-surface-2" aria-label="Fechar"><X size={18} strokeWidth={1.75} aria-hidden="true" /></button>
          </div>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}

// Ícone ⓘ que abre uma pequena explicação ao clicar/tocar (o `title` nativo
// não aparece em mobile). Fecha ao clicar fora, Esc, scroll ou resize.
export function InfoHint({
  children, label = 'Mais informação', className, icon,
}: { children: ReactNode; label?: string; className?: string; icon?: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number } | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const popRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (!open || !btnRef.current) return
    const r = btnRef.current.getBoundingClientRect()
    const width = Math.min(288, window.innerWidth - 16)
    const left = Math.min(Math.max(8, r.left + r.width / 2 - width / 2), window.innerWidth - width - 8)
    // Abre para cima quando o ícone está na metade de baixo do ecrã.
    setPos(
      r.bottom > window.innerHeight * 0.6
        ? { left, width, bottom: window.innerHeight - r.top + 6 }
        : { left, width, top: r.bottom + 6 },
    )

    const close = () => setOpen(false)
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (popRef.current?.contains(t) || btnRef.current?.contains(t)) return
      close()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [open])

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          setOpen((o) => !o)
        }}
        aria-label={label}
        aria-expanded={open}
        className={cx(
          icon
            ? 'inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-accent-strong transition-colors hover:bg-accent-soft'
            : 'inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-border text-[10px] font-bold leading-none text-muted transition-colors hover:bg-surface-2 hover:text-text',
          open && (icon ? 'bg-accent-soft' : 'bg-surface-2 text-text'),
          className,
        )}
      >
        {icon ?? 'i'}
      </button>
      {open && pos &&
        createPortal(
          <div
            ref={popRef}
            role="tooltip"
            className="fade-up fixed z-[60] rounded-xl border border-border bg-surface p-3 text-left text-xs font-normal normal-case leading-relaxed tracking-normal text-text shadow-xl"
            style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom }}
          >
            {children}
          </div>,
          document.body,
        )}
    </>
  )
}

// Explicação que aparece ao passar o rato por cima (só desktop; em ecrãs tácteis não há hover).
// Para ajuda com números reais: KPIs e cabeçalhos de colunas.
export function HoverTip({
  tip, children, className, as: Tag = 'div',
}: { tip: ReactNode; children: ReactNode; className?: string; as?: 'div' | 'span' }) {
  const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number } | null>(null)
  const ref = useRef<HTMLElement>(null)
  const show = () => {
    if (!ref.current) return
    const r = ref.current.getBoundingClientRect()
    const width = Math.min(340, window.innerWidth - 16)
    const left = Math.min(Math.max(8, r.left + r.width / 2 - width / 2), window.innerWidth - width - 8)
    setPos(
      r.bottom > window.innerHeight * 0.6
        ? { left, width, bottom: window.innerHeight - r.top + 6 }
        : { left, width, top: r.bottom + 6 },
    )
  }
  const hide = () => setPos(null)
  useEffect(() => {
    if (!pos) return
    window.addEventListener('scroll', hide, true)
    return () => window.removeEventListener('scroll', hide, true)
  }, [pos])
  return (
    <>
      <Tag ref={ref as never} onMouseEnter={show} onMouseLeave={hide} className={className}>
        {children}
      </Tag>
      {pos &&
        createPortal(
          <div
            role="tooltip"
            className="pointer-events-none fixed z-[60] rounded-xl border border-border bg-surface p-3 text-left text-xs font-normal normal-case leading-relaxed tracking-normal text-text shadow-xl"
            style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom }}
          >
            {tip}
          </div>,
          document.body,
        )}
    </>
  )
}

// Bolinha de processamento animada.
export function Spinner({ className }: { className?: string }) {
  return (
    <svg
      className={cx('h-4 w-4 animate-spin text-accent-strong', className)}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 0 1 8-8V0C5.4 0 0 5.4 0 12h4z" />
    </svg>
  )
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-border py-10 text-center">
      <div className="text-sm font-semibold text-muted">{title}</div>
      {hint && <div className="text-xs text-muted">{hint}</div>}
    </div>
  )
}

// Valor monetário com sinal/cor
export function Money({ value, className, compact, whole }: { value: number; className?: string; compact?: boolean; whole?: boolean }) {
  return (
    <span className={cx('tnum', value < 0 ? 'text-negative' : '', className)}>
      {(whole ? fmtEURWhole : fmtEUR)(value, compact)}
    </span>
  )
}

// Célula de edição inline de valores €: mostra formatado, edita em texto livre
// (aceita vírgula decimal), grava em blur/Enter, Esc cancela.
export function MoneyCell({
  value, onChange, className, placeholder = '–', disabled, onSelect, onEditStart, selected,
}: {
  value: number | undefined
  onChange: (v: number) => void
  className?: string
  placeholder?: string
  disabled?: boolean
  // Shift+click seleciona (em vez de editar) — usado na edição em bloco das Projeções.
  onSelect?: () => void
  // Clique normal (edição de célula única) — usado para limpar uma seleção ativa noutra linha.
  onEditStart?: () => void
  selected?: boolean
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const ref = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (editing) ref.current?.select()
  }, [editing])

  const commit = () => {
    setEditing(false)
    const parsed = parseAmount(draft)
    if (parsed !== null && parsed !== value) onChange(parsed)
  }

  if (editing) {
    return (
      <input
        ref={ref}
        inputMode="decimal"
        className={cx('tnum w-24 rounded-lg border border-accent bg-surface px-2 py-1 text-right text-sm focus:outline-none', className)}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit()
          if (e.key === 'Escape') setEditing(false)
        }}
      />
    )
  }
  return (
    <button
      disabled={disabled}
      onClick={(e) => {
        if (e.shiftKey && onSelect) {
          onSelect()
          return
        }
        onEditStart?.()
        setDraft(value ? String(value).replace('.', ',') : '')
        setEditing(true)
      }}
      className={cx(
        'tnum rounded-lg px-2 py-1 text-right text-sm transition-colors',
        disabled ? 'cursor-default' : 'hover:bg-surface-2',
        !value && 'text-muted',
        selected && 'bg-accent-soft',
        className,
      )}
    >
      {value ? fmtEUR(value) : placeholder}
    </button>
  )
}

// Nome editável no local (✎). Não altera identificadores: o histórico, os planos e as
// análises apontam para o item, por isso passam a mostrar o novo nome sozinhos.
// `validate` devolve um erro (bloqueia) ou um aviso (pede confirmação).
export function EditableName({
  value, onSave, validate, className, muted,
}: {
  value: string
  onSave: (name: string) => void
  validate?: (name: string) => { error?: string; warn?: string } | null
  className?: string
  muted?: boolean
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const [error, setError] = useState('')
  const ref = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (editing) ref.current?.select()
  }, [editing])

  const cancel = () => { setEditing(false); setError('') }
  const commit = () => {
    const name = draft.trim()
    if (name === value) return cancel()
    if (!name) return setError('O nome não pode ficar vazio.')
    const v = validate?.(name)
    if (v?.error) return setError(v.error)
    if (v?.warn && !window.confirm(`${v.warn} Usar o mesmo nome?`)) return
    onSave(name)
    cancel()
  }

  if (editing) {
    return (
      <span className="flex min-w-0 flex-col">
        <input
          ref={ref}
          value={draft}
          onChange={(e) => { setDraft(e.target.value); setError('') }}
          onBlur={() => { if (!error) commit() }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit()
            if (e.key === 'Escape') cancel()
          }}
          aria-label="Novo nome"
          className="w-full min-w-24 max-w-56 rounded-lg border border-accent bg-surface px-2 py-0.5 text-sm text-text focus:outline-none"
        />
        {error && <span className="mt-0.5 text-[11px] text-negative">{error}</span>}
      </span>
    )
  }
  return (
    <span className="flex min-w-0 items-center gap-1">
      <span className={cx('truncate', muted && 'text-muted line-through', className)}>{value}</span>
      <button
        type="button"
        onClick={() => { setDraft(value); setError(''); setEditing(true) }}
        className="shrink-0 rounded px-1 text-xs text-muted hover:text-accent-strong"
        aria-label={`Renomear ${value}`}
        title="Renomear"
      >
        <Pencil size={13} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </span>
  )
}

// Ícone de um alerta de "Atenção" (Overview e Analytics), por tipo.
export function InsightIcon({ kind }: { kind: string }) {
  const common = { size: 16, strokeWidth: 1.75, 'aria-hidden': true } as const
  if (kind === 'over') return <CircleAlert {...common} className="text-negative" />
  if (kind === 'recurring') return <Repeat {...common} className="text-goal" />
  if (kind === 'unassigned') return <TriangleAlert {...common} className="text-warn" />
  return <CircleAlert {...common} className="text-warn" />
}
