// InsureCore claims and billing regression check (requirements sections 30 to 33): runs the new rules against the REST API
// for four products (Personal Auto, Homeowners, Commercial Property, General Liability) and prints a PASS / FAIL table. Zero dependencies (Node 18+, fetch).
//
//   1. start the API first:   npm run api:insurecore        (http://localhost:5182/api/v1; use PORT_INSURECORE=5192 for another port)
//   2. run this script:       npm run check:claims          (optional: API=http://host:port/api/v1  ONLY="Homeowners,General Liability")
//
// It calls POST /reset first (seed data, clock 0, defects off) and resets the clock at the end. Exit code 1 when any step fails.
// Sections per product: reopen (the claim can be reopened twice), SIU hold, subrogation, salvage, litigation, vendors, activities, claims search,
// commission, write-off, disbursement, collections, payment plan change. The seed claim CL0007001 / policy PA0005001 are used for the worked examples.
const BASE = (process.env.API || 'http://localhost:5182/api/v1').replace(/\/$/, '')
const ONLY = (process.env.ONLY || '').split(',').map((s) => s.trim()).filter(Boolean)

const pad = (n) => String(n).padStart(2, '0')
const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const today = () => isoOf(new Date())
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return isoOf(d) }
const r2 = (n) => Math.round(n * 100) / 100
const near = (a, b, tol = 0.006) => Math.abs(a - b) <= tol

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
// a call that must be refused with 422 and a message that contains `text`
async function refused(method, path, body, user, text, want = 422) {
  const r = await api(method, path, body, user)
  if (r.status !== want) throw new Error(`${method} ${path} expected ${want}, got ${failMsg(r)}`)
  if (text && !JSON.stringify(r.body).includes(text)) throw new Error(`${method} ${path}: the message should contain "${text}", got ${failMsg(r)}`)
  return r.body
}
function expect(cond, msg) { if (!cond) throw new Error(msg) }
const eq = (a, b, what) => expect(a === b, `${what}: expected ${b}, got ${a}`)
const eqMoney = (a, b, what, tol) => expect(typeof a === 'number' && near(a, b, tol), `${what}: expected ${b}, got ${a}`)

// ---- the commission rates of requirements section 31 (written here on purpose: the check does not read them from the code)
const RATES = { 'Personal Auto': 0.10, Homeowners: 0.12, 'Commercial Property': 0.125, 'General Liability': 0.10, "Workers' Compensation": 0.08, 'Commercial Auto': 0.10, Businessowners: 0.14,
  'Personal Umbrella': 0.15, 'Dwelling Fire': 0.12, 'Commercial Umbrella': 0.12, 'Inland Marine': 0.12, 'Professional Liability': 0.15, Cyber: 0.15 }

const SPEC = [
  { product: 'Personal Auto', code: 'PA', acct: { type: 'Person', firstName: 'Paula', lastName: 'Claimcheck', dateOfBirth: '1985-03-14' }, state: 'TX',
    data: { qualification: { cancelled: 'No', commercial: 'No', dui: 'No' },
      drivers: [{ firstName: 'Paula', lastName: 'Claimcheck', dateOfBirth: '1985-03-14', licenseNumber: 'S1234567', licenseState: 'TX', yearsLicensed: '18', accidents: 0, violations: 0 }],
      vehicles: [{ vin: '1HGCM82633A004352', year: '2019', make: 'Honda', model: 'Accord', costNew: '27500', usage: 'Commute', annualMileage: '12000', garagingZip: '78701' }] },
    claim: { lossType: 'Collision', driver: 1, vehicle: 1, atFault: 'No', injuries: 'No' }, property: true },
  { product: 'Homeowners', code: 'HO', acct: { type: 'Person', firstName: 'Hana', lastName: 'Claimcheck', dateOfBirth: '1990-07-02' }, state: 'CA',
    data: { qualification: { primary: 'Yes', business: 'No', pool: 'No' },
      risk: { dwelling: { yearBuilt: '1998', construction: 'Frame', sqft: '2400', stories: '2', roofAge: '8', roofType: 'Asphalt', replacementCost: '300000', claims5: '0' }, protection: { protectionClass: '5', fireDistance: '3', alarm: 'Yes', sprinkler: 'No' } } },
    claim: { lossType: 'Fire', areaOfHome: 'Kitchen', includePersonalProperty: true, includeLossOfUse: true }, property: true },
  { product: 'Commercial Property', code: 'CP', acct: { type: 'Company', companyName: 'Claimcheck Offices LLC' }, state: 'TX',
    data: { qualification: { loss3: 'No', owner: 'Yes' },
      risk: { location: { occupancy: 'Office', yearBuilt: '2005', construction: 'Masonry', stories: '2', sprinklered: 'Yes', protectionClass: '5', vacancy: '0' }, buildings: [{ description: 'Main office', buildingLimit: '500000', bppLimit: '100000', biLimit: '50000' }] },
      coverages: { ded: '2500' } },
    claim: { lossType: 'Fire', buildingNumber: 1, includeBusinessPersonalProperty: true, includeBusinessIncome: true }, property: true },
  { product: 'General Liability', code: 'GL', acct: { type: 'Company', companyName: 'Claimcheck Retail Inc' }, state: 'TX',
    data: { qualification: { claims3: 'No', subs: 'No' },
      risk: { business: { industry: 'Retail shop and consulting', years: '5' }, classes: [{ classCode: '10002 - Retail store', base: 'Sales', amount: '400000' }, { classCode: '10001 - Office, clerical', base: 'Payroll', amount: '100000' }] },
      coverages: { limit: '1000000/2000000', ded: '1000' } },
    claim: { lossType: 'Bodily Injury', whereItHappened: 'Customer site', thirdPartyName: 'Tom Brown' }, property: false },
]
const STEPS = ['setup', 'reopen', 'siu', 'subrogation', 'salvage', 'litigation', 'vendors', 'activities', 'search', 'commission', 'writeoff', 'disbursement', 'collections', 'plan']

let acctSeq = 0
async function newPolicy(spec, tag) {
  const a = await call('POST', '/accounts', { ...spec.acct, ...(spec.acct.lastName ? { lastName: spec.acct.lastName + tag } : { companyName: spec.acct.companyName + ' ' + tag }), address: { street: '100 Claim Check Way', city: 'Austin', state: spec.state, zip: '78701' }, phone: '512-555-0100', email: 'cc@example.com' }, 'agent1', 201)
  const body = { accountId: a.id, data: { ...spec.data, policyInfo: { effectiveDate: today(), term: '12 Months', state: spec.state, paymentPlan: 'Monthly' } } }
  if (spec.product !== 'Personal Auto') body.product = spec.product
  const s = await call('POST', '/submissions', body, 'agent1', 201)
  await call('POST', `/submissions/${s.id}/quote`, {}, 'agent1', 200)
  return call('POST', `/submissions/${s.id}/bind`, { issue: true }, 'agent1', 201)
}
async function newClaim(spec, polNumber, desc) {
  const body = { policyNumber: polNumber, lossDate: today(), location: 'Test location 1', description: desc || 'Claims check claim', reportedBy: 'Insured', reporterName: 'Test Reporter', ...spec.claim }
  return call('POST', '/claims', body, 'adj1', 201)
}
const claimGet = (n, u = 'sup1') => call('GET', `/claims/${n}`, undefined, u, 200)
const billGet = (n) => call('GET', `/policies/${n}/billing`, undefined, 'bill1', 200)
const pay = (n, amount, ref = '200100') => call('POST', `/policies/${n}/payments`, { amount, method: 'Check', reference: ref }, 'bill1', 201)

async function runProduct(spec) {
  const res = {}, ctx = {}
  const run = async (name, fn, need = ['setup']) => {
    if (need.some((n) => res[n]?.s !== 'PASS')) { res[name] = { s: 'SKIP', m: 'needs ' + need.join(', ') }; return }
    try { await fn(); res[name] = { s: 'PASS', m: '' } } catch (e) { res[name] = { s: 'FAIL', m: e.message } }
  }

  await run('setup', async () => {
    await api('PUT', '/clock', { offsetDays: 0 }, 'agent1')
    const p = await newPolicy(spec, 'A')
    ctx.pol = p.number
    const c = await newClaim(spec, p.number)
    ctx.claim = c.number; ctx.ded = c.exposures[0].deductible; ctx.exp1 = c.exposures[0]
    await call('PUT', `/claims/${c.number}/exposures/1/reserve`, { amount: 20000, reason: 'Initial estimate' }, 'sup1', 200)
    const p1 = await call('POST', `/claims/${c.number}/exposures/1/payments`, { payee: 'First Payee', type: 'Partial', grossAmount: ctx.ded + 10000 }, 'sup1', 201)
    eq(p1.status, 'Paid', 'payment status'); eqMoney(p1.net, 10000, 'net of the first payment', 0.001)
    const v = await claimGet(c.number)
    eqMoney(v.netPaid, 10000, 'net paid = paid', 0.001); eqMoney(v.outstandingReserve, 10000, 'outstanding reserve', 0.001)
    eqMoney(v.grossIncurred, 20000, 'gross incurred = paid + outstanding', 0.001); eqMoney(v.netIncurred, 20000, 'net incurred before recoveries', 0.001)
  }, [])

  // ---- 5. SIU hold (fraud referral)
  await run('siu', async () => {
    const n = ctx.claim
    await refused('POST', `/claims/${n}/siu-referral`, { reason: 'Inflated damages' }, 'adj1', 'Description is required')
    await call('POST', `/claims/${n}/siu-referral`, { reason: 'Inflated damages', description: 'The estimate is far above the usual price.' }, 'agent1', 403)
    const v = await call('POST', `/claims/${n}/siu-referral`, { reason: 'Inflated damages', description: 'The estimate is far above the usual price.' }, 'adj1', 201)
    eq(v.siu.status, 'Open', 'siu status')
    await refused('POST', `/claims/${n}/siu-referral`, { reason: 'Other', description: 'A second referral at once.' }, 'adj1', 'already has an open SIU referral')
    await refused('POST', `/claims/${n}/exposures/1/payments`, { payee: 'Blocked', type: 'Partial', grossAmount: 100 }, 'adj1', 'SIU')
    await refused('POST', `/claims/${n}/exposures/1/payments`, { payee: 'Blocked', type: 'Partial', grossAmount: 100 }, 'sup1', 'SIU')
    await call('POST', `/claims/${n}/siu-referral/decision`, { decision: 'Cleared', note: 'Verified with the shop.' }, 'adj1', 403)
    await refused('POST', `/claims/${n}/siu-referral/decision`, { decision: 'Cleared', note: 'short' }, 'sup1', 'Decision Note')
    const closeTry = await api('POST', `/claims/${n}/closure`, {}, 'adj1')
    expect(closeTry.status === 422 && JSON.stringify(closeTry.body).includes('SIU'), 'closing with an open SIU referral must be refused: ' + failMsg(closeTry))
    const d = await call('POST', `/claims/${n}/siu-referral/decision`, { decision: 'Cleared', note: 'Verified the estimate with the shop.' }, 'sup1', 200)
    eq(d.siu.status, 'Cleared', 'siu status after the decision')
    await call('POST', `/claims/${n}/exposures/1/payments`, { payee: 'Second Payee', type: 'Partial', grossAmount: 100 }, 'sup1', 201) // net 100 on exposure 1 (deductible is used up)
    // the referrer cannot decide: sup1 refers, sup1 cannot decide, admin1 can
    await call('POST', `/claims/${n}/siu-referral`, { reason: 'Prior similar claims', description: 'Three similar claims in two years.' }, 'sup1', 201)
    await refused('POST', `/claims/${n}/siu-referral/decision`, { decision: 'Cleared', note: 'I referred it myself.' }, 'sup1', 'cannot decide it')
    await call('POST', `/claims/${n}/siu-referral/decision`, { decision: 'Cleared', note: 'Checked by the administrator.' }, 'admin1', 200)
    const pend = await call('POST', `/claims/${n}/exposures/1/payments`, { payee: 'Pending Payee', type: 'Partial', grossAmount: 5001 }, 'adj1', 201)
    eq(pend.status, 'Pending Approval', 'a net above 5,000 waits for the supervisor')
    await call('POST', `/claims/${n}/siu-referral`, { reason: 'Other', description: 'Referred while a payment waits.' }, 'adj1', 201)
    await refused('POST', `/claims/${n}/payments/${pend.id}/decision`, { approved: true }, 'sup1', 'SIU')
    const conf = await call('POST', `/claims/${n}/siu-referral/decision`, { decision: 'Confirmed', note: 'Fraud confirmed by the SIU investigation.' }, 'sup1', 200)
    eq(conf.siu.status, 'Confirmed', 'confirmed'); eq(conf.payments.find((x) => x.id === pend.id).status, 'Rejected', 'the pending payment is rejected when fraud is confirmed')
    await refused('POST', `/claims/${n}/exposures/1/payments`, { payee: 'Never', type: 'Partial', grossAmount: 100 }, 'sup1', 'fraud was confirmed')
    // Confirmed fraud blocks this claim for good, so the other sections use a second claim of the same policy
    const c2 = await newClaim(spec, ctx.pol, 'Second claim of the regression check')
    ctx.claim = c2.number
    await call('PUT', `/claims/${c2.number}/exposures/1/reserve`, { amount: 20000, reason: 'Initial estimate' }, 'sup1', 200)
    const p = await call('POST', `/claims/${c2.number}/exposures/1/payments`, { payee: 'First Payee', type: 'Partial', grossAmount: c2.exposures[0].deductible + 10000 }, 'sup1', 201)
    eqMoney(p.net, 10000, 'net payment on the second claim', 0.001)
  })

  // ---- 2. subrogation
  await run('subrogation', async () => {
    const n = ctx.claim
    const empty = await newClaim(spec, ctx.pol, 'Claim without payments')
    await refused('POST', `/claims/${empty.number}/subrogation`, { responsibleParty: 'Zed Insurance', basis: 'Other driver at fault', targetAmount: 1000 }, 'adj1', 'nothing has been paid')
    await refused('POST', `/claims/${n}/subrogation`, { responsibleParty: 'Zed Insurance', basis: 'Other driver at fault', targetAmount: 10000 + ctx.ded + 1 }, 'adj1', 'cannot exceed the gross amount paid')
    await refused('POST', `/claims/${n}/subrogation`, { responsibleParty: 'Zed Insurance', basis: 'Other driver at fault', targetAmount: 0 }, 'adj1', 'Target Amount')
    await call('POST', `/claims/${n}/subrogation`, { responsibleParty: 'Zed Insurance', basis: 'Other driver at fault', targetAmount: 6000 }, 'bill1', 403)
    const f = await call('POST', `/claims/${n}/subrogation`, { responsibleParty: 'Zed Insurance', insurer: 'Zed Mutual', basis: 'Other driver at fault', targetAmount: 6000 }, 'adj1', 201)
    eq(f.subrogation.status, 'Open', 'status'); eqMoney(f.netIncurred, 20000, 'net incurred before the first recovery', 0.001)
    await refused('POST', `/claims/${n}/subrogation`, { responsibleParty: 'Other Party', basis: 'Other', targetAmount: 100 }, 'adj1', 'already has a subrogation file')
    const dem = await call('POST', `/claims/${n}/subrogation/demand`, {}, 'adj1', 200)
    eq(dem.subrogation.status, 'In Recovery', 'status after the demand')
    await refused('POST', `/claims/${n}/subrogation/recoveries`, { amount: 6000.01, method: 'Check' }, 'adj1', 'exceeds the outstanding target')
    await refused('POST', `/claims/${n}/subrogation/recoveries`, { amount: 100 }, 'adj1', 'Method')
    const r1 = await call('POST', `/claims/${n}/subrogation/recoveries`, { amount: 2500, method: 'Check', reference: '88001' }, 'adj1', 201)
    eq(r1.subrogation.status, 'In Recovery', 'status after a partial recovery'); eqMoney(r1.subrogationRecovered, 2500, 'recovered', 0.001)
    eqMoney(r1.netIncurred, 17500, 'a recovery reduces the net incurred', 0.001); eqMoney(r1.netPaid, 7500, 'a recovery reduces the net paid', 0.001)
    await refused('POST', `/claims/${n}/subrogation/closure`, { reason: 'Recovered in full' }, 'adj1', 'needs the whole target')
    await refused('POST', `/claims/${n}/subrogation/closure`, { reason: 'Uncollectible' }, 'adj1', 'needs a Claims Supervisor')
    const r2_ = await call('POST', `/claims/${n}/subrogation/recoveries`, { amount: 3500, method: 'ACH' }, 'adj1', 201)
    eq(r2_.subrogation.status, 'Recovered', 'status when the target is recovered'); eqMoney(r2_.netIncurred, 14000, 'net incurred after the full recovery', 0.001)
    await refused('POST', `/claims/${n}/subrogation/closure`, { reason: 'Uncollectible' }, 'sup1', 'recovered in full')
    const cl = await call('POST', `/claims/${n}/subrogation/closure`, { reason: 'Recovered in full' }, 'adj1', 200)
    eq(cl.subrogation.status, 'Closed', 'status after the closure')
    await refused('POST', `/claims/${n}/subrogation/recoveries`, { amount: 1, method: 'Check' }, 'adj1', 'Closed')
  })

  // ---- 3. salvage
  await run('salvage', async () => {
    const n = ctx.claim
    if (!spec.property) {
      await refused('POST', `/claims/${n}/salvage`, { exposure: 1, description: 'Debris', estimatedValue: 500 }, 'adj1', 'property damage exposures only')
      return
    }
    await refused('POST', `/claims/${n}/salvage`, { exposure: 1, description: 'Wreck', estimatedValue: 0 }, 'adj1', 'Estimated Value')
    await refused('POST', `/claims/${n}/salvage`, { description: 'Wreck', estimatedValue: 100 }, 'adj1', 'Exposure is required')
    const s = await call('POST', `/claims/${n}/salvage`, { exposure: 1, description: 'Damaged unit', estimatedValue: 3200 }, 'adj1', 201)
    const id = s.salvage[0].id
    eq(s.salvage[0].status, 'Identified', 'salvage status')
    await refused('POST', `/claims/${n}/salvage/${id}/sale`, { amount: 10001, buyer: 'Copart Auctions' }, 'adj1', 'cannot exceed the amount paid')
    await refused('POST', `/claims/${n}/salvage/${id}/sale`, { amount: 100, buyer: 'X' }, 'adj1', 'Buyer')
    const before = await claimGet(n)
    const sold = await call('POST', `/claims/${n}/salvage/${id}/sale`, { amount: 3000, buyer: 'Copart Auctions' }, 'adj1', 200)
    eq(sold.salvage[0].status, 'Sold', 'status after the sale'); eqMoney(sold.salvageReceived, 3000, 'salvage received', 0.001)
    eqMoney(sold.netPaid, r2(before.netPaid - 3000), 'salvage received reduces the net paid', 0.001); eqMoney(sold.netIncurred, r2(before.netIncurred - 3000), 'salvage reduces the net incurred', 0.001)
    await refused('POST', `/claims/${n}/salvage/${id}/sale`, { amount: 100, buyer: 'Copart Auctions' }, 'adj1', 'already sold')
    // the amount paid on the exposure caps all sales: 10,000 paid, 3,000 received, a second item cannot bring 7,001
    const s2 = await call('POST', `/claims/${n}/salvage`, { exposure: 1, description: 'Second item', estimatedValue: 800 }, 'adj1', 201)
    await refused('POST', `/claims/${n}/salvage/${s2.salvage[1].id}/sale`, { amount: 7000.01, buyer: 'Copart Auctions' }, 'adj1', 'cannot exceed the amount paid')
  })

  // ---- 4. litigation
  await run('litigation', async () => {
    const n = ctx.claim
    await refused('POST', `/claims/${n}/litigation`, { attorney: 'Harbor and Pike Law', caseNumber: 'x', legalReserve: 1000 }, 'adj1', 'Case Number')
    await refused('POST', `/claims/${n}/litigation`, { attorney: 'Harbor and Pike Law', caseNumber: 'CV-2026-100', legalReserve: 10000.01 }, 'adj1', 'exceeds your authority of $10,000.00')
    const f = await call('POST', `/claims/${n}/litigation`, { attorney: 'Harbor and Pike Law', caseNumber: 'cv-2026-100', court: '353rd District Court', legalReserve: 10000 }, 'adj1', 201)
    eq(f.litigation.status, 'Active', 'status'); eq(f.litigation.caseNumber, 'CV-2026-100', 'case number'); eq(f.escalated, true, 'the claim is flagged for review')
    await refused('POST', `/claims/${n}/litigation`, { attorney: 'Other Law Firm', caseNumber: 'CV-2026-101', legalReserve: 0 }, 'adj1', 'already has a litigation file')
    await refused('PUT', `/claims/${n}/litigation/legal-reserve`, { legalReserve: 25000 }, 'adj1', 'authority')
    const lr = await call('PUT', `/claims/${n}/litigation/legal-reserve`, { legalReserve: 25000 }, 'sup1', 200)
    eqMoney(lr.litigation.legalReserve, 25000, 'legal reserve', 0.001)
    const closeTry = await api('POST', `/claims/${n}/closure`, {}, 'adj1')
    expect(closeTry.status === 422 && JSON.stringify(closeTry.body).includes('Litigation is still active'), 'closing with active litigation must be refused: ' + failMsg(closeTry))
    await refused('POST', `/claims/${n}/litigation/settlements`, { amount: 100000.01, basis: 'Offer after mediation' }, 'sup1', 'home office')
    const s1 = await call('POST', `/claims/${n}/litigation/settlements`, { amount: 10000.01, basis: 'Offer after mediation' }, 'adj1', 201)
    eq(s1.litigation.settlements[0].status, 'Pending Approval', 'an Adjuster request above 10,000.00 needs approval'); eq(s1.litigation.status, 'Active', 'still active')
    await refused('POST', `/claims/${n}/litigation/settlements`, { amount: 500, basis: 'Another offer made today' }, 'adj1', 'already waiting')
    await call('POST', `/claims/${n}/litigation/settlements/decision`, { decision: 'Approve' }, 'adj1', 403)
    await refused('POST', `/claims/${n}/litigation/dismissal`, undefined, 'adj1', 'Decide it first')
    await refused('POST', `/claims/${n}/litigation/settlements/decision`, { decision: 'Reject', note: 'no' }, 'sup1', 'reason of at least 10')
    const rej = await call('POST', `/claims/${n}/litigation/settlements/decision`, { decision: 'Reject', note: 'The amount is too high for the exposure.' }, 'sup1', 200)
    eq(rej.litigation.settlements[0].status, 'Rejected', 'rejected'); eq(rej.litigation.status, 'Active', 'litigation stays active after a rejection')
    const s2 = await call('POST', `/claims/${n}/litigation/settlements`, { amount: 10000, basis: 'Offer at the adjuster limit' }, 'adj1', 201)
    eq(s2.litigation.settlements[1].status, 'Approved', 'exactly 10,000.00 does not need approval'); eq(s2.litigation.status, 'Settled', 'litigation settled')
    // a second claim to try the approval and the dismissal
    const c3 = await newClaim(spec, ctx.pol, 'Litigation claim')
    await call('POST', `/claims/${c3.number}/litigation`, { attorney: 'Redwood Defense Group', caseNumber: 'CV-2026-200', legalReserve: 0 }, 'adj1', 201)
    await call('POST', `/claims/${c3.number}/litigation/settlements`, { amount: 40000, basis: 'Settlement after the trial date was set' }, 'adj1', 201)
    const ok = await call('POST', `/claims/${c3.number}/litigation/settlements/decision`, { decision: 'Approve' }, 'sup1', 200)
    eq(ok.litigation.status, 'Settled', 'approved settlement settles the litigation')
    const c4 = await newClaim(spec, ctx.pol, 'Dismissed litigation claim')
    await call('POST', `/claims/${c4.number}/litigation`, { attorney: 'Redwood Defense Group', caseNumber: 'CV-2026-300', legalReserve: 500 }, 'adj1', 201)
    const dis = await call('POST', `/claims/${c4.number}/litigation/dismissal`, undefined, 'adj1', 200)
    eq(dis.litigation.status, 'Dismissed', 'dismissed')
    ctx.litClaim = c3.number
  })

  // ---- 6. vendors
  await run('vendors', async () => {
    const n = ctx.claim
    const list = await call('GET', '/vendors', undefined, 'adj1', 200)
    eq(list.data.length, 10, 'approved vendor list')
    await refused('POST', `/claims/${n}/vendors`, { vendorId: 'V-104' }, 'adj1', 'Suspended')
    await refused('POST', `/claims/${n}/vendors`, { vendorId: 'V-999' }, 'adj1', 'does not exist')
    const noW9 = await call('POST', `/claims/${n}/vendors`, { vendorId: 'V-103' }, 'adj1', 201)
    const idNoW9 = noW9.vendors[0].id
    await refused('POST', `/claims/${n}/vendors`, { vendorId: 'V-103' }, 'adj1', 'already assigned')
    if (spec.property) await refused('POST', `/claims/${n}/vendors`, { vendorId: 'V-401', exposure: 1 }, 'adj1', 'injury exposure')
    else await refused('POST', `/claims/${n}/vendors`, { vendorId: 'V-102', exposure: 1 }, 'adj1', 'injury exposure')
    const ok = await call('POST', `/claims/${n}/vendors`, { vendorId: spec.property ? 'V-102' : 'V-401', exposure: 1 }, 'adj1', 201)
    const good = ok.vendors[ok.vendors.length - 1]
    await refused('POST', `/claims/${n}/exposures/1/payments`, { payee: 'Ignored', type: 'Partial', grossAmount: 300, vendorAssignmentId: idNoW9 }, 'adj1', 'no W-9 on file')
    const p = await call('POST', `/claims/${n}/exposures/1/payments`, { payee: 'Ignored', type: 'Partial', grossAmount: 300, vendorAssignmentId: good.id }, 'adj1', 201)
    eq(p.status, 'Paid', 'vendor payment status')
    const v = await claimGet(n)
    const pv = v.payments.find((x) => x.id === p.id)
    eq(pv.payee, good.name, 'the vendor becomes the payee'); eq(pv.vendorAssignmentId, good.id, 'vendorAssignmentId on the payment')
    eqMoney(v.vendors.find((x) => x.id === good.id).paid, 300, 'paid to the vendor', 0.001)
    const rel = await call('POST', `/claims/${n}/vendors/${good.id}/release`, {}, 'adj1', 200)
    eq(rel.vendors.find((x) => x.id === good.id).status, 'Released', 'released')
    await refused('POST', `/claims/${n}/exposures/1/payments`, { payee: 'Ignored', type: 'Partial', grossAmount: 300, vendorAssignmentId: good.id }, 'adj1', 'released')
    await call('POST', `/claims/${n}/vendors/${good.id}/release`, {}, 'adj1', 422)
  })

  // ---- 7. activities
  await run('activities', async () => {
    const n = ctx.claim
    await refused('POST', `/claims/${n}/activities`, { subject: 'Call', dueDate: addDays(today(), -1), assignedTo: 'Adjuster', priority: 'Normal' }, 'adj1', 'Due Date cannot be in the past')
    await refused('POST', `/claims/${n}/activities`, { subject: 'Call the insured', dueDate: addDays(today(), 3), assignedTo: 'Producer', priority: 'Normal' }, 'adj1', 'Assigned To')
    const a = await call('POST', `/claims/${n}/activities`, { subject: 'Review the repair estimate', dueDate: addDays(today(), 3), assignedTo: 'Claims Supervisor', priority: 'High' }, 'adj1', 201)
    const id = a.activities[a.activities.length - 1].id
    await refused('POST', `/claims/${n}/activities/${id}/completion`, undefined, 'adj1', 'assigned to Claims Supervisor')
    const list = await call('GET', '/activities', undefined, 'sup1', 200)
    expect(list.data.some((x) => x.subject.includes('Review the repair estimate')), 'the activity must show in the list of the Claims Supervisor')
    const d = await call('POST', `/claims/${n}/activities/${id}/completion`, undefined, 'sup1', 200)
    eq(d.activities.find((x) => x.id === id).status, 'Completed', 'completed')
    await refused('POST', `/claims/${n}/activities/${id}/completion`, undefined, 'sup1', 'already completed')
  })

  // ---- 1. reopen (a claim can be reopened twice)
  await run('reopen', async () => {
    const c = await newClaim(spec, ctx.pol, 'Reopen claim')
    const n = c.number
    const closeAll = async (note) => {
      const cur = await claimGet(n)
      for (const e of cur.exposures) {
        if (e.status !== 'Open') continue
        const left = e.reserve - e.paid
        if (left > 0) await call('POST', `/claims/${n}/exposures/${e.number}/payments`, { payee: 'Final Payee', type: 'Final', grossAmount: r2(left + e.deductibleLeft) }, 'sup1', 201)
        else await call('POST', `/claims/${n}/exposures/${e.number}/closure`, {}, 'sup1', 200)
      }
      return call('POST', `/claims/${n}/closure`, {}, 'sup1', 200)
    }
    await refused('POST', `/claims/${n}/reopen`, { reason: 'Payment error', explanation: 'The claim is still open', additionalReserve: 100 }, 'sup1', 'Only a closed claim', 409)
    for (const e of c.exposures) await call('PUT', `/claims/${n}/exposures/${e.number}/reserve`, { amount: 1000, reason: 'Initial estimate' }, 'sup1', 200)
    let v = await closeAll()
    eq(v.status, 'Closed', 'status after the closure')
    await call('POST', `/claims/${n}/reopen`, { reason: 'Payment error', explanation: 'Payment sent to the wrong shop', additionalReserve: 500 }, 'adj1', 403)
    await refused('POST', `/claims/${n}/reopen`, { reason: 'Bad reason', explanation: 'short', additionalReserve: 0 }, 'sup1', 'Reopen Reason')
    await refused('POST', `/claims/${n}/reopen`, { reason: 'Payment error', explanation: 'Payment sent to the wrong shop', additionalReserve: 100000.01 }, 'sup1', 'exceeds')
    v = await call('POST', `/claims/${n}/reopen`, { reason: 'Payment error', explanation: 'Payment sent to the wrong shop', additionalReserve: 500 }, 'sup1', 200)
    eq(v.status, 'Open', 'status after the reopen'); eq(v.reopenCount, 1, 'reopen count')
    eqMoney(v.exposures[0].reserve, r2(v.exposures[0].paid + 500), 'reserve of the reopened exposure = paid + additional reserve', 0.001)
    eq(v.exposures[0].status, 'Open', 'the reopened exposure is open')
    for (const e of v.exposures.slice(1)) eq(e.status, 'Closed', `exposure ${e.number} stays closed`)
    await refused('POST', `/claims/${n}/reopen`, { reason: 'Payment error', explanation: 'The claim is open again', additionalReserve: 100 }, 'sup1', 'Only a closed claim', 409)
    await closeAll()
    await refused('POST', `/claims/${n}/reopen`, { reason: 'Payment error', explanation: 'There is no exposure 9', exposure: 9, additionalReserve: 100 }, 'sup1', 'Exposure 9 does not exist')
    v = await call('POST', `/claims/${n}/reopen`, { reason: 'Supplemental damage found', explanation: 'More damage found at teardown', additionalReserve: 250 }, 'sup1', 200)
    eq(v.reopenCount, 2, 'second reopen')
    await closeAll()
    await refused('POST', `/claims/${n}/reopen`, { reason: 'Litigation filed', explanation: 'A third reopen must be refused', additionalReserve: 100 }, 'sup1', 'more than 2 times')
    const notes = await call('GET', `/claims/${n}/notes`, undefined, 'sup1', 200)
    expect(notes.data.filter((x) => x.subject === 'Claim reopened').length === 2, 'a note is written for every reopen')
  })

  // ---- 7b. claims search by litigation / SIU / subrogation
  await run('search', async () => {
    const lc = await newClaim(spec, ctx.pol, 'Claim with active litigation')
    await call('POST', `/claims/${lc.number}/litigation`, { attorney: 'Redwood Defense Group', caseNumber: 'CV-2026-400', legalReserve: 0 }, 'adj1', 201)
    const lit = await call('GET', '/claims?litigation=Yes', undefined, 'adj1', 200)
    expect(lit.data.some((x) => x.number === lc.number) && lit.data.every((x) => x.litigation === 'Active'), 'litigation=Yes returns only claims with active litigation')
    const none = await call('GET', '/claims?litigation=No&subrogation=Closed', undefined, 'adj1', 200)
    expect(none.data.every((x) => x.subrogation === 'Closed' && x.litigation !== 'Active'), 'litigation and subrogation filters combine')
    const siu = await call('GET', '/claims?siu=Confirmed', undefined, 'adj1', 200)
    expect(siu.data.length >= 1 && siu.data.every((x) => x.siu === 'Confirmed'), 'siu=Confirmed')
    const closed = await call('GET', '/claims?status=Closed', undefined, 'adj1', 200)
    expect(closed.data.every((x) => x.status === 'Closed'), 'status filter')
    await call('GET', '/claims?litigation=Yes', undefined, undefined, 401)
  })

  // ---- billing 2. commission (per invoice, reversed on cancellation)
  await run('commission', async () => {
    const rates = await call('GET', '/commission-rates', undefined, 'agent1', 200)
    eq(rates.data.length, 13, 'one rate per product')
    for (const [k, v] of Object.entries(RATES)) eq(rates.data.find((x) => x.product === k)?.rate, v, `rate of ${k}`)
    const p = await newPolicy(spec, 'C')
    const b0 = await billGet(p.number)
    const c0 = await call('GET', `/policies/${p.number}/commission`, undefined, 'bill1', 200)
    eq(c0.rate, RATES[spec.product], 'rate on the policy'); eqMoney(c0.earned, 0, 'nothing is earned before a payment', 0.001)
    eq(c0.lines.length, 12, 'one commission line per premium invoice')
    const i1 = b0.invoices[0]
    await pay(p.number, i1.amount)
    const c1 = await call('GET', `/policies/${p.number}/commission`, undefined, 'bill1', 200)
    eqMoney(c1.earned, r2(RATES[spec.product] * i1.premium), 'earned on the first invoice = rate x premium', 0.006)
    eqMoney(c1.lines[0].paidPercent, 100, 'first invoice paid 100%', 0.001)
    // half of the second invoice (billed later): pay the first invoice again plus half the next one -> proportional
    const total = b0.totals.charges
    await pay(p.number, r2(total - i1.amount), '200101') // pay everything else (prepaying the planned invoices)
    const c2 = await call('GET', `/policies/${p.number}/commission`, undefined, 'bill1', 200)
    const sumPremium = r2(b0.invoices.reduce((t, i) => t + i.premium, 0))
    eqMoney(c2.earned, r2(c2.lines.reduce((t, l) => t + l.earned, 0)), 'earned = sum of the lines', 0.011)
    eqMoney(c2.earned, r2(RATES[spec.product] * sumPremium), 'earned when everything is paid = rate x all premium', 0.07)
    // cancel: the commission on the unearned premium is returned (never more than was earned)
    const date = today()
    const q = await call('POST', `/policies/${p.number}/cancellation-quotes`, { date, source: 'Insured' }, 'agent1', 200)
    await call('POST', `/policies/${p.number}/cancellations`, { reason: 'Insured request', source: 'Insured', date }, 'agent1', 201)
    const c3 = await call('GET', `/policies/${p.number}/commission`, undefined, 'bill1', 200)
    eqMoney(c3.chargeback, Math.min(c3.earned, r2(RATES[spec.product] * q.refundBase)), 'chargeback = rate x unearned premium (capped at the earned commission)', 0.011)
    eqMoney(c3.net, r2(c3.earned - c3.chargeback), 'net commission', 0.011)
    expect(c3.chargeback > 0, 'a chargeback is expected on cancellation')
    if (spec.product === 'Personal Auto') { // worked example of requirement COM-4: total 517.00 (premium 480.00), rate 10%
      eqMoney(c2.earned, 51.7, 'worked example: earned 10% x 517.00', 0.001); eqMoney(q.refundBase, 480, 'worked example: unearned premium', 0.001)
      eqMoney(c3.chargeback, 48, 'worked example: chargeback 10% x 480.00', 0.001); eqMoney(c3.net, 3.7, 'worked example: net commission', 0.001)
    }
  })

  // ---- billing 1. write-off
  await run('writeoff', async () => {
    const p = await newPolicy(spec, 'W')
    const b0 = await billGet(p.number), inv1 = b0.invoices[0]
    await call('PUT', '/clock', { offsetDays: 3 }, 'agent1', 200)
    try {
      const bv = await billGet(p.number)
      eqMoney(bv.totals.pastDue, inv1.amount, 'the unpaid first invoice is past due', 0.006)
      await refused('POST', `/policies/${p.number}/write-offs`, { amount: 50.01, reason: 'Small balance' }, 'bill1', 'authority of $50.00')
      await refused('POST', `/policies/${p.number}/write-offs`, { amount: 10 }, 'bill1', 'Reason')
      await call('POST', `/policies/${p.number}/write-offs`, { amount: 10, reason: 'Small balance' }, 'agent1', 403)
      const w1 = await call('POST', `/policies/${p.number}/write-offs`, { amount: 50, reason: 'Small balance' }, 'bill1', 201)
      eqMoney(w1.writtenOff, 50, 'written off', 0.001); eqMoney(w1.totals.pastDue, r2(inv1.amount - 50), 'past due after the write-off', 0.006)
      eqMoney(w1.totals.paid, 0, 'a write-off is not a payment', 0.001)
      await refused('POST', `/policies/${p.number}/write-offs`, { amount: 500.01, reason: 'Uncollectible' }, 'admin1', 'Administrator limit')
      await refused('POST', `/policies/${p.number}/write-offs`, { amount: r2(inv1.amount - 50 + 0.01), reason: 'Uncollectible' }, 'admin1', 'cannot exceed the past-due balance')
      await refused('POST', `/policies/${p.number}/payment-plan-changes`, { plan: 'Quarterly' }, 'bill1', 'past due')
      const adm = r2(Math.min(60, inv1.amount - 50 - 1)) // the Administrator writes off more than the Clerk limit (when the balance allows it)
      const w2 = await call('POST', `/policies/${p.number}/write-offs`, { amount: adm, reason: 'Billing error' }, 'admin1', 201)
      eqMoney(w2.writtenOff, r2(50 + adm), 'two write-offs', 0.001)
      const left = r2(inv1.amount - 50 - adm)
      eqMoney(w2.totals.pastDue, left, 'past due after the Administrator write-off', 0.006)
      await pay(p.number, left, '200102')
      const bv2 = await billGet(p.number)
      eq(bv2.state, 'Current', 'the account is Current again')
      const c = await call('GET', `/policies/${p.number}/commission`, undefined, 'bill1', 200)
      eqMoney(c.lines[0].paidPercent, r2(left / inv1.amount * 100), 'commission is earned on the cash paid, not on the write-off', 0.011)
      eqMoney(c.earned, r2(RATES[spec.product] * inv1.premium * left / inv1.amount), 'earned commission', 0.011)
      expect(bv2.writeOffs.length === 2 && bv2.events.some((e) => /Write-off #1/.test(e.what)), 'write-offs are listed and in the account history')
    } finally { await api('PUT', '/clock', { offsetDays: 0 }, 'agent1') }
  })

  // ---- billing 3. disbursement (refund check)
  await run('disbursement', async () => {
    const p = await newPolicy(spec, 'D')
    const b0 = await billGet(p.number)
    await pay(p.number, r2(b0.totals.charges + 2000))
    let b = await billGet(p.number)
    const credit = b.totals.credit
    eqMoney(credit, 2000, 'credit balance = overpayment', 0.006)
    await refused('POST', `/policies/${p.number}/disbursements`, { amount: 4.99, payee: 'John Smith', method: 'Check', reason: 'Overpayment' }, 'bill1', 'at least $5.00')
    await refused('POST', `/policies/${p.number}/disbursements`, { amount: credit + 0.01, payee: 'John Smith', method: 'Check', reason: 'Overpayment' }, 'bill1', 'cannot exceed the available credit')
    await call('POST', `/policies/${p.number}/disbursements`, { amount: 100, payee: 'John Smith', method: 'Check', reason: 'Overpayment' }, 'admin1', 403)
    const d1 = await call('POST', `/policies/${p.number}/disbursements`, { amount: 100, payee: 'John Smith', method: 'Check', reason: 'Overpayment' }, 'bill1', 201)
    eq(d1.status, 'Issued', 'a small disbursement is issued at once'); expect(/^CHK/.test(d1.reference), 'check reference')
    eqMoney(d1.billing.credit, credit - 100, 'credit after the disbursement', 0.006)
    const d500 = await call('POST', `/policies/${p.number}/disbursements`, { amount: 500, payee: 'John Smith', method: 'ACH', reason: 'Overpayment' }, 'bill1', 201)
    eq(d500.status, 'Issued', 'exactly 500.00 does not need approval')
    const big = await call('POST', `/policies/${p.number}/disbursements`, { amount: 500.01, payee: 'John Smith', method: 'Check', reason: 'Overpayment' }, 'bill1', 201)
    eq(big.status, 'Pending Approval', 'above 500.00 needs the Administrator')
    let list = await call('GET', `/policies/${p.number}/disbursements`, undefined, 'bill1', 200)
    eqMoney(list.available, r2(list.credit - 500.01), 'available = credit - waiting disbursements', 0.006)
    await refused('POST', `/policies/${p.number}/disbursements`, { amount: r2(list.available + 0.01), payee: 'John Smith', method: 'Check', reason: 'Overpayment' }, 'bill1', 'cannot exceed the available credit')
    await call('POST', `/policies/${p.number}/disbursements/${big.id}/decision`, { approved: true }, 'bill1', 403)
    await refused('POST', `/policies/${p.number}/disbursements/${big.id}/decision`, { approved: false }, 'admin1', 'reason of at least 5')
    const rej = await call('POST', `/policies/${p.number}/disbursements/${big.id}/decision`, { approved: false, reason: 'Wrong payee name' }, 'admin1', 200)
    eq(rej.disbursements.find((x) => x.id === big.id).status, 'Rejected', 'rejected')
    const big2 = await call('POST', `/policies/${p.number}/disbursements`, { amount: 600, payee: 'John Smith', method: 'Check', reason: 'Overpayment' }, 'bill1', 201)
    const ok = await call('POST', `/policies/${p.number}/disbursements/${big2.id}/decision`, { approved: true }, 'admin1', 200)
    eq(ok.disbursements.find((x) => x.id === big2.id).status, 'Issued', 'approved and issued')
    eqMoney(ok.totals.credit, credit - 100 - 500 - 600, 'credit after the issued disbursements', 0.006)
    const vd = await refused('POST', `/policies/${p.number}/disbursements/${big2.id}/void`, { reason: 'abc' }, 'bill1', 'reason of at least 5')
    const v = await call('POST', `/policies/${p.number}/disbursements/${big2.id}/void`, { reason: 'Check was lost in the mail' }, 'bill1', 200)
    eq(v.disbursements.find((x) => x.id === big2.id).status, 'Voided', 'voided'); eqMoney(v.totals.credit, credit - 600, 'the credit returns when a disbursement is voided', 0.006)
    await refused('POST', `/policies/${p.number}/disbursements/${big2.id}/void`, { reason: 'Void it again' }, 'admin1', 'Only an Issued')
    // after cancellation the return premium is a credit that can be disbursed too
    await call('POST', `/policies/${p.number}/cancellations`, { reason: 'Insured request', source: 'Insured', date: addDays(today(), 30) }, 'agent1', 201)
    b = await billGet(p.number)
    expect(b.totals.credit > 0, 'credit after the cancellation')
  })

  // ---- billing 4. collections
  await run('collections', async () => {
    const p = await newPolicy(spec, 'K')
    await refused('POST', `/policies/${p.number}/collections`, { agency: 'Apex Collections' }, 'bill1', 'below the collections minimum')
    try {
      await call('PUT', '/clock', { offsetDays: 45 }, 'agent1', 200)
      await call('POST', '/billing/batch-runs', {}, 'admin1', 200)   // notice of cancellation
      await call('PUT', '/clock', { offsetDays: 60 }, 'agent1', 200)
      await call('POST', '/billing/batch-runs', {}, 'admin1', 200)   // canceled for non-payment
      const pol = await call('GET', `/policies/${p.number}`, undefined, 'bill1', 200)
      eq(pol.status, 'Canceled', 'the policy is canceled for non-payment')
      const el = await call('GET', `/policies/${p.number}/collections`, undefined, 'bill1', 200)
      eq(el.eligible, false, 'not eligible 5 days after the cancellation'); expect(el.balance >= 25, 'a balance is owed')
      await refused('POST', `/policies/${p.number}/collections`, { agency: 'Apex Collections' }, 'bill1', 'at least 30 days')
      await call('PUT', '/clock', { offsetDays: 84 }, 'agent1', 200) // the cancellation date is day 55 (notice on day 45 + 10 days)
      const el1 = await call('GET', `/policies/${p.number}/collections`, undefined, 'bill1', 200)
      eq(el1.eligible, false, 'not eligible 29 days after the cancellation'); eq(el1.daysPastDue, 29, 'days since the cancellation on day 84')
      await call('PUT', '/clock', { offsetDays: 85 }, 'agent1', 200)
      const el2 = await call('GET', `/policies/${p.number}/collections`, undefined, 'bill1', 200)
      eq(el2.eligible, true, 'eligible exactly 30 days after the cancellation'); eq(el2.daysPastDue, 30, 'days since the cancellation on day 85')
      await refused('POST', `/policies/${p.number}/collections`, { agency: 'Unknown Agency' }, 'bill1', 'Collection Agency')
      await call('POST', `/policies/${p.number}/collections`, { agency: 'Apex Collections' }, 'adj1', 403)
      const sent = await call('POST', `/policies/${p.number}/collections`, { agency: 'Apex Collections' }, 'bill1', 201)
      eq(sent.collections.status, 'In Collections', 'status'); eqMoney(sent.collections.balanceAtReferral, el2.balance, 'balance at referral', 0.006)
      await refused('POST', `/policies/${p.number}/collections`, { agency: 'Apex Collections' }, 'bill1', 'already in collections')
      await refused('POST', `/policies/${p.number}/write-offs`, { amount: 10, reason: 'Small balance' }, 'bill1', 'in collections')
      const part = r2(el2.balance / 2)
      const pr = await pay(p.number, part, '200103')
      const b1 = await billGet(p.number)
      expect(b1.paymentsInCollections.some((x) => x.id === pr.id), 'a payment received after the referral is flagged')
      await refused('POST', `/policies/${p.number}/collections/recall`, { reason: 'Paid in full' }, 'bill1', 'balance of 0.00')
      await pay(p.number, r2(el2.balance - part), '200104')
      await call('POST', `/policies/${p.number}/collections/recall`, { reason: 'Paid in full' }, 'agent1', 403)
      const rc = await call('POST', `/policies/${p.number}/collections/recall`, { reason: 'Paid in full' }, 'bill1', 200)
      eq(rc.collections.status, 'Recalled', 'recalled')
      await refused('POST', `/policies/${p.number}/collections/recall`, { reason: 'Paid in full' }, 'bill1', 'not in collections')
    } finally { await api('PUT', '/clock', { offsetDays: 0 }, 'agent1') }
  })

  // ---- billing 5. payment plan change
  await run('plan', async () => {
    const p = await newPolicy(spec, 'P')
    const sumPremium = (b) => r2(b.invoices.filter((i) => i.type === 'Premium' || i.type === 'Change').reduce((t, i) => t + i.premium, 0))
    const b0 = await billGet(p.number)
    const total0 = sumPremium(b0)
    await call('POST', `/policies/${p.number}/payment-plan-changes`, { plan: 'Quarterly' }, 'agent1', 403)
    await refused('POST', `/policies/${p.number}/payment-plan-changes`, { plan: 'Monthly' }, 'bill1', 'already on the Monthly plan')
    await refused('POST', `/policies/${p.number}/payment-plan-changes`, { plan: 'Weekly' }, 'bill1', 'New Payment Plan')
    const qt = await call('POST', `/policies/${p.number}/payment-plan-quotes`, { plan: 'Quarterly' }, 'bill1', 200)
    eq(qt.fee, 0, 'the first change of a term is free'); eq(qt.newInvoices.length, 3, 'quarterly installments left in the term')
    const planned = b0.invoices.filter((i) => i.status === 'Planned')
    eqMoney(r2(qt.newInvoices.reduce((t, i) => t + i.premium, 0)), r2(planned.reduce((t, i) => t + i.premium, 0)), 'the rescheduled premium is the premium of the planned invoices', 0.006)
    for (const i of qt.newInvoices) eqMoney(i.amount, r2(i.premium + 5), 'quarterly installment fee of 5.00', 0.001)
    const ch = await call('POST', `/policies/${p.number}/payment-plan-changes`, { plan: 'Quarterly' }, 'bill1', 201)
    eq(ch.fee, 0, 'fee of the first change'); eq(ch.billing.plan, 'Quarterly', 'plan')
    const b1 = await billGet(p.number)
    eqMoney(sumPremium(b1), total0, 'the premium of all invoices does not change', 0.006)
    eq(b1.invoices.filter((i) => i.status === 'Planned').length, 3, 'three planned installments')
    expect(!b1.invoices.some((i) => i.type === 'Fee'), 'no fee invoice for the first change')
    const ch2 = await call('POST', `/policies/${p.number}/payment-plan-changes`, { plan: 'Monthly' }, 'bill1', 201)
    eq(ch2.fee, 10, 'every later change costs 10.00')
    const b2 = await billGet(p.number)
    const fee = b2.invoices.find((i) => i.type === 'Fee' && /plan change/i.test(i.description))
    expect(fee && fee.amount === 10, 'a 10.00 plan change fee invoice is expected')
    eqMoney(sumPremium(b2), total0, 'the premium is still the same after the second change', 0.006)
    eq(b2.planChanges.length, 2, 'plan change history')
    expect(b2.events.some((e) => /Payment plan changed from Quarterly to Monthly/.test(e.what)), 'the change is in the account history')
    await refused('POST', `/policies/${p.number}/payment-plan-changes`, { plan: 'Pay in Full' }, 'bill1', undefined, 201)
    const b3 = await billGet(p.number)
    eqMoney(sumPremium(b3), total0, 'Pay in Full (rest of the balance in one invoice) keeps the premium', 0.006)
    // a canceled policy cannot change its plan
    await call('POST', `/policies/${p.number}/cancellations`, { reason: 'Insured request', source: 'Insured', date: today() }, 'agent1', 201)
    await refused('POST', `/policies/${p.number}/payment-plan-changes`, { plan: 'Quarterly' }, 'bill1', 'Only an In Force policy')
  })
  return res
}

// the worked examples of requirements 30 to 33 on the seed data (policy PA0005001, claim CL0007001)
async function runSeed() {
  const res = {}
  const run = async (name, fn) => { try { await fn(); res[name] = { s: 'PASS', m: '' } } catch (e) { res[name] = { s: 'FAIL', m: e.message } } }
  await run('worked-claim', async () => {
    const n = 'CL0007001'
    let v = await claimGet(n)
    eq(v.payments[0].status, 'Pending Approval', 'seed payment'); eqMoney(v.payments[0].net, 5500, 'seed net payment', 0.001)
    v = await call('POST', `/claims/${n}/payments/1/decision`, { approved: true }, 'sup1', 200)
    eqMoney(v.totals.paid, 5500, 'paid', 0.001); eqMoney(v.outstandingReserve, 2000, 'outstanding reserve', 0.001); eqMoney(v.netIncurred, 7500, 'net incurred', 0.001)
    await call('POST', `/claims/${n}/subrogation`, { responsibleParty: 'Zed Insurance', basis: 'Other driver at fault', targetAmount: 6000 }, 'adj1', 201)
    await call('POST', `/claims/${n}/subrogation/recoveries`, { amount: 2000, method: 'Check' }, 'adj1', 201)
    await call('POST', `/claims/${n}/salvage`, { exposure: 1, description: 'Honda Accord wreck', estimatedValue: 1200 }, 'adj1', 201)
    v = await call('POST', `/claims/${n}/salvage/1/sale`, { amount: 1200, buyer: 'Copart Auctions' }, 'adj1', 200)
    eqMoney(v.netPaid, 2300, 'net paid = 5,500 - 2,000 - 1,200', 0.001); eqMoney(v.netIncurred, 4300, 'net incurred = 2,300 + 2,000', 0.001)
  })
  await run('worked-billing', async () => {
    const n = 'PA0005001'
    const c = await call('GET', `/policies/${n}/commission`, undefined, 'bill1', 200)
    eqMoney(c.earned, 10.34, 'commission on the paid down payment 103.40 at 10%', 0.001)
    const q = await call('POST', `/policies/${n}/payment-plan-quotes`, { plan: 'Quarterly' }, 'bill1', 200)
    eq(q.newInvoices.map((i) => i.premium).join(','), '125.33,125.33,125.34', 'quarterly schedule of the seed policy'); eqMoney(q.rescheduledPremium, 376, 'rescheduled premium 10 x 37.60', 0.001)
    await call('PUT', '/clock', { offsetDays: 1 }, 'agent1', 200)
    try {
      const b = await billGet(n)
      eqMoney(b.totals.pastDue, 40.6, 'invoice 2 (40.60) is past due one day after its due date', 0.001)
      const w = await call('POST', `/policies/${n}/write-offs`, { amount: 40.6, reason: 'Small balance' }, 'bill1', 201)
      eqMoney(w.totals.pastDue, 0, 'written off', 0.001); eq(w.state, 'Current', 'state after the write-off')
    } finally { await api('PUT', '/clock', { offsetDays: 0 }, 'agent1') }
  })
  return res
}

async function main() {
  const h = await api('GET', '/health')
  if (h.status !== 200) { console.error(`The API is not running at ${BASE}. Start it first: npm run api:insurecore`); process.exit(2) }
  await api('POST', '/reset')
  for (const u of ['agent1', 'uw1', 'adj1', 'sup1', 'bill1', 'admin1']) {
    const r = await api('POST', '/auth/login', { username: u, password: 'Test@123' })
    if (r.status !== 200) { console.error('Login failed for ' + u); process.exit(2) }
    tokens[u] = r.body.token
  }
  const all = {}
  const seed = await runSeed()
  for (const spec of SPEC) {
    if (ONLY.length && !ONLY.includes(spec.product)) continue
    all[spec.product] = await runProduct(spec)
  }
  await api('PUT', '/clock', { offsetDays: 0 }, 'agent1')

  const pw = Math.max(...Object.keys(all).map((k) => k.length), 12) + 2
  console.log('\n' + 'Product'.padEnd(pw) + STEPS.map((s) => s.padEnd(14)).join(''))
  let fails = 0, passes = 0, skips = 0
  for (const [p, r] of Object.entries(all)) {
    console.log(p.padEnd(pw) + STEPS.map((s) => (r[s]?.s || '-').padEnd(14)).join(''))
    for (const s of STEPS) { if (r[s]?.s === 'FAIL') fails++; else if (r[s]?.s === 'PASS') passes++; else if (r[s]?.s === 'SKIP') skips++ }
  }
  console.log('\nWorked examples on the seed data: ' + Object.entries(seed).map(([k, v]) => `${k} ${v.s}`).join(', '))
  for (const v of Object.values(seed)) { if (v.s === 'FAIL') fails++; else passes++ }
  const details = []
  for (const [p, r] of Object.entries(all)) for (const s of STEPS) if (r[s]?.s === 'FAIL') details.push(`  ${p} / ${s}: ${r[s].m}`)
  for (const [k, v] of Object.entries(seed)) if (v.s === 'FAIL') details.push(`  seed / ${k}: ${v.m}`)
  if (details.length) console.log('\nFailures:\n' + details.join('\n'))
  console.log(`\n${passes} passed, ${fails} failed, ${skips} skipped`)
  process.exit(fails ? 1 : 0)
}
main().catch((e) => { console.error(e); process.exit(2) })
