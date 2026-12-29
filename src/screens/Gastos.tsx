import { Fragment, useRef, useState } from 'react'
import {
  Badge, Button, Card, EmptyState, Input, MetricCard, Modal, Money, SectionTitle, Select, Spinner, cx,
} from '../components/ui'
import { CategoryPicker } from '../components/CategoryPicker'
import { TagChips, TagFilter, TagInput } from '../components/Tags'
import { addTags, allTags, matchesAnyTag, removeTags, tagKey } from '../lib/calc/tags'
import { parseBankStatement } from '../lib/calc/budgets'
import {
  activeGroups, allGroups, categoryOptions, isUnassigned, labelFor, legacyNeedingMapping, makeResolver, matchOptionByText,
  newSubcategory, subcategoriesOf, txCategoryFields,
} from '../lib/calc/categories'
import { fileToSheets, fileToText, isSupportedFile } from '../lib/ai/extractText'
import { extractStatement, rowsToStatementText } from '../lib/ai/openai'
import { getOpenAiKey } from '../lib/apiKey'
import { deliverFile } from '../lib/download'
import { transactionsToCsv } from '../lib/exportTransactions'
import {
  fmtDate, fmtEUR, monthOfDate, parseAmount, todayISO, uid,
} from '../lib/format'
import { useSessionState } from '../lib/sessionState'
import { makeDuplicateDetector } from '../lib/calc/dedupe'
import { parseStatementTable, type ParsedTable } from '../lib/calc/statementParse'
import { buildHistoryIndex, classifyLine, historyName, suggestCategory, suggestName, type LineKind } from '../lib/calc/statementRules'
import { findMovementMatches } from '../lib/calc/matchMovements'
import { isAutoBucketMovement, useStore } from '../store/useStore'
import type { Transaction } from '../types'
import { ArrowLeftRight, Link, Pencil, Trash, TriangleAlert } from 'lucide-react'

interface PreviewRow {
  date: string
  nome: string
  description: string
  amount: number
  included: boolean
  optionKey: string // `${groupId}|${subcategoryId}` ('' = sem categoria)
  suggested: string
  duplicate: boolean
  // 'savings' (reforço/mobilização da poupança) e 'own' (transferência para o próprio) vêm desmarcadas.
  kind?: LineKind
  // Só conta com categoria de balde: false = não criar a saída do balde (por defeito cria).
  makeMovement?: boolean
  // Movimento de poupança que o utilizador confirmou ser este gasto (nunca é automático).
  movementId?: string
  // Valores anteriores à ligação, para "Desligar" repor.
  beforeLink?: { nome: string; optionKey: string }
  // "Não é este": deixa de sugerir movimentos para esta linha.
  matchDismissed?: boolean
}

// Criar ou não a saída do balde ao importar. Mesma linguagem da lista de gastos: etiqueta com o
// balde quando há movimento, só o ícone quando não há.
function MovementToggle({ on, bucket, onToggle }: { on: boolean; bucket: string; onToggle: () => void }) {
  const hint = on ? `Vai criar a saída do balde ${bucket}. Clica para não criar.` : `Criar também a saída do balde ${bucket}`
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      aria-label={`Criar saída do balde ${bucket}`}
      title={hint}
      className={cx(
        'flex h-7 min-w-0 max-w-full items-center rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent',
        on ? 'hover:opacity-80' : 'px-1.5 text-muted hover:bg-surface-2 hover:text-text',
      )}
    >
      {on ? (
        <Badge tone="accent" className="min-w-0 max-w-full">
          <ArrowLeftRight size={11} strokeWidth={2} aria-hidden="true" className="shrink-0" />
          <span className="truncate">{bucket}</span>
        </Badge>
      ) : (
        <ArrowLeftRight size={15} strokeWidth={1.75} aria-hidden="true" />
      )}
    </button>
  )
}

// Resumo do que se leu do extrato (só para mostrar antes de importar).
interface ImportInfo {
  total: number // linhas lidas do ficheiro
  credits: number // entradas, que não são gastos
  savings: number
  own: number
  missing: number // soma do que o saldo do extrato diz que falta (0 = bate certo)
  gaps: number
}

const keyOf = (groupId?: string, subId?: string) => (groupId ? `${groupId}|${subId ?? ''}` : '')
const splitKey = (key: string) => {
  const [groupId, subId] = key.split('|')
  return { groupId: groupId || undefined, subId: subId || undefined }
}

const LIST_PAGE = 150

// Texto longo do banco (ex.: «DD Servicos Municipalizados de Agua e Saneamento 99984945085»)
// corta-se a um máximo de caracteres, para as linhas ficarem uniformes. O cartão mostra tudo.
const MAX_TEXT = 48
const clipText = (text: string): string => (text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT).trimEnd()}…` : text)

export function Gastos() {
  const data = useStore((s) => s.data)
  const put = useStore((s) => s.put)
  const remove = useStore((s) => s.remove)
  const addTransactions = useStore((s) => s.addTransactions)
  const addTransactionsLinked = useStore((s) => s.addTransactionsLinked)
  const saveTransaction = useStore((s) => s.saveTransaction)
  const setTransactionCategory = useStore((s) => s.setTransactionCategory)
  const deleteTransaction = useStore((s) => s.deleteTransaction)
  const createMovementFromTransaction = useStore((s) => s.createMovementFromTransaction)
  const bulkUpdateTransactions = useStore((s) => s.bulkUpdateTransactions)
  const setScreen = useStore((s) => s.setScreen)

  const groups = activeGroups(data)
  const resolve = makeResolver(data)
  const legacyName = (t: Transaction) => data.transactionCategories.find((c) => c.id === t.categoryId)?.name
  const pendingLegacy = legacyNeedingMapping(data)
  const createSubcategory = (parentId: string, name: string): string => {
    const id = uid()
    void put('subcategories', newSubcategory(data.subcategories, parentId, name, id))
    return id
  }

  // ---------- Filtros ----------
  // Sem mês escolhido: os gastos mais recentes (incluindo datas futuras), em
  // páginas de LIST_PAGE. Escolher um mês mostra esse mês inteiro.
  const [selectedMonth, setSelectedMonth] = useSessionState<string | null>('gastos.month', null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [bulkOpen, setBulkOpen] = useState(false)
  const [bulkDate, setBulkDate] = useState('')
  const [bulkGroup, setBulkGroup] = useState('')
  const [bulkSub, setBulkSub] = useState('')
  const [bulkAddTags, setBulkAddTags] = useState<string[]>([])
  const [bulkRemoveTags, setBulkRemoveTags] = useState<string[]>([])
  const [exportOpen, setExportOpen] = useState(false)
  const [exportFrom, setExportFrom] = useState('')
  const [exportTo, setExportTo] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [subFilter, setSubFilter] = useState<string>('all') // 'all' | 'none' | subcategoryId
  const [tagFilter, setTagFilter] = useState<string[]>([])
  const tagOptions = allTags(data.transactions)
  const filterSubs = categoryFilter !== 'all' && categoryFilter !== 'none' && categoryFilter !== 'nomove'
    ? subcategoriesOf(data.subcategories, categoryFilter)
    : []

  const filtered = data.transactions
    .filter((t) => !selectedMonth || monthOfDate(t.date) === selectedMonth)
    .filter((t) => matchesAnyTag(t, tagFilter))
    .filter((t) => {
      if (categoryFilter === 'all') return true
      if (categoryFilter === 'none') return isUnassigned(resolve(t))
      // Pagos pela poupança (categoria de balde) que ainda não têm saída ligada.
      if (categoryFilter === 'nomove') {
        const g = resolve(t).groupId
        return Boolean(g && data.savingsBuckets.some((b) => b.id === g)) && !data.savingsMovements.some((m) => m.transactionId === t.id)
      }
      const r = resolve(t)
      if (r.groupId !== categoryFilter) return false
      if (subFilter === 'all') return true
      if (subFilter === 'none') return !r.subcategoryId
      return r.subcategoryId === subFilter
    })
    .sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1
      return (b.createdAt ?? '').localeCompare(a.createdAt ?? '')
    })

  // "Sem categoria" mostra todos (é uma lista de trabalho); sem mês, só os mais recentes.
  const [limit, setLimit] = useState(LIST_PAGE)
  const limited = !selectedMonth && categoryFilter !== 'none' && categoryFilter !== 'nomove'
  const visible = limited ? filtered.slice(0, limit) : filtered
  const hiddenCount = filtered.length - visible.length
  const countLabel = hiddenCount > 0 ? `${visible.length} de ${filtered.length} gasto(s)` : `${filtered.length} gasto(s)`

  // Seleção só conta gastos ainda visíveis/existentes.
  const selectedIds = visible.filter((t) => selected.has(t.id)).map((t) => t.id)
  const allSelected = visible.length > 0 && selectedIds.length === visible.length
  const bulkTagsPresent = allTags(data.transactions.filter((t) => selectedIds.includes(t.id)))
  const toggleOne = (id: string) => setSelected((prev) => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id); else next.add(id)
    return next
  })
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(visible.map((t) => t.id)))
  const openBulk = () => { setBulkDate(''); setBulkGroup(''); setBulkSub(''); setBulkAddTags([]); setBulkRemoveTags([]); setBulkOpen(true) }
  const applyBulk = () => {
    if (!bulkDate && !bulkGroup && bulkAddTags.length === 0 && bulkRemoveTags.length === 0) return
    if (bulkGroup && !data.savingsBuckets.some((b) => b.id === bulkGroup)) {
      const hadLinked = data.savingsMovements.some((m) => selectedIds.includes(m.transactionId ?? ''))
      if (hadLinked && !window.confirm('Alguns gastos estavam pagos pela poupança. Ao mudar de categoria, a saída do balde é removida. Continuar?')) return
    }
    void bulkUpdateTransactions(selectedIds, {
      date: bulkDate || undefined, groupId: bulkGroup || undefined, subcategoryId: bulkSub || undefined,
      addTags: bulkAddTags, removeTags: bulkRemoveTags,
    })
    setBulkOpen(false)
    setSelected(new Set())
  }
  const exportData = transactionsToCsv(
    data.transactions,
    (t) => {
      const r = resolve(t)
      const g = allGroups(data).find((x) => x.id === r.groupId)
      const sub = r.subcategoryId ? data.subcategories.find((s) => s.id === r.subcategoryId) : undefined
      return { categoria: g?.name ?? '', subcategoria: sub?.name ?? '' }
    },
    exportFrom || undefined,
    exportTo || undefined,
  )
  const exportCount = exportOpen ? exportData.count : 0
  const total = filtered.reduce((sum, t) => sum + t.amount, 0)
  const uncategorizedCount = data.transactions.filter((t) => isUnassigned(resolve(t))).length


  // ---------- Modal "+ Gasto" / "Editar gasto" ----------
  const [addOpen, setAddOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [date, setDate] = useState(todayISO())
  const [groupId, setGroupId] = useState('')
  const [subId, setSubId] = useState('')
  const [newSubName, setNewSubName] = useState('')
  const [amountStr, setAmountStr] = useState('')
  const [nome, setNome] = useState('')
  const [description, setDescription] = useState('')
  const [tagsVal, setTagsVal] = useState<string[]>([])
  const [addError, setAddError] = useState('')

  // Cartão com todos os detalhes de um gasto (só leitura; o botão Editar abre a edição).
  const [viewId, setViewId] = useState<string | null>(null)
  const viewing = viewId ? data.transactions.find((t) => t.id === viewId) : undefined

  const openEdit = (t: Transaction) => {
    setEditingId(t.id)
    setDate(t.date)
    const r = resolve(t)
    setGroupId(r.groupId ?? '')
    setSubId(r.subcategoryId ?? '')
    setNewSubName('')
    setAmountStr(String(t.amount).replace('.', ','))
    setNome(t.nome ?? '')
    setDescription(t.description)
    setTagsVal(t.tags ?? [])
    setAddError('')
    setAddOpen(true)
  }

  const submitAdd = () => {
    const amount = parseAmount(amountStr)
    if (amount === null || amount <= 0) {
      setAddError('Introduz um valor válido.')
      return
    }
    // Categoria é opcional: podes deixar vazio e atribuir depois (fica marcado
    // como "sem categoria do plano").
    let finalSub = subId
    if (groupId && newSubName.trim()) finalSub = createSubcategory(groupId, newSubName)
    if (editingId && !groupId) {
      // Sem categoria: só atualiza os campos simples (mantém a categoria antiga intacta).
      const existing = data.transactions.find((t) => t.id === editingId)
      if (!existing) return
      const linked = data.savingsMovements.filter((m) => m.transactionId === editingId && isAutoBucketMovement(m))
      if (linked.length && !window.confirm('Este gasto tem uma saída automática do balde (de uma versão anterior). Ao tirar a categoria, essa saída é removida. Continuar?')) return
      void put('transactions', {
        ...existing, date, amount, nome: nome.trim() || undefined, description: description.trim(),
        tags: tagsVal.length > 0 ? tagsVal : undefined,
        planCategoryId: undefined, subcategoryId: undefined, repoePoupanca: false, fonteBucketId: undefined, reposto: false,
      })
      for (const m of linked) void remove('savingsMovements', m.id)
    } else if (!groupId) {
      void addTransactions([{
        date, categoryId: '', amount, nome: nome.trim() || undefined, description: description.trim(),
        tags: tagsVal.length > 0 ? tagsVal : undefined,
        repoePoupanca: false, reposto: false,
      }])
    } else {
      void saveTransaction(
        { date, amount, nome: nome.trim() || undefined, description: description.trim(), groupId, subcategoryId: finalSub || undefined, tags: tagsVal },
        editingId ?? undefined,
      )
    }
    setAddOpen(false)
  }

  // ---------- Modal "Importar extrato" ----------
  const [importOpen, setImportOpen] = useState(false)
  const [importMode, setImportMode] = useState<'paste' | 'file'>('paste')
  const [step, setStep] = useState<1 | 2>(1)
  const [rawText, setRawText] = useState('')
  const [rows, setRows] = useState<PreviewRow[]>([])
  const [noRows, setNoRows] = useState(false)
  const [processing, setProcessing] = useState('')
  const [liveLine, setLiveLine] = useState('')
  const [fileError, setFileError] = useState('')
  const [importInfo, setImportInfo] = useState<ImportInfo | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const openImport = () => {
    setImportMode('paste')
    setStep(1)
    setRawText('')
    setRows([])
    setNoRows(false)
    setProcessing('')
    setLiveLine('')
    setFileError('')
    setImportInfo(null)
    setImportOpen(true)
  }

  const closeImport = () => {
    setImportOpen(false)
    setImportMode('paste')
    setStep(1)
    setRawText('')
    setRows([])
    setNoRows(false)
    setProcessing('')
    setLiveLine('')
    setFileError('')
    setImportInfo(null)
  }

  const processFile = async (file: File) => {
    setFileError('')
    setNoRows(false)
    if (!isSupportedFile(file)) {
      setFileError('Só são suportados ficheiros PDF ou Excel (.xlsx/.xls).')
      return
    }
    try {
      // Excel com tabela reconhecível: lê-se diretamente, sem modelo (nem API key) e sem perder linhas.
      setProcessing('A ler o ficheiro…')
      const sheets = await fileToSheets(file)
      const table = sheets?.map((rows) => parseStatementTable(rows)).find((t) => t && t.lines.length > 0)
      if (table) {
        setProcessing('')
        analyzeTable(table)
        return
      }

      const apiKey = getOpenAiKey()
      if (!apiKey) {
        setProcessing('')
        setFileError('Não reconheci a tabela deste ficheiro e ainda não configuraste a API key do OpenAI (Definições → OpenAI), necessária para ler PDFs.')
        return
      }
      const text = await fileToText(file)
      if (!text.trim()) {
        setFileError('Não foi possível ler texto deste ficheiro (pode ser um PDF digitalizado/imagem).')
        setProcessing('')
        return
      }
      setProcessing('A analisar o extrato…')
      setLiveLine('')
      const result = await extractStatement({ text, apiKey, onProgress: (latest) => setLiveLine(latest) })
      setProcessing('')
      setLiveLine('')
      if (!result.viable || result.rows.length === 0) {
        setFileError(result.reason || 'Impossível extrair movimentos deste ficheiro.')
        return
      }
      const generated = rowsToStatementText(result.rows)
      if (parseBankStatement(generated).length === 0) {
        setFileError('Foram lidos movimentos, mas nenhum é uma saída/gasto (só entradas).')
        return
      }
      setRawText(generated)
      analyze(generated)
    } catch (e) {
      setProcessing('')
      setFileError(e instanceof Error ? e.message : 'Erro ao processar o ficheiro.')
    }
  }

  // Sugestões só por regras seguras (ver lib/calc/statementRules.ts): na dúvida fica sem categoria.
  const statementContext = () => {
    const resolved = (t: Transaction) => resolve(t)
    return {
      index: buildHistoryIndex(data.transactions, resolved),
      groups: groups.filter((g) => g.kind === 'expense'),
    }
  }

  // Extrato em tabela (Excel): data do movimento, saldo verificado, poupança e transferências próprias à parte.
  const analyzeTable = (table: ParsedTable) => {
    const { index, groups: expenseGroups } = statementContext()
    const detector = makeDuplicateDetector(data.transactions, { consume: true })
    let credits = 0
    let savings = 0
    let own = 0
    const out: PreviewRow[] = []
    for (const line of table.lines) {
      if (line.amount > 0) { credits++; continue }
      const kind = classifyLine(line.description, table.holder)
      if (kind === 'savings') savings++
      if (kind === 'own') own++
      const sug = kind === 'expense' ? suggestCategory(line, index, expenseGroups) : undefined
      const nome = historyName(line.description, line.amount, index) ?? sug?.nome ?? suggestName(line.description)
      const amount = Math.round(-line.amount * 100) / 100
      const duplicate = detector.check({ date: line.date, amount, description: line.description })
      const suggested = keyOf(sug?.groupId, sug?.subcategoryId)
      out.push({
        date: line.date, nome, description: line.description, amount,
        included: kind === 'expense' && !duplicate, optionKey: suggested, suggested, duplicate, kind,
      })
    }
    if (out.length === 0) {
      setFileError('Foram lidos movimentos, mas nenhum é uma saída/gasto (só entradas).')
      return
    }
    // Poupança e transferências próprias ficam no fim, desmarcadas.
    out.sort((a, b) => Number(a.kind !== 'expense') - Number(b.kind !== 'expense'))
    setImportInfo({
      total: table.lines.length, credits, savings, own,
      missing: Math.round(table.gaps.reduce((s, g) => s + g.missing, 0) * 100) / 100, gaps: table.gaps.length,
    })
    setRows(out)
    setNoRows(false)
    setStep(2)
  }

  const analyze = (text: string = rawText) => {
    const parsed = parseBankStatement(text)
    if (parsed.length === 0) {
      setNoRows(true)
      setRows([])
      return
    }
    setNoRows(false)
    setImportInfo(null)

    const detector = makeDuplicateDetector(data.transactions)
    const { index, groups: expenseGroups } = statementContext()

    setRows(parsed.map((r) => {
      // A categoria escrita à mão (texto colado) vale; senão só sugestões seguras.
      const typed = matchOptionByText(r.categoriaText, data)
      const sug = typed ? undefined : suggestCategory({ description: r.description, amount: -r.amount }, index, expenseGroups)
      const suggested = typed ? keyOf(typed.groupId, typed.subcategoryId) : keyOf(sug?.groupId, sug?.subcategoryId)
      const nome = r.nome || historyName(r.description, -r.amount, index) || sug?.nome || ''
      const kind = classifyLine(r.description)
      const duplicate = detector.check({ date: r.date, amount: r.amount, description: r.description })
      return {
        date: r.date, nome, description: r.description, amount: r.amount,
        included: kind === 'expense' && !duplicate, optionKey: suggested, suggested, duplicate, kind,
      }
    }))
    setStep(2)
  }

  const includedCount = rows.filter((r) => r.included).length
  // Categoria já não é obrigatória: linhas sem categoria são importadas e
  // podem ser atribuídas depois (ficam marcadas como "sem categoria").
  const canImport = includedCount > 0
  const includedSemCategoria = rows.filter((r) => r.included && !r.optionKey).length

  const updateRow = (index: number, patch: Partial<PreviewRow>) => {
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)))
  }

  // ---------- Ligar linhas do extrato a movimentos de poupança já registados ----------
  // Só sugere (mesmo valor, ±MATCH_WINDOW_DAYS dias). Ligar é sempre escolha do utilizador.
  const linkedMovementIds = new Set(rows.map((r) => r.movementId).filter((id): id is string => Boolean(id)))
  const movementById = (id: string) => data.savingsMovements.find((m) => m.id === id)

  const linkRow = (index: number, movementId: string) => {
    const m = movementById(movementId)
    const r = rows[index]
    if (!m || !r) return
    const { groupId: g, subId } = splitKey(r.optionKey)
    updateRow(index, {
      movementId,
      beforeLink: { nome: r.nome, optionKey: r.optionKey },
      // Gasto pago pela poupança: categoria = o balde do movimento (a subcategoria
      // só se mantém se já era desse balde). O título do movimento passa a nome.
      nome: m.description,
      optionKey: keyOf(m.bucketId, g === m.bucketId ? subId : undefined),
    })
  }
  const unlinkRow = (index: number) => {
    const r = rows[index]
    if (!r?.beforeLink) return
    updateRow(index, { movementId: undefined, nome: r.beforeLink.nome, optionKey: r.beforeLink.optionKey, beforeLink: undefined })
  }

  // Criar a saída do balde: só com categoria de balde, linha marcada, sem movimento ligado e sem
  // movimentos parecidos por resolver (esses resolvem-se primeiro com "É este" / "Não é nenhum").
  const isBucketKey = (key: string) => {
    const g = splitKey(key).groupId
    return Boolean(g && data.savingsBuckets.some((b) => b.id === g))
  }
  const hasOpenMatches = (r: PreviewRow) =>
    !r.movementId && !r.matchDismissed && findMovementMatches(r, data.savingsMovements, linkedMovementIds).length > 0
  const canMakeMovement = (r: PreviewRow) => r.included && !r.movementId && isBucketKey(r.optionKey) && !hasOpenMatches(r)
  const wantsMovement = (r: PreviewRow) => canMakeMovement(r) && r.makeMovement !== false
  const movementCount = rows.filter(wantsMovement).length

  const doImport = () => {
    const included = rows.filter((r) => r.included)
    if (included.length === 0) return
    void addTransactionsLinked(included.map((r) => {
      const { groupId: g, subId: sub } = splitKey(r.optionKey)
      return {
        tx: {
          date: r.date,
          categoryId: '',
          amount: r.amount,
          nome: r.nome || undefined,
          description: r.description,
          ...txCategoryFields(data, g, sub),
        },
        movementId: r.movementId,
        ...(wantsMovement(r) ? { createMovement: { bucketId: splitKey(r.optionKey).groupId!, description: r.nome || r.description } } : {}),
      }
    }))

    closeImport()
  }

  // ---------- Criar movimento de poupança a partir de um gasto ----------
  const [moveFor, setMoveFor] = useState<Transaction | null>(null)
  const [moveStep, setMoveStep] = useState<1 | 2>(1)
  const [moveBucket, setMoveBucket] = useState('')
  const [moveDesc, setMoveDesc] = useState('')
  const moveBuckets = data.savingsBuckets.filter((b) => !b.archived).sort((a, b) => a.order - b.order)
  const movementOf = (t: Transaction) => data.savingsMovements.find((m) => m.transactionId === t.id)
  const bucketNameOf = (id: string) => data.savingsBuckets.find((b) => b.id === id)?.name ?? '–'
  // Movimentos criados a partir do gasto saem com ele; os que já existiam e foram
  // ligados na importação do extrato mantêm-se (só se desligam).
  const deleteMessage = (transactionId: string) => {
    const linked = data.savingsMovements.filter((m) => m.transactionId === transactionId)
    if (linked.length === 0) return 'Apagar este gasto?'
    return linked.every((m) => m.linkedAfter)
      ? 'Apagar este gasto? O movimento de poupança ligado mantém-se.'
      : 'Apagar este gasto? A saída correspondente na poupança também é removida.'
  }
  const openMove = (t: Transaction) => {
    if (movementOf(t)) return // já ligado a um movimento: não se cria outro
    setMoveFor(t)
    setMoveStep(1)
    setMoveBucket('')
    setMoveDesc(t.nome || t.description)
  }
  const confirmMove = async () => {
    if (!moveFor || !moveBucket) return
    await createMovementFromTransaction(moveFor.id, moveBucket, moveDesc.trim() || moveFor.description)
    setMoveFor(null)
  }

  const changeCategory = (transactionId: string, gid: string | undefined, sid: string | undefined) => {
    const hasLinked = data.savingsMovements.some((m) => m.transactionId === transactionId && isAutoBucketMovement(m))
    const goingToBucket = data.savingsBuckets.some((b) => b.id === gid)
    if (hasLinked && !goingToBucket
      && !window.confirm('Este gasto tem uma saída automática do balde (de uma versão anterior). Ao mudar de categoria, essa saída é removida. Continuar?')) return
    void setTransactionCategory(transactionId, gid as string, sid)
  }

  return (
    <div className="fade-up flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-black">Gastos</h1>
        <div className="hidden gap-2 md:flex">
          <Button variant="soft" onClick={openImport}>Importar extrato</Button>
          <Button variant="ghost" onClick={() => setExportOpen(true)}>Exportar CSV</Button>
        </div>
      </div>

      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-stretch">
        <Card className="grid grid-cols-2 gap-3 md:flex md:flex-1 md:flex-wrap md:items-end">
          <div className="min-w-0">
            <label className="mb-1 block text-xs text-muted">Mês</label>
            <div className="flex items-center gap-2">
              <Input
                type="month"
                value={selectedMonth ?? ''}
                onChange={(e) => setSelectedMonth(e.target.value || null)}
                className="w-full min-w-0"
              />
              {selectedMonth && (
                <Button variant="ghost" size="sm" onClick={() => setSelectedMonth(null)}>Limpar</Button>
              )}
            </div>
          </div>
          <div className="min-w-0">
            <label className="mb-1 block text-xs text-muted">Categoria</label>
            <Select value={categoryFilter} onChange={(e) => { setCategoryFilter(e.target.value); setSubFilter('all') }} className="w-full min-w-0">
              <option value="all">Todas</option>
              <option value="none">Sem categoria</option>
              {data.savingsBuckets.some((b) => !b.archived) && <option value="nomove">Pago pela poupança, sem movimento</option>}
              {groups.map((g) => (
                <option key={g.id} value={g.id}>{g.kind === 'bucket' ? `${g.name} (poupança)` : g.name}</option>
              ))}
            </Select>
          </div>
          <div className="min-w-0">
            <label className="mb-1 block text-xs text-muted">Tags</label>
            <TagFilter selected={tagFilter} onChange={setTagFilter} options={tagOptions} />
          </div>
          {filterSubs.length > 0 && (
            <div className="col-span-2 md:col-span-1">
              <label className="mb-1 block text-xs text-muted">Subcategoria</label>
              <Select value={subFilter} onChange={(e) => setSubFilter(e.target.value)} className="w-full md:w-auto">
                <option value="all">Todas</option>
                <option value="none">Sem subcategoria</option>
                {filterSubs.map((sc) => (
                  <option key={sc.id} value={sc.id}>{sc.name}</option>
                ))}
              </Select>
            </div>
          )}
        </Card>
        <div className="flex items-baseline justify-between rounded-2xl border border-border bg-surface px-4 py-3 md:hidden">
          <span className="text-xs text-muted">Total filtrado · {countLabel}</span>
          <span className="tnum text-lg font-bold text-negative">{fmtEUR(total)}</span>
        </div>
        <div className="hidden md:flex [&>*]:flex-1">
          <MetricCard label="Total filtrado" value={fmtEUR(total)} tone="negative" hint={countLabel} />
        </div>
      </div>

      {pendingLegacy.length > 0 && (
        <Card className="flex items-center justify-between gap-3 border-warn/40 bg-warn-soft/40">
          <span className="flex min-w-0 items-start gap-2 text-sm text-text">
            <Link size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-warn" aria-hidden="true" />
            {`${pendingLegacy.length} categoria${pendingLegacy.length === 1 ? ' antiga' : 's antigas'} por associar às categorias do plano. Até lá, esses gastos não contam no Analytics.`}
          </span>
          <Button size="sm" variant="soft" className="shrink-0" onClick={() => setScreen('definicoes')}>Associar</Button>
        </Card>
      )}

      {uncategorizedCount > 0 && categoryFilter !== 'none' && (
        <Card className="flex items-center justify-between gap-3 border-warn/40 bg-warn-soft/40">
          <span className="flex min-w-0 items-start gap-2 text-sm text-text">
            <TriangleAlert size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-warn" aria-hidden="true" />
            {`${uncategorizedCount} gasto${uncategorizedCount === 1 ? '' : 's'} sem categoria: atribui-${uncategorizedCount === 1 ? 'o' : 'os'} a uma categoria do plano para o Analytics ficar certo.`}
          </span>
          <Button size="sm" variant="soft" className="shrink-0" onClick={() => { setSelectedMonth(null); setCategoryFilter('none'); setSubFilter('all') }}>
            Ver
          </Button>
        </Card>
      )}

      <Card>
        <SectionTitle
          right={filtered.length > 0 ? (
            <label className="hidden cursor-pointer items-center gap-1.5 text-xs font-medium text-muted md:flex">
              <input type="checkbox" checked={allSelected} onChange={toggleAll} />
              Selecionar todos
            </label>
          ) : undefined}
        >
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            Transações
            <span className="flex items-center gap-1.5 normal-case tracking-normal" aria-label="Legenda das cores das categorias">
              <Badge>Orçamento do mês</Badge>
              <Badge tone="goal">Pago pela poupança</Badge>
            </span>
          </span>
        </SectionTitle>
        {selectedIds.length > 0 && (
          <div className="sticky top-2 z-10 mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/40 bg-surface px-3 py-2 shadow-lg">
            <span className="text-sm font-semibold text-text">
              {selectedIds.length} {selectedIds.length === 1 ? 'selecionado' : 'selecionados'}
            </span>
            <div className="flex gap-2">
              <Button size="sm" onClick={openBulk}>Editar…</Button>
              <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Limpar</Button>
            </div>
          </div>
        )}
        {filtered.length === 0 ? (
          <EmptyState title="Sem gastos neste filtro" hint="Os gastos entram pelo extrato do banco (Importar extrato, em desktop)." />
        ) : (
          <div className="flex flex-col divide-y divide-border">
            {visible.map((t) => (
              <Fragment key={t.id}>
              <div className="flex flex-col gap-1.5 py-3 md:hidden">
                <div className="flex items-baseline justify-between gap-3">
                  <button onClick={() => openEdit(t)} className="min-w-0 truncate text-left text-sm font-medium text-text">
                    {t.nome || t.description}
                  </button>
                  <Money value={-t.amount} className="shrink-0 text-sm font-semibold" />
                </div>
                <div className="flex items-center gap-2 text-xs text-muted">
                  <span className="tnum shrink-0">{fmtDate(t.date)}</span>
                  <CategoryPicker
                    groups={groups}
                    subcategories={data.subcategories}
                    value={resolve(t)}
                    fallbackLabel={legacyName(t)}
                    onSelect={(gid, sid) => changeCategory(t.id, gid, sid)}
                    onCreateSubcategory={createSubcategory}
                  />
                  {movementOf(t) && (
                    <Badge tone="accent">
                      <ArrowLeftRight size={11} strokeWidth={2} aria-hidden="true" />
                      {bucketNameOf(movementOf(t)!.bucketId)}
                    </Badge>
                  )}
                </div>
                <TagChips tags={t.tags} />
              </div>
              {/* Computador: colunas fixas (data | categoria | título | valor | movimento | ações), para tudo ficar alinhado. */}
              <div className="hidden items-center gap-3 py-3 md:flex">
                <input
                  type="checkbox"
                  checked={selected.has(t.id)}
                  onChange={() => toggleOne(t.id)}
                  aria-label="Selecionar gasto"
                  className="h-4 w-4 shrink-0"
                />
                <span className="tnum w-20 shrink-0 text-xs text-muted">{fmtDate(t.date)}</span>
                <div className="w-44 shrink-0">
                  <CategoryPicker
                    fill
                    groups={groups}
                    subcategories={data.subcategories}
                    value={resolve(t)}
                    fallbackLabel={legacyName(t)}
                    onSelect={(gid, sid) => changeCategory(t.id, gid, sid)}
                    onCreateSubcategory={createSubcategory}
                  />
                </div>
                <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => setViewId(t.id)}
                  title="Ver detalhes"
                  className="group block w-full min-w-0 text-left"
                >
                  <div className="truncate text-sm font-medium text-text group-hover:text-accent-strong">{clipText(t.nome || t.description)}</div>
                  {t.nome && t.description && (
                    <div className="truncate text-xs text-muted">{clipText(t.description)}</div>
                  )}
                </button>
                </div>
                <div className="flex w-36 shrink-0 justify-end">
                  <TagChips tags={t.tags} max={2} className="justify-end" onTagClick={(tag) => setTagFilter((cur) => addTags(cur, [tag]))} />
                </div>
                <Money value={-t.amount} className="w-20 shrink-0 text-right font-semibold" />
                <div className="flex w-[5.5rem] shrink-0 justify-end">
                  {movementOf(t) ? (
                    <span title="Já tem movimento de poupança" className="flex min-w-0 max-w-full">
                      <Badge tone="accent" className="min-w-0 max-w-full">
                        <ArrowLeftRight size={11} strokeWidth={2} aria-hidden="true" className="shrink-0" />
                        <span className="truncate">{bucketNameOf(movementOf(t)!.bucketId)}</span>
                      </Badge>
                    </span>
                  ) : (
                    <button
                      onClick={() => openMove(t)}
                      className="shrink-0 rounded-lg px-1.5 py-1 text-xs text-muted hover:bg-surface-2 hover:text-text"
                      aria-label="Criar movimento de poupança"
                      title="Criar movimento de poupança"
                    >
                      <ArrowLeftRight size={15} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    onClick={() => openEdit(t)}
                    className="shrink-0 rounded-lg px-1.5 py-1 text-xs text-muted hover:bg-surface-2 hover:text-text"
                    aria-label="Editar gasto"
                  >
                    <Pencil size={15} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                  <button
                    onClick={() => {
                      if (window.confirm(deleteMessage(t.id))) void deleteTransaction(t.id)
                    }}
                    className="shrink-0 rounded-lg px-1.5 py-1 text-xs text-muted hover:bg-surface-2 hover:text-negative"
                    aria-label="Apagar gasto"
                  >
                    <Trash size={15} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </div>
              </div>
              </Fragment>
            ))}
          </div>
        )}
        {hiddenCount > 0 && (
          <div className="mt-3 flex items-center justify-between gap-3 border-t border-border pt-3">
            <span className="text-xs text-muted">A mostrar {visible.length} de {filtered.length}</span>
            <Button size="sm" variant="ghost" onClick={() => setLimit((n) => n + LIST_PAGE)}>Mostrar mais</Button>
          </div>
        )}
      </Card>

      <p className="hidden text-xs text-muted md:block">
        Dica: escolhe como categoria um balde de poupança (ex.: Geral) quando o gasto é pago pela poupança,
        não conta contra o orçamento do mês. Não mexe no saldo do balde: se quiseres, regista a saída em Movimentos.
      </p>

      {/* Modal +Gasto / Editar gasto */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Editar gasto">
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs text-muted">Data</label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs text-muted">Categoria</label>
              <Select
                value={groupId}
                onChange={(e) => { setGroupId(e.target.value); setSubId(''); setNewSubName('') }}
                className="w-full"
              >
                <option value="">Escolher</option>
                <optgroup label="Orçamento do mês">
                  {groups.filter((g) => g.kind === 'expense').map((g) => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
                </optgroup>
                {groups.some((g) => g.kind === 'bucket') && (
                  <optgroup label="Pago pela poupança">
                    {groups.filter((g) => g.kind === 'bucket').map((g) => (
                      <option key={g.id} value={g.id}>{g.name}</option>
                    ))}
                  </optgroup>
                )}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-muted">Subcategoria (opcional)</label>
              <Select
                value={subId}
                onChange={(e) => { setSubId(e.target.value); setNewSubName('') }}
                disabled={!groupId}
                className="w-full"
              >
                <option value="">Nenhuma</option>
                {groupId && subcategoriesOf(data.subcategories, groupId).map((sc) => (
                  <option key={sc.id} value={sc.id}>{sc.name}</option>
                ))}
              </Select>
            </div>
          </div>
          {groupId && (
            <Input
              value={newSubName}
              onChange={(e) => { setNewSubName(e.target.value); if (e.target.value) setSubId('') }}
              placeholder="…ou cria uma subcategoria nova"
            />
          )}
          {data.savingsBuckets.some((b) => b.id === groupId) && (
            <p className="text-xs text-muted">
              Pago pela poupança: não conta contra o orçamento do mês e não altera o saldo do balde (regista a saída em Movimentos, se quiseres).
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs text-muted">Valor (€)</label>
              <Input
                inputMode="decimal"
                placeholder="0,00"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                autoFocus
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-muted">Nome</label>
              <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Rótulo curto (opcional)" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted">Descrição</label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Opcional" />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted">Tags</label>
            <TagInput value={tagsVal} onChange={setTagsVal} suggestions={tagOptions} />
          </div>
          {editingId && (() => {
            const t = data.transactions.find((x) => x.id === editingId)
            if (!t) return null
            const mv = movementOf(t)
            return mv ? (
              <p className="flex items-center gap-1.5 text-xs text-muted">
                <ArrowLeftRight size={13} strokeWidth={1.75} aria-hidden="true" />
                Movimento ligado no balde {bucketNameOf(mv.bucketId)}.
              </p>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => openMove(t)}>Criar movimento de poupança</Button>
            )
          })()}
          {addError && <p className="text-sm text-negative">{addError}</p>}
          <div className="mt-1 flex justify-end gap-2">
            {editingId && (
              <Button
                variant="danger"
                className="mr-auto"
                onClick={() => {
                  if (window.confirm(deleteMessage(editingId))) { void deleteTransaction(editingId); setAddOpen(false) }
                }}
              >
                Apagar
              </Button>
            )}
            <Button variant="ghost" onClick={() => setAddOpen(false)}>Cancelar</Button>
            <Button onClick={submitAdd}>Guardar</Button>
          </div>
        </div>
      </Modal>

      {/* Cartão de detalhes do gasto (só leitura) */}
      <Modal
        open={viewing !== undefined}
        onClose={() => setViewId(null)}
        title="Gasto"
        action={viewing && (
          <button
            type="button"
            onClick={() => { const t = viewing; setViewId(null); openEdit(t) }}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-accent-strong hover:bg-accent-soft"
          >
            <Pencil size={13} strokeWidth={1.75} aria-hidden="true" />
            Editar
          </button>
        )}
      >
        {viewing && (() => {
          const mv = movementOf(viewing)
          const label = labelFor(resolve(viewing), data)
          return (
            <div className="flex flex-col gap-3">
              <div className="flex items-baseline justify-between gap-3">
                <div className="min-w-0 break-words text-base font-semibold text-text">{viewing.nome || viewing.description}</div>
                <Money value={-viewing.amount} className="shrink-0 text-base font-bold" />
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                <dt className="text-muted">Data</dt>
                <dd className="text-text">{fmtDate(viewing.date)}</dd>
                <dt className="text-muted">Categoria</dt>
                <dd className="text-text">{label || 'Sem categoria'}</dd>
                {viewing.nome && viewing.description && (
                  <>
                    <dt className="text-muted">Descrição</dt>
                    <dd className="break-words text-text">{viewing.description}</dd>
                  </>
                )}
                {viewing.tags && viewing.tags.length > 0 && (
                  <>
                    <dt className="text-muted">Tags</dt>
                    <dd><TagChips tags={viewing.tags} /></dd>
                  </>
                )}
                {mv && (
                  <>
                    <dt className="text-muted">Poupança</dt>
                    <dd className="flex items-start gap-1.5 break-words text-text">
                      <ArrowLeftRight size={14} strokeWidth={1.75} aria-hidden="true" className="mt-0.5 shrink-0 text-accent-strong" />
                      <span className="min-w-0">{`${bucketNameOf(mv.bucketId)}${mv.description ? ` · ${mv.description}` : ''}`}</span>
                    </dd>
                  </>
                )}
              </dl>
            </div>
          )
        })()}
      </Modal>

      {/* Modal: criar movimento de poupança a partir de um gasto */}
      <Modal
        open={moveFor !== null}
        onClose={() => setMoveFor(null)}
        title={moveStep === 1 ? 'Criar movimento de poupança' : 'Confirmar movimento'}
      >
        {moveFor && moveStep === 1 && (
          <div className="flex flex-col gap-3">
            <div className="rounded-xl bg-surface-2 px-3 py-2 text-sm">
              <div className="font-medium text-text">{moveFor.nome || moveFor.description}</div>
              <div className="tnum text-xs text-muted">{fmtDate(moveFor.date)} · {fmtEUR(moveFor.amount)}</div>
            </div>
            <div>
              <label className="mb-1 block text-xs text-muted">Balde de onde sai</label>
              <Select value={moveBucket} onChange={(e) => setMoveBucket(e.target.value)} className="w-full">
                <option value="">Escolhe um balde</option>
                {moveBuckets.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-muted">Descrição do movimento</label>
              <Input value={moveDesc} onChange={(e) => setMoveDesc(e.target.value)} />
            </div>
            <div className="mt-1 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setMoveFor(null)}>Cancelar</Button>
              <Button disabled={!moveBucket} onClick={() => setMoveStep(2)}>Continuar</Button>
            </div>
          </div>
        )}
        {moveFor && moveStep === 2 && (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-text">
              Vai registar em Movimentos uma <strong>saída de {fmtEUR(moveFor.amount)}</strong> do balde{' '}
              <strong>{bucketNameOf(moveBucket)}</strong>, com data {fmtDate(moveFor.date)} e a descrição "
              {moveDesc.trim() || moveFor.description}". O saldo desse balde desce {fmtEUR(moveFor.amount)}.
            </p>
            <p className="text-xs text-muted">
              O gasto mantém a sua categoria. Depois de criado, o movimento é independente: se mudares o valor do
              gasto, edita o movimento em Movimentos.
            </p>
            <div className="mt-1 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setMoveStep(1)}>Voltar</Button>
              <Button onClick={() => void confirmMove()}>Confirmar e criar</Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal edição em massa */}
      <Modal open={bulkOpen} onClose={() => setBulkOpen(false)} title={`Editar ${selectedIds.length} gastos`}>
        <div className="flex flex-col gap-3">
          <p className="text-xs text-muted">Só os campos que preencheres são alterados; os restantes ficam como estão.</p>
          <div>
            <label className="mb-1 block text-xs text-muted">Data</label>
            <Input type="date" value={bulkDate} onChange={(e) => setBulkDate(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs text-muted">Categoria</label>
              <Select value={bulkGroup} onChange={(e) => { setBulkGroup(e.target.value); setBulkSub('') }} className="w-full">
                <option value="">Não alterar</option>
                <optgroup label="Orçamento do mês">
                  {groups.filter((g) => g.kind === 'expense').map((g) => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
                </optgroup>
                {groups.some((g) => g.kind === 'bucket') && (
                  <optgroup label="Pago pela poupança">
                    {groups.filter((g) => g.kind === 'bucket').map((g) => (
                      <option key={g.id} value={g.id}>{g.name}</option>
                    ))}
                  </optgroup>
                )}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-muted">Subcategoria</label>
              <Select value={bulkSub} onChange={(e) => setBulkSub(e.target.value)} disabled={!bulkGroup} className="w-full">
                <option value="">Nenhuma</option>
                {bulkGroup && subcategoriesOf(data.subcategories, bulkGroup).map((sc) => (
                  <option key={sc.id} value={sc.id}>{sc.name}</option>
                ))}
              </Select>
            </div>
          </div>
          {bulkGroup && (
            <p className="text-xs text-muted">Os gastos passam todos para esta categoria; sem subcategoria escolhida, ficam sem subcategoria.</p>
          )}
          <div>
            <label className="mb-1 block text-xs text-muted">Juntar tags</label>
            <TagInput value={bulkAddTags} onChange={setBulkAddTags} suggestions={tagOptions} placeholder="Opcional" />
          </div>
          {bulkTagsPresent.length > 0 && (
            <div>
              <label className="mb-1 block text-xs text-muted">Tirar tags</label>
              <div className="flex flex-wrap gap-1.5">
                {bulkTagsPresent.map((o) => {
                  const on = bulkRemoveTags.some((x) => tagKey(x) === tagKey(o.tag))
                  return (
                    <button
                      key={o.tag}
                      type="button"
                      onClick={() => setBulkRemoveTags(on ? removeTags(bulkRemoveTags, [o.tag]) : [...bulkRemoveTags, o.tag])}
                      className={cx(
                        'rounded-full border px-2.5 py-0.5 text-xs font-medium',
                        on ? 'border-negative bg-negative/10 text-negative line-through' : 'border-border text-muted hover:bg-surface-2',
                      )}
                    >
                      {o.tag}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
          <div className="mt-1 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setBulkOpen(false)}>Cancelar</Button>
            <Button disabled={!bulkDate && !bulkGroup && bulkAddTags.length === 0 && bulkRemoveTags.length === 0} onClick={applyBulk}>Aplicar</Button>
          </div>
        </div>
      </Modal>

      {/* Modal Exportar CSV */}
      <Modal open={exportOpen} onClose={() => setExportOpen(false)} title="Exportar gastos (CSV)">
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted">
            Exporta todos os gastos, ou só os de um intervalo de datas (deixa vazio para "desde sempre").
          </p>
          <div className="flex flex-wrap gap-3">
            <div>
              <label className="mb-1 block text-xs text-muted">De</label>
              <Input type="date" value={exportFrom} onChange={(e) => setExportFrom(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs text-muted">Até</label>
              <Input type="date" value={exportTo} onChange={(e) => setExportTo(e.target.value)} />
            </div>
          </div>
          <code className="block rounded-lg bg-surface-2 p-2 text-xs text-text">
            data;nome;categoria;subcategoria;valor;descrição
          </code>
          <p className="text-xs text-muted">
            {`${exportCount} gasto${exportCount === 1 ? '' : 's'} no intervalo. O ficheiro pode ser importado de volta em "Importar extrato".`}
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setExportOpen(false)}>Cancelar</Button>
            <Button
              disabled={exportCount === 0}
              onClick={() => {
                const { csv } = exportData
                const tag = `${exportFrom || 'inicio'}_${exportTo || todayISO()}`
                void deliverFile(`gastos_${tag}.csv`, csv, 'text/csv', 'Gastos Contas')
                setExportOpen(false)
              }}
            >
              Descarregar
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal Importar extrato */}
      <Modal open={importOpen} onClose={closeImport} title="Importar extrato" wide={step === 2 ? 'xl' : true}>
        {step === 1 ? (
          <div className="flex flex-col gap-3">
            <div className="flex gap-2">
              <Button
                size="sm"
                variant={importMode === 'paste' ? 'soft' : 'ghost'}
                onClick={() => { setImportMode('paste'); setFileError('') }}
              >
                Colar texto
              </Button>
              <Button
                size="sm"
                variant={importMode === 'file' ? 'soft' : 'ghost'}
                onClick={() => { setImportMode('file'); setNoRows(false) }}
              >
                Extrair de ficheiro (PDF/Excel)
              </Button>
            </div>

            {importMode === 'paste' ? (
              <>
                <p className="text-sm text-muted">
                  Cola aqui as linhas do extrato do banco, uma por linha, no formato:
                </p>
                <code className="block rounded-lg bg-surface-2 p-2 text-xs text-text">
                  data;nome;categoria;valor;descrição
                </code>
                <p className="text-xs text-muted">
                  Separadores aceites: ponto e vírgula (;) ou tabulação. Datas em AAAA-MM-DD ou DD/MM/AAAA.
                  A categoria é usada se corresponder ao nome de uma categoria existente; caso contrário
                  tenta-se adivinhar pela descrição. Só linhas com valores negativos (saídas) são importadas.
                </p>
                <textarea
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  rows={10}
                  placeholder={'2026-07-03;Compras;Alimentação;-42,10;PINGO DOCE LISBOA\n2026-07-04;Farmácia;Saúde;-12,50;FARMACIA CENTRAL'}
                  className={cx(
                    'w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-text',
                    'placeholder:text-muted focus:border-accent focus:outline-none',
                  )}
                />
                {noRows && (
                  <p className="text-sm text-negative">
                    Não foi possível identificar linhas válidas. Confirma o formato acima.
                  </p>
                )}
                <div className="mt-1 flex justify-end gap-2">
                  <Button variant="ghost" onClick={closeImport}>Cancelar</Button>
                  <Button onClick={() => analyze()} disabled={!rawText.trim()}>Analisar</Button>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm text-muted">
                  Envia o PDF ou Excel do extrato do banco. A app extrai o texto e usa a IA (OpenAI)
                  para preencher automaticamente os movimentos. Depois podes rever tudo antes de importar.
                  O ficheiro não é guardado em lado nenhum.
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.xlsx,.xls,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) void processFile(f)
                    e.target.value = ''
                  }}
                />
                <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border p-6 text-center">
                  {processing ? (
                    <>
                      <div className="flex items-center gap-2 text-sm text-text">
                        <Spinner />
                        <span>{processing}</span>
                      </div>
                      {liveLine && (
                        <p className="w-full truncate text-xs text-muted" title={liveLine}>
                          {liveLine}
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      <p className="text-xs text-muted">PDF ou Excel (.xlsx / .xls)</p>
                      <Button variant="soft" onClick={() => fileInputRef.current?.click()}>
                        Escolher ficheiro…
                      </Button>
                    </>
                  )}
                </div>
                {fileError && <p className="text-sm text-negative">{fileError}</p>}
                <div className="mt-1 flex justify-end gap-2">
                  <Button variant="ghost" onClick={closeImport}>Cancelar</Button>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {importInfo && (
              <div className="flex flex-col gap-1 rounded-xl bg-surface-2 px-3 py-2 text-xs text-muted">
                <span>
                  {`${importInfo.total} linhas no ficheiro: ${rows.filter((r) => r.kind === 'expense').length} gastos`}
                  {importInfo.savings > 0 && `, ${importInfo.savings} de poupança`}
                  {importInfo.own > 0 && `, ${importInfo.own} para ti`}
                  {importInfo.credits > 0 && `, ${importInfo.credits} entradas (ignoradas)`}
                  {'.'}
                  {(importInfo.savings > 0 || importInfo.own > 0) && ' Poupança e transferências para ti vêm desmarcadas; marca-as se quiseres importar.'}
                </span>
                {importInfo.gaps > 0 && (
                  <span className="font-medium text-warn">
                    {`O saldo do extrato não bate certo (${fmtEUR(Math.abs(importInfo.missing))} de diferença em ${importInfo.gaps} ${importInfo.gaps === 1 ? 'sítio' : 'sítios'}): pode faltar alguma linha no ficheiro.`}
                  </span>
                )}
              </div>
            )}
            <div className="flex max-h-[50dvh] flex-col divide-y divide-border overflow-y-auto rounded-xl border border-border">
              {rows.map((r, i) => {
                const linked = r.movementId ? movementById(r.movementId) : undefined
                const matches = r.included && !r.movementId && !r.matchDismissed
                  ? findMovementMatches(r, data.savingsMovements, linkedMovementIds).slice(0, 3)
                  : []
                return (
                <div key={`${r.date}-${i}`} className="flex flex-col gap-2 p-3">
                {/* Colunas fixas (incluir | data | gasto | valor | categoria | movimento), para tudo ficar alinhado. */}
                <div className="grid grid-cols-[1rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 md:gap-x-4 md:grid-cols-[1rem_4.75rem_minmax(0,1fr)_5.5rem_12rem_7.5rem]">
                  <input
                    type="checkbox"
                    checked={r.included}
                    onChange={(e) => updateRow(i, { included: e.target.checked })}
                    aria-label={`Importar ${r.nome || r.description}`}
                    className="h-4 w-4"
                  />
                  <span className={cx('tnum hidden text-xs text-muted md:block', !r.included && 'opacity-60')}>{fmtDate(r.date)}</span>
                  <div className="min-w-0">
                    <div className={cx('truncate text-sm font-medium text-text', !r.included && 'opacity-60')} title={r.nome || r.description}>
                      {r.nome || r.description}
                    </div>
                    <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
                      <span className="tnum shrink-0 md:hidden">{fmtDate(r.date)}</span>
                      {r.duplicate && <Badge tone="warn" className="shrink-0">Duplicado</Badge>}
                      {r.kind === 'savings' && <Badge className="shrink-0">Poupança</Badge>}
                      {r.kind === 'own' && <Badge tone="goal" className="shrink-0">Para ti</Badge>}
                      {r.nome && r.description && (
                        <span className={cx('truncate', !r.included && 'opacity-60')} title={r.description}>{r.description}</span>
                      )}
                    </div>
                  </div>
                  <Money value={-r.amount} className={cx('text-right text-sm font-semibold', !r.included && 'opacity-60')} />
                  <Select
                    value={r.optionKey}
                    onChange={(e) => updateRow(i, { optionKey: e.target.value })}
                    disabled={!r.included}
                    aria-label={`Categoria de ${r.nome || r.description}`}
                    className="col-span-2 w-full min-w-0 md:col-span-1"
                  >
                    <option value="">Escolher</option>
                    {categoryOptions(data).map((o) => (
                      <option key={keyOf(o.groupId, o.subcategoryId)} value={keyOf(o.groupId, o.subcategoryId)}>{o.label}</option>
                    ))}
                  </Select>
                  <div className="flex min-w-0 justify-end md:justify-start">
                    {canMakeMovement(r) && (
                      <MovementToggle
                        on={r.makeMovement !== false}
                        bucket={bucketNameOf(splitKey(r.optionKey).groupId ?? '')}
                        onToggle={() => updateRow(i, { makeMovement: r.makeMovement === false })}
                      />
                    )}
                    {linked && (
                      <Badge tone="accent" className="min-w-0 max-w-full">
                        <ArrowLeftRight size={11} strokeWidth={2} aria-hidden="true" className="shrink-0" />
                        <span className="truncate">{bucketNameOf(linked.bucketId)}</span>
                      </Badge>
                    )}
                  </div>
                </div>
                {linked && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-accent-soft px-3 py-2 text-xs">
                    <span className="min-w-0 text-text">
                      <Link size={13} strokeWidth={1.75} className="mr-1 inline align-text-bottom text-accent-strong" aria-hidden="true" />
                      {`Ligado ao movimento «${linked.description}» (${bucketNameOf(linked.bucketId)}, ${fmtDate(linked.date)})`}
                    </span>
                    <Button variant="ghost" size="sm" onClick={() => unlinkRow(i)}>Desligar</Button>
                  </div>
                )}
                {matches.length > 0 && (
                  <div className="flex flex-col gap-1.5 rounded-xl bg-surface-2 px-3 py-2 text-xs">
                    <div className="font-semibold text-text">
                      {matches.length === 1 ? 'Possível movimento de poupança com o mesmo valor:' : 'Possíveis movimentos de poupança com o mesmo valor:'}
                    </div>
                    {matches.map(({ movement: m, daysApart }) => (
                      <div key={m.id} className="flex flex-wrap items-center justify-between gap-2">
                        <span className="min-w-0 text-muted">
                          <span className="font-medium text-text">{m.description}</span>
                          {` · ${bucketNameOf(m.bucketId)} · ${fmtDate(m.date)}${daysApart === 0 ? '' : ` (${daysApart} ${daysApart === 1 ? 'dia' : 'dias'} de diferença)`}`}
                        </span>
                        <Button size="sm" variant="soft" onClick={() => linkRow(i, m.id)}>É este</Button>
                      </div>
                    ))}
                    <div>
                      <Button size="sm" variant="ghost" onClick={() => updateRow(i, { matchDismissed: true })}>Não é nenhum destes</Button>
                    </div>
                  </div>
                )}
                </div>
                )
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-xs text-muted">
                {movementCount > 0 && (
                  <span className="flex items-center gap-1.5">
                    <ArrowLeftRight size={12} strokeWidth={2} aria-hidden="true" className="shrink-0 text-accent-strong" />
                    {`${movementCount} ${movementCount === 1 ? 'gasto cria' : 'gastos criam'} também a saída do balde. Clica na etiqueta para não criar.`}
                  </span>
                )}
                {includedSemCategoria > 0 && (
                  <span>{`${includedSemCategoria} ${includedSemCategoria === 1 ? 'linha fica' : 'linhas ficam'} sem categoria: podes atribuir agora ou depois.`}</span>
                )}
              </div>
            <div className="flex shrink-0 gap-2">
              <Button variant="ghost" onClick={() => setStep(1)}>Voltar</Button>
              <Button onClick={doImport} disabled={!canImport}>
                {`Importar ${includedCount} gasto${includedCount === 1 ? '' : 's'}`}
              </Button>
            </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

