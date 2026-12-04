// InsureCore policy administration and reinsurance regression check (requirements sections 26 to 29) against the REST API.
// Prints a PASS / FAIL line per step. Zero dependencies (Node 18+, fetch).
//
//   1. start the API first:   npm run api:insurecore        (http://localhost:5182/api/v1)
//   2. run this script:       npm run check:policy          (optional: API=http://host:port/api/v1)
//
// It calls POST /reset first and at the end (seed data, clock 0, defects off). Exit code 1 when any step fails.
// Steps: rescission of a pending cancellation (future-dated, carrier, after the date), rewrite Full Term and New Term (status, balance rule,
// underwriting review, decline), non-renewal (notice period, renewal refused, undo before / after the notice date), producer transfer,
// premium audit of Workers' Compensation (worked example 26.x) and reinsurance (treaties, ceded premium, claim recovery, facultative).
const BASE = (process.env.API || 'http://localhost:5182/api/v1').replace(/\/$/, '')
const pad = (n) => String(n).padStart(2, '0')
const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const today = () => isoOf(new Date())
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return isoOf(d) }
const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000)
const near = (a, b, tol = 0.011) => typeof a === 'number' && Math.abs(a - b) <= tol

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
async function call(method, path, body, user, want, code) {
  const r = await api(method, path, body, user)
  if (r.status !== want) throw new Error(`${method} ${path} expected ${want}, got ${failMsg(r)}`)
  if (code && r.body?.error?.code !== code) throw new Error(`${method} ${path} expected error ${code}, got ${failMsg(r)}`)
  return r.body
}
function expect(cond, msg) { if (!cond) throw new Error(msg) }
const eq = (a, b, what) => expect(a === b, `${what}: expected ${b}, got ${a}`)
const eqMoney = (a, b, what) => expect(near(a, b), `${what}: expected ${b}, got ${a}`)

// ---- fixtures
let n = 0
async function newPolicy(product, user = 'agent1') {
  n++
  const acct = product === 'Personal Auto'
    ? await call('POST', '/accounts', { type: 'Person', firstName: 'Pat', lastName: 'Polcheck' + n, dateOfBirth: '1985-03-14', address: { street: '1 Main St', city: 'Austin', state: 'TX', zip: '78701' } }, user, 201)
    : await call('POST', '/accounts', { type: 'Company', companyName: 'Polcheck Plumbing ' + n, address: { street: '2 Harbor Rd', city: 'Dallas', state: 'TX', zip: '75001' } }, user, 201)
  const data = product === 'Personal Auto'
    ? { qualification: { cancelled: 'No', commercial: 'No', dui: 'No' }, drivers: [{ firstName: 'Pat', lastName: 'Polcheck' + n, dateOfBirth: '1985-03-14', licenseNumber: 'S1234567', licenseState: 'TX', yearsLicensed: '18', accidents: 0, violations: 0 }],
      vehicles: [{ vin: '1HGCM82633A004352', year: '2019', make: 'Honda', model: 'Accord', costNew: '27500', usage: 'Commute', annualMileage: '12000', garagingZip: '78701' }] }
    : { qualification: { cancelled: 'No', otherStates: 'No' }, risk: { employer: { fein: '12-3456789', years: '8', mod: '1.00', safety: 'Yes' }, classes: [{ classCode: '8810 - Clerical office', employees: '10', payroll: '400000' }, { classCode: '5183 - Plumbing', employees: '5', payroll: '150000' }] } }
  const s = await call('POST', '/submissions', { accountId: acct.id, product, data: { ...data, policyInfo: { effectiveDate: today(), term: '12 Months', state: 'TX', paymentPlan: 'Monthly' } } }, user, 201)
  await call('POST', `/submissions/${s.id}/quote`, undefined, user, 200)
  return call('POST', `/submissions/${s.id}/bind`, { issue: true }, user, 201)
}
const cancel = (num, date, source = 'Insured', reason = 'Insured request') => call('POST', `/policies/${num}/cancellations`, { reason, source, date }, 'agent1', 201)

const steps = []
const step = (name, fn) => steps.push({ name, fn })
const ctx = {}

step('setup: reset, log in', async () => {
  await call('POST', '/reset', undefined, undefined, 200)
  for (const u of ['agent1', 'uw1', 'admin1', 'bill1', 'adj1', 'sup1']) tokens[u] = (await call('POST', '/auth/login', { username: u, password: 'Test@123' }, undefined, 200)).token
})
step('setup: five Personal Auto policies (total 517.00) and one Workers Compensation policy (premium 7,460.00)', async () => {
  ctx.pa = []
  for (let i = 0; i < 5; i++) { const p = await newPolicy('Personal Auto'); eqMoney(p.totalPremium, 517, 'PA total'); eqMoney(p.premiumBeforeFees, 480, 'PA premium'); eq(p.status, 'In Force', 'status'); eq(p.renewalStatus, 'Normal', 'renewalStatus'); ctx.pa.push(p.number) }
  ctx.wc = await newPolicy('Workers\' Compensation')
  eqMoney(ctx.wc.premiumBeforeFees, 7460, 'WC premium before fees (7,300.00 + expense constant 160.00)')
})

// ---- 26.1 rescission
step('rescind: a future-dated cancellation is rescinded by the producer, the policy is In Force again', async () => {
  const num = ctx.pa[0]
  await cancel(num, addDays(today(), 15))
  await call('POST', `/policies/${num}/cancellation-rescissions`, {}, 'agent1', 422)
  await call('POST', `/policies/${num}/cancellation-rescissions`, { reason: 'Payment received' }, 'bill1', 403)
  const p = await call('POST', `/policies/${num}/cancellation-rescissions`, { reason: 'Insured changed their mind' }, 'agent1', 200)
  eq(p.status, 'In Force', 'status'); eq(p.canceled, null, 'canceled')
  await call('POST', `/policies/${num}/cancellation-rescissions`, { reason: 'Payment received' }, 'agent1', 409, 'NOT_RESCINDABLE')
})
step('rescind: a carrier cancellation needs an Underwriter or Administrator', async () => {
  const num = ctx.pa[0]
  await cancel(num, addDays(today(), 10), 'Carrier', 'Underwriting reason')
  const e = await call('POST', `/policies/${num}/cancellation-rescissions`, { reason: 'Underwriting decision reversed' }, 'agent1', 422)
  expect(/Underwriter or an Administrator/.test(e.error.message), 'message names the roles: ' + e.error.message)
  const p = await call('POST', `/policies/${num}/cancellation-rescissions`, { reason: 'Underwriting decision reversed' }, 'uw1', 200)
  eq(p.status, 'In Force', 'status')
})
step('rescind: refused on and after the cancellation date (the last day to rescind is the day before)', async () => {
  const num = ctx.pa[1]
  await cancel(num, addDays(today(), 15))
  await call('PUT', '/clock', { offsetDays: 14 }, 'admin1', 200)
  eq((await call('POST', `/policies/${num}/cancellation-rescissions`, { reason: 'x' }, 'agent1', 422)).error.code, 'VALIDATION_FAILED', 'reason is validated first')
  await call('PUT', '/clock', { offsetDays: 15 }, 'admin1', 200)
  const e = await call('POST', `/policies/${num}/cancellation-rescissions`, { reason: 'Payment received' }, 'agent1', 409, 'NOT_RESCINDABLE')
  expect(/took effect/.test(e.error.message), e.error.message)
  await call('PUT', '/clock', { offsetDays: 0 }, 'admin1', 200)
})

// ---- 26.2 rewrite
step('rewrite: an In Force policy cannot be rewritten', async () => {
  const e = await call('POST', `/policies/${ctx.pa[2]}/rewrites`, { type: 'Full Term' }, 'agent1', 422, 'CANNOT_REWRITE')
  expect(/Only a Canceled policy/.test(e.error.message), e.error.message)
})
step('rewrite: the cancellation balance must be paid first', async () => {
  const num = ctx.pa[3]
  await cancel(num, today())
  const bill = await call('GET', `/policies/${num}/billing`, undefined, 'agent1', 200)
  ctx.owed = bill.totals.cancellationBalanceOwed
  expect(ctx.owed > 0, 'a balance is owed: ' + ctx.owed)
  const e = await call('POST', `/policies/${num}/rewrites`, { type: 'Full Term' }, 'agent1', 422, 'CANNOT_REWRITE')
  expect(/cancellation balance of \$/.test(e.error.message), e.error.message)
  await call('POST', `/policies/${num}/payments`, { amount: ctx.owed, method: 'Check', reference: '445566' }, 'bill1', 201)
  eqMoney((await call('GET', `/policies/${num}/billing`, undefined, 'agent1', 200)).totals.cancellationBalanceOwed, 0, 'balance after payment')
})
step('rewrite: Full Term creates a Bound policy with a new number, linked both ways, re-rated, waiting for the underwriter', async () => {
  const num = ctx.pa[3]
  await call('POST', `/policies/${num}/rewrites`, { type: 'Sideways' }, 'agent1', 422)
  const np = await call('POST', `/policies/${num}/rewrites`, { type: 'Full Term' }, 'agent1', 201)
  expect(np.number !== num, 'new policy number'); eq(np.status, 'Bound', 'status'); eq(np.rewriteOf, num, 'rewriteOf'); eq(np.rewriteType, 'Full Term', 'type'); eq(np.underwritingReview, 'Pending', 'review')
  eq(np.effectiveDate, (await call('GET', `/policies/${num}`, undefined, 'agent1', 200)).effectiveDate, 'same effective date')
  eqMoney(np.totalPremium, 517, 're-rated total'); eq(np.paymentPlan, 'Pay in Full', 'Full Term bills Pay in Full')
  eq((await call('GET', `/policies/${num}`, undefined, 'agent1', 200)).rewrittenAs, np.number, 'rewrittenAs')
  await call('POST', `/policies/${num}/rewrites`, { type: 'Full Term' }, 'agent1', 422)
  await call('POST', `/policies/${np.number}/rewrite-decision`, { approved: true }, 'agent1', 403)
  const ok = await call('POST', `/policies/${np.number}/rewrite-decision`, { approved: true }, 'uw1', 200)
  eq(ok.status, 'In Force', 'approved'); eq(ok.underwritingReview, 'Approved', 'review')
  await call('POST', `/policies/${np.number}/rewrite-decision`, { approved: true }, 'uw1', 422)
})
step('rewrite: New Term needs a valid effective date; a declined rewrite is Withdrawn and frees the old policy', async () => {
  const num = ctx.pa[4]
  await cancel(num, today())
  const bill = await call('GET', `/policies/${num}/billing`, undefined, 'agent1', 200)
  await call('POST', `/policies/${num}/payments`, { amount: bill.totals.cancellationBalanceOwed, method: 'Check', reference: '778899' }, 'bill1', 201)
  await call('POST', `/policies/${num}/rewrites`, { type: 'New Term' }, 'agent1', 422)
  await call('POST', `/policies/${num}/rewrites`, { type: 'New Term', effectiveDate: addDays(today(), -1) }, 'agent1', 422)
  await call('POST', `/policies/${num}/rewrites`, { type: 'New Term', effectiveDate: addDays(today(), 61) }, 'agent1', 422)
  const np = await call('POST', `/policies/${num}/rewrites`, { type: 'New Term', effectiveDate: addDays(today(), 5) }, 'agent1', 201)
  eq(np.effectiveDate, addDays(today(), 5), 'new effective date'); eq(np.status, 'Bound', 'status')
  await call('POST', `/policies/${np.number}/rewrite-decision`, { approved: false }, 'uw1', 422)
  const d = await call('POST', `/policies/${np.number}/rewrite-decision`, { approved: false, reason: 'Loss history' }, 'uw1', 200)
  eq(d.status, 'Withdrawn', 'declined'); eq((await call('GET', `/policies/${num}`, undefined, 'agent1', 200)).rewrittenAs, null, 'old policy free again')
})

// ---- 27.1 non-renewal
step('non-renewal: the notice must be 60 days before expiration; reason is required', async () => {
  const num = ctx.pa[2], p = await call('GET', `/policies/${num}`, undefined, 'agent1', 200)
  const latest = addDays(p.expirationDate, -60)
  eq((await call('POST', `/policies/${num}/non-renewals`, { noticeDate: addDays(today(), 7) }, 'agent1', 422)).error.details[0].field, 'reason', 'reason is required')
  const e = await call('POST', `/policies/${num}/non-renewals`, { reason: 'Loss experience', noticeDate: addDays(latest, 1) }, 'agent1', 422)
  expect(/at least 60 days/.test(e.error.details[0].message) && e.error.details[0].field === 'noticeDate', JSON.stringify(e.error.details))
  await call('POST', `/policies/${num}/non-renewals`, { reason: 'Loss experience', noticeDate: addDays(today(), -1) }, 'agent1', 422)
  await call('POST', `/policies/${num}/non-renewals`, { reason: 'Loss experience', noticeDate: latest }, 'bill1', 403)
})
step('non-renewal: flagged policy is Non-renewing and cannot be renewed; undo before the notice date', async () => {
  const num = ctx.pa[2]
  const p = await call('POST', `/policies/${num}/non-renewals`, { reason: 'Loss experience', noticeDate: addDays(today(), 3), comment: 'Two losses in 12 months' }, 'agent1', 201)
  eq(p.renewalStatus, 'Non-renewing', 'renewalStatus'); eq(p.status, 'In Force', 'the policy stays In Force'); eq(p.nonRenewal.reason, 'Loss experience', 'reason')
  await call('POST', `/policies/${num}/non-renewals`, { reason: 'Loss experience', noticeDate: addDays(today(), 3) }, 'agent1', 422)
  await call('PUT', '/clock', { offsetDays: 300 }, 'admin1', 200)
  const e = await call('POST', `/policies/${num}/renewals`, undefined, 'agent1', 422, 'RENEWAL_NOT_ALLOWED')
  expect(e.error.details.some((d) => /non-renewing/.test(d.message)), JSON.stringify(e.error.details))
  await call('PUT', '/clock', { offsetDays: 0 }, 'admin1', 200)
  const u = await call('DELETE', `/policies/${num}/non-renewals`, undefined, 'agent1', 200)
  eq(u.renewalStatus, 'Normal', 'renewalStatus after undo'); eq(u.nonRenewal, null, 'nonRenewal')
  await call('DELETE', `/policies/${num}/non-renewals`, undefined, 'agent1', 422)
})
step('non-renewal: refused to undo on the notice date (the notice was sent)', async () => {
  const num = ctx.pa[2]
  await call('POST', `/policies/${num}/non-renewals`, { reason: 'Producer request', noticeDate: addDays(today(), 3) }, 'uw1', 201)
  await call('PUT', '/clock', { offsetDays: 3 }, 'admin1', 200)
  const e = await call('DELETE', `/policies/${num}/non-renewals`, undefined, 'uw1', 422, 'CANNOT_WITHDRAW')
  expect(/can no longer be withdrawn/.test(e.error.message), e.error.message)
  await call('PUT', '/clock', { offsetDays: 0 }, 'admin1', 200)
})

// ---- 27.2 producer transfer
step('producer transfer: only Underwriter or Administrator; code, scope and reason are validated', async () => {
  const num = ctx.pa[2], p0 = await call('GET', `/policies/${num}`, undefined, 'agent1', 200)
  eq(p0.producer, 'Northwind Insurance Agency (NW-001)', 'default producer')
  await call('POST', `/policies/${num}/producer-transfers`, { producer: 'LB-114', reason: 'Broker of record' }, 'agent1', 403)
  await call('POST', `/policies/${num}/producer-transfers`, { producer: 'ZZ-999', reason: 'x' }, 'uw1', 422)
  await call('POST', `/policies/${num}/producer-transfers`, { producer: 'LB-114' }, 'uw1', 422)
  await call('POST', `/policies/${num}/producer-transfers`, { producer: 'NW-001', reason: 'same' }, 'uw1', 422)
  const r = await call('POST', `/policies/${num}/producer-transfers`, { producer: 'LB-114', reason: 'Broker of record letter' }, 'uw1', 200)
  eq(r.policiesChanged, 1, 'policies changed'); eq(r.policy.producer, 'Lakeside Brokers (LB-114)', 'new producer')
  const a = await call('POST', `/policies/${num}/producer-transfers`, { producer: 'DS-000', reason: 'Account moved', scope: 'account' }, 'admin1', 200)
  eq(a.policy.producer, 'Direct Sales (DS-000)', 'account scope')
})

// ---- 28 premium audit
step('audit: only after expiration, only Workers Compensation or General Liability, only Underwriter or Administrator', async () => {
  const num = ctx.wc.number
  await call('POST', `/policies/${ctx.pa[2]}/audit`, undefined, 'uw1', 422)
  await call('POST', `/policies/${num}/audit`, undefined, 'agent1', 403)
  const e = await call('POST', `/policies/${num}/audit`, undefined, 'uw1', 422, 'CANNOT_START_AUDIT')
  expect(/has not expired/.test(e.error.message), e.error.message)
  await call('GET', `/policies/${num}/audit`, undefined, 'uw1', 404)
  await call('PUT', '/clock', { offsetDays: daysBetween(today(), ctx.wc.expirationDate) + 1 }, 'admin1', 200)
})
step('audit: worked example, actual payroll 440,000 and 120,000 gives final premium 6,300.00 and a return premium of 1,189.00 (credit)', async () => {
  const num = ctx.wc.number
  const a = await call('POST', `/policies/${num}/audit`, undefined, 'uw1', 201)
  eq(a.status, 'Open', 'status'); eq(a.required, true, 'WC audit is required'); eq(a.rows.length, 2, 'rows'); eqMoney(a.rows[0].estimated, 400000, 'estimated payroll 1')
  await call('POST', `/policies/${num}/audit`, undefined, 'uw1', 422)
  await call('POST', `/policies/${num}/audit/completion`, { actuals: [440000] }, 'uw1', 422)
  await call('POST', `/policies/${num}/audit/completion`, { actuals: [440000, -5] }, 'uw1', 422)
  const pv = await call('POST', `/policies/${num}/audit/preview`, { actuals: [440000, 120000] }, 'uw1', 200)
  eqMoney(pv.finalPremium, 6300, 'final premium'); eqMoney(pv.difference, -1160, 'difference'); eqMoney(pv.surcharge, -29, 'surcharge'); eqMoney(pv.total, -1189, 'return premium'); eq(pv.type, 'Return premium', 'type')
  await call('PUT', `/policies/${num}/audit`, { actuals: [440000, 100000] }, 'uw1', 200)
  const done = await call('POST', `/policies/${num}/audit/completion`, { actuals: [440000, 120000] }, 'uw1', 200)
  eq(done.audit.status, 'Complete', 'status'); eqMoney(done.audit.result.final, 6300, 'result final'); eqMoney(done.billing.paid, 1189, 'the return premium is a credit on the billing account (counted as paid, it reduces the open balance)')
  const p = await call('GET', `/policies/${num}`, undefined, 'agent1', 200)
  eqMoney(p.premiumBeforeFees, 6300, 'policy premium before fees'); eqMoney(p.totalPremium, 7671.5 - 1189, 'policy total'); eq(p.audit.status, 'Complete', 'audit on the policy')
  await call('POST', `/policies/${num}/audit/completion`, { actuals: [440000, 120000] }, 'uw1', 409)
  await call('PUT', '/clock', { offsetDays: 0 }, 'admin1', 200)
})

// ---- 29 reinsurance
step('reinsurance: treaties are visible to Underwriter and Administrator only; Personal Auto 20% quota share, 400,000 xs 100,000 at 1.5%', async () => {
  await call('GET', '/reinsurance/treaties', undefined, 'agent1', 403)
  const t = (await call('GET', '/reinsurance/treaties', undefined, 'uw1', 200)).data
  eq(t.length, 13, 'one treaty per product')
  const pa = t.find((x) => x.product === 'Personal Auto')
  eq(pa.quotaSharePercent, 20, 'qs'); eq(pa.retention, 100000, 'retention'); eq(pa.limit, 400000, 'limit'); eq(pa.xolRatePercent, 1.5, 'xol rate'); eq(pa.facultativeThreshold, 500000, 'threshold')
})
step('reinsurance: ceded premium on policy PA of 480.00 = 96.00 quota share + 7.20 excess of loss = 103.20, retained 376.80', async () => {
  const r = await call('GET', `/policies/${ctx.pa[2]}/reinsurance`, undefined, 'uw1', 200)
  eqMoney(r.premiumBase, 480, 'base'); eqMoney(r.cededQuotaShare, 96, 'quota share'); eqMoney(r.cededExcessOfLoss, 7.2, 'xol'); eqMoney(r.totalCeded, 103.2, 'ceded'); eqMoney(r.retainedPremium, 376.8, 'retained')
  await call('GET', `/policies/${ctx.pa[2]}/reinsurance`, undefined, 'agent1', 403)
  const w = await call('GET', `/policies/${ctx.wc.number}/reinsurance`, undefined, 'admin1', 200)
  eqMoney(w.premiumBase, 6300, 'WC base follows the audited premium'); eqMoney(w.cededQuotaShare, 1575, 'WC quota share 25% of 6,300.00'); eqMoney(w.cededExcessOfLoss, 189, 'WC excess of loss 3% of 6,300.00')
})
step('reinsurance: only the Administrator changes a treaty, values are validated', async () => {
  await call('PUT', '/reinsurance/treaties/Personal%20Auto', { retention: 15000, limit: 40000 }, 'uw1', 403)
  await call('PUT', '/reinsurance/treaties/Personal%20Auto', { quotaSharePercent: 95 }, 'admin1', 422)
  await call('PUT', '/reinsurance/treaties/Personal%20Auto', { retention: 5 }, 'admin1', 422)
  await call('PUT', '/reinsurance/treaties/Nonsense', { retention: 20000 }, 'admin1', 404)
  const t = await call('PUT', '/reinsurance/treaties/Personal%20Auto', { retention: 15000, limit: 40000 }, 'admin1', 200)
  eq(t.retention, 15000, 'retention'); eq(t.facultativeThreshold, 55000, 'threshold = retention + limit')
})
step('reinsurance: claim paid 20,000.00 net: excess of loss 5,000.00, quota share 3,000.00, recovery 8,000.00, retained 12,000.00', async () => {
  const num = ctx.pa[2]
  const c = await call('POST', '/claims', { policyNumber: num, lossType: 'Collision', lossDate: today(), location: 'Congress Ave, Austin TX', description: 'Rear-end collision on a red light', driver: 1, vehicle: 1, atFault: 'No', injuries: 'No', reportedBy: 'Insured', reporterName: 'Pat Polcheck' }, 'sup1', 201)
  ctx.claim = c.number
  await call('PUT', `/claims/${c.number}/exposures/1/reserve`, { amount: 25000, reason: 'Initial estimate' }, 'sup1', 200)
  const p = await call('POST', `/claims/${c.number}/exposures/1/payments`, { payee: 'Capital City Auto Body', type: 'Partial', grossAmount: 20500 }, 'sup1', 201)
  eqMoney(p.net, 20000, 'net after the 500 deductible'); eq(p.status, 'Paid', 'paid')
  const r = await call('GET', `/claims/${c.number}/reinsurance`, undefined, 'sup1', 200)
  eqMoney(r.onPaid.grossLoss, 20000, 'gross'); eqMoney(r.onPaid.excessOfLossRecovery, 5000, 'xol'); eqMoney(r.onPaid.quotaShareRecovery, 3000, 'qs'); eqMoney(r.onPaid.totalRecovery, 8000, 'recovery'); eqMoney(r.onPaid.retainedLoss, 12000, 'retained')
  eqMoney(r.onIncurred.grossLoss, 25000, 'incurred'); eqMoney(r.onIncurred.totalRecovery, 0.2 * 15000 + 10000 + 0, 'expected recovery on the reserve: xol 10,000 + 20% of 15,000')
  await call('GET', `/claims/${c.number}/reinsurance`, undefined, 'adj1', 403)
})
step('reinsurance: facultative cession needs an exposure above the threshold and an underwriter approval (40%: premium 192.00, loss recovery changes)', async () => {
  const num = ctx.pa[2]
  await call('POST', `/policies/${num}/facultative-cessions`, { exposure: 55000, percent: 40, reinsurer: 'Atlas Re' }, 'agent1', 422)
  await call('POST', `/policies/${num}/facultative-cessions`, { exposure: 900000, percent: 95, reinsurer: 'Atlas Re' }, 'agent1', 422)
  await call('POST', `/policies/${num}/facultative-cessions`, { exposure: 900000, percent: 40, reinsurer: 'Nobody Re' }, 'agent1', 422)
  const r = await call('POST', `/policies/${num}/facultative-cessions`, { exposure: 900000, percent: 40, reinsurer: 'Atlas Re' }, 'agent1', 201)
  eq(r.facultative.status, 'Requested', 'status'); eqMoney(r.cededFacultative, 0, 'nothing is ceded before the approval')
  await call('POST', `/policies/${num}/facultative-cessions/decision`, { approved: true }, 'agent1', 403)
  await call('POST', `/policies/${num}/facultative-cessions/decision`, { approved: false }, 'uw1', 422)
  const ok = await call('POST', `/policies/${num}/facultative-cessions/decision`, { approved: true }, 'uw1', 200)
  eq(ok.facultative.status, 'Approved', 'status'); eqMoney(ok.cededFacultative, 192, 'facultative premium 40% of 480'); eqMoney(ok.totalCeded, 96 + 7.2 + 192, 'total ceded'); eqMoney(ok.retainedPremium, 480 - 295.2, 'retained')
  const c = await call('GET', `/claims/${ctx.claim}/reinsurance`, undefined, 'sup1', 200)
  eqMoney(c.onPaid.facultativeRecovery, 8000, 'fac 40% of 20,000'); eqMoney(c.onPaid.excessOfLossRecovery, 0, 'xol: 12,000 left is below the retention 15,000'); eqMoney(c.onPaid.quotaShareRecovery, 2400, 'qs 20% of 12,000'); eqMoney(c.onPaid.totalRecovery, 10400, 'recovery'); eqMoney(c.onPaid.retainedLoss, 9600, 'retained')
  await call('POST', `/policies/${num}/facultative-cessions`, { exposure: 900000, percent: 40, reinsurer: 'Atlas Re' }, 'agent1', 422)
})
step('reinsurance: the report adds up (ceded = quota share + excess of loss + facultative, recovery on paid claims)', async () => {
  const r = await call('GET', '/reinsurance/report', undefined, 'admin1', 200)
  const t = r.totals
  eqMoney(t.ceded, t.qs + t.xol + t.fac, 'total ceded'); eqMoney(t.base, t.ceded + t.retained, 'base = ceded + retained')
  eqMoney(r.products.reduce((s, x) => s + x.ceded, 0), t.ceded, 'sum of products')
  eqMoney(t.recovery, r.claims.reduce((s, x) => s + x.recovery, 0), 'sum of claims')
  expect(r.claims.some((x) => x.number === ctx.claim && near(x.recovery, 10400)), 'the claim is in the report with its recovery')
  await call('GET', '/reinsurance/report', undefined, 'agent1', 403)
  await call('PUT', '/reinsurance/treaties/Personal%20Auto', { retention: 100000, limit: 400000 }, 'admin1', 200)
})

step('cleanup: reset', async () => { await call('POST', '/reset', undefined, undefined, 200) })

let failed = 0
for (const s of steps) {
  try { await s.fn(); console.log('PASS  ' + s.name) } catch (e) { failed++; console.log('FAIL  ' + s.name + '\n        ' + e.message) }
}
try { await api('PUT', '/clock', { offsetDays: 0 }, 'admin1') } catch { /* ignore */ }
console.log(`\n${steps.length - failed} of ${steps.length} steps passed`)
process.exit(failed ? 1 : 0)
