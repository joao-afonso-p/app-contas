import { useEffect, useMemo, useRef, useState } from 'react'
import { useSessionState } from '../lib/sessionState'
import { Badge, Button, EmptyState, Input, Modal, Select, cx } from '../components/ui'
import { addMonths, currentMonthKey, fmtDate, fmtEUR, monthOfDate, monthShort, parseAmount, todayISO } from '../lib/format'
import { activeBuckets, activeVehicles, useStore } from '../store/useStore'
import { round2 } from '../lib/calc/allocation'
import { activeAccountingMonth } from '../lib/calc/balances'
import { applyPlannedLink, plannedOptions, revertPlannedLink, type LinkEffect } from '../lib/calc/plannedLink'
import { featureStatus } from '../lib/unlock'
import { PlannedLinkBadge, PlannedLinkField } from '../components/PlannedLink'
import type { SavingsMovement } from '../types'
import { Pencil, Trash, X } from 'lucide-react'

type Kind = 'entrada' | 'saida' | 'transferencia'

interface MovementForm {
  date: string
  bucketId: string
  toBucketId: string
  kind: Kind
  amount: string
  description: string
  toVehicle: boolean
  vehicleId: string
  // Ligação opcional a um movimento previsto das Projeções ('' = sem ligação).
  linkPlanned: boolean
  plannedId: string
  plannedEffect: LinkEffect | '' // '' = ainda não escolheu "parte" ou "total"
}

const emptyForm = (): MovementForm => ({
  date: todayISO(),
  bucketId: '',
  toBucketId: '',
  kind: 'entrada',
  amount: '',
  description: '',
  toVehicle: false,
  vehicleId: '',
  linkPlanned: false,
  plannedId: '',
  plannedEffect: '',
})

const draftAmount = (value: number) => String(Math.abs(value)).replace('.', ',')

export function Movimentos() {
  const data = useStore((s) => s.data)
  const saveSimpleMovement = useStore((s) => s.saveSimpleMovement)
  const deleteMovement = useStore((s) => s.deleteMovement)
  const addTransfer = useStore((s) => s.addTransfer)
  const put = useStore((s) => s.put)

  const [modalOpen, setModalOpen] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState<MovementForm>(emptyForm())
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingTransferGroupId, setEditingTransferGroupId] = useState<string | null>(null)

  const [filterBucket, setFilterBucket] = useSessionState('movimentos.bucket', 'all')
  // Default (sem mês escolhido): mês atual + anterior. Escolher um mês no
  // picker restringe a esse mês só; "Limpar" volta ao default.
  const [selectedMonth, setSelectedMonth] = useSessionState<string | null>('movimentos.month', null)
  const currentMonth = currentMonthKey()
  const defaultMonths = [currentMonth, addMonths(currentMonth, -1)]

  const buckets = useMemo(() => activeBuckets(data), [data])
  const vehicles = useMemo(() => activeVehicles(data), [data])

  // Ligar a movimentos previstos: só com as Projeções desbloqueadas (à mão ou pelo tempo).
  const projecoesOpen = !featureStatus(data.meta[0], 'projecoes', todayISO()).locked
  const baseMonth = activeAccountingMonth(data.monthlyPlans, currentMonthKey())
  const editingMovement = editingId ? data.savingsMovements.find((m) => m.id === editingId) : undefined
  const plannedChoices = useMemo(() => {
    const keepId = editingMovement?.plannedLink?.plannedMovementId
    const { main, later } = plannedOptions(data.plannedMovements, baseMonth, keepId)
    // Ao editar, o previsto ligado mostra-se como estaria sem este movimento.
    const link = editingMovement?.plannedLink
    const undo = (p: (typeof main)[number]) => (link && p.id === link.plannedMovementId ? revertPlannedLink(p, link) : p)
    return { main: main.map(undo), later: later.map(undo) }
  }, [data.plannedMovements, baseMonth, editingMovement])
  // Aparece em qualquer saída. "Ligar ao previsto" e "Saída para investimento" excluem-se:
  // ativar um desativa o outro (ver os dois onChange abaixo).
  const linkVisible = projecoesOpen && form.kind === 'saida'
  const linkAllowed = linkVisible && !form.toVehicle
  const plannedList = useMemo(() => [...plannedChoices.main, ...plannedChoices.later], [plannedChoices])
  const hasPlannedChoices = plannedList.length > 0

  const movements = useMemo(
    () =>
      data.savingsMovements
        .filter((m) => filterBucket === 'all' || m.bucketId === filterBucket)
        .filter((m) => (selectedMonth ? monthOfDate(m.date) === selectedMonth : defaultMonths.includes(monthOfDate(m.date))))
        .slice()
        .sort((a, b) => {
          const byDate = b.date.localeCompare(a.date)
          if (byDate !== 0) return byDate
          if (a.transferGroupId && a.transferGroupId === b.transferGroupId) return a.amount - b.amount
          return (b.createdAt ?? '').localeCompare(a.createdAt ?? '')
        }),
    [data.savingsMovements, filterBucket, selectedMonth, currentMonth],
  )

  const openModal = () => {
    setError('')
    setEditingId(null)
    setEditingTransferGroupId(null)
    setForm(emptyForm())
    setModalOpen(true)
  }

  const openEdit = (m: SavingsMovement) => {
    setError('')
    if (m.transferGroupId) {
      const pair = data.savingsMovements.filter((x) => x.transferGroupId === m.transferGroupId)
      const fromLeg = pair.find((x) => x.amount < 0) ?? m
      const toLeg = pair.find((x) => x.amount > 0) ?? m
      setForm({
        date: m.date,
        bucketId: fromLeg.bucketId,
        toBucketId: toLeg.bucketId,
        kind: 'transferencia',
        amount: draftAmount(m.amount),
        description: m.description,
        toVehicle: false,
        vehicleId: '',
        linkPlanned: false,
        plannedId: '',
        plannedEffect: '',
      })
      setEditingId(null)
      setEditingTransferGroupId(m.transferGroupId)
    } else {
      setForm({
        date: m.date,
        bucketId: m.bucketId,
        toBucketId: '',
        kind: m.amount >= 0 ? 'entrada' : 'saida',
        amount: draftAmount(m.amount),
        description: m.description,
        toVehicle: !!m.vehicleId,
        vehicleId: m.vehicleId ?? '',
        linkPlanned: Boolean(m.plannedLink),
        plannedId: m.plannedLink?.plannedMovementId ?? '',
        plannedEffect: m.plannedLink?.effect ?? '',
      })
      setEditingId(m.id)
      setEditingTransferGroupId(null)
    }
    setModalOpen(true)
  }

  const submit = () => {
    const parsed = parseAmount(form.amount)
    if (parsed === null || parsed <= 0) {
      setError('Indica um valor válido maior que zero.')
      return
    }
    if (form.kind === 'transferencia') {
      if (!form.bucketId || !form.toBucketId) {
        setError('Escolhe o balde de origem e o de destino.')
        return
      }
      if (form.bucketId === form.toBucketId) {
        setError('Escolhe dois baldes diferentes.')
        return
      }
      if (editingTransferGroupId) {
        const pair = data.savingsMovements.filter((x) => x.transferGroupId === editingTransferGroupId)
        const fromLeg = pair.find((x) => x.amount < 0)
        const toLeg = pair.find((x) => x.amount > 0)
        const desc = form.description.trim() || `Transferência: ${bucketName(form.bucketId)} → ${bucketName(form.toBucketId)}`
        if (fromLeg) void put('savingsMovements', { ...fromLeg, date: form.date, bucketId: form.bucketId, amount: -parsed, description: desc })
        if (toLeg) void put('savingsMovements', { ...toLeg, date: form.date, bucketId: form.toBucketId, amount: parsed, description: desc })
      } else {
        void addTransfer({
          date: form.date,
          fromBucketId: form.bucketId,
          toBucketId: form.toBucketId,
          amount: parsed,
          description: form.description.trim(),
        })
      }
      setModalOpen(false)
      return
    }
    if (!form.bucketId) {
      setError('Escolhe um balde.')
      return
    }
    const sign = form.kind === 'entrada' ? 1 : -1
    const vehicleId = form.kind === 'saida' && form.toVehicle && form.vehicleId ? form.vehicleId : undefined

    // Ligação a um movimento previsto: só em saídas que não vão para investimento.
    let link: { plannedMovementId: string; effect: LinkEffect } | undefined
    if (linkAllowed && form.linkPlanned) {
      const target = plannedList.find((p) => p.id === form.plannedId)
      if (!target) {
        setError('Escolhe o movimento previsto, ou desliga a opção de ligar.')
        return
      }
      if (!form.plannedEffect) {
        setError('Indica se esta saída é só uma parte do previsto ou o valor total.')
        return
      }
      const out = applyPlannedLink(target, parsed, form.plannedEffect)
      const name = target.description || 'Sem descrição'
      const msg = form.plannedEffect === 'close'
        ? `Vais ligar este movimento ao movimento previsto «${name}» (${monthShort(target.month)}).\n\nO previsto passa de ${fmtEUR(Math.abs(target.amount))} para ${fmtEUR(Math.abs(out.planned.amount))} e fica CONCLUÍDO: deixa de contar nas projeções.\n\nConfirmas?`
        : `Vais ligar este movimento ao movimento previsto «${name}» (${monthShort(target.month)}).\n\nO previsto desce de ${fmtEUR(Math.abs(target.amount))} para ${fmtEUR(Math.abs(out.planned.amount))} e continua aberto.${out.clamped ? '\n\nAtenção: gastaste mais do que restava, por isso o previsto fica a 0 €.' : ''}\n\nConfirmas?`
      if (!window.confirm(msg)) return
      link = { plannedMovementId: target.id, effect: form.plannedEffect }
    }

    void saveSimpleMovement({
      id: editingId ?? undefined,
      fields: {
        date: form.date,
        bucketId: form.bucketId,
        amount: parsed * sign,
        description: form.description.trim(),
        vehicleId,
      },
      link,
    })
    setModalOpen(false)
  }

  const handleDelete = (id: string) => {
    const m = data.savingsMovements.find((x) => x.id === id)
    const planned = m?.plannedLink ? data.plannedMovements.find((p) => p.id === m.plannedLink!.plannedMovementId) : undefined
    const msg = planned
      ? `Apagar este movimento? O valor volta ao movimento previsto «${planned.description || 'Sem descrição'}»${m?.plannedLink?.closed ? ', que reabre' : ''}.`
      : 'Apagar este movimento?'
    if (window.confirm(msg)) void deleteMovement(id)
  }

  const bucketName = (id: string) => data.savingsBuckets.find((b) => b.id === id)?.name ?? '–'

  // ---------- Seleção de linhas para somar (só computador; não altera nada) ----------
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const lastPicked = useRef<string | null>(null)
  // Só contam as linhas à vista: mudar de filtro tira da soma o que deixou de aparecer.
  const pickedRows = movements.filter((m) => picked.has(m.id))
  const pickedSum = round2(pickedRows.reduce((sum, m) => sum + m.amount, 0))
  const clearPicked = () => {
    setPicked(new Set())
    lastPicked.current = null
  }
  const pick = (id: string, range: boolean) => {
    const next = new Set(pickedRows.map((m) => m.id))
    const from = movements.findIndex((m) => m.id === lastPicked.current)
    const to = movements.findIndex((m) => m.id === id)
    if (range && from >= 0) {
      for (const m of movements.slice(Math.min(from, to), Math.max(from, to) + 1)) next.add(m.id)
    } else if (next.has(id)) next.delete(id)
    else next.add(id)
    lastPicked.current = id
    setPicked(next)
  }
  const hasPicked = pickedRows.length > 0
  useEffect(() => {
    if (!hasPicked || modalOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPicked(new Set())
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [hasPicked, modalOpen])

  return (
    <div className="fade-up flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-black">Movimentos</h1>
        <Button onClick={openModal}>+ Movimento</Button>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
        <Select value={filterBucket} onChange={(e) => setFilterBucket(e.target.value)} className="flex-1">
          <option value="all">Todos os baldes</option>
          {buckets.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </Select>
        <Input
          type="month"
          value={selectedMonth ?? ''}
          onChange={(e) => setSelectedMonth(e.target.value || null)}
          className="flex-1"
        />
        {selectedMonth && (
          <Button variant="ghost" size="sm" onClick={() => setSelectedMonth(null)}>Limpar</Button>
        )}
      </div>

      {movements.length === 0 ? (
        <EmptyState
          title="Sem movimentos"
          hint="Regista entradas e saídas de poupança para veres o histórico aqui."
        />
      ) : (
        <>
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface md:hidden">
          {movements.map((m) => {
            const bucket = data.savingsBuckets.find((b) => b.id === m.bucketId)
            return (
              <li key={m.id} className="flex items-center gap-2 px-3 py-2.5">
                <button onClick={() => openEdit(m)} className="min-w-0 flex-1 text-left">
                  <div className="truncate text-sm font-medium text-text">
                    {m.description || 'Sem descrição'}
                    {m.transferGroupId && <span className="ml-1.5 text-[11px] font-normal text-accent-strong">transferência</span>}
                  </div>
                  <div className="text-xs text-muted">{fmtDate(m.date)} · {bucket?.name ?? '–'}</div>
                </button>
                <PlannedLinkBadge movement={m} />
                <span className={cx('tnum shrink-0 text-sm font-semibold', m.amount >= 0 ? 'text-positive' : 'text-negative')}>
                  {m.amount >= 0 ? '+' : ''}{fmtEUR(m.amount)}
                </span>
                <button
                  onClick={() => handleDelete(m.id)}
                  className="shrink-0 rounded-lg p-1.5 text-muted hover:text-negative"
                  aria-label="Apagar movimento"
                >
                  <Trash size={15} strokeWidth={1.75} aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
        <div className="hidden overflow-x-auto thin-scroll rounded-2xl border border-border md:block">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-2 text-left text-xs font-semibold uppercase tracking-wide text-muted">
                <th className="px-3 py-2">Data</th>
                <th className="px-3 py-2">Balde</th>
                <th className="px-3 py-2">Descrição</th>
                <th className="px-3 py-2 text-right">Valor</th>
                <th className="w-8 px-2 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-surface">
              {movements.map((m) => {
                const bucket = data.savingsBuckets.find((b) => b.id === m.bucketId)
                const isTransfer = !!m.transferGroupId
                return (
                  <tr
                    key={m.id}
                    tabIndex={0}
                    aria-selected={picked.has(m.id)}
                    // Shift+clique não deve selecionar o texto da tabela.
                    onMouseDown={(e) => { if (e.shiftKey) e.preventDefault() }}
                    onClick={(e) => {
                      const target = e.target as HTMLElement
                      // Botões da linha e janelas abertas a partir dela não selecionam.
                      if (!e.currentTarget.contains(target) || target.closest('button')) return
                      if (!e.shiftKey && window.getSelection()?.toString()) return
                      // O contorno de foco é só para quem usa o teclado.
                      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
                      pick(m.id, e.shiftKey)
                    }}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget || (e.key !== ' ' && e.key !== 'Enter')) return
                      e.preventDefault()
                      pick(m.id, e.shiftKey)
                    }}
                    className={cx(
                      'cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent',
                      picked.has(m.id) ? 'bg-accent-soft' : 'odd:bg-surface-2/40 hover:bg-surface-2',
                      isTransfer && 'border-l-4 border-l-accent',
                    )}
                  >
                    <td className="whitespace-nowrap px-3 py-2 text-xs text-muted">{fmtDate(m.date)}</td>
                    <td className="px-3 py-2">
                      <Badge tone={bucket?.kind === 'goal' ? 'goal' : 'neutral'}>{bucket?.name ?? '–'}</Badge>
                    </td>
                    <td className="max-w-[140px] px-3 py-2 text-text sm:max-w-none">
                      <span className="flex items-center gap-1.5">
                        <span className="min-w-0 truncate">{m.description || 'Sem descrição'}</span>
                        {isTransfer && <Badge tone="accent">Transferência</Badge>}
                        <PlannedLinkBadge movement={m} />
                      </span>
                    </td>
                    <td
                      className={cx(
                        'tnum whitespace-nowrap px-3 py-2 text-right font-semibold',
                        m.amount >= 0 ? 'text-positive' : 'text-negative',
                      )}
                    >
                      {m.amount >= 0 ? '+' : ''}
                      {fmtEUR(m.amount)}
                    </td>
                    <td className="px-2 py-2 text-right whitespace-nowrap">
                      <button
                        onClick={() => openEdit(m)}
                        className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-text"
                        aria-label="Editar movimento"
                      >
                        <Pencil size={15} strokeWidth={1.75} aria-hidden="true" />
                      </button>
                      <button
                        onClick={() => handleDelete(m.id)}
                        className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-negative"
                        aria-label="Apagar movimento"
                      >
                        <Trash size={15} strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {hasPicked && (
          <div className="fade-up sticky bottom-4 z-10 hidden items-center gap-3 self-center rounded-xl border border-border bg-surface py-1.5 pl-4 pr-2 text-sm shadow-lg md:flex">
            <span className="text-muted" aria-live="polite">
              {pickedRows.length} {pickedRows.length === 1 ? 'selecionado' : 'selecionados'} · soma{' '}
              <strong className={cx('tnum font-semibold', pickedSum >= 0 ? 'text-positive' : 'text-negative')}>
                {pickedSum > 0 ? '+' : ''}{fmtEUR(pickedSum)}
              </strong>
            </span>
            <button onClick={clearPicked} className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-text" aria-label="Limpar seleção" title="Limpar (Esc)">
              <X size={15} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        )}
        </>
      )}

      <p className="text-xs text-muted">
        Os movimentos afetam imediatamente os saldos calculados em todos os ecrãs.
        <span className="hidden md:inline"> Clica nas linhas para somar os valores (Shift+clique para um intervalo).</span>
      </p>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId || editingTransferGroupId ? 'Editar movimento' : 'Novo movimento'}
      >
        <div className="flex flex-col gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-muted">Data</label>
            <Input
              type="date"
              value={form.date}
              onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-muted">Tipo</label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { kind: 'entrada' as const, label: 'Entrada', tone: 'text-positive border-positive bg-positive/10' },
                  { kind: 'saida' as const, label: 'Saída', tone: 'text-negative border-negative bg-negative/10' },
                  { kind: 'transferencia' as const, label: 'Transferência', tone: 'text-accent-strong border-accent bg-accent-soft' },
                ]
              ).map((opt) => (
                <button
                  key={opt.kind}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, kind: opt.kind }))}
                  className={cx(
                    'rounded-xl border py-2.5 text-xs font-bold transition-colors',
                    form.kind === opt.kind ? opt.tone : 'border-border bg-surface text-muted',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {form.kind === 'transferencia' ? (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted">De</label>
                <Select
                  value={form.bucketId}
                  onChange={(e) => setForm((f) => ({ ...f, bucketId: e.target.value }))}
                  className="w-full"
                >
                  <option value="">Escolhe…</option>
                  {buckets.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted">Para</label>
                <Select
                  value={form.toBucketId}
                  onChange={(e) => setForm((f) => ({ ...f, toBucketId: e.target.value }))}
                  className="w-full"
                >
                  <option value="">Escolhe…</option>
                  {buckets.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-xs font-semibold text-muted">Balde</label>
              <Select
                value={form.bucketId}
                onChange={(e) => setForm((f) => ({ ...f, bucketId: e.target.value }))}
                className="w-full"
              >
                <option value="">Escolhe um balde…</option>
                {buckets.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </div>
          )}

          {form.kind === 'saida' && (
            <div className="flex flex-col gap-1.5 rounded-xl border border-border bg-surface-2 p-2.5">
              <label className={cx('flex items-center gap-2 text-sm', vehicles.length === 0 ? 'opacity-60' : 'cursor-pointer')}>
                <input
                  type="checkbox"
                  className="peer sr-only"
                  checked={form.toVehicle}
                  disabled={vehicles.length === 0}
                  onChange={(e) => setForm((f) => ({ ...f, toVehicle: e.target.checked, linkPlanned: e.target.checked ? false : f.linkPlanned }))}
                />
                {/* Mesmo indicador redondo das opções de ligação às Projeções. */}
                <span
                  aria-hidden="true"
                  className={cx(
                    'h-3.5 w-3.5 shrink-0 rounded-full border-2 peer-focus-visible:ring-2 peer-focus-visible:ring-accent',
                    form.toVehicle ? 'border-accent-strong bg-accent-strong' : 'border-border',
                  )}
                />
                Saída para investimento
              </label>
              {vehicles.length === 0 ? (
                <span className="text-xs text-muted">Cria veículos em Definições</span>
              ) : (
                form.toVehicle && (
                  <Select
                    value={form.vehicleId}
                    onChange={(e) => setForm((f) => ({ ...f, vehicleId: e.target.value }))}
                  >
                    <option value="">Escolhe o veículo…</option>
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </Select>
                )
              )}
            </div>
          )}

          {linkVisible && hasPlannedChoices && (
            <PlannedLinkField
              options={plannedList}
              checked={form.linkPlanned}
              // Escolher um ou o outro: ativar este desativa "Saída para investimento".
              onCheck={(linkPlanned) => setForm((f) => ({ ...f, linkPlanned, toVehicle: linkPlanned ? false : f.toVehicle }))}
              selectedId={form.plannedId}
              onSelect={(plannedId) => setForm((f) => ({ ...f, plannedId }))}
              effect={form.plannedEffect}
              onEffect={(plannedEffect) => setForm((f) => ({ ...f, plannedEffect }))}
              spent={(() => { const v = parseAmount(form.amount); return v !== null && v > 0 ? v : null })()}
              bucketName={bucketName}
            />
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-muted">Valor</label>
            <Input
              inputMode="decimal"
              placeholder="0,00"
              value={form.amount}
              onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-muted">Descrição</label>
            <Input
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder={form.kind === 'transferencia' ? `Ex.: ${bucketName(form.bucketId)} → ${bucketName(form.toBucketId)}` : 'Ex.: Transferência mensal'}
            />
          </div>
          {error && <p className="text-sm text-negative">{error}</p>}
          <Button onClick={submit} className="w-full">
            Guardar
          </Button>
        </div>
      </Modal>

    </div>
  )
}
