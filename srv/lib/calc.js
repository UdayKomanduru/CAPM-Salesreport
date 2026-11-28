'use strict'
/**
 * Pure business rules (FSD 8.1, FR-05, FR-07). No I/O, so they are unit-testable.
 */

const OVERALL_STATUS = { A: 'Open', B: 'In Process', C: 'Completed' }
const DELIVERY_STATUS = { A: 'Not Delivered', B: 'Partially Delivered', C: 'Fully Delivered' }
const CREDIT_STATUS = { A: 'Approved', B: 'Blocked', D: 'Released' }
const ORDER_TYPES = { OR: 'Standard Order', CBFD: 'Cash Sales Free of Charge', RE: 'Returns' }

const num = v => (v === null || v === undefined || v === '' ? 0 : Number(v))
const round = (v, d) => Math.round((v + Number.EPSILON) * 10 ** d) / 10 ** d

/** Local calendar date (YYYY-MM-DD) in the server's system timezone. */
function today(now = new Date()) {
  if (process.env.NODE_ENV === 'test' && process.env.REPORT_TODAY) return process.env.REPORT_TODAY // deterministic tests only
  const p = n => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`
}

/**
 * Item-level calculations.
 * FR-05 / 8.1.1: OpenQuantity = max(0, Requested - CumulativeDelivered); rejected items -> 0, status Rejected.
 * FulfillmentPct = Delivered / Requested * 100, clamped to 0..100 for the progress indicator.
 */
function calcItem(item, deliveredQty) {
  const req = num(item.RequestedQuantity)
  const delivered = num(deliveredQty)
  const rejected = !!(item.SalesDocumentRjcnReason && String(item.SalesDocumentRjcnReason).trim())
  const open = rejected ? 0 : Math.max(0, round(req - delivered, 3))
  const pct = req > 0 ? Math.min(100, Math.max(0, round((delivered / req) * 100, 1))) : 0
  const net = num(item.NetAmount)
  const openNet = rejected || req <= 0 ? 0 : round(net * (open / req), 2)
  let statusText
  if (rejected) statusText = 'Rejected'
  else statusText = OVERALL_STATUS[item.SDProcessStatus] || ''
  const block = [item.DeliveryBlockReason, item.ItemBillingBlockReason].filter(b => b && String(b).trim())
  return {
    ...item,
    DeliveredQuantity: delivered,
    OpenQuantity: open,
    FulfillmentPct: rejected ? 0 : pct,
    OpenNetAmount: openNet,
    IsRejected: rejected,
    SDProcessStatusText: statusText,
    ItemBlockSummary: block.join(' / '),
    Criticality: rejected ? 0 : open === 0 ? 3 : delivered > 0 ? 2 : 0
  }
}

/** FR-07: row/field criticality. 1 = red, 2 = yellow, 3 = green, 0 = neutral. */
function calcHeader(h, items, now = new Date()) {
  const t = today(now)
  const deliveryStatus = h.OverallDeliveryStatus
  const creditBlocked = h.TotalCreditCheckStatus === 'B'
  // 8.1.2: overdue = RequestedDeliveryDate < today AND OverallDeliveryStatus != 'C'.
  // TC-03: an order whose lines are all rejected / fully delivered has nothing left to deliver -> not overdue.
  const hasOpenWork = !items.length || items.some(i => i.OpenQuantity > 0)
  const isOverdue = !!h.RequestedDeliveryDate && String(h.RequestedDeliveryDate) < t &&
    deliveryStatus !== 'C' && hasOpenWork
  const hasDeliveryBlock = !!(h.DeliveryBlockReason && String(h.DeliveryBlockReason).trim())
  const hasBillingBlock = !!(h.HeaderBillingBlockReason && String(h.HeaderBillingBlockReason).trim())

  let criticality = 3
  if (creditBlocked || isOverdue) criticality = 1
  else if (deliveryStatus === 'B' || hasDeliveryBlock) criticality = 2

  const open = round(items.reduce((s, i) => s + i.OpenNetAmount, 0), 2)
  const blocks = []
  if (hasDeliveryBlock) blocks.push(`Delivery: ${h.DeliveryBlockReason}`)
  if (hasBillingBlock) blocks.push(`Billing: ${h.HeaderBillingBlockReason}`)

  return {
    IsOverdue: isOverdue,
    OverallCriticality: criticality,
    CreditCriticality: creditBlocked ? 1 : 3,
    DeliveryCriticality: deliveryStatus === 'C' ? 3 : isOverdue ? 1 : deliveryStatus === 'B' ? 2 : 0,
    RequestedDeliveryDateCriticality: isOverdue ? 1 : 0,
    HeaderBlockSummary: blocks.join(' / '),
    // Numeric flags so KPI cards can be plain $apply sums (FR-02)
    OpenNetAmount: open,
    CreditBlockedCount: creditBlocked ? 1 : 0,
    OverdueCount: isOverdue ? 1 : 0,
    OrderTypeText: ORDER_TYPES[h.SalesOrderType] || '',
    OverallSDProcessStatusText: OVERALL_STATUS[h.OverallSDProcessStatus] || '',
    OverallDeliveryStatusText: DELIVERY_STATUS[deliveryStatus] || '',
    TotalCreditCheckStatusText: CREDIT_STATUS[h.TotalCreditCheckStatus] || ''
  }
}

module.exports = { calcItem, calcHeader, today, round, num, OVERALL_STATUS, DELIVERY_STATUS, CREDIT_STATUS }
