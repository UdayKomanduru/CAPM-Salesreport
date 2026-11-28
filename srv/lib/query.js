'use strict'
/**
 * CQN helpers for the federated SalesOrders read:
 *  - split a $filter into conjuncts that can be pushed to S/4HANA vs. ones evaluated in memory
 *  - a small CQN-expression evaluator for the in-memory part
 *  - guard for FSD 8.2 "filter range exceeds threshold"
 */

const isRef = t => t && typeof t === 'object' && Array.isArray(t.ref)
const refName = t => t.ref[t.ref.length - 1]

/** Split a token list on top-level `and` (a `between x and y` keeps its own `and`). */
function splitConjuncts(where = []) {
  const out = []
  let cur = []
  for (let i = 0; i < where.length; i++) {
    const t = where[i]
    if (t === 'between') { cur.push(t, where[++i], where[++i], where[++i]); continue } // between a and b
    if (typeof t === 'string' && t.toLowerCase() === 'and') { out.push(cur); cur = []; continue }
    cur.push(t)
  }
  if (cur.length) out.push(cur)
  return out
}

const joinConjuncts = parts => parts.flatMap((p, i) => (i ? ['and', ...p] : p))

/** All element names referenced in a token list (recursing into xpr/func/list). */
function refsOf(tokens, acc = new Set()) {
  for (const t of tokens || []) {
    if (!t || typeof t !== 'object') continue
    if (isRef(t)) acc.add(refName(t))
    if (t.xpr) refsOf(t.xpr, acc)
    if (t.args) refsOf(Array.isArray(t.args) ? t.args : Object.values(t.args), acc)
    if (t.list) refsOf(t.list, acc)
  }
  return acc
}

const hasFunc = tokens => (tokens || []).some(t => t && typeof t === 'object' && (t.func || (t.xpr && hasFunc(t.xpr))))

// ---------- in-memory evaluator ----------
function evaluate(tokens, row, raw = false) {
  let pos = 0
  const peek = () => tokens[pos]
  const kw = t => (typeof t === 'string' ? t.toLowerCase() : null)
  const eat = () => tokens[pos++]

  const operand = () => {
    const t = eat()
    if (kw(t) === 'not') return !operand()
    if (kw(t) === 'null') return null
    if (t === undefined) return undefined
    if (t.xpr) return evaluate(t.xpr, row, true)
    if (isRef(t)) return row[refName(t)]
    if ('val' in t) return t.val
    if (t.list) return t.list.map(x => ('val' in x ? x.val : x.xpr ? evaluate(x.xpr, row, true) : row[refName(x)]))
    if (t.func) return callFunc(t.func, (t.args || []).map(a => evaluate([a], row, true)))
    throw new Error(`Unsupported filter token ${JSON.stringify(t)}`)
  }
  const norm = v => (typeof v === 'string' ? v : v)
  const cmp = () => {
    const l = operand()
    const op = kw(peek())
    if (op === undefined || op === null || op === 'and' || op === 'or') return l
    eat()
    if (op === 'is') {
      let neg = false
      if (kw(peek()) === 'not') { eat(); neg = true }
      eat() // null
      return neg ? l !== null && l !== undefined : l === null || l === undefined
    }
    if (op === 'not') { // not in / not like / not between
      const inner = kw(eat())
      const r = inner === 'between' ? betweenRest(l) : inner === 'in' ? [].concat(operand()).includes(l)
        : inner === 'like' ? like(l, operand()) : false
      return !r
    }
    if (op === 'in') return [].concat(operand()).includes(l)
    if (op === 'like') return like(l, operand())
    if (op === 'between') return betweenRest(l)
    const r = operand()
    switch (op) {
      case '=': case '==': return l === r || (l == null && r == null)
      case '!=': case '<>': return !(l === r || (l == null && r == null))
      case '<': return l < r
      case '>': return l > r
      case '<=': return l <= r
      case '>=': return l >= r
      default: throw new Error(`Unsupported operator ${op}`)
    }
  }
  const betweenRest = l => { const a = operand(); eat(); const b = operand(); return l >= a && l <= b }
  const andExpr = () => { let v = cmp(); while (kw(peek()) === 'and') { eat(); const r = cmp(); v = v && r } return v }
  const orExpr = () => { let v = andExpr(); while (kw(peek()) === 'or') { eat(); const r = andExpr(); v = v || r } return v }
  const result = orExpr()
  return raw ? result : !!result
}

function like(v, pattern) {
  const re = new RegExp('^' + String(pattern).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.') + '$', 'i')
  return re.test(String(v ?? ''))
}

function callFunc(name, a) {
  const s = v => String(v ?? '').toLowerCase()
  switch (name.toLowerCase()) {
    case 'contains': return s(a[0]).includes(s(a[1]))
    case 'startswith': return s(a[0]).startsWith(s(a[1]))
    case 'endswith': return s(a[0]).endsWith(s(a[1]))
    case 'tolower': return s(a[0])
    case 'toupper': return String(a[0] ?? '').toUpperCase()
    default: throw new Error(`Unsupported filter function ${name}`)
  }
}

// ---------- 8.2 guard ----------
/**
 * Collect constraints on a field from AND-ed top-level conjuncts (flattening nested xpr of pure ANDs).
 * Returns { exact:Set, min, max }.
 */
function constraintsOn(where, field) {
  const res = { exact: [], min: null, max: null }
  const visit = tokens => {
    for (const conj of splitConjuncts(tokens)) {
      if (conj.length === 1 && conj[0].xpr) { visit(conj[0].xpr); continue }
      if (conj.length >= 3 && isRef(conj[0]) && refName(conj[0]) === field) {
        const op = typeof conj[1] === 'string' ? conj[1].toLowerCase() : conj[1]
        if (op === 'between') { upd(res, '>=', conj[2].val); upd(res, '<=', conj[4].val); continue }
        if (op === 'in' && conj[2].list) { res.exact.push(...conj[2].list.map(x => x.val)); continue }
        if (conj[2] && 'val' in conj[2]) upd(res, op, conj[2].val)
      }
    }
  }
  visit(where)
  return res
}
function upd(res, op, v) {
  if (v == null) return
  if (op === '=') res.exact.push(v)
  else if (op === '>=' || op === '>') res.min = res.min == null || v > res.min ? v : res.min
  else if (op === '<=' || op === '<') res.max = res.max == null || v < res.max ? v : res.max
}

const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000)

/** @returns true when the filter is selective enough (FSD 8.2: SalesOrder, SoldToParty or SalesOrderDate range <= 365d). */
function isSelective(where, maxDays = 365) {
  if (constraintsOn(where, 'SalesOrder').exact.length) return true
  if (constraintsOn(where, 'SoldToParty').exact.length) return true
  const d = constraintsOn(where, 'SalesOrderDate')
  if (d.exact.length) return true
  return d.min != null && d.max != null && daysBetween(d.min, d.max) <= maxDays && daysBetween(d.min, d.max) >= 0
}

module.exports = { splitConjuncts, joinConjuncts, refsOf, hasFunc, evaluate, isSelective, constraintsOn, isRef, refName }
