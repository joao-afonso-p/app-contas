// Regras determinísticas para a importação de extratos: o que ignorar, como nomear e quando
// sugerir uma categoria. Só se sugere categoria quando há certeza; na dúvida fica em branco.
import { isSavingsTransfer } from '../ai/openai'
import { normalizeDesc } from './budgets'
import type { Transaction } from '../../types'

export type LineKind = 'expense' | 'savings' | 'own'

const words = (s: string) => normalizeDesc(s).split(' ').filter(Boolean)

// 'savings': reforço ou mobilização da poupança (não é gasto).
// 'own': transferência para uma conta do próprio titular (ex.: depósito num investimento).
export function classifyLine(description: string, holder?: string): LineKind {
  if (isSavingsTransfer(description)) return 'savings'
  const d = normalizeDesc(description)
  if (holder && /(^|\s)trf\b/.test(d)) {
    const first = words(holder).slice(0, 2)
    if (first.length === 2 && first.every((w) => d.includes(w))) return 'own'
  }
  return 'expense'
}

const IBAN_RE = /\bpt\d{23}\b/

// Chave do recetor + valor de uma transferência: só duas transferências para o mesmo IBAN
// com o mesmo valor contam como "iguais".
export function transferKey(description: string, amount: number): string {
  const d = normalizeDesc(description)
  if (!/(^|\s)trf\b/.test(d)) return ''
  const iban = d.match(IBAN_RE)?.[0]
  return iban ? `trf|${iban}|${amount.toFixed(2)}` : ''
}

const PREFIXES = [
  /^compra elec\s+/, /^lev\.? ?atm elec\s+/, /^pag\.? ?portagem\/telef\.? ?publ\.? ?elec\s+/, /^dd\s+/, /^pagserv\s+/,
]

// Texto do comerciante sem data, tipo de operação nem códigos numéricos. '' se não der.
export function merchantText(description: string): string {
  let s = normalizeDesc(description)
  if (/^trf\b/.test(s)) return ''
  s = s.replace(/^\d{1,2}\/\d{1,2}\s+/, '')
  for (const p of PREFIXES) s = s.replace(p, '')
  return s.split(' ').filter((t) => t && !/^[\d/.,+-]+$/.test(t)).join(' ').trim()
}

export function merchantKey(description: string): string {
  const m = merchantText(description)
  return m ? `m|${m}` : ''
}

const titleCase = (s: string) => s.replace(/(^|\s)(\p{L})/gu, (_, sp: string, c: string) => sp + c.toUpperCase())

// Nome curto sugerido (o utilizador afina). Sem acentos, porque o banco escreve tudo em maiúsculas.
export function suggestName(description: string): string {
  const d = normalizeDesc(description)
  if (/^trf\b/.test(d)) {
    const after = d.replace(IBAN_RE, '|').split('|')[1]?.trim()
    const who = after ? titleCase(after) : ''
    return who ? `Transferência para ${who}` : 'Transferência'
  }
  if (/lev\.? ?atm/.test(d)) return 'Levantamento ATM'
  if (/portagem/.test(d)) return 'Portagem'
  const m = merchantText(description)
  return m ? titleCase(m) : ''
}

// ---------- Sugestão de categoria ----------

export interface CategorySuggestion {
  groupId: string
  subcategoryId?: string
  nome?: string
  reason: 'historico' | 'obvio'
}

type Resolved = { groupId?: string; subcategoryId?: string }
const optKey = (r: Resolved) => `${r.groupId ?? ''}|${r.subcategoryId ?? ''}`

interface HistoryHit { options: Map<string, number>; nome?: string }
export type HistoryIndex = Map<string, HistoryHit>

// Indexa os gastos já categorizados por comerciante e por (IBAN + valor).
export function buildHistoryIndex(transactions: Transaction[], resolve: (t: Transaction) => Resolved): HistoryIndex {
  const idx: HistoryIndex = new Map()
  const sorted = [...transactions].sort((a, b) => (a.date < b.date ? 1 : -1)) // mais recente primeiro
  for (const t of sorted) {
    const r = resolve(t)
    if (!r.groupId) continue
    const keys = [merchantKey(t.description), transferKey(t.description, t.amount * -1)].filter(Boolean)
    // transferKey espera o valor com o sinal do extrato (saída negativa).
    for (const key of keys) {
      const hit = idx.get(key) ?? { options: new Map<string, number>() }
      hit.options.set(optKey(r), (hit.options.get(optKey(r)) ?? 0) + 1)
      if (!hit.nome && t.nome) hit.nome = t.nome
      idx.set(key, hit)
    }
  }
  return idx
}

const OBVIOUS: { words: string[]; groups: string[] }[] = [
  { words: ['farmacia', 'hospital', 'clinica', 'medic', 'dentist', 'fisioterap'], groups: ['saude'] },
  { words: ['portagem', 'via verde', 'viaverde', 'uber', 'bolt', 'metro', 'comboios'], groups: ['transporte', 'mobilidade'] },
  { words: ['pingo doce', 'continente', 'lidl', 'aldi', 'minipreco', 'auchan', 'intermarche'], groups: ['supermercado', 'mercearia'] },
]

// Compras muito óbvias → só se existir UMA categoria do plano com esse tipo de nome.
function obvious(description: string, groups: { id: string; name: string }[]): string | undefined {
  const d = ` ${normalizeDesc(description)}`
  for (const rule of OBVIOUS) {
    if (!rule.words.some((w) => d.includes(` ${w}`))) continue
    const matches = groups.filter((g) => rule.groups.some((stem) => normalizeDesc(g.name).includes(stem)))
    if (matches.length === 1) return matches[0].id
  }
  return undefined
}

export function suggestCategory(
  line: { description: string; amount: number }, // amount com o sinal do extrato
  index: HistoryIndex,
  groups: { id: string; name: string }[],
): CategorySuggestion | undefined {
  for (const key of [transferKey(line.description, line.amount), merchantKey(line.description)]) {
    if (!key) continue
    const hit = index.get(key)
    if (hit && hit.options.size === 1) {
      const [k] = [...hit.options.keys()]
      const [groupId, subcategoryId] = k.split('|')
      if (groupId) return { groupId, subcategoryId: subcategoryId || undefined, nome: hit.nome, reason: 'historico' }
    }
  }
  const g = obvious(line.description, groups)
  return g ? { groupId: g, reason: 'obvio' } : undefined
}

// Só o nome do histórico (mesmo quando não há categoria consistente).
export function historyName(description: string, amount: number, index: HistoryIndex): string | undefined {
  for (const key of [transferKey(description, amount), merchantKey(description)]) {
    const n = key ? index.get(key)?.nome : undefined
    if (n) return n
  }
  return undefined
}
