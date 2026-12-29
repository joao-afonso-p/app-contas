import { describe, expect, it } from 'vitest'
import { BPI_ROWS } from './statementFixture'
import { buildHistoryIndex, classifyLine, merchantKey, suggestCategory, suggestName, transferKey } from './statementRules'
import { parseStatementTable } from './statementParse'
import type { Transaction } from '../../types'

describe('classifyLine', () => {
  const t = parseStatementTable(BPI_ROWS)!
  const kinds = (k: string) => t.lines.filter((l) => classifyLine(l.description, t.holder) === k)

  it('reforço e mobilização da poupança são ignorados (nos dois sentidos)', () => {
    expect(kinds('savings')).toHaveLength(9)
  })

  it('transferências para o próprio titular são marcadas', () => {
    expect(kinds('own').map((l) => l.amount).sort((a, b) => a - b)).toEqual([-10900, -2950])
  })

  it('a transferência de 35 € para outra pessoa é um gasto normal', () => {
    const l = t.lines.find((x) => x.description.includes('MARIA B'))!
    expect(classifyLine(l.description, t.holder)).toBe('expense')
  })
})

describe('chaves e nomes', () => {
  it('compras com cartão: ignora a data, o terminal e o código', () => {
    expect(merchantKey('27/12 COMPRA ELEC 1265876/00 US 005APT PORTO')).toBe(merchantKey('03/01 COMPRA ELEC 9999999/00 US 005APT PORTO'))
    expect(suggestName('27/12 COMPRA ELEC 1265876/00 BRASAO COLISEU PORTO')).toBe('Brasao Coliseu Porto')
  })

  it('levantamentos e portagens têm nome próprio', () => {
    expect(suggestName('22/12 LEV. ATM ELEC 2076878/67 MarShopping - Ikea, P. 0 MATO')).toBe('Levantamento ATM')
    expect(suggestName('21/12 PAG. PORTAGEM/TELEF. PUBL. ELEC 1265876/61')).toBe('Portagem')
  })

  it('débitos diretos e serviços perdem o número de contrato', () => {
    expect(merchantKey('DD ENDESA ENERGIA 50251008327')).toBe('m|endesa energia')
    expect(merchantKey('PAGSERV CAMARA MUNICIPAL DA MAIA 930047729')).toBe('m|camara municipal da maia')
  })

  it('transferência: chave é IBAN + valor; o número da operação não conta', () => {
    const a = transferKey('TRF SEPA+ INST 384 P/ PT50000000000000000000002 MARIA B', -35)
    const b = transferKey('TRF SEPA+ INST 999 P/ PT50000000000000000000002 MARIA B', -35)
    expect(a).toBe(b)
    expect(a).not.toBe(transferKey('TRF SEPA+ INST 384 P/ PT50000000000000000000002 MARIA B', -36))
    expect(suggestName('TRF SEPA+ INST 384 P/ PT50000000000000000000002 MARIA B')).toBe('Transferência para Maria B')
  })
})

describe('suggestCategory', () => {
  const groups = [{ id: 'g-saude', name: 'Saúde' }, { id: 'g-sup', name: 'Supermercado' }, { id: 'g-lazer', name: 'Lazer' }]
  const tx = (description: string, amount: number, groupId?: string, nome = ''): Transaction => ({
    id: description, date: '2026-11-01', categoryId: '', amount, description, nome, repoePoupanca: false, reposto: false, planCategoryId: groupId,
  })
  const resolve = (t: Transaction) => ({ groupId: t.planCategoryId })

  it('mesmo comerciante já categorizado → sugere e reaproveita o nome', () => {
    const idx = buildHistoryIndex([tx('02/11 COMPRA ELEC 111/00 CAFE CENTRAL PORTO', 1.5, 'g-lazer', 'Café Central')], resolve)
    const s = suggestCategory({ description: '27/12 COMPRA ELEC 222/00 CAFE CENTRAL PORTO', amount: -2 }, idx, groups)
    expect(s).toMatchObject({ groupId: 'g-lazer', reason: 'historico', nome: 'Café Central' })
  })

  it('categorias diferentes no passado → não sugere', () => {
    const idx = buildHistoryIndex([
      tx('02/11 COMPRA ELEC 1/0 LOJA X PORTO', 5, 'g-lazer'),
      tx('03/11 COMPRA ELEC 1/0 LOJA X PORTO', 5, 'g-sup'),
    ], resolve)
    expect(suggestCategory({ description: '27/12 COMPRA ELEC 2/0 LOJA X PORTO', amount: -5 }, idx, groups)).toBeUndefined()
  })

  it('transferência só se o recetor e o valor forem iguais', () => {
    const idx = buildHistoryIndex([tx('TRF SEPA+ INST 1 P/ PT50000000000000000000003 CLARA F', 12.5, 'g-lazer')], resolve)
    expect(suggestCategory({ description: 'TRF SEPA+ INST 9 P/ PT50000000000000000000003 CLARA F', amount: -12.5 }, idx, groups)?.groupId).toBe('g-lazer')
    expect(suggestCategory({ description: 'TRF SEPA+ INST 9 P/ PT50000000000000000000003 CLARA F', amount: -20 }, idx, groups)).toBeUndefined()
  })

  it('óbvio (farmácia → Saúde) só com a categoria certa e sem ambiguidade', () => {
    const s = suggestCategory({ description: '10/12 COMPRA ELEC 1/0 FARMACIA CENTRAL PORTO', amount: -9 }, new Map(), groups)
    expect(s).toMatchObject({ groupId: 'g-saude', reason: 'obvio' })
    expect(suggestCategory({ description: '10/12 COMPRA ELEC 1/0 FARMACIA CENTRAL PORTO', amount: -9 }, new Map(), [{ id: 'x', name: 'Lazer' }])).toBeUndefined()
  })

  it('sem histórico nem óbvio → fica em branco', () => {
    expect(suggestCategory({ description: '27/12 COMPRA ELEC 1/0 US 005APT PORTO', amount: -50 }, new Map(), groups)).toBeUndefined()
  })
})
