import { describe, expect, it } from 'vitest'
import { BPI_ROWS } from './statementFixture'
import { balanceGaps, parseStatementTable } from './statementParse'

describe('parseStatementTable (extrato BPI)', () => {
  const t = parseStatementTable(BPI_ROWS)!

  it('encontra o cabeçalho, o titular e todas as linhas', () => {
    expect(t).not.toBeNull()
    expect(t.holder).toBe('ANA SOUSA PINTO')
    expect(t.lines).toHaveLength(30)
  })

  it('usa a data do movimento, não a data valor nem a da descrição', () => {
    const us = t.lines.find((l) => l.description.includes('US 005APT'))!
    expect(us.date).toBe('2026-12-29') // a descrição diz 27/12
    const maria = t.lines.find((l) => l.description.includes('MARIA B'))!
    expect(maria.date).toBe('2026-12-28') // data valor: 27-12
    expect(maria.amount).toBe(-35)
  })

  it('o saldo bate de linha para linha (nenhum movimento em falta)', () => {
    expect(t.gaps).toEqual([])
  })

  it('deteta uma linha em falta através do saldo', () => {
    const lines = t.lines.filter((l) => !l.description.includes('MARIA B'))
    const gaps = balanceGaps(lines)
    expect(gaps).toHaveLength(1)
    expect(gaps[0].missing).toBe(-35)
  })

  it('devolve null se não parecer um extrato', () => {
    expect(parseStatementTable([['a', 'b'], [1, 2]])).toBeNull()
  })
})
