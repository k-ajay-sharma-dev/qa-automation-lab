// InsureCore lifecycle regression check: runs the whole life of a policy for each of the 13 lines of business against the REST API
// and prints a PASS / FAIL table per product and step. Zero dependencies (Node 18+, fetch).
//
//   1. start the API first:   npm run api:insurecore        (http://localhost:5182/api/v1)
//   2. run this script:       npm run check:lob             (optional: API=http://host:port/api/v1  ONLY="General Liability,Commercial Auto")
//
// It calls POST /reset first (seed data, clock 0, defects off) and resets the clock again at the end. Exit code 1 when any step fails.
// Steps per product: account, submission, quote (worked example of requirements.html), bind with issue, billing view, payment by bill1,
// payment reversal, policy change (job, patch, quote, bind), claim (reserve, payments, approval, totals), renewal (clock into the renewal window),
// cancellation quote and cancellation. Invariants: total = premium + fee + surcharge, invoices add up to the policy total,
// a payment reduces the balance, the prorated change and the refund follow the formulas.
const BASE = (process.env.API || 'http://localhost:5182/api/v1').replace(/\/$/, '')
const ONLY = (process.env.ONLY || '').split(',').map((s) => s.trim()).filter(Boolean)

const pad = (n) => String(n).padStart(2, '0')
const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const today = () => isoOf(new Date())
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return isoOf(d) }
const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000)
const r2 = (n) => Math.round(n * 100) / 100
const IC_DAYS = (a, b) => daysBetween(a, b)
const near =(a, b, tol = 0.011) => Math.abs(a - b) <= tol

// ---- http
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
const eq = (a, b, what) => expect(a === b, `${what}: expected ${b}, got ${a}`)
const eqMoney = (a, b, what, tol) => expect(typeof a === 'number' && near(a, b, tol), `${what}: expected ${b}, got ${a}`)

// ---- the 13 products with the data of the worked examples (requirements.html sections 14 to 25)
const yearsAgo = (y, md) => `${new Date().getFullYear() - y}-${md}`
const yearsBack = (y) => { const d = new Date(); d.setFullYear(d.getFullYear() - y); return d } // today minus whole years (Professional Liability dates)
const usDate = (d) => `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${d.getFullYear()}`
const SPEC = [
  {
    product: 'Personal Auto', code: 'PA', acct: { type: 'Person', firstName: 'Paula', lastName: 'Lobcheck', dateOfBirth: '1985-03-14' }, state: 'TX', expect: { total: 517, premium: 480 },
    data: { qualification: { cancelled: 'No', commercial: 'No', dui: 'No' },
      drivers: [{ firstName: 'Paula', lastName: 'Lobcheck', dateOfBirth: '1985-03-14', licenseNumber: 'S1234567', licenseState: 'TX', yearsLicensed: '18', accidents: 0, violations: 0 }],
      vehicles: [{ vin: '1HGCM82633A004352', year: '2019', make: 'Honda', model: 'Accord', costNew: '27500', usage: 'Commute', annualMileage: '12000', garagingZip: '78701' }] },
    change: { coverages: { collisionDeductible: '250' } },
    revert: { coverages: { collisionDeductible: '500' } },
    claim: { lossType: 'Collision', driver: 1, vehicle: 1, atFault: 'No', injuries: 'No' }, cap: null,
  },
  {
    product: 'Homeowners', code: 'HO', acct: { type: 'Person', firstName: 'Hana', lastName: 'Lobcheck', dateOfBirth: '1990-07-02' }, state: 'CA', expect: { total: 1046.27, premium: 996.36 },
    data: { qualification: { primary: 'Yes', business: 'No', pool: 'No' },
      risk: { dwelling: { yearBuilt: '1998', construction: 'Frame', sqft: '2400', stories: '2', roofAge: '8', roofType: 'Asphalt', replacementCost: '300000', claims5: '0' }, protection: { protectionClass: '5', fireDistance: '3', alarm: 'Yes', sprinkler: 'No' } } },
    change: { coverages: { E: '300000' } },
    revert: { coverages: { E: '100000' } },
    claim: { lossType: 'Fire', areaOfHome: 'Kitchen', includePersonalProperty: true, includeLossOfUse: true }, cap: null, multi: 3,
  },
  {
    product: 'Commercial Property', code: 'CP', acct: { type: 'Company', companyName: 'Lobcheck Offices LLC' }, state: 'TX', expect: { total: 704.58, premium: 663 },
    data: { qualification: { loss3: 'No', owner: 'Yes' },
      risk: { location: { occupancy: 'Office', yearBuilt: '2005', construction: 'Masonry', stories: '2', sprinklered: 'Yes', protectionClass: '5', vacancy: '0' }, buildings: [{ description: 'Main office', buildingLimit: '500000', bppLimit: '100000', biLimit: '50000' }] },
      coverages: { ded: '2500' } },
    change: { coverages: { ded: '1000' } },
    revert: { coverages: { ded: '2500' } },
    claim: { lossType: 'Fire', buildingNumber: 1, includeBusinessPersonalProperty: true, includeBusinessIncome: true }, cap: 500000, multi: 3,
  },
  {
    product: 'General Liability', code: 'GL', acct: { type: 'Company', companyName: 'Lobcheck Retail Inc' }, state: 'TX', expect: { total: 537.5, premium: 500 },
    data: { qualification: { claims3: 'No', subs: 'No' },
      risk: { business: { industry: 'Retail shop and consulting', years: '5' }, classes: [{ classCode: '10002 - Retail store', base: 'Sales', amount: '400000' }, { classCode: '10001 - Office, clerical', base: 'Payroll', amount: '100000' }] },
      coverages: { limit: '1000000/2000000', ded: '1000' } },
    change: { coverages: { limit: '2000000/4000000' } },
    revert: { coverages: { limit: '1000000/2000000' } },
    claim: { lossType: 'Bodily Injury', whereItHappened: 'Customer site', thirdPartyName: 'Tom Brown' }, cap: 2000000, // the change raised the limit to 2,000,000
  },
  {
    product: "Workers' Compensation", code: 'WC', acct: { type: 'Company', companyName: 'Lobcheck Plumbing Corp' }, state: 'TX', expect: { total: 24092, premium: 23480 },
    data: { qualification: { cancelled: 'No', otherStates: 'No' },
      risk: { employer: { fein: '12-3456789', years: '8', mod: '1.10', safety: 'Yes' }, classes: [{ classCode: '5183 - Plumbing', employees: '10', payroll: '500000' }, { classCode: '8810 - Clerical office', employees: '3', payroll: '80000' }] } },
    change: { risk: { employer: { mod: '1.20' } } },
    revert: { risk: { employer: { mod: '1.10' } } },
    claim: { lossType: 'Lost Time', employeeName: 'Eva Worker', bodyPart: 'Back', daysAwayFromWork: 45 }, cap: null, multi: 2,
  },
  {
    product: 'Commercial Auto', code: 'CA', acct: { type: 'Company', companyName: 'Lobcheck Delivery LLC' }, state: 'TX', expect: { total: 6090.93, premium: 5917.98 },
    data: { qualification: { hazmat: 'No', dui: 'No' },
      risk: { business: { radius: 'Intermediate', garaging: 'TX' },
        vehicles: [{ vin: '1FDXE4FS2KDC00001', year: '2020', make: 'Ford', model: 'F-650', vclass: 'Medium truck', cost: '45000', gvw: '26000' }, { vin: '2FDXE4FS2KDC00002', year: '2021', make: 'Ford', model: 'Transit', vclass: 'Van', cost: '35000', gvw: '9500' }, { vin: '3FDXE4FS2KDC00003', year: '2022', make: 'Ford', model: 'F-150', vclass: 'Light truck', cost: '30000', gvw: '7000' }],
        drivers: [{ name: 'Pat Driver', dob: `01/01/${new Date().getFullYear() - 46}`, license: 'D1234567', years: '20', accidents: '1' }] } },
    change: { coverages: { liab: '1000000' } },
    revert: { coverages: { liab: '500000' } },
    claim: { lossType: 'Collision', vehicleNumber: 1, driverNumber: 1, atFault: 'No' }, cap: null,
  },
  {
    product: 'Businessowners', code: 'BOP', acct: { type: 'Company', companyName: 'Lobcheck Bakery LLC' }, state: 'TX', expect: { total: 1183.25, premium: 1130 },
    data: { qualification: { rented: 'No', alcohol: 'No' },
      risk: { business: { sales: '600000', years: '10' }, location: { occupancy: 'Retail', cooking: 'No', yearBuilt: '2000', construction: 'Masonry', sprinklered: 'No', protectionClass: '4' }, buildings: [{ description: 'Shop', buildingLimit: '400000', bppLimit: '100000' }] },
      coverages: { liab: '1000000', ded: '1000' } },
    change: { coverages: { liab: '2000000' } },
    revert: { coverages: { liab: '1000000' } },
    claim: { lossType: 'Fire', buildingNumber: 1, includeBusinessPersonalProperty: true }, cap: 400000, multi: 2,
  },
  {
    product: 'Personal Umbrella', code: 'UMB', acct: { type: 'Person', firstName: 'Uma', lastName: 'Lobcheck', dateOfBirth: '1975-05-05' }, state: 'TX', expect: { total: 261.16, premium: 230.4 },
    data: { qualification: { cancelled: 'No', business: 'No' },
      risk: { underlying: [{ policyType: 'Auto', carrier: 'Acme Mutual', policyNumber: 'AUTO-1001', liabilityLimit: '250000' }, { policyType: 'Homeowners', carrier: 'Acme Mutual', policyNumber: 'HOME-2002', liabilityLimit: '300000' }], exposure: { drivers: '2', homes: '1', vehicles: '2', watercraft: '0', youthful: '0' } },
      coverages: { limit: '1000000' } },
    change: { risk: { exposure: { vehicles: '3' } } },
    revert: { risk: { exposure: { vehicles: '2' } } },
    claim: { lossType: 'Liability', underlyingPolicyType: 'Auto', injuries: 'Yes', thirdPartyName: 'Sam Smith', location: 'Highway 35 near Austin' }, cap: 1000000,
  },
  // ---- the 5 lines of requirements sections 21 to 25
  {
    product: 'Dwelling Fire', code: 'DF', acct: { type: 'Person', firstName: 'Dora', lastName: 'Lobcheck', dateOfBirth: '1972-09-09' }, state: 'TX', expect: { total: 1694.47, premium: 1628.75 },
    data: { qualification: { ownerOcc: 'No', cancelled: 'No' },
      risk: { dwelling: { yearBuilt: '1995', construction: 'Masonry', sqft: '1800', roofAge: '8', replacementCost: '200000', protectionClass: '5' }, occupancy: { type: 'Tenant occupied', units: '1', rent: '1800', vacantMonths: '0' } },
      coverages: { liab: '100000', ded: '1000' } },
    change: { coverages: { liab: '300000' } },
    revert: { coverages: { liab: '100000' } },
    claim: { lossType: 'Fire', includeLossOfRent: true }, cap: 200000, multi: 2,
  },
  {
    product: 'Commercial Umbrella', code: 'CU', acct: { type: 'Company', companyName: 'Lobcheck Metalworks Inc' }, state: 'TX', expect: { total: 1747, premium: 1680 },
    data: { qualification: { cancelled: 'No', claims3: 'No' },
      risk: { business: { industry: 'Manufacturing', revenue: '12000000', employees: '85', years: '12' },
        underlying: [{ policyType: 'General Liability', carrier: 'Acme Mutual', policyNumber: 'GL-1001', liabilityLimit: '1000000' }, { policyType: 'Commercial Auto', carrier: 'Acme Mutual', policyNumber: 'CA-2002', liabilityLimit: '1000000' }] },
      coverages: { limit: '2000000' } },
    change: { coverages: { limit: '5000000' } },
    revert: { coverages: { limit: '2000000' } },
    claim: { lossType: 'Bodily Injury', underlyingPolicyType: 'General Liability', thirdPartyName: 'Sam Smith' }, cap: 2000000,
  },
  {
    product: 'Inland Marine', code: 'IM', acct: { type: 'Company', companyName: 'Lobcheck Builders LLC' }, state: 'TX', expect: { total: 621.55, premium: 582 },
    data: { qualification: { loss3: 'No', water: 'No' },
      risk: { insured: { businessType: 'Contractor', years: '9', storage: 'Locked building' },
        items: [{ description: 'Laser level set', serial: 'LL-100234', itemClass: 'Contractors equipment', value: '25000', location: 'Job sites' }, { description: 'Camera kit', serial: 'CK-884412', itemClass: 'Cameras and media', value: '8000', location: 'Away from premises' }] },
      coverages: { valuation: 'Actual Cash Value', ded: '250' } },
    change: { coverages: { valuation: 'Replacement Cost' } },
    revert: { coverages: { valuation: 'Actual Cash Value' } },
    claim: { lossType: 'Theft', itemNumber: 1, policeReportNumber: 'PR-123456' }, cap: 25000,
  },
  {
    product: 'Professional Liability', code: 'PL', acct: { type: 'Company', companyName: 'Lobcheck Consulting LLC' }, state: 'TX', expect: { total: 2031.44, premium: 1957.5 },
    data: { qualification: { known: 'No', cancelled: 'No' },
      risk: { firm: { profession: 'Consultant', revenue: '800000', professionals: '6', years: '7', retroDate: usDate(yearsBack(3)) }, history: { claims5: '1', largest: '20000', priorCover: 'Yes' } },
      coverages: { limit: '2000000', ded: '10000' } },
    change: { coverages: { ded: '2500' } },
    revert: { coverages: { ded: '10000' } },
    claim: { lossType: 'Error or Omission', allegedErrorDate: usDate(yearsBack(1)), thirdPartyName: 'Client Corp', claimForm: 'Lawsuit filed' }, cap: 2000000, multi: 2,
  },
  {
    product: 'Cyber', code: 'CY', acct: { type: 'Company', companyName: 'Lobcheck Software Ltd' }, state: 'TX', expect: { total: 1439.5, premium: 1380 },
    data: { qualification: { incident: 'No', pci: 'No' },
      risk: { business: { industry: 'Professional services', revenue: '8000000', employees: '40', records: '50000' }, controls: { mfa: 'All users', backups: 'Offline and tested', edr: 'Yes', training: 'Yes', encryption: 'No' } },
      coverages: { limit: '1000000', ded: '10000' } },
    change: { coverages: { ded: '5000' } },
    revert: { coverages: { ded: '10000' } },
    claim: { lossType: 'Ransomware', includeBusinessIncome: true }, cap: 1000000, multi: 2,
  },
]
const STEPS = ['account', 'submission', 'quote', 'term6', 'bind', 'billing', 'payment', 'reversal', 'change', 'change-return', 'claim', 'renewal', 'cancel-quote', 'cancel']

// ---- shared invariants
function checkQuote(q, what) {
  const lines = q.risks || q.vehicles || [], disc = q.discount ?? q.multiCarDiscount ?? 0
  eqMoney(q.totalCost, r2(q.premium + q.policyFee + q.surcharge), `${what}: total = premium + fee + surcharge`, 0.005)
  eqMoney(q.policyFee, 25, `${what}: policy fee`, 0.001)
  expect(near(q.surcharge, r2(q.premium * 0.025), 0.006), `${what}: surcharge ${q.surcharge} is not 2.5% of ${q.premium}`)
  const sum = lines.reduce((t, l) => t + l.premium, 0)
  eqMoney(r2(sum + disc + (q.renewalAdjustment || 0)), q.premium, `${what}: lines + discount + renewal adjustment = premium`, 0.015)
  for (const l of lines) eqMoney(r2((l.coverages || []).reduce((t, c) => t + c.premium, 0)), l.premium, `${what}: parts of "${l.description || l.vehicle}" add up`, 0.015)
}
function checkInvoices(bill, pol, what) {
  const sumPremium = r2(bill.invoices.filter((i) => i.type === 'Premium' || i.type === 'Change').reduce((t, i) => t + i.premium, 0))
  const discount = bill.plan === 'Pay in Full' ? r2(pol.premiumBeforeFees * 0.03) : 0
  eqMoney(sumPremium, r2(pol.totalPremium - discount), `${what}: invoices add up to the policy total`, 0.011)
  for (const i of bill.invoices.filter((x) => x.type !== 'Fee')) eqMoney(i.amount, r2(i.premium + i.fee), `${what}: invoice ${i.number} amount = premium + fee`, 0.005)
  eqMoney(bill.totals.charges, r2(bill.invoices.filter((i) => i.status !== 'Void').reduce((t, i) => t + i.amount, 0)), `${what}: total charges`, 0.011)
}

async function runProduct(spec) {
  const res = {}, ctx = { spec }
  const run = async (name, fn) => {
    const need = { submission: ['account'], quote: ['submission'], term6: ['quote'], bind: ['quote'], billing: ['bind'], payment: ['billing'], reversal: ['payment'], change: ['bind'], 'change-return': ['change'], claim: ['bind'], renewal: ['change'], 'cancel-quote': ['bind'], cancel: ['cancel-quote'] }[name] || []
    if (need.some((n) => res[n]?.s !== 'PASS')) { res[name] = { s: 'SKIP', m: 'needs ' + need.join(', ') }; return }
    try { await fn(); res[name] = { s: 'PASS', m: '' } } catch (e) { res[name] = { s: 'FAIL', m: e.message } }
  }

  await run('account', async () => {
    const a = await call('POST', '/accounts', { ...spec.acct, address: { street: '100 Lob Check Way', city: 'Austin', state: spec.state, zip: '78701' }, phone: '512-555-0100', email: 'lob@example.com' }, 'agent1', 201)
    ctx.acctId = a.id
  })
  await run('submission', async () => {
    const body = { accountId: ctx.acctId, data: { ...spec.data, policyInfo: { effectiveDate: today(), term: '12 Months', state: spec.state, paymentPlan: 'Monthly' } } }
    if (spec.product !== 'Personal Auto') body.product = spec.product
    const s = await call('POST', '/submissions', body, 'agent1', 201)
    eq(s.product, spec.product, 'product')
    ctx.sub = s.id
    const g = await call('GET', `/submissions/${s.id}`, undefined, 'agent1', 200)
    eq(g.status, 'Draft', 'status')
  })
  await run('quote', async () => {
    const s = await call('POST', `/submissions/${ctx.sub}/quote`, {}, 'agent1', 200)
    eq(s.status, 'Quoted', 'status')
    checkQuote(s.quote, 'quote')
    eqMoney(s.quote.totalCost, spec.expect.total, 'total of the worked example', 0.005)
    eqMoney(s.quote.premium, spec.expect.premium, 'premium of the worked example', 0.005)
    ctx.quote = s.quote
    const blockBind = s.underwritingIssues.filter((i) => i.type === 'Block Bind' && !i.approved)
    eq(blockBind.length, 0, 'open Block Bind issues')
  })
  await run('term6', async () => {
    const body = { accountId: ctx.acctId, data: { ...spec.data, policyInfo: { effectiveDate: today(), term: '6 Months', state: spec.state, paymentPlan: 'Monthly' } } }
    if (spec.product !== 'Personal Auto') body.product = spec.product
    const s = await call('POST', '/submissions', body, 'agent1', 201)
    const q = (await call('POST', `/submissions/${s.id}/quote`, {}, 'agent1', 200)).quote
    checkQuote(q, '6 month quote')
    const wcConst = spec.product === "Workers' Compensation" ? 160 : 0 // the expense constant is flat
    eqMoney(q.premium, r2((ctx.quote.premium - wcConst) / 2 + wcConst), '6 months premium = half of the 12 months premium', 0.03 * Math.max(1, (q.risks || q.vehicles || []).length))
    const pol = await call('POST', `/submissions/${s.id}/bind`, {}, 'agent1', 201) // Bound, not issued
    eq(pol.status, 'Bound', 'bound policy status')
    eq(IC_DAYS(pol.effectiveDate, pol.expirationDate) < 200, true, '6 month term length')
    await call('POST', '/claims', { policyNumber: pol.number, lossDate: today(), location: 'x', description: 'Claim on a Bound policy', reportedBy: 'Insured', reporterName: 'T', ...spec.claim }, 'adj1', 422) // not in force
  })
  await run('bind', async () => {
    const p = await call('POST', `/submissions/${ctx.sub}/bind`, { issue: true }, 'agent1', 201)
    expect(p.number.startsWith(spec.code), `policy number ${p.number} should start with ${spec.code}`)
    eq(p.status, 'In Force', 'status')
    eq(p.product, spec.product, 'product')
    eqMoney(p.totalPremium, spec.expect.total, 'policy total', 0.005)
    eqMoney(p.premiumBeforeFees, spec.expect.premium, 'premium before fees', 0.005)
    ctx.pol = p.number
    if (spec.product === 'Personal Auto') {
      const seed = await call('GET', '/policies/PA0005001', undefined, 'agent1', 200)
      eqMoney(seed.totalPremium, 517, 'seed policy PA0005001 total', 0.001)
      eqMoney(seed.premiumBeforeFees, 480, 'seed policy PA0005001 premium', 0.001)
    }
  })
  await run('billing', async () => {
    const b = await call('GET', `/policies/${ctx.pol}/billing`, undefined, 'bill1', 200)
    const p = await call('GET', `/policies/${ctx.pol}`, undefined, 'bill1', 200)
    eq(b.plan, 'Monthly', 'plan'); eq(b.invoices.length, 12, 'invoices')
    checkInvoices(b, p, 'billing')
    eq(b.invoices[0].fee, 0, 'down payment installment fee')
    eqMoney(b.totals.balanceDue, b.invoices[0].amount, 'balance due = first invoice (the others are planned)', 0.005)
    ctx.first = b.invoices[0].amount
  })
  await run('payment', async () => {
    const before = await call('GET', `/policies/${ctx.pol}/billing`, undefined, 'bill1', 200)
    const amt = r2(ctx.first / 2)
    const pay = await call('POST', `/policies/${ctx.pol}/payments`, { amount: amt, method: 'Check', reference: '100234', receivedDate: today() }, 'bill1', 201)
    ctx.payId = pay.id
    const after = await call('GET', `/policies/${ctx.pol}/billing`, undefined, 'bill1', 200)
    eqMoney(after.totals.paid, r2(before.totals.paid + amt), 'paid', 0.005)
    eqMoney(after.totals.balanceDue, r2(before.totals.balanceDue - amt), 'payment reduces the balance due', 0.005)
    await call('POST', `/policies/${ctx.pol}/payments`, { amount: 50, method: 'Check', reference: '100235' }, 'agent1', 403)
  })
  await run('reversal', async () => {
    const before = await call('GET', `/policies/${ctx.pol}/billing`, undefined, 'bill1', 200)
    const after = await call('POST', `/policies/${ctx.pol}/payments/${ctx.payId}/reversal`, { reason: 'Insufficient funds' }, 'bill1', 200)
    eq(after.payments.find((x) => x.id === ctx.payId).status, 'Reversed', 'payment status')
    eqMoney(after.totals.paid, r2(before.totals.paid - ctx.first / 2), 'paid after reversal', 0.011)
    const fee = after.invoices.find((i) => i.type === 'Fee')
    expect(fee && fee.amount === 25, 'returned payment fee of 25.00 expected')
    eqMoney(after.totals.balanceDue, r2(ctx.first + 25), 'balance due = first invoice + returned payment fee', 0.011)
  })
  await run('change', async () => {
    const before = await call('GET', `/policies/${ctx.pol}`, undefined, 'agent1', 200)
    const job = await call('POST', `/policies/${ctx.pol}/changes`, { effectiveDate: today(), description: 'Regression check change' }, 'agent1', 201)
    eq(job.kind, 'Change', 'kind')
    await call('POST', `/policies/${ctx.pol}/changes`, { effectiveDate: today(), description: 'second job' }, 'agent1', 409)
    await call('PATCH', `/submissions/${job.id}`, { policyInfo: { effectiveDate: '2031-01-01' } }, 'agent1', 422)
    const patched = await call('PATCH', `/submissions/${job.id}`, spec.change, 'agent1', 200)
    eq(patched.status, 'Draft', 'status after patch')
    const q = await call('POST', `/submissions/${job.id}/quote`, {}, 'agent1', 200)
    const c = q.quote.change
    expect(c, 'quote.change expected')
    expect(c.difference > 0, `the change should raise the premium (difference ${c.difference})`)
    eqMoney(c.proratedChange, r2(c.difference * c.remainingDays / c.totalDays), 'prorated change', 0.011)
    eqMoney(c.totalChange, r2(c.proratedChange + c.surcharge), 'total change = prorated + surcharge', 0.011)
    eqMoney(c.currentPremium, before.premiumBeforeFees, 'current premium of the change quote', 0.005)
    const bound = await call('POST', `/submissions/${job.id}/bind`, {}, 'agent1', 200)
    eq(bound.number, ctx.pol, 'same policy')
    eqMoney(bound.totalPremium, r2(before.totalPremium + c.totalChange), 'policy total after the change', 0.011)
    eqMoney(bound.premiumBeforeFees, r2(before.premiumBeforeFees + c.proratedChange), 'premium before fees after the change', 0.011)
    const b = await call('GET', `/policies/${ctx.pol}/billing`, undefined, 'bill1', 200)
    const inv = b.invoices.find((i) => i.type === 'Change')
    expect(inv && near(inv.amount, c.totalChange), 'a Change invoice with the additional premium is expected')
    checkInvoices(b, bound, 'billing after change')
    const g = await call('GET', `/policies/${ctx.pol}`, undefined, 'agent1', 200)
    eq(g.openJob, null, 'open job')
    ctx.afterChange = g
  })
  await run('change-return', async () => {
    const before = await call('GET', `/policies/${ctx.pol}`, undefined, 'agent1', 200)
    const bBefore = await call('GET', `/policies/${ctx.pol}/billing`, undefined, 'bill1', 200)
    const job = await call('POST', `/policies/${ctx.pol}/changes`, { effectiveDate: today(), description: 'Revert the change' }, 'agent1', 201)
    await call('PATCH', `/submissions/${job.id}`, spec.revert, 'agent1', 200)
    const q = await call('POST', `/submissions/${job.id}/quote`, {}, 'agent1', 200)
    const c = q.quote.change
    expect(c.difference < 0 && c.totalChange < 0, `a return premium is expected (difference ${c.difference}, total ${c.totalChange})`)
    eqMoney(c.totalChange, r2(c.proratedChange + c.surcharge), 'total change = prorated + surcharge', 0.011)
    const bound = await call('POST', `/submissions/${job.id}/bind`, {}, 'agent1', 200)
    eqMoney(bound.totalPremium, r2(before.totalPremium + c.totalChange), 'policy total after the return premium', 0.011)
    eqMoney(bound.totalPremium, spec.expect.total, 'the policy total is back to the original', 0.02)
    const b = await call('GET', `/policies/${ctx.pol}/billing`, undefined, 'bill1', 200)
    eqMoney(b.totals.balanceDue, r2(bBefore.totals.balanceDue + c.totalChange), 'a return premium reduces the balance due (credit)', 0.011)
    eqMoney(b.totals.paid, r2(bBefore.totals.paid - c.totalChange), 'the credit counts as paid', 0.011)
    ctx.afterChange = await call('GET', `/policies/${ctx.pol}`, undefined, 'agent1', 200)
  })
  await run('claim', async () => {
    const body = { policyNumber: ctx.pol, lossDate: today(), location: 'Test location 1', description: 'Regression check claim', reportedBy: 'Insured', reporterName: 'Test Reporter', ...spec.claim }
    const c = await call('POST', '/claims', body, 'adj1', 201)
    expect(c.exposures.length >= 1, 'at least one exposure')
    if (spec.multi) eq(c.exposures.length, spec.multi, 'number of exposures')
    const withDed = c.exposures.filter((e) => e.deductible > 0)
    if (spec.multi) expect(withDed.length <= 1, 'the deductible applies once: ' + withDed.length + ' exposures have a deductible')
    const e1 = c.exposures[0], ded = e1.deductible
    if (spec.cap) {
      const bad = await api('PUT', `/claims/${c.number}/exposures/1/reserve`, { amount: spec.cap + 1, reason: 'Initial estimate' }, 'sup1')
      expect(bad.status === 422 && JSON.stringify(bad.body).includes('limit of the policy'), 'reserve above the policy limit must be refused: ' + failMsg(bad))
    }
    await call('PUT', `/claims/${c.number}/exposures/1/reserve`, { amount: 20000, reason: 'Initial estimate' }, 'adj1', 422) // over the adjuster authority (10,000)
    let cl = await call('PUT', `/claims/${c.number}/exposures/1/reserve`, { amount: 20000, reason: 'Initial estimate' }, 'sup1', 200)
    eq(cl.exposures[0].reserve, 20000, 'reserve')
    const p1 = await call('POST', `/claims/${c.number}/exposures/1/payments`, { payee: 'First Payee', type: 'Partial', grossAmount: ded + 1000 }, 'adj1', 201)
    eqMoney(p1.deductible, ded, 'deductible taken from the first payment', 0.001)
    eqMoney(p1.net, 1000, 'net of the first payment', 0.001)
    eq(p1.status, 'Paid', 'first payment status')
    const p2 = await call('POST', `/claims/${c.number}/exposures/1/payments`, { payee: 'Second Payee', type: 'Partial', grossAmount: 6000 }, 'adj1', 201)
    eq(p2.deductible, 0, 'deductible of the second payment')
    eq(p2.status, 'Pending Approval', 'a net above 5,000 needs approval from the Adjuster')
    cl = await call('GET', `/claims/${c.number}`, undefined, 'adj1', 200)
    eqMoney(cl.totals.pending, 6000, 'pending', 0.001); eqMoney(cl.totals.paid, 1000, 'paid before approval', 0.001)
    eqMoney(cl.totals.remaining, 20000 - 1000 - 6000, 'remaining = reserve - paid - pending', 0.001)
    await call('POST', `/claims/${c.number}/payments/${p2.id}/decision`, { approved: true }, 'adj1', 403)
    cl = await call('POST', `/claims/${c.number}/payments/${p2.id}/decision`, { approved: true }, 'sup1', 200)
    eqMoney(cl.totals.paid, 7000, 'paid after approval', 0.001); eqMoney(cl.totals.pending, 0, 'pending after approval', 0.001); eqMoney(cl.totals.remaining, 13000, 'remaining after approval', 0.001)
    eq(cl.exposures[0].deductibleLeft, 0, 'deductible left')
    const refused = await call('POST', `/claims/${c.number}/exposures/1/payments`, { payee: 'Too much', type: 'Partial', grossAmount: 13001 }, 'adj1', 422)
    expect(JSON.stringify(refused).includes('remaining reserve'), 'a payment above the remaining reserve must be refused')
    const close = await api('POST', `/claims/${c.number}/closure`, {}, 'adj1')
    expect(close.status === 422 && close.body.error.code === 'CANNOT_CLOSE', 'closing with an open exposure must be refused: ' + failMsg(close))
  })
  await run('renewal', async () => {
    const pol = ctx.afterChange
    const off = daysBetween(today(), pol.expirationDate) - 30
    await call('POST', `/policies/${ctx.pol}/renewals`, {}, 'agent1', 422) // too early: more than 60 days before expiry
    await call('PUT', '/clock', { offsetDays: off }, 'agent1', 200)
    const job = await call('POST', `/policies/${ctx.pol}/renewals`, {}, 'agent1', 201)
    eq(job.kind, 'Renewal', 'kind')
    eq(job.data.policyInfo.effectiveDate, pol.expirationDate, 'renewal effective date = expiration of the old policy')
    const q = await call('POST', `/submissions/${job.id}/quote`, {}, 'agent1', 200)
    checkQuote(q.quote, 'renewal quote')
    expect(q.quote.renewalAdjustment > 0, 'the 3% renewal adjustment must be applied')
    eqMoney(q.quote.renewalAdjustment, r2(q.quote.premium * 0.03 / 1.03), 'renewal adjustment = 3% of the premium before it', 0.02)
    const np = await call('POST', `/submissions/${job.id}/bind`, { issue: true }, 'agent1', 201)
    expect(np.number === ctx.pol + '-02', `renewal number ${np.number} should be ${ctx.pol}-02`)
    eq(np.renewalOf, ctx.pol, 'renewalOf'); eq(np.effectiveDate, pol.expirationDate, 'renewal effective date'); eq(np.status, 'In Force', 'status')
    const old = await call('GET', `/policies/${ctx.pol}`, undefined, 'agent1', 200)
    eq(old.renewedBy, np.number, 'renewedBy')
    const b = await call('GET', `/policies/${np.number}/billing`, undefined, 'bill1', 200)
    checkInvoices(b, np, 'billing of the renewal')
    await call('POST', `/policies/${ctx.pol}/renewals`, {}, 'agent1', 422) // already renewed
    ctx.renewed = np.number
  })
  // the clock goes back to 0 before the cancellation
  await api('PUT', '/clock', { offsetDays: 0 }, 'agent1')
  await run('cancel-quote', async () => {
    const pol = await call('GET', `/policies/${ctx.pol}`, undefined, 'agent1', 200)
    const date = addDays(today(), 30)
    const q = await call('POST', `/policies/${ctx.pol}/cancellation-quotes`, { date, source: 'Insured' }, 'agent1', 200)
    const total = daysBetween(pol.effectiveDate, pol.expirationDate), remaining = daysBetween(date, pol.expirationDate)
    eq(q.totalDays, total, 'total days'); eq(q.remaining, remaining, 'remaining days')
    const base = r2(pol.premiumBeforeFees * remaining / total)
    eqMoney(q.refundBase, base, 'refund base = premium x remaining / total days', 0.011)
    eqMoney(q.penalty, r2(base * 0.1), 'short-rate penalty of 10% (insured request)', 0.011)
    eqMoney(q.refund, r2(q.refundBase - q.penalty), 'refund = base - penalty', 0.011)
    const carrier = await call('POST', `/policies/${ctx.pol}/cancellation-quotes`, { date, source: 'Carrier' }, 'agent1', 200)
    eq(carrier.penalty, 0, 'no penalty for a carrier cancellation')
    await call('POST', `/policies/${ctx.pol}/cancellation-quotes`, { date: addDays(today(), -1), source: 'Insured' }, 'agent1', 422)
    ctx.cq = q; ctx.cdate = date
  })
  await run('cancel', async () => {
    const reason = { 'Personal Auto': 'Sold vehicle', Homeowners: 'Sold home' }[spec.product] || 'Insured request'
    const p = await call('POST', `/policies/${ctx.pol}/cancellations`, { reason, source: 'Insured', date: ctx.cdate }, 'agent1', 201)
    eq(p.status, 'Canceled', 'status')
    eq(p.canceled.date, ctx.cdate, 'cancellation date'); eqMoney(p.canceled.refund, ctx.cq.refund, 'refund = the quoted refund', 0.001)
    await call('POST', `/policies/${ctx.pol}/cancellations`, { reason, source: 'Insured', date: ctx.cdate }, 'agent1', 409)
    const b = await call('GET', `/policies/${ctx.pol}/billing`, undefined, 'bill1', 200)
    eq(b.state, 'Canceled', 'billing state')
    expect(b.totals.cancellationBalanceOwed >= 0 && b.totals.credit >= 0, 'cancellation balance and credit must not be negative')
    await call('POST', `/policies/${ctx.pol}/changes`, { effectiveDate: today(), description: 'change after cancel' }, 'agent1', 409)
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
  for (const spec of SPEC) {
    if (ONLY.length && !ONLY.includes(spec.product)) continue
    all[spec.product] = await runProduct(spec)
  }
  await api('PUT', '/clock', { offsetDays: 0 }, 'agent1')

  const pw = Math.max(...Object.keys(all).map((k) => k.length)) + 2
  console.log('\n' + 'Product'.padEnd(pw) + STEPS.map((s) => s.padEnd(14)).join(''))
  let fails = 0, passes = 0, skips = 0
  for (const [p, r] of Object.entries(all)) {
    console.log(p.padEnd(pw) + STEPS.map((s) => (r[s]?.s || '-').padEnd(14)).join(''))
    for (const s of STEPS) { if (r[s]?.s === 'FAIL') fails++; else if (r[s]?.s === 'PASS') passes++; else if (r[s]?.s === 'SKIP') skips++ }
  }
  const details = []
  for (const [p, r] of Object.entries(all)) for (const s of STEPS) if (r[s]?.s === 'FAIL') details.push(`  ${p} / ${s}: ${r[s].m}`)
  if (details.length) console.log('\nFailures:\n' + details.join('\n'))
  console.log(`\n${passes} passed, ${fails} failed, ${skips} skipped`)
  process.exit(fails ? 1 : 0)
}
main().catch((e) => { console.error(e); process.exit(2) })
