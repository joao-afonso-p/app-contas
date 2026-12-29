// Leitura determinística de extratos em tabela (Excel). Sem modelo de linguagem: as colunas
// vêm do cabeçalho, por isso não se perdem linhas nem se trocam datas.
//
// A data usada é a do MOVIMENTO (quando o dinheiro caiu na conta), nunca a data valor nem a
// data que aparece escrita na descrição.
import { normalizeDesc } from './budgets'

export interface StatementLine {
  date: string // YYYY-MM-DD, data do movimento
  description: string
  amount: number // sinal do extrato (saídas negativas)
  balance?: number // saldo depois do movimento, se o extrato o trouxer
}

export interface BalanceGap {
  // O extrato salta dinheiro entre estas duas linhas (índices em `lines`): falta(m) movimento(s).
  between: [number, number]
  missing: number
}

export interface ParsedTable {
  lines: StatementLine[]
  holder?: string // titular da conta, se o extrato o indicar
  gaps: BalanceGap[]
}

const round2 = (n: number): number => Math.round(n * 100) / 100

function parseDateCell(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    // Meio-dia evita saltos de dia por fusos horários.
    const d = new Date(v.getTime() + 12 * 3600 * 1000)
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
  }
  if (typeof v === 'number' && v > 20000 && v < 80000) {
    return parseDateCell(new Date(Date.UTC(1899, 11, 30) + v * 86_400_000 - 12 * 3600 * 1000))
  }
  if (typeof v !== 'string') return null
  const s = v.trim()
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[1]}-${m[2]}-${m[3]}`
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/)
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  return null
}

function parseNumberCell(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v !== 'string') return null
  const cleaned = v.replace(/€|EUR|\s/gi, '')
  if (!/^[-+]?[\d.,]+$/.test(cleaned)) return null
  const normalized = cleaned.includes(',') ? cleaned.replace(/\./g, '').replace(',', '.') : cleaned
  const n = Number(normalized)
  return Number.isFinite(n) ? n : null
}

const norm = (v: unknown): string => normalizeDesc(String(v ?? ''))

// Devolve null se a folha não parecer um extrato (sem cabeçalho com data, descrição e valor).
export function parseStatementTable(rows: unknown[][]): ParsedTable | null {
  let header = -1
  for (let i = 0; i < Math.min(rows.length, 60); i++) {
    const cells = (rows[i] ?? []).map(norm)
    const hasDate = cells.some((c) => c.startsWith('data'))
    const hasDesc = cells.some((c) => c.includes('descri'))
    const hasValue = cells.some((c) => /^(valor|montante|debito|credito)/.test(c))
    if (hasDate && hasDesc && hasValue) { header = i; break }
  }
  if (header < 0) return null

  const h = (rows[header] ?? []).map(norm)
  const find = (re: RegExp) => h.findIndex((c) => re.test(c))
  const dateCol = (() => {
    const mov = find(/^data\s*(mov|opera|lanc)/)
    if (mov >= 0) return mov
    return h.findIndex((c) => c.startsWith('data') && !c.includes('valor'))
  })()
  const descCol = find(/descri/)
  const amountCol = h.findIndex((c) => c.startsWith('valor') && !c.includes('data'))
  const debitCol = find(/^debito/)
  const creditCol = find(/^credito/)
  const balanceCol = find(/^saldo/)
  if (dateCol < 0 || descCol < 0 || (amountCol < 0 && (debitCol < 0 || creditCol < 0))) return null

  let holder: string | undefined
  for (let i = 0; i < header; i++) {
    const cells = rows[i] ?? []
    const k = cells.findIndex((c) => /^nome/.test(norm(c)))
    if (k >= 0) {
      const v = cells.slice(k + 1).find((c) => String(c ?? '').trim() !== '')
      if (v) holder = String(v).trim()
    }
  }

  const lines: StatementLine[] = []
  for (const row of rows.slice(header + 1)) {
    const date = parseDateCell(row[dateCol])
    if (!date) continue
    const description = String(row[descCol] ?? '').replace(/\s+/g, ' ').trim()
    if (!description) continue
    let amount: number | null
    if (amountCol >= 0) amount = parseNumberCell(row[amountCol])
    else {
      const debit = parseNumberCell(row[debitCol]) ?? 0
      const credit = parseNumberCell(row[creditCol]) ?? 0
      amount = credit - Math.abs(debit)
    }
    if (amount === null || amount === 0) continue
    const balance = balanceCol >= 0 ? parseNumberCell(row[balanceCol]) : null
    lines.push({ date, description, amount: round2(amount), ...(balance !== null ? { balance: round2(balance) } : {}) })
  }
  return { lines, holder, gaps: balanceGaps(lines) }
}

// O saldo de cada linha tem de bater com o da vizinha mais antiga. Se não bater, falta
// um movimento no ficheiro (ou foi cortado). Funciona com o extrato do mais recente para o
// mais antigo ou ao contrário: escolhe a ordem em que mais linhas batem.
export function balanceGaps(lines: StatementLine[]): BalanceGap[] {
  if (lines.length < 2 || lines.some((l) => l.balance === undefined)) return []
  const diffDesc = (i: number) => round2(lines[i].balance! - (lines[i + 1].balance! + lines[i].amount))
  const diffAsc = (i: number) => round2(lines[i + 1].balance! - (lines[i].balance! + lines[i + 1].amount))
  let okDesc = 0
  let okAsc = 0
  for (let i = 0; i < lines.length - 1; i++) {
    if (Math.abs(diffDesc(i)) < 0.005) okDesc++
    if (Math.abs(diffAsc(i)) < 0.005) okAsc++
  }
  const desc = okDesc >= okAsc
  const gaps: BalanceGap[] = []
  for (let i = 0; i < lines.length - 1; i++) {
    const d = desc ? diffDesc(i) : diffAsc(i)
    if (Math.abs(d) >= 0.005) gaps.push({ between: [i, i + 1], missing: d })
  }
  return gaps
}
