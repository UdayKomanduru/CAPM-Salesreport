'use strict'
const cds = require('@sap/cds')
const LOG = cds.log('sales-order-report')
const { calcItem, calcHeader } = require('./lib/calc')
const Q = require('./lib/query')

const MAX_ROWS = 50000      // FR-08 export ceiling
const PAGE = 5000           // remote page size for in-memory path
const IN_CHUNK = 50         // keys per `in (...)` remote call

// header fields that exist in S/4HANA A_SalesOrder (everything else is derived or BTP-local)
const REMOTE_HEADER = new Set([
  'SalesOrder', 'SalesOrderType', 'SalesOrganization', 'DistributionChannel', 'OrganizationDivision',
  'SoldToParty', 'PurchaseOrderByCustomer', 'SalesOrderDate', 'RequestedDeliveryDate', 'TotalNetAmount',
  'TransactionCurrency', 'OverallSDProcessStatus', 'OverallDeliveryStatus', 'TotalCreditCheckStatus',
  'DeliveryBlockReason', 'HeaderBillingBlockReason', 'CustomerPaymentTerms', 'IncotermsClassification',
  'IncotermsLocation1'
])
const REMOTE_ITEM = new Set([
  'SalesOrder', 'SalesOrderItem', 'Material', 'SalesOrderItemText', 'Plant', 'RequestedQuantity',
  'RequestedQuantityUnit', 'NetAmount', 'TransactionCurrency', 'SalesDocumentRjcnReason', 'DeliveryBlockReason',
  'ItemBillingBlockReason', 'SDProcessStatus'
])

module.exports = class SalesOrderReportService extends cds.ApplicationService {
  async init() {
    const so = await cds.connect.to('API_SALES_ORDER_SRV')
    const dl = await cds.connect.to('API_OUTBOUND_DELIVERY_SRV')
    const bp = await cds.connect.to('API_BUSINESS_PARTNER')
    const { OrderExtensions: Ext } = cds.entities('vaibe.salesreport')
    const { SalesOrders, SalesOrderItems, Customers } = this.entities
    const R = so.entities   // remote entities

    // ------------------------------------------------------------ remote access with FSD 8.2 error mapping
    const remote = async (srv, query) => {
      try { return await srv.run(query) } catch (e) {
        const status = e.status || e.statusCode || e.code
        const cid = cds.context?.id
        LOG.error('S/4HANA call failed', { correlationId: cid, status, message: e.message })
        if (status === 403 || e.reason?.status === 403) throw Object.assign(new Error('NO_ORG_AUTH'), { status: 403, code: 'NO_ORG_AUTH' })
        if (e.status && e.status < 500 && e.status >= 400) throw e   // genuine client error from S/4
        const unreachable = (typeof status === 'number' && status >= 500) ||
          /ECONN|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH|socket hang up|timeout|destination/i.test(`${e.code} ${e.message}`)
        if (!unreachable) throw e   // programming / data error: let CAP report it as 500
        cds.context?.http?.res?.set('Retry-After', '30')
        throw Object.assign(new Error('S4_UNREACHABLE'), { status: 502, code: 'S4_UNREACHABLE', args: [cid] })
      }
    }
    // translate thrown {code,args} into localised req.reject (messages.properties)
    const wrap = fn => async function (req, ...rest) {
      try { return await fn.call(this, req, ...rest) } catch (e) {
        if (e.code && e.status && !e.numericSeverity && /^[A-Z0-9_]+$/.test(e.code)) req.reject(e.status, e.code, e.args || [])
        throw e
      }
    }

    // ------------------------------------------------------------ helpers
    const chunks = (arr, n = IN_CHUNK) => { const o = []; for (let i = 0; i < arr.length; i += n) o.push(arr.slice(i, i + n)); return o }
    const fetchIn = async (srv, entity, field, ids, extraWhere) => {
      const out = []
      await Promise.all(chunks([...new Set(ids)]).map(async c => {
        const q = SELECT.from(entity).where({ [field]: { in: c } })
        if (extraWhere) q.where(extraWhere)
        out.push(...await remote(srv, q))
      }))
      return out
    }
    const whereOf = query => {
      const S = query.SELECT
      const parts = []
      for (const seg of S.from?.ref || []) if (seg && seg.where) parts.push(Q.splitConjuncts(seg.where))
      if (S.where) parts.push(Q.splitConjuncts(S.where))
      return Q.joinConjuncts(parts.flat().length ? parts.flat() : [])
    }
    const isAggregate = S => !!S.columns?.length && S.columns.some(c => c.func) && !S.columns.some(c => c.ref && !c.expand)

    /** Enrich S/4 header rows with items, deliveries, names, derived fields and BTP extensions. */
    const enrich = async (headers, withItems = true) => {
      if (!headers.length) return { rows: [], itemsBySO: new Map() }
      const ids = headers.map(h => h.SalesOrder)
      const [items, partners, deliveries, exts] = await Promise.all([
        fetchIn(so, R.A_SalesOrderItem, 'SalesOrder', ids),
        fetchIn(so, R.A_SalesOrderHeaderPartner, 'SalesOrder', ids, { PartnerFunction: { in: ['AG', 'WE', 'RE'] } }),
        fetchIn(dl, dl.entities.A_OutbDeliveryItem, 'ReferenceSDDocument', ids),
        cds.run(SELECT.from(Ext).where({ SalesOrder: { in: ids } }))
      ])
      const delivered = new Map()
      for (const d of deliveries) {
        const k = `${d.ReferenceSDDocument}/${d.ReferenceSDDocumentItem}`
        delivered.set(k, (delivered.get(k) || 0) + Number(d.ActualDeliveryQuantity || 0))
      }
      const custIds = [...new Set([...headers.map(h => h.SoldToParty), ...partners.map(p => p.Customer)].filter(Boolean))]
      const names = new Map((await fetchIn(bp, bp.entities.A_BusinessPartner, 'BusinessPartner', custIds)).map(b => [b.BusinessPartner, b.BusinessPartnerFullName]))
      const itemsBySO = new Map()
      for (const i of items) {
        const c = calcItem(i, delivered.get(`${i.SalesOrder}/${i.SalesOrderItem}`))
        if (!itemsBySO.has(i.SalesOrder)) itemsBySO.set(i.SalesOrder, [])
        itemsBySO.get(i.SalesOrder).push(c)
      }
      const partnerOf = (so_, fn) => partners.find(p => p.SalesOrder === so_ && p.PartnerFunction === fn)?.Customer
      const extBy = new Map(exts.map(e => [e.SalesOrder, e]))
      const canEdit = !!cds.context?.user?.is?.('SalesOrderExtension.Write') || !!cds.context?.user?.is?.('SalesOrderReport.Admin')
      const rows = headers.map(h => {
        const its = (itemsBySO.get(h.SalesOrder) || []).sort((a, b) => a.SalesOrderItem.localeCompare(b.SalesOrderItem))
        const e = extBy.get(h.SalesOrder)
        const shipTo = partnerOf(h.SalesOrder, 'WE'), billTo = partnerOf(h.SalesOrder, 'RE')
        return {
          ...h,
          TotalNetAmount: Number(h.TotalNetAmount),
          SoldToPartyName: names.get(h.SoldToParty) || null,
          ShipToParty: shipTo, ShipToPartyName: names.get(shipTo) || null,
          BillToParty: billTo, BillToPartyName: names.get(billTo) || null,
          ...calcHeader(h, its),
          IsEscalated: !!e?.IsEscalated,
          TargetDispatchDate: e?.TargetDispatchDate ?? null,
          FulfillmentNotes: e?.FulfillmentNotes ?? null,
          LastUpdatedBy: e?.modifiedBy ?? null,
          LastUpdatedAt: e?.modifiedAt ?? null,
          CanEdit: canEdit
        }
      })
      return { rows, itemsBySO }
    }

    const sortRows = (rows, orderBy) => {
      if (!orderBy?.length) return rows
      return rows.sort((a, b) => {
        for (const o of orderBy) {
          const f = Q.refName(o), dir = o.sort === 'desc' ? -1 : 1
          const x = a[f], y = b[f]
          if (x === y) continue
          if (x == null) return -dir
          if (y == null) return dir
          return (x < y ? -1 : 1) * dir
        }
        return 0
      })
    }

    const project = (rows, columns) => {
      if (!columns?.length || columns.some(c => c === '*')) return rows
      const refs = columns.filter(c => c.ref && !c.expand).map(c => c.ref[c.ref.length - 1])
      return rows.map(r => {
        const o = {}
        for (const k of refs) o[k] = r[k]
        for (const c of columns) if (c.expand) o[c.ref[0]] = r[c.ref[0]]
        return o
      })
    }

    // ------------------------------------------------------------ SalesOrders READ
    this.on('READ', SalesOrders, wrap(async function (req) {
      const S = req.query.SELECT
      const where = whereOf(req.query)

      // FSD 8.2 – reject unselective full-table scans
      if (!Q.isSelective(where)) req.reject(400, 'FILTER_TOO_BROAD')

      // split the $filter: pushed to S/4HANA vs evaluated here
      const conj = Q.splitConjuncts(where)
      const pushed = [], local = []
      let escalatedFilter = null
      for (const c of conj) {
        const refs = Q.refsOf(c)
        if (refs.size === 1 && refs.has('IsEscalated') && c.length === 3 && c[1] === '=' && 'val' in c[2]) {
          escalatedFilter = !!c[2].val; continue
        }
        if (!Q.hasFunc(c) && [...refs].every(r => REMOTE_HEADER.has(r))) pushed.push(c); else local.push(c)
      }
      if (escalatedFilter !== null) {
        const esc = (await cds.run(SELECT.from(Ext).columns('SalesOrder').where({ IsEscalated: true }))).map(r => r.SalesOrder)
        if (escalatedFilter) {
          if (!esc.length) return withCount([], 0, S)
          pushed.push([{ ref: ['SalesOrder'] }, 'in', { list: esc.map(val => ({ val })) }])
        } else if (esc.length) pushed.push([{ ref: ['SalesOrder'] }, 'not in', { list: esc.map(val => ({ val })) }])
      }

      const orderFields = (S.orderBy || []).map(o => Q.refName(o))
      const inMemory = local.length > 0 || isAggregate(S) || orderFields.some(f => !REMOTE_HEADER.has(f))
      const base = () => {
        const q = SELECT.from(R.A_SalesOrder)
        if (pushed.length) q.SELECT.where = Q.joinConjuncts(pushed)
        return q
      }

      // ---- pushdown path (8.1.3): $filter/$orderby/$top/$skip go to API_SALES_ORDER_SRV
      if (!inMemory) {
        const q = base()
        if (S.orderBy) q.SELECT.orderBy = S.orderBy
        if (S.limit) q.SELECT.limit = S.limit
        const headers = await remote(so, q)
        const { rows, itemsBySO } = await enrich(headers)
        if (S.columns?.some(c => c.expand && c.ref[0] === 'Items')) rows.forEach(r => (r.Items = itemsBySO.get(r.SalesOrder) || []))
        let total
        if (S.count) {
          const c = await remote(so, (() => { const cq = base(); cq.SELECT.columns = [{ func: 'count', args: ['*'], as: 'n' }]; return cq })())
          total = Number(c[0]?.n ?? rows.length)
        }
        return withCount(project(rows, S.columns), total, S)
      }

      // ---- in-memory path: fetch all remote matches (capped), evaluate the rest here
      const headers = []
      for (let skip = 0; headers.length < MAX_ROWS; skip += PAGE) {
        const q = base(); q.SELECT.limit = { rows: { val: PAGE }, offset: { val: skip } }
        q.SELECT.orderBy = [{ ref: ['SalesOrder'] }]
        const page = await remote(so, q)
        headers.push(...page)
        if (page.length < PAGE) break
      }
      const { rows: all } = await enrich(headers.slice(0, MAX_ROWS))
      const matched = local.length ? all.filter(r => Q.evaluate(Q.joinConjuncts(local), r)) : all

      if (isAggregate(S)) return aggregate(S, matched)

      sortRows(matched, S.orderBy)
      const off = Number(S.limit?.offset?.val ?? 0), n = S.limit?.rows?.val
      const page = n != null ? matched.slice(off, off + Number(n)) : matched.slice(off)
      return withCount(project(page, S.columns), matched.length, S)
    }))

    function withCount(rows, total, S) {
      if (S.count && total !== undefined) rows.$count = total
      return S.one ? rows[0] : rows
    }

    /** $apply=aggregate(...) support for the KPI cards (FR-02): sum/count/min/max/average over the filtered set. */
    function aggregate(S, rows) {
      const out = {}
      for (const c of S.columns) {
        const f = c.func.toLowerCase(), arg = c.args?.[0]
        const vals = arg === '*' || !arg?.ref ? rows : rows.map(r => r[arg.ref[arg.ref.length - 1]]).filter(v => v != null)
        const nums = arg?.ref ? vals.map(Number) : []
        out[c.as || f] =
          f === 'sum' ? nums.reduce((a, b) => a + b, 0) :
          f === 'count' ? vals.length :
          f === 'countdistinct' ? new Set(vals).size :
          f === 'min' ? Math.min(...nums) : f === 'max' ? Math.max(...nums) :
          f === 'average' || f === 'avg' ? (nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null) : null
      }
      return [out]
    }

    // ------------------------------------------------------------ SalesOrderItems READ (also SalesOrders(x)/Items)
    this.on('READ', SalesOrderItems, wrap(async function (req) {
      const S = req.query.SELECT
      const where = whereOf(req.query)
      if (!Q.constraintsOn(where, 'SalesOrder').exact.length) req.reject(400, 'FILTER_TOO_BROAD')
      const conj = Q.splitConjuncts(where)
      const pushed = conj.filter(c => !Q.hasFunc(c) && [...Q.refsOf(c)].every(r => REMOTE_ITEM.has(r)))
      const local = conj.filter(c => !pushed.includes(c))
      const q = SELECT.from(R.A_SalesOrderItem)
      if (pushed.length) q.SELECT.where = Q.joinConjuncts(pushed)
      const items = await remote(so, q)
      const ids = [...new Set(items.map(i => i.SalesOrder))]
      const deliveries = ids.length ? await fetchIn(dl, dl.entities.A_OutbDeliveryItem, 'ReferenceSDDocument', ids) : []
      const delivered = new Map()
      for (const d of deliveries) {
        const k = `${d.ReferenceSDDocument}/${d.ReferenceSDDocumentItem}`
        delivered.set(k, (delivered.get(k) || 0) + Number(d.ActualDeliveryQuantity || 0))
      }
      let rows = items.map(i => calcItem(i, delivered.get(`${i.SalesOrder}/${i.SalesOrderItem}`)))
      if (local.length) rows = rows.filter(r => Q.evaluate(Q.joinConjuncts(local), r))
      sortRows(rows, S.orderBy?.length ? S.orderBy : [{ ref: ['SalesOrderItem'] }])
      const total = rows.length
      const off = Number(S.limit?.offset?.val ?? 0), n = S.limit?.rows?.val
      if (n != null) rows = rows.slice(off, off + Number(n)); else rows = rows.slice(off)
      return withCount(project(rows, S.columns), total, S)
    }))

    // ------------------------------------------------------------ value help: customers via technical destination
    this.on('READ', Customers, req => remote(bp, req.query))

    // ------------------------------------------------------------ BTP extension writes (FR-06)
    const loadOrder = async soId => {
      const h = await remote(so, SELECT.one.from(R.A_SalesOrder).where({ SalesOrder: soId }))
      return h || null
    }
    const upsert = async (soId, data, ifModifiedAt) => {
      const cur = await cds.run(SELECT.one.from(Ext).where({ SalesOrder: soId }))
      if (cur) {
        if (ifModifiedAt && new Date(ifModifiedAt).getTime() !== new Date(cur.modifiedAt).getTime())
          throw Object.assign(new Error('EXT_CONFLICT'), { status: 412, code: 'EXT_CONFLICT' })
        await cds.run(UPDATE(Ext).set(data).where({ SalesOrder: soId }))
      } else {
        await cds.run(INSERT.into(Ext).entries({ SalesOrder: soId, IsEscalated: false, ...data }))
      }
    }
    const reread = async soId => {
      const h = await remote(so, SELECT.from(R.A_SalesOrder).where({ SalesOrder: soId }))
      const { rows } = await enrich(h)
      return rows[0]
    }
    const keyOf = req => req.params?.[0]?.SalesOrder ?? req.params?.[0]

    this.on('toggleEscalation', SalesOrders, wrap(async req => {
      const soId = keyOf(req)
      if (!await loadOrder(soId)) req.reject(404, 'ORDER_NOT_FOUND', [soId])
      const cur = await cds.run(SELECT.one.from(Ext).where({ SalesOrder: soId }))
      const data = { IsEscalated: !cur?.IsEscalated }
      if (req.data.notes) data.FulfillmentNotes = req.data.notes
      await upsert(soId, data)
      return reread(soId)
    }))

    this.on('updateFulfillment', SalesOrders, wrap(async req => {
      const soId = keyOf(req)
      if (!await loadOrder(soId)) req.reject(404, 'ORDER_NOT_FOUND', [soId])
      const { IsEscalated, TargetDispatchDate, FulfillmentNotes, LastUpdatedAt } = req.data
      const data = {}
      if (IsEscalated !== undefined && IsEscalated !== null) data.IsEscalated = IsEscalated
      if (TargetDispatchDate !== undefined) data.TargetDispatchDate = TargetDispatchDate
      if (FulfillmentNotes !== undefined) data.FulfillmentNotes = FulfillmentNotes
      await upsert(soId, data, LastUpdatedAt)
      return reread(soId)
    }))

    return super.init()
  }
}
