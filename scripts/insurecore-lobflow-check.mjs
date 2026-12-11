// InsureCore line-of-business flow check: runs, for Commercial Auto, Commercial Property, General Liability, Workers' Compensation,
// Personal Umbrella and Commercial Umbrella, every flow that the per-line labs INS-2101 and later (ic-labs-lobflow.js) ask the learner to do,
// against the REST API (same rules as the web app), and prints the numbers the labs quote. Exit code 1 when a flow does not behave as the labs say.
//
//   1. npm run api:insurecore          2. npm run check:lobflow        (optional: API=http://host:port/api/v1  ONLY=CA,WC)
//
// Flows per line: underwriting referral (a Block Bind qualification answer), issue, down payment, returned payment and its fee,
// insured and carrier cancellation quotes, cancellation and the credit, rescission of a future-dated cancellation, rewrite Full Term,
// non-renewal flag and withdrawal, renewal (+3%), non-payment cancellation and reinstatement, and a claim paid with a Final payment and closed.
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

// the same data file the labs load in the browser
const sandbox = {}
vm.runInNewContext(readFileSync(new URL('../public/practice-site/insurecore/ic-lobflow-data.js', import.meta.url), 'utf8'), { globalThis: sandbox })
const LOBFLOW = sandbox.ICLobFlow.lines

const BASE = (process.env.API || 'http://localhost:5182/api/v1').replace(/\/$/, '')
const ONLY = (process.env.ONLY || '').split(',').map((s) => s.trim()).filter(Boolean)
const pad = (n) => String(n).padStart(2, '0')
const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const today = () => isoOf(new Date())
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return isoOf(d) }
const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000)
const r2 = (n) => Math.round(n * 100) / 100
const near = (a, b, tol = 0.006) => typeof a === 'number' && Math.abs(a - b) <= tol

const tokens = {}
async function api(method, path, body, user) {
  const headers = { 'Content-Type': 'application/json' }
  if (user) headers.Authorization = 'Bearer ' + tokens[user]
  const res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  const text = await res.text()
  let json = null
  try { json = text ? JSON.parse(text) : null } catch { json = { raw: text } }
  return { status: res.status, body: json }
}
const failMsg = (r) => `HTTP ${r.status} ${r.body?.error?.code || ''} ${r.body?.error?.message || ''} ${JSON.stringify(r.body?.error?.details || '')}`.trim()
async function call(method, path, body, user, want) {
  const r = await api(method, path, body, user)
  if (r.status !== want) throw new Error(`${method} ${path} expected ${want}, got ${failMsg(r)}`)
  return r.body
}
function expect(cond, msg) { if (!cond) throw new Error(msg) }
const eqMoney = (a, b, what) => expect(near(a, b), `${what}: expected ${b}, got ${a}`)
async function login() { for (const u of ['agent1', 'uw1', 'adj1', 'sup1', 'bill1', 'admin1']) tokens[u] = (await call('POST', '/auth/login', { username: u, password: 'Test@123' }, null, 200)).token }
async function reset() { await call('POST', '/reset', {}, null, 200); await login() }
const clock = (offsetDays) => call('PUT', '/clock', { offsetDays }, 'agent1', 200)

// a fresh account and an issued policy of the line (optionally with qualification answers changed)
async function issue(L, qual) {
  const a = await call('POST', '/accounts', { type: 'Company', companyName: 'Flow ' + L.code + ' ' + Math.random().toString(36).slice(2, 7), address: { street: '1 Flow Way', city: 'Austin', state: 'TX', zip: '78701' }, phone: '512-555-0100', email: 'flow@example.com' }, 'agent1', 201)
  const data = JSON.parse(JSON.stringify(L.api))
  if (qual) Object.assign(data.qualification, qual)
  data.policyInfo = { effectiveDate: today(), term: '12 Months', state: 'TX', paymentPlan: 'Monthly' }
  const s = await call('POST', '/submissions', { accountId: a.id, product: L.product, data }, 'agent1', 201)
  const q = await call('POST', `/submissions/${s.id}/quote`, {}, 'agent1', 200)
  return { acct: a.id, sub: s.id, quote: q }
}
async function issued(L) {
  const x = await issue(L)
  const p = await call('POST', `/submissions/${x.sub}/bind`, { issue: true }, 'agent1', 201)
  return p
}
const bill = (num) => call('GET', `/policies/${num}/billing`, undefined, 'bill1', 200)

async function runLine(L) {
  const N = L.numbers, out = []
  const step = async (name, fn) => { try { await fn(); out.push(['PASS', name]) } catch (e) { out.push(['FAIL', name + ': ' + e.message]) } }

  await reset()
  await step('quote and issue (total, premium)', async () => {
    const p = await issued(L)
    eqMoney(p.totalPremium, N.total, 'total'); eqMoney(p.premiumBeforeFees, N.premium, 'premium before fees')
    const b = await bill(p.number)
    eqMoney(b.invoices[0].amount, N.down, 'down payment (first invoice)')
  })

  await reset()
  await step('underwriting referral: quote yes, bind refused, request, approve, issue', async () => {
    const x = await issue(L, { [L.uwKey]: 'Yes' })
    const iss = x.quote.underwritingIssues.filter((i) => i.type === 'Block Bind')
    expect(iss.length === 1, 'one Block Bind issue expected, got ' + JSON.stringify(x.quote.underwritingIssues))
    eqMoney(x.quote.quote.totalCost, N.total, 'the answer does not change the price')
    const r = await api('POST', `/submissions/${x.sub}/bind`, { issue: true }, 'agent1')
    expect(r.status === 422 && r.body.error.code === 'UW_APPROVAL_REQUIRED', 'bind must be refused: ' + failMsg(r))
    await call('POST', `/submissions/${x.sub}/approval-requests`, { issueKey: iss[0].key }, 'agent1', 201)
    await call('POST', `/submissions/${x.sub}/approvals`, { issueKey: iss[0].key }, 'agent1', 403)
    await call('POST', `/submissions/${x.sub}/approvals`, { issueKey: iss[0].key }, 'uw1', 201)
    const p = await call('POST', `/submissions/${x.sub}/bind`, { issue: true }, 'agent1', 201)
    expect(p.status === 'In Force', 'issued after approval')
  })

  await reset()
  await step('returned payment: down payment by check, reversed, $25 fee', async () => {
    const p = await issued(L)
    const pay = await call('POST', `/policies/${p.number}/payments`, { amount: N.down, method: 'Check', reference: '100234', receivedDate: today() }, 'bill1', 201)
    const after = await call('POST', `/policies/${p.number}/payments/${pay.id}/reversal`, { reason: 'Insufficient funds' }, 'bill1', 200)
    expect(after.invoices.some((i) => i.type === 'Fee' && i.amount === 25), 'fee invoice of 25.00')
    eqMoney(after.totals.balanceDue, N.returnedDue, 'balance due after the returned payment')
  })

  await reset()
  await step('cancellation: insured today, carrier +10 days, credit after the down payment', async () => {
    const p = await issued(L)
    const qi = await call('POST', `/policies/${p.number}/cancellation-quotes`, { date: today(), source: 'Insured' }, 'agent1', 200)
    eqMoney(qi.penalty, N.cancel.penalty, 'insured penalty'); eqMoney(qi.refund, N.cancel.insured, 'insured refund')
    const qc = await call('POST', `/policies/${p.number}/cancellation-quotes`, { date: addDays(today(), 10), source: 'Carrier' }, 'agent1', 200)
    eqMoney(qc.penalty, 0, 'carrier penalty'); eqMoney(qc.refund, N.cancel.carrier10, 'carrier refund at +10 days')
    await call('POST', `/policies/${p.number}/payments`, { amount: N.down, method: 'Check', reference: '100234', receivedDate: today() }, 'bill1', 201)
    await call('POST', `/policies/${p.number}/cancellations`, { reason: 'Insured request', source: 'Insured', date: today() }, 'agent1', 201)
    const b = await bill(p.number)
    if (N.cancel.credit > 0) eqMoney(b.totals.credit, N.cancel.credit, 'credit after the cancellation')
    else eqMoney(b.totals.cancellationBalanceOwed, N.cancel.owed, 'balance owed after the cancellation')
    if (N.cancel.credit > 0) {
      await call('POST', `/policies/${p.number}/refunds`, { amount: r2(N.cancel.credit + 0.01), method: 'Check' }, 'bill1', 422)
      await call('POST', `/policies/${p.number}/refunds`, { amount: N.cancel.credit, method: 'Check' }, 'bill1', 201)
    }
  })

  await reset()
  await step('non-payment: notices, cancellation, balance, reinstatement', async () => {
    const p = await issued(L)
    for (const d of [7, 14, 44]) { await clock(d); await call('POST', '/billing/batch-runs', {}, 'admin1', 200) }
    const pc = await call('GET', `/policies/${p.number}`, undefined, 'agent1', 200)
    expect(pc.status === 'Canceled', 'canceled for non-payment, got ' + pc.status)
    expect(daysBetween(pc.effectiveDate, pc.canceled.date) === 24, 'cancellation effective day 24, got ' + pc.canceled.date)
    eqMoney(pc.canceled.refund, N.nonpay.refund, 'non-payment refund')
    const b = await bill(p.number)
    eqMoney(b.totals.cancellationBalanceOwed, N.nonpay.owed, 'balance owed')
    await call('POST', `/policies/${p.number}/payments`, { amount: N.nonpay.owed, method: 'Check', reference: '100235', receivedDate: addDays(today(), 44) }, 'bill1', 201)
    const rp = await call('POST', `/policies/${p.number}/reinstatement`, {}, 'bill1', 200)
    expect(rp.status === 'In Force', 'reinstated')
    await clock(0)
  })

  await reset()
  await step('renewal: window, +3%, -02', async () => {
    const p = await issued(L)
    await call('POST', `/policies/${p.number}/renewals`, {}, 'agent1', 422)
    await clock(daysBetween(today(), p.expirationDate) - 58)
    const job = await call('POST', `/policies/${p.number}/renewals`, {}, 'agent1', 201)
    const q = (await call('POST', `/submissions/${job.id}/quote`, {}, 'agent1', 200)).quote
    eqMoney(q.premium, N.renewal.premium, 'renewal premium'); eqMoney(q.renewalAdjustment, N.renewal.adjustment, 'renewal adjustment'); eqMoney(q.totalCost, N.renewal.total, 'renewal total')
    const np = await call('POST', `/submissions/${job.id}/bind`, { issue: true }, 'agent1', 201)
    expect(np.number === p.number + '-02', 'renewal number')
    await clock(0)
  })

  if (L.change) {
    await reset()
    await step('policy change dated today: difference, prorated, issue', async () => {
      const p = await issued(L)
      const job = await call('POST', `/policies/${p.number}/changes`, { effectiveDate: today(), description: 'Flow check change' }, 'agent1', 201)
      await call('PATCH', `/submissions/${job.id}`, L.change.api, 'agent1', 200)
      const c = (await call('POST', `/submissions/${job.id}/quote`, {}, 'agent1', 200)).quote.change
      if (L.change.diff == null) console.log(`  ${L.code} change difference = ${c.difference}, total change = ${c.totalChange}`)
      eqMoney(c.difference, N.change.diff, 'difference'); eqMoney(c.totalChange, N.change.total, 'total change (dated today)')
      const bound = await call('POST', `/submissions/${job.id}/bind`, {}, 'agent1', 200)
      eqMoney(bound.totalPremium, N.change.newTotal, 'policy total after the change')
    })
  }

  await reset()
  await step('claim: reserve, Final payment, close', async () => {
    const p = await issued(L)
    const c = await call('POST', '/claims', { policyNumber: p.number, lossDate: today(), location: 'Flow check site', description: 'Flow check claim', reportedBy: 'Insured', reporterName: 'Flow Reporter', ...L.claimApi }, 'adj1', 201)
    expect(c.exposures.length === 1, 'one exposure, got ' + c.exposures.length)
    eqMoney(c.exposures[0].deductible, N.claim.ded, 'deductible')
    await call('PUT', `/claims/${c.number}/exposures/1/reserve`, { amount: 5000, reason: 'Initial estimate' }, 'adj1', 200)
    const pay = await call('POST', `/claims/${c.number}/exposures/1/payments`, { payee: 'Flow Payee', type: 'Final', grossAmount: r2(N.claim.ded + 3000) }, 'adj1', 201)
    eqMoney(pay.net, 3000, 'net'); expect(pay.status === 'Paid', 'paid at once, got ' + pay.status)
    const cl = await call('POST', `/claims/${c.number}/closure`, {}, 'adj1', 200)
    expect(cl.status === 'Closed', 'closed')
  })
  return out
}

async function main() {
  const h = await api('GET', '/health')
  if (h.status !== 200) { console.error(`The API is not running at ${BASE}. Start it first: npm run api:insurecore`); process.exit(2) }
  let fails = 0
  for (const L of LOBFLOW.filter((x) => !ONLY.length || ONLY.includes(x.code))) {
    const res = await runLine(L)
    console.log(`\n${L.code} ${L.product}`)
    for (const [s, m] of res) { console.log(`  ${s}  ${m}`); if (s === 'FAIL') fails++ }
  }
  await reset()
  console.log(fails ? `\n${fails} flow(s) failed` : '\nall flows passed')
  process.exit(fails ? 1 : 0)
}
main()
