process.env.NODE_ENV = 'test'
process.env.REPORT_TODAY = '2026-11-28'
const cds = require('@sap/cds')
const { GET, POST, PATCH, axios, test: t } = cds.test('serve', 'all', '--with-mocks', '--in-memory')
const BASE = '/odata/v4/sales-order-report'
const as = u => ({ auth: { username: u, password: u } })
const RANGE = '$filter=SalesOrderDate ge 2026-01-01 and SalesOrderDate le 2026-12-31'
const ids = r => r.data.value.map(x => x.SalesOrder)

beforeAll(() => { axios.defaults.validateStatus = () => true })
beforeEach(() => t.data.reset())

describe('FR-01/03 list report', () => {
  test('TC-01 filter by org + date range, count matches', async () => {
    const r = await GET(`${BASE}/SalesOrders?${RANGE} and SalesOrganization eq '1000'&$count=true&$select=SalesOrder`, as('alice'))
    expect(r.status).toBe(200)
    expect(r.data['@odata.count']).toBe(6)
    expect(ids(r)).not.toContain('0000000006')
  })
  test('TC-01 KPI cards via $apply reflect filtered set', async () => {
    const r = await GET(`${BASE}/SalesOrders?$apply=filter(SalesOrganization eq '1000' and SalesOrderDate ge 2026-01-01 and SalesOrderDate le 2026-12-31)/aggregate(TotalNetAmount with sum as Total,OpenNetAmount with sum as Open,CreditBlockedCount with sum as Credit,OverdueCount with sum as Overdue)`, as('alice'))
    expect(r.status).toBe(200)
    expect(r.data.value[0]).toEqual({ Total: 10300, Open: 8300, Credit: 1, Overdue: 1 })
  })
  test('pushdown paging: $top/$skip/$orderby on S/4 fields', async () => {
    const r = await GET(`${BASE}/SalesOrders?${RANGE}&$orderby=SalesOrder desc&$top=2&$skip=1&$select=SalesOrder`, as('alice'))
    expect(ids(r)).toEqual(['0000000006', '0000000005'])
  })
  test('PO number substring is case-insensitive', async () => {
    const r = await GET(`${BASE}/SalesOrders?${RANGE} and contains(PurchaseOrderByCustomer,'BETA')&$select=SalesOrder`, as('alice'))
    expect(ids(r)).toEqual(['0000000003', '0000000004'])
  })
  test('escalated-only filter uses BTP table', async () => {
    const r = await GET(`${BASE}/SalesOrders?${RANGE} and IsEscalated eq true&$select=SalesOrder`, as('alice'))
    expect(ids(r)).toEqual(['0000000005'])
    const n = await GET(`${BASE}/SalesOrders?${RANGE} and IsEscalated eq false&$select=SalesOrder`, as('alice'))
    expect(ids(n)).not.toContain('0000000005')
    expect(ids(n)).toHaveLength(6)
  })
  test('sort on derived field falls back to in-memory with paging', async () => {
    const r = await GET(`${BASE}/SalesOrders?${RANGE}&$orderby=OpenNetAmount desc&$top=2&$select=SalesOrder`, as('alice'))
    expect(ids(r)).toEqual(['0000000002', '0000000005'])
  })
})

describe('FR-04/05/07 object page', () => {
  test('TC-02 item calc: delivered 40, open 60, 40%', async () => {
    const r = await GET(`${BASE}/SalesOrders('0000000001')/Items?$orderby=SalesOrderItem`, as('alice'))
    expect(r.data.value[0]).toMatchObject({ DeliveredQuantity: 40, OpenQuantity: 60, FulfillmentPct: 40 })
  })
  test('TC-03 rejected item: open 0, Rejected, order not overdue', async () => {
    const i = await GET(`${BASE}/SalesOrders('0000000003')/Items`, as('alice'))
    expect(i.data.value[0]).toMatchObject({ OpenQuantity: 0, SDProcessStatusText: 'Rejected' })
    const h = await GET(`${BASE}/SalesOrders('0000000003')`, as('alice'))
    expect(h.data.IsOverdue).toBe(false)
  })
  test('TC-04 credit blocked -> red criticality + KPI count', async () => {
    const h = await GET(`${BASE}/SalesOrders('0000000003')`, as('alice'))
    expect(h.data).toMatchObject({ CreditCriticality: 1, OverallCriticality: 1, CreditBlockedCount: 1, TotalCreditCheckStatusText: 'Blocked' })
  })
  test('overdue order is red; delivery-blocked order is yellow; completed is green', async () => {
    const g = async id => (await GET(`${BASE}/SalesOrders('${id}')`, as('alice'))).data
    expect(await g('0000000001')).toMatchObject({ IsOverdue: true, OverallCriticality: 1 })
    expect(await g('0000000005')).toMatchObject({ OverallCriticality: 2, HeaderBlockSummary: 'Delivery: 02' })
    expect(await g('0000000004')).toMatchObject({ OverallCriticality: 3 })
  })
  test('partner names and expand Items', async () => {
    const r = await GET(`${BASE}/SalesOrders('0000000001')?$expand=Items`, as('alice'))
    expect(r.data).toMatchObject({ SoldToPartyName: 'Alpha Industries GmbH', ShipToParty: '1000001' })
    expect(r.data.Items).toHaveLength(2)
  })
})

describe('FR-06 BTP extension', () => {
  test('TC-05 coordinator toggles escalation + notes; persists', async () => {
    const r = await POST(`${BASE}/SalesOrders('0000000002')/SalesOrderReportService.toggleEscalation`, { notes: 'Call customer' }, as('bob'))
    expect(r.status).toBe(200)
    expect(r.data).toMatchObject({ IsEscalated: true, FulfillmentNotes: 'Call customer', LastUpdatedBy: 'bob' })
    const g = await GET(`${BASE}/SalesOrders('0000000002')`, as('bob'))
    expect(g.data).toMatchObject({ IsEscalated: true, FulfillmentNotes: 'Call customer' })
  })
  test('updateFulfillment sets dispatch date; stale token -> 412 with localized message', async () => {
    const a = await POST(`${BASE}/SalesOrders('0000000005')/SalesOrderReportService.updateFulfillment`, { FulfillmentNotes: 'v2' }, as('bob'))
    expect(a.status).toBe(200)
    const b = await POST(`${BASE}/SalesOrders('0000000005')/SalesOrderReportService.updateFulfillment`,
      { FulfillmentNotes: 'v3', LastUpdatedAt: '2000-01-01T00:00:00Z' }, as('bob'))
    expect(b.status).toBe(412)
    expect(b.data.error.message).toMatch(/updated by another user/)
  })
  test('TC-06 viewer cannot write: action and PATCH -> 403', async () => {
    const a = await POST(`${BASE}/SalesOrders('0000000002')/SalesOrderReportService.toggleEscalation`, {}, as('carol'))
    expect(a.status).toBe(403)
    const p = await PATCH(`${BASE}/OrderExtensions('0000000005')`, { FulfillmentNotes: 'x' }, as('carol'))
    expect(p.status).toBe(403)
  })
  test('viewer can read, CanEdit=false; coordinator CanEdit=true', async () => {
    expect((await GET(`${BASE}/SalesOrders('0000000001')`, as('carol'))).data.CanEdit).toBe(false)
    expect((await GET(`${BASE}/SalesOrders('0000000001')`, as('bob'))).data.CanEdit).toBe(true)
  })
  test('PATCH with stale ETag -> 412', async () => {
    const g = await GET(`${BASE}/OrderExtensions('0000000005')`, as('bob'))
    const ok = await PATCH(`${BASE}/OrderExtensions('0000000005')`, { FulfillmentNotes: 'A' }, { ...as('bob'), headers: { 'If-Match': g.data['@odata.etag'] } })
    expect(ok.status).toBe(200)
    const stale = await PATCH(`${BASE}/OrderExtensions('0000000005')`, { FulfillmentNotes: 'B' }, { ...as('bob'), headers: { 'If-Match': g.data['@odata.etag'] } })
    expect(stale.status).toBe(412)
  })
})

describe('security / errors', () => {
  test('unauthenticated -> 401, no role -> 403', async () => {
    expect((await GET(`${BASE}/SalesOrders?${RANGE}`)).status).toBe(401)
    expect((await GET(`${BASE}/SalesOrders?${RANGE}`, as('dave'))).status).toBe(403)
  })
  test('8.2 unselective filter rejected with user message', async () => {
    const r = await GET(`${BASE}/SalesOrders?$filter=SalesOrganization eq '1000'`, as('alice'))
    expect(r.status).toBe(400)
    expect(r.data.error.message).toMatch(/narrow your search/)
    const wide = await GET(`${BASE}/SalesOrders?$filter=SalesOrderDate ge 2024-01-01 and SalesOrderDate le 2026-12-31`, as('alice'))
    expect(wide.status).toBe(400)
  })
  test('TC-07 user authorised only for org 1000 gets nothing for org 2000', async () => {
    const r = await GET(`${BASE}/SalesOrders?${RANGE} and SalesOrganization eq '2000'&$select=SalesOrder`, as('bob'))
    expect(r.status).toBe(200)
    expect(r.data.value).toEqual([])
    const ok = await GET(`${BASE}/SalesOrders?${RANGE} and SalesOrganization eq '2000'&$select=SalesOrder`, as('alice'))
    expect(ids(ok)).toEqual(['0000000006'])
  })
  test('German message bundle', async () => {
    const r = await GET(`${BASE}/SalesOrders`, { ...as('alice'), headers: { 'Accept-Language': 'de' } })
    expect(r.data.error.message).toMatch(/schränken Sie/)
  })
  test('value help: customers via technical destination', async () => {
    const r = await GET(`${BASE}/Customers?$top=10`, as('carol'))
    expect(r.data.value.length).toBeGreaterThan(0)
  })
})
