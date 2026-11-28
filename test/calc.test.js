const { calcItem, calcHeader } = require('../srv/lib/calc')
const Q = require('../srv/lib/query')

describe('calcItem (FR-05, 8.1.1)', () => {
  test('TC-02 open = 60, fulfilment 40%', () => {
    const r = calcItem({ RequestedQuantity: 100, NetAmount: 1000 }, 40)
    expect(r).toMatchObject({ DeliveredQuantity: 40, OpenQuantity: 60, FulfillmentPct: 40, OpenNetAmount: 600 })
  })
  test('TC-03 rejected item: open 0, status Rejected', () => {
    const r = calcItem({ RequestedQuantity: 50, SalesDocumentRjcnReason: '01', NetAmount: 500 }, 0)
    expect(r).toMatchObject({ OpenQuantity: 0, SDProcessStatusText: 'Rejected', OpenNetAmount: 0 })
  })
  test('over-delivery never gives negative open qty and caps pct at 100', () => {
    const r = calcItem({ RequestedQuantity: 10 }, 12)
    expect(r.OpenQuantity).toBe(0); expect(r.FulfillmentPct).toBe(100)
  })
})

describe('calcHeader (FR-07, 8.1.2)', () => {
  const now = new Date('2026-11-28T10:00:00')
  const open = [{ OpenQuantity: 5, OpenNetAmount: 10 }]
  test('overdue -> red', () => {
    const r = calcHeader({ RequestedDeliveryDate: '2026-11-20', OverallDeliveryStatus: 'A' }, open, now)
    expect(r).toMatchObject({ IsOverdue: true, OverallCriticality: 1 })
  })
  test('completed delivery is never overdue -> green', () => {
    const r = calcHeader({ RequestedDeliveryDate: '2026-11-20', OverallDeliveryStatus: 'C' }, [], now)
    expect(r).toMatchObject({ IsOverdue: false, OverallCriticality: 3 })
  })
  test('credit blocked -> red', () => {
    expect(calcHeader({ TotalCreditCheckStatus: 'B', OverallDeliveryStatus: 'A' }, open, now).OverallCriticality).toBe(1)
  })
  test('partially delivered or delivery block -> yellow', () => {
    expect(calcHeader({ OverallDeliveryStatus: 'B', RequestedDeliveryDate: '2027-01-01' }, open, now).OverallCriticality).toBe(2)
    expect(calcHeader({ OverallDeliveryStatus: 'A', DeliveryBlockReason: '02', RequestedDeliveryDate: '2027-01-01' }, open, now).OverallCriticality).toBe(2)
  })
  test('all lines rejected -> not overdue (TC-03)', () => {
    const r = calcHeader({ RequestedDeliveryDate: '2026-11-20', OverallDeliveryStatus: 'A' }, [{ OpenQuantity: 0, OpenNetAmount: 0 }], now)
    expect(r.IsOverdue).toBe(false)
  })
})

describe('query helpers', () => {
  const D = [{ ref: ['SalesOrderDate'] }, '>=', { val: '2026-01-01' }, 'and', { ref: ['SalesOrderDate'] }, '<=', { val: '2026-12-31' }]
  test('selective filter accepted: date range <= 365d', () => expect(Q.isSelective(D)).toBe(true))
  test('range > 365d rejected', () =>
    expect(Q.isSelective([{ ref: ['SalesOrderDate'] }, '>=', { val: '2020-01-01' }, 'and', { ref: ['SalesOrderDate'] }, '<=', { val: '2026-12-31' }])).toBe(false))
  test('no filter rejected; sold-to or order number accepted', () => {
    expect(Q.isSelective([])).toBe(false)
    expect(Q.isSelective([{ ref: ['SoldToParty'] }, '=', { val: '1' }])).toBe(true)
    expect(Q.isSelective([{ ref: ['SalesOrder'] }, '=', { val: '1' }])).toBe(true)
  })
  test('contains is case-insensitive', () =>
    expect(Q.evaluate([{ func: 'contains', args: [{ ref: ['P'] }, { val: 'beta' }] }], { P: 'PO-BETA-1' })).toBe(true))
  test('in / or / not in', () => {
    const w = [{ xpr: [{ ref: ['A'] }, '=', { val: 1 }, 'or', { ref: ['A'] }, '=', { val: 2 }] }, 'and', { ref: ['B'] }, 'not', 'in', { list: [{ val: 'x' }] }]
    expect(Q.evaluate(w, { A: 2, B: 'y' })).toBe(true)
    expect(Q.evaluate(w, { A: 3, B: 'y' })).toBe(false)
    expect(Q.evaluate(w, { A: 2, B: 'x' })).toBe(false)
  })
})
