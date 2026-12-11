// Walks every per-line lab of ic-labs-lobflow.js (INS-2101 to INS-2610) the way a learner does: it performs the actions of the lab's steps
// through the REST API (an in-process copy on its own port, so nothing else is touched), and after each action it evaluates the lab's own
// step checks on the same data, like the Insurance Lab guide does in the browser. A lab passes when all its steps tick.
//
//   npm run check:lobflow-labs        (optional: ONLY=INS-2101,INS-2403)
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

process.env.PORT_INSURECORE = process.env.PORT_INSURECORE || '5199'
await import('./insurecore-api.mjs') // starts the API on PORT_INSURECORE; its data lives in globalThis.localStorage
const BASE = `http://localhost:${process.env.PORT_INSURECORE}/api/v1`
const ONLY = (process.env.ONLY || '').split(',').map((s) => s.trim()).filter(Boolean)
const DIR = new URL('../public/practice-site/insurecore/', import.meta.url)
const FILES = readFileSync(new URL('app.html', DIR), 'utf8').match(/src="([^"]+\.js)"/g).map((s) => s.slice(5, -1))
  .filter((f) => /^ic-(core|lob-|ext-policy|ext-claims\.js|lobflow-data|labs-lobflow)/.test(f))
const SRC = FILES.map((f) => [f, readFileSync(new URL(f, DIR), 'utf8')])

const pad = (n) => String(n).padStart(2, '0')
const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const today = () => isoOf(new Date())
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return isoOf(d) }
const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000)
const r2 = (n) => Math.round(n * 100) / 100

// ---- http
const tokens = {}
async function api(method, path, body, user) {
  const headers = { 'Content-Type': 'application/json' }
  if (user) headers.Authorization = 'Bearer ' + tokens[user]
  const res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  const text = await res.text()
  return { status: res.status, body: text ? JSON.parse(text) : null }
}
async function call(method, path, body, user, want) {
  const r = await api(method, path, body, user)
  if (r.status !== want) throw new Error(`${method} ${path} expected ${want}, got ${r.status} ${JSON.stringify(r.body?.error || r.body).slice(0, 300)}`)
  return r.body
}
async function reset() {
  await call('POST', '/reset', {}, null, 200)
  for (const u of ['agent1', 'uw1', 'adj1', 'sup1', 'bill1', 'admin1']) tokens[u] = (await call('POST', '/auth/login', { username: u, password: 'Test@123' }, null, 200)).token
}

// ---- a browser-like copy of the application on the API data, to run the checks of the labs
function browser(userName) {
  const store = {}
  for (const k of ['insurecore.db', 'insurecore.clock', 'insurecore.defects']) { const v = globalThis.localStorage.getItem(k); if (v != null) store[k] = v }
  const ctx = { console, Date, Math, JSON, localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v) }, removeItem: (k) => { delete store[k] } } }
  ctx.window = ctx
  vm.createContext(ctx)
  vm.runInContext(SRC[0][1], ctx, { filename: SRC[0][0] })
  const mmdd = (o) => { const d = new Date(); d.setDate(d.getDate() + o); return pad(d.getMonth() + 1) + '/' + pad(d.getDate()) + '/' + d.getFullYear() }
  ctx.ICLabKit = { mmdd, lower: (s) => String(s || '').trim().toLowerCase(), esc: (s) => s }
  for (const [f, s] of SRC.slice(1)) vm.runInContext(s, ctx, { filename: f })
  if (userName) { const r = ctx.IC.USERS[userName]; store['insurecore.user'] = JSON.stringify({ username: userName, name: r.name, role: r.role }) }
  return ctx
}
function labsOf() { return browser().ICLabs }

// ---- the actions of each template (the same order as the steps of the lab)
const STATE = { 1004: 'FL', 1002: 'CA' }
function subBody(L, qual) {
  const data = JSON.parse(JSON.stringify(L.api))
  if (qual) Object.assign(data.qualification, qual)
  data.policyInfo = { effectiveDate: today(), term: '12 Months', state: STATE[L.acct], paymentPlan: 'Monthly' }
  return { accountId: L.acct, product: L.product, data }
}
const issue = (L) => async (c) => {
  const s = await call('POST', '/submissions', subBody(L), 'agent1', 201)
  await call('POST', `/submissions/${s.id}/quote`, {}, 'agent1', 200)
  c.pol = (await call('POST', `/submissions/${s.id}/bind`, { issue: true }, 'agent1', 201)).number
}
const A = (user, fn) => ({ user, fn })
function actions(L, n, lab) {
  const N = L.numbers, P = () => {}
  const login = A('agent1', P), iss = A('agent1', issue(L))
  switch (n) {
    case '01': return [login,
      A('agent1', async (c) => { c.sub = (await call('POST', '/submissions', subBody(L, { [L.uwKey]: 'Yes' }), 'agent1', 201)).id }),
      A('agent1', async (c) => { const s = await call('POST', `/submissions/${c.sub}/quote`, {}, 'agent1', 200); c.key = s.underwritingIssues.find((i) => i.type === 'Block Bind').key }),
      A('agent1', async (c) => { await call('POST', `/submissions/${c.sub}/approval-requests`, { issueKey: c.key }, 'agent1', 201) }),
      A('uw1', async (c) => { await call('POST', `/submissions/${c.sub}/approvals`, { issueKey: c.key }, 'uw1', 201) }),
      A('agent1', async (c) => { await call('POST', `/submissions/${c.sub}/bind`, { issue: true }, 'agent1', 201) })]
    case '02': return [A('agent1', async () => { await call('PUT', '/clock', { offsetDays: lab.clock }, 'agent1', 200) }), iss,
      A('agent1', async (c) => { c.job = (await call('POST', `/policies/${c.pol}/renewals`, {}, 'agent1', 201)).id }),
      A('agent1', async (c) => { await call('POST', `/submissions/${c.job}/quote`, {}, 'agent1', 200) }),
      A('agent1', async (c) => { await call('POST', `/submissions/${c.job}/bind`, { issue: true }, 'agent1', 201) }),
      A('agent1', async () => { await call('PUT', '/clock', { offsetDays: 0 }, 'agent1', 200) })]
    case '03': return [login, iss,
      A('agent1', async (c) => { const p = await call('GET', `/policies/${c.pol}`, undefined, 'agent1', 200); await call('POST', `/policies/${c.pol}/non-renewals`, { reason: 'Loss experience', noticeDate: addDays(p.expirationDate, -60), comment: 'Loss ratio too high' }, 'agent1', 201) }),
      A('agent1', async (c) => { await call('DELETE', `/policies/${c.pol}/non-renewals`, undefined, 'agent1', 200) })]
    case '04': return [login, iss,
      A('bill1', async (c) => { await call('POST', `/policies/${c.pol}/payments`, { amount: N.down, method: 'Check', reference: '100234', receivedDate: today() }, 'bill1', 201) }),
      A('agent1', async (c) => { await call('POST', `/policies/${c.pol}/cancellations`, { reason: 'Insured request', source: 'Insured', date: today() }, 'agent1', 201) }),
      N.cancel.credit > 0 ? A('bill1', async (c) => { await call('POST', `/policies/${c.pol}/refunds`, { amount: N.cancel.credit, method: 'Check' }, 'bill1', 201) })
        : A('bill1', async (c) => { await call('POST', `/policies/${c.pol}/payments`, { amount: N.cancel.owed, method: 'Check', reference: '100235', receivedDate: today() }, 'bill1', 201) })]
    case '05': return [login, iss,
      A('agent1', async (c) => { await call('POST', `/policies/${c.pol}/cancellations`, { reason: 'Insured request', source: 'Insured', date: addDays(today(), 15) }, 'agent1', 201) }),
      A('agent1', async (c) => { await call('POST', `/policies/${c.pol}/cancellation-rescissions`, { reason: 'Insured changed their mind' }, 'agent1', 200) })]
    case '06': return [login, iss,
      A('agent1', async (c) => { await call('POST', `/policies/${c.pol}/cancellations`, { reason: 'Insured request', source: 'Insured', date: today() }, 'agent1', 201) }),
      A('bill1', async (c) => { const b = await call('GET', `/policies/${c.pol}/billing`, undefined, 'bill1', 200); await call('POST', `/policies/${c.pol}/payments`, { amount: b.totals.cancellationBalanceOwed, method: 'Check', reference: '445566', receivedDate: today() }, 'bill1', 201) }),
      A('agent1', async (c) => { c.np = (await call('POST', `/policies/${c.pol}/rewrites`, { type: 'Full Term' }, 'agent1', 201)).number }),
      A('uw1', async (c) => { await call('POST', `/policies/${c.np}/rewrite-decision`, { approved: true }, 'uw1', 200) })]
    case '07': return [login, iss,
      A('agent1', async (c) => { c.job = (await call('POST', `/policies/${c.pol}/changes`, { effectiveDate: today(), description: L.change.desc }, 'agent1', 201)).id }),
      A('agent1', async (c) => { await call('PATCH', `/submissions/${c.job}`, L.change.api, 'agent1', 200); await call('POST', `/submissions/${c.job}/quote`, {}, 'agent1', 200) }),
      A('agent1', async (c) => { await call('POST', `/submissions/${c.job}/bind`, {}, 'agent1', 200) })]
    case '08': return [login, iss,
      A('bill1', async (c) => { c.pay = (await call('POST', `/policies/${c.pol}/payments`, { amount: N.down, method: 'Check', reference: '100234', receivedDate: today() }, 'bill1', 201)).id }),
      A('bill1', async (c) => { await call('POST', `/policies/${c.pol}/payments/${c.pay}/reversal`, { reason: 'Insufficient funds' }, 'bill1', 200) }),
      A('bill1', async (c) => { await call('POST', `/policies/${c.pol}/payments`, { amount: N.returnedDue, method: 'ACH', reference: 'ACH123456', receivedDate: today() }, 'bill1', 201) })]
    case '09': return [login, iss,
      ...[7, 14, 44].map((d) => A('agent1', async () => { await call('PUT', '/clock', { offsetDays: d }, 'agent1', 200); await call('POST', '/billing/batch-runs', {}, 'admin1', 200) })),
      A('bill1', async (c) => { await call('POST', `/policies/${c.pol}/payments`, { amount: N.nonpay.owed, method: 'Check', reference: '100235', receivedDate: addDays(today(), 44) }, 'bill1', 201) }),
      A('bill1', async (c) => { await call('POST', `/policies/${c.pol}/reinstatement`, {}, 'bill1', 200) }),
      A('bill1', async () => { await call('PUT', '/clock', { offsetDays: 0 }, 'agent1', 200) })]
    case '10': return [login, iss, A('adj1', P),
      A('adj1', async (c) => { c.cl = (await call('POST', '/claims', { policyNumber: c.pol, lossDate: today(), location: 'Lab check site', description: 'Lab check claim', reportedBy: 'Insured', reporterName: 'Lab Reporter', ...L.claimApi }, 'adj1', 201)).number }),
      A('adj1', async (c) => { await call('PUT', `/claims/${c.cl}/exposures/1/reserve`, { amount: 5000, reason: 'Initial estimate' }, 'adj1', 200) }),
      A('adj1', async (c) => { await call('POST', `/claims/${c.cl}/exposures/1/payments`, { payee: L.claim.payee, type: 'Final', grossAmount: r2(L.claim.ded + 3000) }, 'adj1', 201) }),
      A('adj1', async (c) => { await call('POST', `/claims/${c.cl}/closure`, {}, 'adj1', 200) }),
      A('sup1', async (c) => { await call('POST', `/claims/${c.cl}/reopen`, { reason: 'New information received', explanation: 'A second invoice arrived', exposure: 1, additionalReserve: 1000 }, 'sup1', 200) })]
  }
  throw new Error('no actions for template ' + n)
}

// ---- walk one lab
async function walk(lab, L) {
  await reset()
  const n = String(+lab.key.slice(4) % 100).padStart(2, '0'), done = {}, ctx = {}
  const tick = (user) => {
    const b = browser(user), db = b.IC.load(), u = b.IC.currentUser(), l = b.ICLabs.find((x) => x.key === lab.key)
    for (let i = 0; i < l.steps.length; i++) {
      if (done[i]) continue
      const st = l.steps[i]
      let ok = false
      if (st.ask) ok = true // the learner answers the question (its right answer is checked elsewhere)
      else { try { ok = !!st.check(db, u) } catch (e) { ok = false } }
      if (!ok) break
      done[i] = true
    }
  }
  for (const a of actions(L, n, lab)) {
    try { await a.fn(ctx) } catch (e) { return { ok: false, msg: 'action failed: ' + e.message } }
    tick(a.user)
  }
  const missing = lab.steps.map((s, i) => (done[i] ? null : i + 1 + ' ' + s.title)).filter(Boolean)
  return missing.length ? { ok: false, msg: 'steps not ticked: ' + missing.join(' | ') } : { ok: true }
}

const LABS = labsOf(), LINES = browser().ICLobFlow.lines
let fails = 0
for (const lab of LABS.filter((l) => !ONLY.length || ONLY.includes(l.key))) {
  const r = await walk(lab, LINES.find((x) => x.code === lab.lob))
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${lab.key}  ${lab.title}${r.ok ? '' : '\n      ' + r.msg}`)
  if (!r.ok) fails++
}
// the "right" answer of every question must be inside the options
for (const lab of LABS) lab.steps.forEach((s, i) => { if (s.ask && !(s.right >= 0 && s.right < s.options.length)) { console.log(`FAIL  ${lab.key} step ${i + 1}: right answer out of range`); fails++ } })
console.log(fails ? `\n${fails} lab(s) failed` : `\nall ${LABS.length} labs pass`)
process.exit(fails ? 1 : 0)
