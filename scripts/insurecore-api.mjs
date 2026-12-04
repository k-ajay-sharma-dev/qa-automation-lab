// InsureCore PolicyHub practice REST API: the system under test for the "Insurance Domain Lab" section.
// Zero dependencies (node:http only). Start it with:   npm run api:insurecore      (http://localhost:5182/api/v1)
//
// It runs the SAME business rules as the InsureCore web app (rating, underwriting, claims, billing): this file loads
// public/practice-site/insurecore/ic-core.js and puts a REST skin on it. Data lives in memory on the server and is reset
// to the same seed on every start and on POST /api/v1/reset. It is separate from the browser data of the web app.
//
// Conventions
//   * JSON in, JSON out. CORS is open. Dates are ISO 8601 (YYYY-MM-DD). Money is a JSON number with 2 decimals.
//   * Errors: { "error": { "code": "VALIDATION_FAILED", "message": "...", "details": [{ "field": "drivers[0].dateOfBirth", "message": "..." }] } }
//   * Auth: POST /auth/login returns a token; send  Authorization: Bearer <token>
//   * Users (password Test@123): agent1 Producer, uw1 Underwriter, adj1 Adjuster, sup1 Claims Supervisor,
//                                bill1 Billing Clerk, admin1 Administrator, locked1 (always 403)
//
// Endpoints (all under /api/v1)
//   GET    /health                                   200 { status: "UP" }
//   POST   /reset                                    200 { status: "RESET" }   restores seed data, clock 0, defects off, drops tokens
//   POST   /auth/login                               { username, password } -> 200 { token, user } · 400 · 401 INVALID_CREDENTIALS · 403 USER_LOCKED
//   GET    /defects                                  200 { mode, count, ids? }  (ids hidden in mystery mode)
//   PUT    /defects                                  { mode: "off" | "all" | "mystery", area?: "Policy"|"Claims"|"Billing", count?: 5 } or { mode: "ids", ids: ["D01"] }
//   GET    /defects/answer-key                       200 the full defect catalogue (spoilers)
//   GET    /clock    PUT /clock                      { offsetDays } -> 200 { offsetDays, billingDate }   (the billing date)
//   POST   /accounts                                 auth · 201 account · 422 VALIDATION_FAILED · 409 DUPLICATE_ACCOUNT
//   GET    /accounts?lastName=&state=                auth · 200 { data: [account] }
//   GET    /accounts/{id}                            auth · 200 · 404 ACCOUNT_NOT_FOUND
//   GET    /products                                 auth · 200 { data: [{ name, code, description, lossTypes }] }  (Personal Auto, Homeowners, ...)
//   POST   /submissions                              auth · { accountId, product?, data? } -> 201 submission (+ Location). product defaults to "Personal Auto".
//                                                    For a non-auto product (for example "Homeowners") data carries { qualification: { <key>: "Yes"|"No" },
//                                                    policyInfo, risk: { <section>: { <field>: value } }, coverages: { <key>: value } } (no drivers / vehicles);
//                                                    the quote has ratingBasis and risks instead of ratedDriver and vehicles. PATCH takes the same parts.
//                                                    Claims on such a policy take lossType, lossDate and the LOB fields (Homeowners: areaOfHome,
//                                                    includePersonalProperty, includeLossOfUse, injuries, thirdPartyName) instead of driver and vehicle.
//   GET    /submissions/{id}      PATCH /submissions/{id}   (PATCH merges the parts you send; arrays are replaced)
//   POST   /submissions/{id}/quote                   200 quote · 422 VALIDATION_FAILED (step errors) · 422 NOT_ELIGIBLE (Block Quote issue)
//   POST   /submissions/{id}/approval-requests       { issueKey } -> 201 (Producer asks the Underwriter)
//   POST   /submissions/{id}/approvals               { issueKey } -> 201 · 403 FORBIDDEN unless Underwriter
//   POST   /submissions/{id}/bind                    { issue?: true } -> 201 policy · 422 NOT_QUOTED | UW_APPROVAL_REQUIRED
//                                                    (for a policy change: 200 and the changed policy; for a renewal: 201 and the new policy period)
//   POST   /policies/{number}/changes                { effectiveDate, description } -> 201 change job (a submission with kind "Change")
//                                                    · 422 VALIDATION_FAILED · 409 JOB_IN_PROGRESS · 409 NOT_CHANGEABLE. Then use the submission
//                                                    endpoints: PATCH data (policyInfo.effectiveDate, term, state and paymentPlan are read only: 422
//                                                    READ_ONLY_FIELD), POST quote (quote.change has the prorated amounts), approvals, bind.
//   POST   /policies/{number}/renewals               -> 201 renewal job (kind "Renewal") · 422 RENEWAL_NOT_ALLOWED. Same endpoints afterwards.
//   GET|POST /accounts/{id}/notes   /policies/{number}/notes   /claims/{number}/notes     { topic?, subject, body } -> 201 · 422
//   GET    /policies/{number}                        200 policy · 404 POLICY_NOT_FOUND
//   POST   /policies/{number}/cancellation-quotes    { date, source } -> 200 refund preview
//   POST   /policies/{number}/cancellations          { reason, source, date } -> 201 policy · 422 VALIDATION_FAILED
//   GET    /policies/{number}/billing                200 { plan, state, totals, invoices, payments, refunds, events }
//   POST   /policies/{number}/payments               Billing Clerk · { amount, method, reference?, receivedDate? } -> 201 · 403 · 422
//   POST   /policies/{number}/payments/{id}/reversal Billing Clerk · { reason } -> 200
//   POST   /policies/{number}/refunds                Billing Clerk · { amount, method } -> 201 · 422
//   POST   /policies/{number}/reinstatement          Billing Clerk -> 200 policy · 422
//   POST   /billing/batch-runs                       Administrator -> 200 { billingDate, actions: [...] }
//   POST   /claims                                   Adjuster or Supervisor · see body in the lessons -> 201 claim · 422 COVERAGE_NOT_VERIFIED
//   GET    /claims/{number}                          200 claim with exposures, payments and totals
//   PUT    /claims/{number}/exposures/{n}/reserve    { amount, reason } -> 200 claim · 422
//   POST   /claims/{number}/exposures/{n}/payments   { payee, type: "Partial"|"Final", grossAmount } -> 201 payment · 422
//   POST   /claims/{number}/payments/{id}/decision   Supervisor · { approved: true|false } -> 200 claim
//   POST   /claims/{number}/closure                  Adjuster or Supervisor -> 200 claim · 422 CANNOT_CLOSE
//   Policy administration (requirements 26 to 28; the policy shows producer, renewalStatus, nonRenewal, rewriteOf, rewrittenAs, underwritingReview, audit, facultative)
//   POST   /policies/{number}/cancellation-rescissions  Producer/Underwriter/Administrator · { reason } -> 200 policy · 409 NOT_RESCINDABLE (after the date) · 422
//   POST   /policies/{number}/rewrites               Producer/Underwriter/Administrator · { type: "Full Term"|"New Term", effectiveDate? } -> 201 new policy (Bound, waits for review) · 422 CANNOT_REWRITE
//   POST   /policies/{number}/rewrite-decision       (number of the NEW policy) Underwriter · { approved, reason? } -> 200 · 422 NOT_PENDING_REVIEW
//   POST   /policies/{number}/non-renewals           Producer/Underwriter/Administrator · { reason, noticeDate, comment? } -> 201 policy · 422 (notice at least 60 days before expiration)
//   DELETE /policies/{number}/non-renewals           withdraw before the notice date -> 200 policy · 422 CANNOT_WITHDRAW. Renewals of a non-renewing policy: 422 RENEWAL_NOT_ALLOWED
//   POST   /policies/{number}/producer-transfers     Underwriter/Administrator · { producer: code or name, reason, scope?: "policy"|"account" } -> 200 { policiesChanged, policy }
//   POST|GET|PUT /policies/{number}/audit            Underwriter/Administrator · POST starts (201), GET reads, PUT { actuals: [..] } saves a draft; only after expiration, WC or GL
//   POST   /policies/{number}/audit/preview          { actuals: [one amount per audited class] } -> 200 final premium, difference, surcharge, total
//   POST   /policies/{number}/audit/completion       { actuals } -> 200 { audit, billing } · 409 AUDIT_COMPLETE · 422 (additional premium = invoice, return premium = credit)
//   Reinsurance (requirements 29, TRAINING SIMPLIFICATION)
//   GET    /reinsurance/treaties   GET /reinsurance/report      Underwriter/Administrator · treaties per product, ceded premium and recoveries
//   PUT    /reinsurance/treaties/{product}                   Administrator · { quotaSharePercent, retention, limit, xolRatePercent } (product URL encoded)
//   GET    /policies/{number}/reinsurance   GET /claims/{number}/reinsurance      Underwriter/Administrator/Claims Supervisor
//   POST   /policies/{number}/facultative-cessions   { exposure, percent, reinsurer } -> 201 (exposure above retention + limit) · POST .../decision Underwriter { approved, reason? }
//   Claims and billing extension (requirements 30 to 33; full list in scripts/insurecore-claims-api.mjs; claims show netPaid, netIncurred, siu, litigation, subrogation, salvage, vendors, activities; billing shows commission, writeOffs, disbursements, collections, planChanges)
//   GET /claims?litigation=&siu=&subrogation=   POST /claims/{number}/reopen (Supervisor)   POST .../siu-referral   POST .../siu-referral/decision (Supervisor or Administrator)
//   POST /claims/{number}/subrogation | /subrogation/demand | /subrogation/recoveries | /subrogation/closure     POST .../salvage and .../salvage/{id}/sale
//   POST /claims/{number}/litigation | /litigation/settlements | /litigation/settlements/decision | /litigation/dismissal     PUT .../litigation/legal-reserve
//   GET /vendors   POST /claims/{number}/vendors (+ /{id}/release)   POST .../activities (+ /{id}/completion)   GET /activities   a payment can take  vendorAssignmentId  as vendor payee
//   GET /commission-rates   GET /policies/{number}/commission   POST /policies/{number}/write-offs   GET|POST /policies/{number}/disbursements (+ /{id}/decision, /{id}/void)
//   GET|POST /policies/{number}/collections (+ /recall)   POST /policies/{number}/payment-plan-quotes and /payment-plan-changes
import { createServer } from 'node:http'
import { readFileSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { registerClaimsApi } from './insurecore-claims-api.mjs' // claims and billing extension endpoints (requirements 30 to 33)

const PORT = Number(process.env.PORT_INSURECORE) || 5182
const root = join(dirname(fileURLToPath(import.meta.url)), '..')

// ---- the business rules are the web app's rules: load ic-core.js with an in-memory localStorage
const mem = new Map()
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) }
// the line of business definitions (ic-lob-*.js, for example Homeowners) are loaded right after the core, like in app.html
const icDir = join(root, 'public', 'practice-site', 'insurecore')
const lobFiles = readdirSync(icDir).filter((f) => /^ic-(lob|ext)-.*\.js$/.test(f) && !/-ui\.js$/.test(f)).sort() // ic-ext-*.js = extensions without DOM (policy administration, claims, ...); *-ui.js files are browser only
const IC = new Function(readFileSync(join(icDir, 'ic-core.js'), 'utf8') + '\n' + lobFiles.map((f) => readFileSync(join(icDir, f), 'utf8')).join('\n') + '\n;return IC')()
const tokens = new Map()
function resetAll() {
  mem.clear(); tokens.clear(); IC.reset(); IC.setClock(0); IC.setDefects({ mode: 'off', ids: [] })
}
resetAll()

class HttpError extends Error {
  constructor(status, code, message, details) { super(message); this.status = status; this.code = code; this.details = details }
}
const err = (s, c, m, d) => new HttpError(s, c, m, d)

function send(res, status, body, headers = {}) {
  const json = body === undefined ? '' : JSON.stringify(body)
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', ...headers })
  res.end(json)
}
async function readJson(req) {
  const chunks = []
  for await (const c of req) chunks.push(c)
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (!raw) return {}
  try { return JSON.parse(raw) } catch { throw err(400, 'INVALID_JSON', 'The request body is not valid JSON') }
}
function auth(req, roles) {
  const h = req.headers.authorization || ''
  const u = tokens.get(h.replace(/^Bearer\s+/i, ''))
  if (!u) throw err(401, 'UNAUTHORIZED', 'A valid Bearer token is required')
  if (roles && !roles.includes(u.role)) throw err(403, 'FORBIDDEN', `Role ${u.role} is not allowed to do this. Required: ${roles.join(' or ')}`)
  return u
}

// ---- mapping between the API (ISO dates, readable names) and the web app's record shapes
const isoToUi = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? IC.fmtDate(v) : v == null ? '' : String(v))
const uiToIso = (v) => IC.parseDate(v) || v
const str = (v) => (v == null ? '' : String(v))
const FIELD = { first: 'firstName', last: 'lastName', dob: 'dateOfBirth', lic: 'licenseNumber', licState: 'licenseState', yrs: 'yearsLicensed', eff: 'effectiveDate', cost: 'costNew', mileage: 'annualMileage', zip: 'garagingZip', desc: 'description', addr: 'street', lossDate: 'lossDate', police: 'policeReport', reporter: 'reporterName', thirdParty: 'thirdPartyName' }
function fieldName(path, prefix = '') {
  const parts = path.split('.')
  const out = parts.map((p, i) => (/^\d+$/.test(p) ? `[${p}]` : (i ? '.' : '') + (FIELD[p] || p))).join('')
  return (prefix ? prefix + '.' : '') + out.replace(/\.\[/g, '[')
}
const apiMsg = (m) => m.replace(/MM\/DD\/YYYY/g, 'YYYY-MM-DD').replace(/(\d{2})\/(\d{2})\/(\d{4})/g, '$3-$1-$2')
const detailsFrom = (errs, prefix) => errs.map((e) => ({ field: fieldName(e.path, prefix), message: apiMsg(e.msg) }))
function validationFailed(errs, prefix) { return err(422, 'VALIDATION_FAILED', 'The request has validation errors', detailsFrom(errs, prefix)) }

const db = () => IC.load()
const find = (list, id) => list.find((x) => String(x.id) === String(id))
const account = (id) => find(db().accounts, id) || (() => { throw err(404, 'ACCOUNT_NOT_FOUND', `Account ${id} not found`) })()
const policyBy = (n) => db().policies.find((p) => p.number === String(n).toUpperCase()) || (() => { throw err(404, 'POLICY_NOT_FOUND', `Policy ${n} not found`) })()
const claimBy = (n) => db().claims.find((c) => c.number === String(n).toUpperCase()) || (() => { throw err(404, 'CLAIM_NOT_FOUND', `Claim ${n} not found`) })()
const submissionBy = (id) => find(db().submissions, id) || (() => { throw err(404, 'SUBMISSION_NOT_FOUND', `Submission ${id} not found`) })()
const money = (n) => Math.round(n * 100) / 100

function accountView(a) {
  return { id: a.id, type: a.type, firstName: a.first || undefined, lastName: a.last || undefined, companyName: a.company || undefined, dateOfBirth: a.dob ? uiToIso(a.dob) : undefined, address: { street: a.addr, city: a.city, state: a.state, zip: a.zip }, phone: a.phone || undefined, email: a.email || undefined }
}
function createAccount(b) {
  const f = { type: b.type || 'Person', first: str(b.firstName).trim(), last: str(b.lastName).trim(), company: str(b.companyName).trim(), dob: isoToUi(b.dateOfBirth), addr: str(b.address?.street).trim(), city: str(b.address?.city).trim(), state: str(b.address?.state), zip: str(b.address?.zip), phone: str(b.phone), email: str(b.email) }
  const e = []
  const bad = (p, m) => e.push({ field: p, message: m })
  if (!['Person', 'Company'].includes(f.type)) bad('type', 'type must be Person or Company')
  if (f.type === 'Person') {
    if (!f.first) bad('firstName', 'firstName is required')
    if (!f.last) bad('lastName', 'lastName is required')
    const d = IC.parseDate(f.dob)
    if (!f.dob) bad('dateOfBirth', 'dateOfBirth is required')
    else if (!d) bad('dateOfBirth', 'dateOfBirth must be an ISO date YYYY-MM-DD')
    else if (d > IC.today()) bad('dateOfBirth', 'dateOfBirth cannot be in the future')
  } else if (!f.company) bad('companyName', 'companyName is required for a Company')
  if (!f.addr) bad('address.street', 'street is required')
  if (!f.city) bad('address.city', 'city is required')
  if (!f.state || !IC.STATES[f.state]) bad('address.state', 'state is required and must be one of ' + Object.keys(IC.STATES).join(', '))
  if (!/^\d{5}$/.test(f.zip)) bad('address.zip', 'zip must be 5 digits')
  if (f.phone && !/^\d{3}-\d{3}-\d{4}$/.test(f.phone)) bad('phone', 'phone must be 555-555-5555')
  if (f.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) bad('email', 'email is not valid')
  if (e.length) throw err(422, 'VALIDATION_FAILED', 'The request has validation errors', e)
  if (!IC.def('D10')) {
    const dup = db().accounts.find((a) => (f.type === 'Person' ? a.type === 'Person' && a.first.toLowerCase() === f.first.toLowerCase() && a.last.toLowerCase() === f.last.toLowerCase() && a.dob === f.dob : a.type === 'Company' && a.company.toLowerCase() === f.company.toLowerCase()))
    if (dup) throw err(409, 'DUPLICATE_ACCOUNT', `A matching account already exists (account ${dup.id})`)
  }
  const a = { id: IC.nextId('acct'), type: f.type, first: f.first, last: f.last, company: f.company, dob: f.dob, addr: f.addr, city: f.city, state: f.state, zip: f.zip, phone: f.phone, email: f.email, created: IC.today() }
  db().accounts.push(a); IC.save()
  return a
}

// submission data in/out
function applyData(sub, d = {}) {
  const x = sub.data, lob = IC.lobOf(sub)
  if (lob) return applyLobData(sub, lob, d)
  if (d.qualification) for (const k of ['cancelled', 'commercial', 'dui']) if (d.qualification[k] !== undefined) x.qual[k] = str(d.qualification[k])
  if (d.policyInfo) {
    const i = d.policyInfo
    if (i.effectiveDate !== undefined) x.info.eff = isoToUi(i.effectiveDate)
    for (const [k, to] of [['term', 'term'], ['state', 'state'], ['paymentPlan', 'plan'], ['priorInsurer', 'priorInsurer'], ['priorYears', 'priorYears']]) if (i[k] !== undefined) x.info[to] = str(i[k])
  }
  if (d.producer !== undefined) x.producer = str(d.producer)
  if (Array.isArray(d.drivers)) x.drivers = d.drivers.map((r) => ({ first: str(r.firstName), last: str(r.lastName), dob: isoToUi(r.dateOfBirth), lic: str(r.licenseNumber), licState: str(r.licenseState), yrs: str(r.yearsLicensed), accidents: str(r.accidents ?? 0), violations: str(r.violations ?? 0) }))
  if (Array.isArray(d.vehicles)) x.vehicles = d.vehicles.map((r) => ({ vin: str(r.vin), year: str(r.year), make: str(r.make), model: str(r.model), cost: str(r.costNew), usage: str(r.usage), mileage: str(r.annualMileage), zip: str(r.garagingZip) }))
  if (d.coverages) {
    const c = d.coverages, t = x.cov
    if (c.liability !== undefined) t.liab = str(c.liability)
    if (c.collisionDeductible !== undefined) t.coll = str(c.collisionDeductible)
    if (c.comprehensiveDeductible !== undefined) t.comp = str(c.comprehensiveDeductible)
    for (const [k, to] of [['uninsuredMotorist', 'um'], ['rental', 'rental'], ['roadside', 'roadside']]) if (c[k] !== undefined) t[to] = !!c[k]
  }
}
// non-auto products: qualification answers, policyInfo, risk sections and coverages are generic (see the LOB contract in ic-core.js)
function applyLobData(sub, lob, d) {
  const x = sub.data
  if (d.qualification) for (const q of lob.qual) if (d.qualification[q.key] !== undefined) x.qual[q.key] = str(d.qualification[q.key])
  if (d.policyInfo) {
    const i = d.policyInfo
    if (i.effectiveDate !== undefined) x.info.eff = isoToUi(i.effectiveDate)
    for (const [k, to] of [['term', 'term'], ['state', 'state'], ['paymentPlan', 'plan'], ['priorInsurer', 'priorInsurer'], ['priorYears', 'priorYears']]) if (i[k] !== undefined) x.info[to] = str(i[k])
  }
  if (d.producer !== undefined) x.producer = str(d.producer)
  if (d.risk) {
    for (const s of lob.sections) {
      const v = d.risk[s.key]
      if (v === undefined) continue
      const conv = (r) => { const o = IC.blankItem(s); for (const f of s.fields) if (r[f.path] !== undefined) o[f.path] = f.type === 'check' ? !!r[f.path] : str(r[f.path]); return o }
      if (s.repeating) { if (Array.isArray(v)) x.risk[s.key] = v.map(conv) }
      else if (v && typeof v === 'object') x.risk[s.key] = conv({ ...x.risk[s.key], ...v })
    }
  }
  if (d.coverages) {
    for (const c of lob.coverages) {
      if (c.type === 'ro' || d.coverages[c.key] === undefined) continue
      x.cov[c.key] = c.type === 'check' ? !!d.coverages[c.key] : str(d.coverages[c.key])
      if (c.auto) { if (x.cov[c.key] === '') delete x.cov['_' + c.key]; else IC.lobCovEdited(sub, c.key) }
    }
  }
  IC.lobSyncCov(sub)
}
function dataView(x) {
  const lob = IC.lobOf({ data: x })
  if (lob) {
    return {
      qualification: { ...x.qual },
      policyInfo: { effectiveDate: uiToIso(x.info.eff), term: x.info.term, state: x.info.state, paymentPlan: x.info.plan, priorInsurer: x.info.priorInsurer || undefined, priorYears: x.info.priorYears || undefined },
      risk: JSON.parse(JSON.stringify(x.risk)),
      coverages: Object.fromEntries(lob.coverages.map((c) => [c.key, c.type === 'ro' ? c.calc(x.cov, x) : x.cov[c.key]])),
    }
  }
  return {
    qualification: { cancelled: x.qual.cancelled, commercial: x.qual.commercial, dui: x.qual.dui },
    policyInfo: { effectiveDate: uiToIso(x.info.eff), term: x.info.term, state: x.info.state, paymentPlan: x.info.plan, priorInsurer: x.info.priorInsurer || undefined, priorYears: x.info.priorYears || undefined },
    drivers: x.drivers.map((r) => ({ firstName: r.first, lastName: r.last, dateOfBirth: uiToIso(r.dob), licenseNumber: r.lic, licenseState: r.licState, yearsLicensed: r.yrs, accidents: Number(r.accidents), violations: Number(r.violations) })),
    vehicles: x.vehicles.map((r) => ({ vin: r.vin, year: r.year, make: r.make, model: r.model, costNew: r.cost, usage: r.usage, annualMileage: r.mileage, garagingZip: r.zip })),
    coverages: { liability: x.cov.liab, collisionDeductible: x.cov.coll, comprehensiveDeductible: x.cov.comp, uninsuredMotorist: x.cov.um, rental: x.cov.rental, roadside: x.cov.roadside },
  }
}
function quoteView(q) {
  if (q.basis) {
    return { product: q.product, renewalAdjustment: q.adjustment || 0, change: q.change ? { effectiveDate: q.change.date, currentPremium: q.change.current, newPremium: q.change.newPremium, difference: q.change.difference, remainingDays: q.change.remainingDays, totalDays: q.change.totalDays, proratedChange: q.change.prorated, surcharge: q.change.tax, totalChange: q.change.total } : undefined, state: q.state,
      ratingBasis: q.basis.map((b) => ({ name: b[0], value: b[1] })), risks: q.lines.map((v) => ({ description: v.vehicle, coverages: v.parts.map((p) => ({ name: p[0], premium: p[1] })), premium: v.total })), discount: q.discount, premium: q.premium, policyFee: q.fee, surcharge: q.tax, totalCost: q.total }
  }
  return { renewalAdjustment: q.adjustment || 0, change: q.change ? { effectiveDate: q.change.date, currentPremium: q.change.current, newPremium: q.change.newPremium, difference: q.change.difference, remainingDays: q.change.remainingDays, totalDays: q.change.totalDays, proratedChange: q.change.prorated, surcharge: q.change.tax, totalChange: q.change.total } : undefined, state: q.state, ratedDriver: q.ratedDriver, driverFactor: q.factor, vehicles: q.lines.map((v) => ({ vehicle: v.vehicle, coverages: v.parts.map((p) => ({ name: p[0], premium: p[1] })), premium: v.total })), multiCarDiscount: q.discount, premium: q.premium, policyFee: q.fee, surcharge: q.tax, totalCost: q.total }
}
function submissionView(s) {
  return { id: s.id, product: s.data.product, kind: s.kind || 'New Business', policyNumber: s.polId ? db().policies.find((x) => x.id === s.polId).number : undefined, accountId: s.acct, status: s.status, data: dataView(s.data), underwritingIssues: IC.uwIssues(s).map((i) => ({ key: i.key, type: i.sev, message: i.msg, approvalRequested: i.requested, approved: i.approved })), quote: s.quote ? quoteView(s.quote) : null }
}
function invalidatePlan(s) { if (s.quote) { s.quote = null; s.status = 'Draft' } }

function policyView(p) {
  return { number: p.number, product: p.data.product, status: p.status, accountId: p.acct, effectiveDate: p.eff, expirationDate: p.exp, term: p.term, paymentPlan: p.billing.plan, renewalOf: p.renewalOf ? db().policies.find((x) => x.id === p.renewalOf).number : null, renewedBy: p.renewedBy ? db().policies.find((x) => x.id === p.renewedBy).number : null, openJob: IC.openJob(p) ? IC.openJob(p).id : null, totalPremium: p.premium, premiumBeforeFees: p.premiumBeforeFees, pendingCancellation: p.pendingCancel ? { noticeDate: p.pendingCancel.notice, cancellationDate: p.pendingCancel.date } : null, canceled: p.canceled ? { date: p.canceled.date, reason: p.canceled.reason, source: p.canceled.source, refund: p.canceled.refund } : null, lapse: p.lapse, ...policyAdminView(p) }
}
// policy administration fields (requirements sections 26 to 29)
function policyAdminView(p) {
  const other = (id) => (id ? db().policies.find((x) => x.id === id) : null)
  return { producer: p.data.producer, renewalStatus: p.nonRenew ? 'Non-renewing' : 'Normal', nonRenewal: p.nonRenew ? { reason: p.nonRenew.reason, noticeDate: p.nonRenew.notice, flaggedBy: p.nonRenew.by } : null,
    rewriteOf: other(p.rewriteOf)?.number || null, rewriteType: p.rewriteType || null, rewrittenAs: other(p.rewrittenAs)?.number || null, underwritingReview: p.uwReview ? p.uwReview.status : null,
    audit: p.audit ? { status: p.audit.status, required: p.audit.required, rows: p.audit.rows.map((r) => ({ class: r.i + 1, name: r.label, base: r.base, estimated: r.estimated, actual: r.actual === '' ? null : Number(r.actual) })), result: p.audit.result } : null,
    facultative: p.fac ? { status: p.fac.status, exposure: p.fac.exposure, percent: p.fac.pct, reinsurer: p.fac.reinsurer } : null }
}
function billingView(p) {
  const asOf = IC.billingDate(), v = IC.billingView(p, asOf)
  return { billingDate: asOf, plan: p.billing.plan, state: v.state, totals: { charges: v.total, paid: v.paid, balanceDue: v.due, pastDue: v.past, credit: v.credit, cancellationBalanceOwed: v.cancelOwed },
    invoices: v.invoices.map((i) => ({ number: i.n, type: i.type, description: i.label, billDate: i.billDate, dueDate: i.due, premium: i.premium, fee: i.fee, amount: i.amount, applied: i.applied, remaining: i.remaining, status: i.status })),
    payments: p.billing.payments.map((x) => ({ id: x.id, receivedDate: x.date, method: x.method, reference: x.ref, amount: x.amount, status: x.status, reason: x.reason || undefined })), refunds: p.billing.refunds, events: p.billing.events, ...(IC.CX ? IC.CX.billingView(p, asOf) : {}) }
}
function claimView(c) {
  const t = IC.claimTotals(c)
  return { number: c.number, status: c.status, product: c.product || 'Personal Auto', details: c.extra ? Object.fromEntries(c.extra.map((r) => [r[0], r[1]])) : undefined, policyNumber: db().policies.find((p) => p.id === c.pol).number, lossDate: c.lossDate, lossType: c.lossType, atFault: c.atFault, injuries: c.injuries, escalated: c.escalated,
    totals: { reserve: t.reserve, paid: t.paid, pending: t.pending, remaining: t.remaining },
    exposures: c.exposures.map((e) => ({ number: e.n, type: e.type, claimant: e.claimant, coverage: e.cov, deductible: e.ded, deductibleLeft: e.dedLeft, reserve: e.reserve, paid: e.paid, status: e.status })),
    payments: c.payments.map((p) => ({ id: p.id, exposure: p.exp, payee: p.payee, type: p.kind, gross: p.gross, deductible: p.ded, net: p.net, status: p.status, createdBy: p.by, vendorAssignmentId: p.vendorAssign || undefined })), ...(IC.CX ? IC.CX.claimView(c) : {}) }
}

// ---- routing
const pathRoutes = []
const route = (method, pattern, fn) => pathRoutes.push({ method, re: new RegExp('^' + pattern.replace(/\{(\w+)\}/g, '([^/]+)') + '/?$'), fn })

route('GET', '/health', () => ({ status: 200, body: { status: 'UP', service: 'InsureCore practice API', version: '1.0.0' } }))
route('POST', '/reset', () => { resetAll(); return { status: 200, body: { status: 'RESET' } } })
route('POST', '/auth/login', async ({ req }) => {
  const b = await readJson(req)
  if (!b.username || !b.password) throw err(400, 'VALIDATION_FAILED', 'username and password are required', [{ field: !b.username ? 'username' : 'password', message: 'is required' }])
  const rec = IC.USERS[b.username]
  if (!rec || rec.pw !== b.password) throw err(401, 'INVALID_CREDENTIALS', 'The user name or password is incorrect')
  if (rec.locked) throw err(403, 'USER_LOCKED', 'The account is locked')
  const token = randomUUID()
  tokens.set(token, { username: b.username, name: rec.name, role: rec.role })
  return { status: 200, body: { token, tokenType: 'Bearer', expiresIn: 3600, user: { username: b.username, name: rec.name, role: rec.role } } }
})
route('GET', '/defects', () => { const c = IC.enabled(); return { status: 200, body: { mode: c.mode, count: c.ids.length, ...(c.mode === 'mystery' ? {} : { ids: c.ids }) } } })
route('PUT', '/defects', async ({ req }) => {
  auth(req)
  const b = await readJson(req)
  let cfg
  if (b.mode === 'off') cfg = { mode: 'off', ids: [] }
  else if (b.mode === 'all') cfg = { mode: 'all', ids: IC.DEFECTS.map((d) => d.id) }
  else if (b.mode === 'mystery') cfg = { mode: 'mystery', ids: IC.mysteryPick(Number(b.count) || 5, b.area) }
  else if (b.mode === 'ids' && Array.isArray(b.ids)) cfg = { mode: 'ids', ids: b.ids.filter((i) => IC.DEFECTS.some((d) => d.id === i)) }
  else throw err(400, 'VALIDATION_FAILED', 'mode must be off, all, mystery or ids', [{ field: 'mode', message: 'off | all | mystery | ids' }])
  IC.setDefects(cfg)
  return { status: 200, body: { mode: cfg.mode, count: cfg.ids.length, ...(cfg.mode === 'mystery' ? {} : { ids: cfg.ids }) } }
})
route('GET', '/defects/answer-key', () => ({ status: 200, body: { active: IC.enabled().ids, defects: IC.DEFECTS } }))
route('GET', '/clock', () => ({ status: 200, body: { offsetDays: IC.clockOffset(), billingDate: IC.billingDate() } }))
route('PUT', '/clock', async ({ req }) => {
  auth(req)
  const b = await readJson(req)
  if (!Number.isInteger(b.offsetDays) || b.offsetDays < -365 || b.offsetDays > 3650) throw err(400, 'VALIDATION_FAILED', 'offsetDays must be an integer between -365 and 3650', [{ field: 'offsetDays', message: 'integer -365..3650' }])
  IC.setClock(b.offsetDays)
  return { status: 200, body: { offsetDays: IC.clockOffset(), billingDate: IC.billingDate() } }
})

route('POST', '/accounts', async ({ req }) => { auth(req); const a = createAccount(await readJson(req)); return { status: 201, body: accountView(a), headers: { Location: `/api/v1/accounts/${a.id}` } } })
route('GET', '/accounts', ({ req, url }) => {
  auth(req)
  const ln = (url.searchParams.get('lastName') || '').trim(), st = url.searchParams.get('state')
  const norm = (x) => (IC.def('D09') ? String(x || '') : String(x || '').toLowerCase())
  const list = db().accounts.filter((a) => (!ln || norm(a.type === 'Company' ? a.company : a.last).includes(norm(ln))) && (!st || a.state === st))
  return { status: 200, body: { data: list.map(accountView) } }
})
route('GET', '/accounts/{id}', ({ req, m }) => { auth(req); return { status: 200, body: accountView(account(m[1])) } })

route('GET', '/products', ({ req }) => { auth(req); return { status: 200, body: { data: Object.values(IC.LOBS).map((l) => ({ name: l.name, code: l.code, description: l.blurb, lossTypes: l.claim.lossTypes })) } } })
route('POST', '/submissions', async ({ req }) => {
  auth(req, ['Producer', 'Underwriter', 'Administrator'])
  const b = await readJson(req)
  if (!Number.isInteger(b.accountId)) throw err(400, 'VALIDATION_FAILED', 'accountId is required', [{ field: 'accountId', message: 'must be an integer' }])
  const a = account(b.accountId)
  if (b.product !== undefined && !IC.LOBS[b.product]) throw err(422, 'VALIDATION_FAILED', 'The request has validation errors', [{ field: 'product', message: 'product must be one of ' + Object.keys(IC.LOBS).join(', ') }])
  const s = IC.blankSub(a, b.product || undefined); s.id = IC.nextId('sub'); s.acct = a.id
  applyData(s, b.data); db().submissions.push(s); IC.save()
  return { status: 201, body: submissionView(s), headers: { Location: `/api/v1/submissions/${s.id}` } }
})
route('GET', '/submissions/{id}', ({ req, m }) => { auth(req); return { status: 200, body: submissionView(submissionBy(m[1])) } })
route('PATCH', '/submissions/{id}', async ({ req, m }) => {
  auth(req, ['Producer', 'Underwriter', 'Administrator'])
  const s = submissionBy(m[1])
  if (s.status === 'Bound' || s.status === 'Withdrawn') throw err(409, 'SUBMISSION_CLOSED', `Submission is ${s.status} and cannot be changed`)
  const body = await readJson(req)
  if (s.kind && body.policyInfo) {
    const i = body.policyInfo, d = s.data.info
    const ro = [['effectiveDate', isoToUi(i.effectiveDate), d.eff], ['term', i.term, d.term], ['state', i.state, d.state]].concat(s.kind === 'Change' ? [['paymentPlan', i.paymentPlan, d.plan]] : [])
    const bad = ro.filter(([k, v, cur]) => i[k] !== undefined && String(v) !== String(cur))
    if (bad.length) throw err(422, 'READ_ONLY_FIELD', `These fields cannot be changed on a ${s.kind.toLowerCase()}`, bad.map(([k]) => ({ field: 'policyInfo.' + k, message: 'is read only' })))
  }
  applyData(s, body); invalidatePlan(s); IC.save()
  return { status: 200, body: submissionView(s) }
})
route('POST', '/submissions/{id}/quote', ({ req, m }) => {
  auth(req, ['Producer', 'Underwriter', 'Administrator'])
  const s = submissionBy(m[1])
  if (s.status === 'Bound' || s.status === 'Withdrawn') throw err(409, 'SUBMISSION_CLOSED', `Submission is ${s.status}`)
  const errs = IC.validateAll(s, 5)
  if (errs.length) throw validationFailed(errs)
  const blockers = IC.uwIssues(s).filter((i) => i.sev === 'Block Quote')
  if (blockers.length) throw err(422, 'NOT_ELIGIBLE', 'A quote cannot be produced for this risk', blockers.map((b) => ({ field: b.key, message: b.msg })))
  s.quote = s.kind === 'Change' ? IC.rateChange(s, db().policies.find((x) => x.id === s.polId)) : IC.rate(s); s.status = 'Quoted'; IC.save()
  return { status: 200, body: submissionView(s) }
})
route('POST', '/submissions/{id}/approval-requests', async ({ req, m }) => {
  const u = auth(req, ['Producer', 'Administrator'])
  const s = submissionBy(m[1]), b = await readJson(req)
  const issue = IC.uwIssues(s).find((i) => i.key === b.issueKey)
  if (!issue) throw err(404, 'ISSUE_NOT_FOUND', `No underwriting issue ${b.issueKey}`)
  if (issue.sev !== 'Block Bind') throw err(422, 'NOT_APPROVABLE', 'Only Block Bind issues can be sent for approval')
  s.requests[issue.key] = u.username; IC.save()
  return { status: 201, body: submissionView(s) }
})
route('POST', '/submissions/{id}/approvals', async ({ req, m }) => {
  const u = auth(req, ['Underwriter'])
  const s = submissionBy(m[1]), b = await readJson(req)
  const issue = IC.uwIssues(s).find((i) => i.key === b.issueKey)
  if (!issue) throw err(404, 'ISSUE_NOT_FOUND', `No underwriting issue ${b.issueKey}`)
  if (issue.sev !== 'Block Bind') throw err(422, 'NOT_APPROVABLE', 'Only Block Bind issues can be approved')
  s.approvals[issue.key] = u.username; IC.save()
  return { status: 201, body: submissionView(s) }
})
route('POST', '/submissions/{id}/bind', async ({ req, m }) => {
  const u = auth(req, ['Producer', 'Underwriter', 'Administrator'])
  const s = submissionBy(m[1]), b = await readJson(req)
  if (s.status === 'Bound') throw err(409, 'ALREADY_BOUND', 'The submission is already bound')
  if (s.status !== 'Quoted' || !s.quote) throw err(422, 'NOT_QUOTED', 'The submission must be quoted before it can be bound')
  const open = IC.uwIssues(s).filter((i) => i.sev === 'Block Bind' && !i.approved)
  if (open.length) throw err(422, 'UW_APPROVAL_REQUIRED', 'Underwriter approval is required before binding', open.map((i) => ({ field: i.key, message: i.msg })))
  const stale = IC.jobBindCheck(s)
  if (stale) throw err(409, 'POLICY_NOT_AVAILABLE', stale)
  if (s.kind === 'Change') {
    const cp = db().policies.find((x) => x.id === s.polId)
    IC.applyChange(s, cp, u.name)
    return { status: 200, body: policyView(cp) }
  }
  if (s.kind === 'Renewal') {
    const np = IC.renewalPolicy(s, db().policies.find((x) => x.id === s.polId), b.issue ? 'In Force' : 'Bound', u.name)
    return { status: 201, body: policyView(np), headers: { Location: `/api/v1/policies/${np.number}` } }
  }
  const pol = IC.policyFromSub(s, db(), b.issue ? 'In Force' : 'Bound')
  if (b.issue) pol.history.push({ t: new Date().toISOString(), what: 'Policy issued', by: u.name })
  s.status = 'Bound'; db().policies.push(pol); IC.save()
  return { status: 201, body: policyView(pol), headers: { Location: `/api/v1/policies/${pol.number}` } }
})

route('POST', '/policies/{n}/changes', async ({ req, m }) => {
  auth(req, ['Producer', 'Underwriter', 'Administrator'])
  const p = policyBy(m[1]), b = await readJson(req)
  const open = IC.openJob(p)
  if (open) throw err(409, 'JOB_IN_PROGRESS', `A ${open.kind.toLowerCase()} job (submission ${open.id}) is already in progress on this policy`)
  if (p.status !== 'In Force') throw err(409, 'NOT_CHANGEABLE', `A ${p.status} policy cannot be changed`)
  const { errs, date } = IC.changeCheck(p, isoToUi(b.effectiveDate || ''), b.description)
  if (errs.length) throw err(422, 'VALIDATION_FAILED', 'The request has validation errors', errs.map((e) => ({ field: { date: 'effectiveDate', reason: 'description' }[e.path], message: apiMsg(e.msg) })))
  const s = IC.newJob('Change', p, { eff: p.eff, changeDate: date, reason: String(b.description).trim() })
  return { status: 201, body: submissionView(s), headers: { Location: `/api/v1/submissions/${s.id}` } }
})
route('POST', '/policies/{n}/renewals', ({ req, m }) => {
  auth(req, ['Producer', 'Underwriter', 'Administrator'])
  const p = policyBy(m[1]), errs = IC.renewCheck(p)
  if (errs.length) throw err(422, 'RENEWAL_NOT_ALLOWED', 'The policy cannot be renewed', errs.map((x) => ({ message: x })))
  const s = IC.newJob('Renewal', p, { eff: p.exp })
  return { status: 201, body: submissionView(s), headers: { Location: `/api/v1/submissions/${s.id}` } }
})
const notesView = (e) => ({ data: (e.notes || []).map((n) => ({ topic: n.topic, subject: n.subject, body: n.body, author: n.by, date: n.t })) })
function noteRoutes(base, finder) {
  route('GET', base + '/{id}/notes', ({ req, m }) => { auth(req); return { status: 200, body: notesView(finder(m[1])) } })
  route('POST', base + '/{id}/notes', async ({ req, m }) => {
    const u = auth(req)
    const e = finder(m[1]), b = await readJson(req), bad = []
    if (!String(b.subject || '').trim()) bad.push({ field: 'subject', message: 'is required' })
    if (!String(b.body || '').trim()) bad.push({ field: 'body', message: 'is required' })
    if (b.topic !== undefined && !['General', 'Customer contact', 'Underwriting', 'Payment', 'Coverage'].includes(b.topic)) bad.push({ field: 'topic', message: 'must be General, Customer contact, Underwriting, Payment or Coverage' })
    if (bad.length) throw err(422, 'VALIDATION_FAILED', 'The request has validation errors', bad)
    IC.addNote(e, b.topic || 'General', String(b.subject).trim(), String(b.body).trim(), u.name)
    return { status: 201, body: notesView(e) }
  })
}
noteRoutes('/accounts', account)
noteRoutes('/policies', policyBy)
noteRoutes('/claims', claimBy)

route('GET', '/policies/{n}', ({ req, m }) => { auth(req); return { status: 200, body: policyView(policyBy(m[1])) } })
function cancelChecks(p, b) {
  const e = []
  const dt = IC.parseDate(isoToUi(b.date))
  if (!['Insured', 'Carrier'].includes(b.source)) e.push({ field: 'source', message: 'source must be Insured or Carrier' })
  if (!dt) e.push({ field: 'date', message: 'date must be an ISO date YYYY-MM-DD' })
  else if (dt < p.eff) e.push({ field: 'date', message: 'date cannot be before the policy effective date' })
  else if (dt > p.exp) e.push({ field: 'date', message: 'date cannot be after the policy expiration date' })
  else if (b.source === 'Insured' && dt < IC.today()) e.push({ field: 'date', message: 'date cannot be in the past for an insured-requested cancellation' })
  else if (b.source === 'Carrier' && IC.daysBetween(IC.today(), dt) < 10) e.push({ field: 'date', message: 'a carrier cancellation requires at least 10 days notice' })
  return { e, dt }
}
route('POST', '/policies/{n}/cancellation-quotes', async ({ req, m }) => {
  auth(req)
  const p = policyBy(m[1]), b = await readJson(req), { e, dt } = cancelChecks(p, b)
  if (e.length) throw err(422, 'VALIDATION_FAILED', 'The request has validation errors', e)
  return { status: 200, body: IC.cancelQuote(p, dt, b.source) }
})
route('POST', '/policies/{n}/cancellations', async ({ req, m }) => {
  const u = auth(req)
  const p = policyBy(m[1]), b = await readJson(req)
  if (!(p.status === 'In Force' || p.status === 'Bound')) throw err(409, 'NOT_CANCELABLE', `A ${p.status} policy cannot be canceled`)
  const { e, dt } = cancelChecks(p, b)
  if (!b.reason) e.push({ field: 'reason', message: 'reason is required' })
  if (e.length) throw err(422, 'VALIDATION_FAILED', 'The request has validation errors', e)
  const q = IC.cancelQuote(p, dt, b.source)
  p.status = 'Canceled'; p.canceled = { date: dt, reason: b.reason, source: b.source, refund: q.refund }
  p.history.push({ t: new Date().toISOString(), what: `Canceled (${b.reason}), refund ${IC.money(q.refund)}`, by: u.name }); IC.save()
  return { status: 201, body: policyView(p) }
})
route('GET', '/policies/{n}/billing', ({ req, m }) => { auth(req); return { status: 200, body: billingView(policyBy(m[1])) } })
route('POST', '/policies/{n}/payments', async ({ req, m }) => {
  const u = auth(req, ['Billing Clerk'])
  const p = policyBy(m[1]), b = await readJson(req)
  const f = { amount: b.amount === undefined ? '' : String(b.amount), method: str(b.method), ref: str(b.reference), date: isoToUi(b.receivedDate || IC.billingDate()) }
  const errs = IC.validateBillingPayment(p, f, u.role, IC.billingDate())
  if (errs.length) throw err(422, 'VALIDATION_FAILED', 'The request has validation errors', errs.map((x) => ({ field: { amount: 'amount', method: 'method', ref: 'reference', date: 'receivedDate' }[x.path], message: apiMsg(x.msg) })))
  const pay = IC.addBillingPayment(p, f, u.name, IC.billingDate())
  return { status: 201, body: { id: pay.id, amount: pay.amount, method: pay.method, receivedDate: pay.date, billing: billingView(p).totals }, headers: { Location: `/api/v1/policies/${p.number}/billing` } }
})
route('POST', '/policies/{n}/payments/{id}/reversal', async ({ req, m }) => {
  const u = auth(req, ['Billing Clerk'])
  const p = policyBy(m[1]), b = await readJson(req), pay = p.billing.payments.find((x) => String(x.id) === m[2])
  if (!pay) throw err(404, 'PAYMENT_NOT_FOUND', `Payment ${m[2]} not found`)
  if (pay.status !== 'Applied') throw err(409, 'ALREADY_REVERSED', 'The payment is already reversed')
  if (!b.reason) throw err(422, 'VALIDATION_FAILED', 'reason is required', [{ field: 'reason', message: 'is required' }])
  IC.reversePayment(p, pay.id, b.reason, u.name, IC.billingDate())
  return { status: 200, body: billingView(p) }
})
route('POST', '/policies/{n}/refunds', async ({ req, m }) => {
  const u = auth(req, ['Billing Clerk'])
  const p = policyBy(m[1]), b = await readJson(req)
  const f = { amount: b.amount === undefined ? '' : String(b.amount), method: str(b.method) }
  const errs = IC.validateRefund(p, f, u.role, IC.billingDate())
  if (errs.length) throw err(422, 'VALIDATION_FAILED', 'The request has validation errors', errs.map((x) => ({ field: x.path, message: x.msg })))
  const r = IC.issueRefund(p, f, u.name, IC.billingDate())
  return { status: 201, body: { id: r.id, amount: r.amount, method: r.method, billing: billingView(p).totals } }
})
route('POST', '/policies/{n}/reinstatement', ({ req, m }) => {
  const u = auth(req, ['Billing Clerk'])
  const p = policyBy(m[1]), errs = IC.reinstateCheck(p, IC.billingDate())
  if (errs.length) throw err(422, 'CANNOT_REINSTATE', 'The policy cannot be reinstated', errs.map((x) => ({ message: x })))
  IC.reinstate(p, u.name, IC.billingDate())
  return { status: 200, body: policyView(p) }
})
route('POST', '/billing/batch-runs', ({ req }) => {
  const u = auth(req, ['Administrator'])
  const asOf = IC.billingDate()
  return { status: 200, body: { billingDate: asOf, actions: IC.runBatch(asOf, u.name) } }
})

// ---- policy administration (requirements 26 to 28) and reinsurance (29, a training simplification). Rules live in ic-ext-policy.js.
const PA_ROLES = ['Producer', 'Underwriter', 'Administrator']
const ADMIN_FIELD = { notice: 'noticeDate', eff: 'effectiveDate', pct: 'percent', qs: 'quotaSharePercent', ret: 'retention', lim: 'limit', xolRate: 'xolRatePercent' }
function adminFail(errs, code) {
  if (errs.some((x) => x.path)) return err(422, 'VALIDATION_FAILED', 'The request has validation errors', errs.map((x) => ({ field: x.path ? (/^a\d+$/.test(x.path) ? `actuals[${x.path.slice(1)}]` : ADMIN_FIELD[x.path] || x.path) : undefined, message: apiMsg(x.msg) })))
  return err(422, code, apiMsg(errs[0].msg), errs.length > 1 ? errs.map((x) => ({ message: apiMsg(x.msg) })) : undefined)
}
const reinsPolicyView = (p) => { const r = IC.reinsPolicy(p); return { policy: p.number, product: p.data.product, active: r.active, treaty: { quotaSharePercent: r.treaty.qs, retention: r.treaty.ret, limit: r.treaty.lim, xolRatePercent: r.treaty.xolRate, facultativeThreshold: r.treaty.capacity }, premiumBase: r.base, cededQuotaShare: r.qs, cededExcessOfLoss: r.xol, facultativePercent: r.facPct, cededFacultative: r.fac, totalCeded: r.ceded, retainedPremium: r.retained, facultative: p.fac ? { status: p.fac.status, exposure: p.fac.exposure, percent: p.fac.pct, reinsurer: p.fac.reinsurer } : null } }
const splitView = (s) => ({ grossLoss: s.gross, facultativeRecovery: s.fac, excessOfLossRecovery: s.xol, quotaShareRecovery: s.qs, totalRecovery: s.recovery, retainedLoss: s.retained })
route('POST', '/policies/{n}/cancellation-rescissions', async ({ req, m }) => {
  const u = auth(req, PA_ROLES), p = policyBy(m[1]), b = await readJson(req)
  const e = IC.rescindCheck(p, str(b.reason), u.role)
  if (e.length) throw e.some((x) => /took effect|no pending/.test(x.msg)) ? err(409, 'NOT_RESCINDABLE', apiMsg(e[0].msg)) : adminFail(e, 'CANNOT_RESCIND')
  IC.rescind(p, b.reason, u.name)
  return { status: 200, body: policyView(p) }
})
route('POST', '/policies/{n}/rewrites', async ({ req, m }) => {
  const u = auth(req, PA_ROLES), p = policyBy(m[1]), b = await readJson(req)
  const e = IC.rewriteCheck(p, str(b.type), isoToUi(b.effectiveDate || ''), u.role)
  if (e.length) throw adminFail(e, 'CANNOT_REWRITE')
  const np = IC.rewrite(p, b.type, isoToUi(b.effectiveDate || ''), u.name)
  return { status: 201, body: policyView(np), headers: { Location: `/api/v1/policies/${np.number}` } }
})
route('POST', '/policies/{n}/rewrite-decision', async ({ req, m }) => {
  const u = auth(req, ['Underwriter']), np = policyBy(m[1]), b = await readJson(req)
  if (typeof b.approved !== 'boolean') throw err(400, 'VALIDATION_FAILED', 'approved must be true or false', [{ field: 'approved', message: 'boolean required' }])
  const e = IC.rewriteDecisionCheck(np, b.approved, b.reason, u.role)
  if (e.length) throw adminFail(e, 'NOT_PENDING_REVIEW')
  IC.rewriteDecide(np, b.approved, b.reason, u.name)
  return { status: 200, body: policyView(np) }
})
route('POST', '/policies/{n}/non-renewals', async ({ req, m }) => {
  const u = auth(req, PA_ROLES), p = policyBy(m[1]), b = await readJson(req)
  const e = IC.nonRenewCheck(p, { reason: str(b.reason), notice: isoToUi(b.noticeDate || ''), comment: str(b.comment) }, u.role)
  if (e.length) throw adminFail(e, 'CANNOT_NON_RENEW')
  IC.nonRenew(p, { reason: b.reason, notice: isoToUi(b.noticeDate), comment: b.comment }, u.name)
  return { status: 201, body: policyView(p) }
})
route('DELETE', '/policies/{n}/non-renewals', ({ req, m }) => {
  const u = auth(req, PA_ROLES), p = policyBy(m[1]), e = IC.nonRenewUndoCheck(p, u.role)
  if (e.length) throw adminFail(e, 'CANNOT_WITHDRAW')
  IC.nonRenewUndo(p, u.name)
  return { status: 200, body: policyView(p) }
})
route('POST', '/policies/{n}/producer-transfers', async ({ req, m }) => {
  const u = auth(req, ['Underwriter', 'Administrator']), p = policyBy(m[1]), b = await readJson(req)
  const f = { producer: str(b.producer), reason: str(b.reason), scope: b.scope === 'account' ? IC.PRODUCER_SCOPES[1] : b.scope === undefined || b.scope === 'policy' ? IC.PRODUCER_SCOPES[0] : str(b.scope) }
  const e = IC.producerTransferCheck(p, f, u.role)
  if (e.length) throw adminFail(e.map((x) => (x.path === 'scope' ? { path: 'scope', msg: 'scope must be policy or account' } : x)), 'CANNOT_TRANSFER')
  const n = IC.producerTransfer(p, f, u.name)
  return { status: 200, body: { policiesChanged: n, policy: policyView(p) } }
})
const auditView = (p) => policyAdminView(p).audit
function actualsOf(b) { if (!Array.isArray(b.actuals)) throw err(400, 'VALIDATION_FAILED', 'actuals must be an array with one amount per audited class, in order', [{ field: 'actuals', message: 'array required' }]); return b.actuals.map((x) => (x === null || x === undefined ? '' : String(x))) }
route('POST', '/policies/{n}/audit', ({ req, m }) => {
  const u = auth(req, ['Underwriter', 'Administrator']), p = policyBy(m[1]), e = IC.auditStartCheck(p, u.role)
  if (e.length) throw adminFail(e, 'CANNOT_START_AUDIT')
  IC.auditStart(p, u.name)
  return { status: 201, body: auditView(p) }
})
route('GET', '/policies/{n}/audit', ({ req, m }) => { auth(req); const p = policyBy(m[1]); if (!p.audit) throw err(404, 'NO_AUDIT', 'No premium audit was started on this policy'); return { status: 200, body: auditView(p) } })
route('PUT', '/policies/{n}/audit', async ({ req, m }) => {
  const u = auth(req, ['Underwriter', 'Administrator']), p = policyBy(m[1]), b = await readJson(req)
  if (!p.audit) throw err(404, 'NO_AUDIT', 'No premium audit was started on this policy')
  if (p.audit.status === 'Complete') throw err(409, 'AUDIT_COMPLETE', 'The premium audit is already complete')
  IC.auditSave(p, actualsOf(b))
  return { status: 200, body: auditView(p) }
})
route('POST', '/policies/{n}/audit/preview', async ({ req, m }) => {
  auth(req, ['Underwriter', 'Administrator']); const p = policyBy(m[1]), b = await readJson(req)
  if (!p.audit) throw err(404, 'NO_AUDIT', 'No premium audit was started on this policy')
  const a = actualsOf(b), e = IC.auditValidate(p, a)
  if (e.length) throw adminFail(e, 'VALIDATION_FAILED')
  const c = IC.auditCalc(p, a)
  return { status: 200, body: { estimatedPremium: c.estimated, finalPremium: c.final, difference: c.difference, surcharge: c.tax, total: c.total, type: c.kind } }
})
route('POST', '/policies/{n}/audit/completion', async ({ req, m }) => {
  const u = auth(req, ['Underwriter', 'Administrator']), p = policyBy(m[1]), b = await readJson(req), a = actualsOf(b)
  const e = IC.auditCompleteCheck(p, a, u.role)
  if (e.length) throw e.some((x) => /already complete/.test(x.msg)) ? err(409, 'AUDIT_COMPLETE', e[0].msg) : adminFail(e, 'CANNOT_COMPLETE_AUDIT')
  IC.auditComplete(p, a, u.name)
  return { status: 200, body: { audit: auditView(p), billing: billingView(p).totals } }
})
const RE_ROLES = ['Underwriter', 'Administrator']
route('GET', '/reinsurance/treaties', ({ req }) => { auth(req, RE_ROLES); return { status: 200, body: { note: 'Training simplification: not actuarial practice', data: IC.reinsSetup().map((t) => ({ product: t.product, quotaSharePercent: t.qs, retention: t.ret, limit: t.lim, xolRatePercent: t.xolRate, facultativeThreshold: t.capacity })) } } })
route('PUT', '/reinsurance/treaties/{product}', async ({ req, m }) => {
  const u = auth(req, ['Administrator']), b = await readJson(req), product = decodeURIComponent(m[1])
  if (!IC.LOBS[product]) throw err(404, 'PRODUCT_NOT_FOUND', `Product ${product} not found`)
  const t = IC.reinsTreaty(product), f = { qs: b.quotaSharePercent ?? t.qs, ret: b.retention ?? t.ret, lim: b.limit ?? t.lim, xolRate: b.xolRatePercent ?? t.xolRate }
  const e = IC.reinsSetupCheck(product, f, u.role)
  if (e.length) throw adminFail(e, 'VALIDATION_FAILED')
  IC.reinsSetupSave(product, f)
  const n = IC.reinsTreaty(product)
  return { status: 200, body: { product, quotaSharePercent: n.qs, retention: n.ret, limit: n.lim, xolRatePercent: n.xolRate, facultativeThreshold: n.capacity } }
})
route('GET', '/reinsurance/report', ({ req }) => {
  auth(req, RE_ROLES); const r = IC.reinsReport()
  return { status: 200, body: { note: 'Training simplification: not actuarial practice', products: r.products, claims: r.claims, totals: r.totals } }
})
route('GET', '/policies/{n}/reinsurance', ({ req, m }) => { auth(req, [...RE_ROLES, 'Claims Supervisor']); return { status: 200, body: reinsPolicyView(policyBy(m[1])) } })
route('POST', '/policies/{n}/facultative-cessions', async ({ req, m }) => {
  const u = auth(req, PA_ROLES), p = policyBy(m[1]), b = await readJson(req)
  const f = { exposure: b.exposure === undefined ? '' : String(b.exposure), pct: b.percent === undefined ? '' : String(b.percent), reinsurer: str(b.reinsurer) }
  const e = IC.facCheck(p, f, u.role)
  if (e.length) throw adminFail(e, 'CANNOT_REQUEST_FACULTATIVE')
  IC.facRequest(p, f, u.name)
  return { status: 201, body: reinsPolicyView(p) }
})
route('POST', '/policies/{n}/facultative-cessions/decision', async ({ req, m }) => {
  const u = auth(req, ['Underwriter']), p = policyBy(m[1]), b = await readJson(req)
  if (typeof b.approved !== 'boolean') throw err(400, 'VALIDATION_FAILED', 'approved must be true or false', [{ field: 'approved', message: 'boolean required' }])
  const e = IC.facDecideCheck(p, b.approved, b.reason, u.role)
  if (e.length) throw adminFail(e, 'NOT_PENDING')
  IC.facDecide(p, b.approved, b.reason, u.name)
  return { status: 200, body: reinsPolicyView(p) }
})
route('GET', '/claims/{n}/reinsurance', ({ req, m }) => {
  auth(req, [...RE_ROLES, 'Claims Supervisor']); const c = claimBy(m[1]), r = IC.reinsClaim(c)
  return { status: 200, body: { claim: c.number, policy: policyBy(db().policies.find((x) => x.id === c.pol).number).number, treaty: { quotaSharePercent: r.treaty.qs, retention: r.treaty.ret, limit: r.treaty.lim }, facultativePercent: r.facPct, onPaid: splitView(r.paid), onIncurred: splitView(r.incurred) } }
})

route('POST', '/claims', async ({ req }) => {
  const u = auth(req, ['Adjuster', 'Claims Supervisor'])
  const b = await readJson(req)
  const p = db().policies.find((x) => x.number === String(b.policyNumber || '').toUpperCase())
  if (!p) throw err(404, 'POLICY_NOT_FOUND', `Policy ${b.policyNumber} not found`)
  const lob = IC.lobOf(p)
  const di = Number(b.driver) - 1, vi = Number(b.vehicle) - 1
  const d = lob ? null : p.data.drivers[di], v = lob ? null : p.data.vehicles[vi]
  const f = { lossDate: isoToUi(b.lossDate), lossType: str(b.lossType), cause: str(b.cause), location: str(b.location), atFault: str(b.atFault), injuries: str(b.injuries), police: str(b.policeReport), desc: str(b.description),
    driver: d ? `${di + 1} - ${d.first} ${d.last}` : '', vehicle: v ? `${vi + 1} - ${v.year} ${v.make} ${v.model}` : '', reportedBy: str(b.reportedBy), reporter: str(b.reporterName), thirdParty: str(b.thirdPartyName) }
  if (lob) {
    for (const fd of lob.claim.fields) { const raw = b[fd.api || fd.path]; if (raw !== undefined) f[fd.path] = fd.type === 'check' ? !!raw : str(raw) }
    if (!f.location && lob.claim.location) f.location = lob.claim.location(p.data)
  }
  const errs = IC.validateFnol(f, p)
  if (errs.length) throw validationFailed(errs)
  const lc = IC.lossCheck(p, IC.parseDate(f.lossDate))
  if (!lc.ok) throw err(422, 'COVERAGE_NOT_VERIFIED', lc.msg)
  const r = IC.createClaim(f, p, u.name)
  return { status: 201, body: { ...claimView(r.claim), warnings: r.warn }, headers: { Location: `/api/v1/claims/${r.claim.number}` } }
})
route('GET', '/claims/{n}', ({ req, m }) => { auth(req); return { status: 200, body: claimView(claimBy(m[1])) } })
const exposureBy = (c, n) => c.exposures.find((e) => String(e.n) === String(n)) || (() => { throw err(404, 'EXPOSURE_NOT_FOUND', `Exposure ${n} not found`) })()
route('PUT', '/claims/{n}/exposures/{x}/reserve', async ({ req, m }) => {
  const u = auth(req, ['Adjuster', 'Claims Supervisor'])
  const c = claimBy(m[1]), e = exposureBy(c, m[2]), b = await readJson(req)
  if (c.status !== 'Open' || e.status !== 'Open') throw err(409, 'CLOSED', 'The claim or exposure is closed')
  const errs = IC.validateReserve(c, e, { amount: b.amount === undefined ? '' : String(b.amount), reason: str(b.reason) }, u.role)
  if (errs.length) throw err(422, 'VALIDATION_FAILED', 'The request has validation errors', errs.map((x) => ({ field: x.path, message: x.msg })))
  const old = e.reserve; e.reserve = money(Number(b.amount))
  c.history.push({ t: new Date().toISOString(), what: `Reserve on exposure ${e.n} changed from ${IC.money(old)} to ${IC.money(e.reserve)} (${b.reason})`, by: u.name }); IC.save()
  return { status: 200, body: claimView(c) }
})
route('POST', '/claims/{n}/exposures/{x}/payments', async ({ req, m }) => {
  const u = auth(req, ['Adjuster', 'Claims Supervisor'])
  const c = claimBy(m[1]), e = exposureBy(c, m[2]), b = await readJson(req)
  if (c.status !== 'Open' || e.status !== 'Open') throw err(409, 'CLOSED', 'The claim or exposure is closed')
  const f = { payee: str(b.payee), kind: str(b.type), gross: b.grossAmount === undefined ? '' : String(b.grossAmount), vendorAssign: str(b.vendorAssignmentId) } // vendorAssignmentId: vendor payee (see insurecore-claims-api.mjs)
  const errs = IC.validatePayment(c, e, f, u.role)
  if (errs.length) throw err(422, 'VALIDATION_FAILED', 'The request has validation errors', errs.map((x) => ({ field: { payee: 'payee', kind: 'type', gross: 'grossAmount', vendorAssign: 'vendorAssignmentId' }[x.path], message: x.msg })))
  const p = IC.addPayment(c, e, f, u.role, u.name)
  return { status: 201, body: { id: p.id, exposure: p.exp, gross: p.gross, deductible: p.ded, net: p.net, status: p.status, claim: claimView(c).totals } }
})
route('POST', '/claims/{n}/payments/{id}/decision', async ({ req, m }) => {
  const u = auth(req, ['Claims Supervisor'])
  const c = claimBy(m[1]), b = await readJson(req), p = c.payments.find((x) => String(x.id) === m[2])
  if (!p) throw err(404, 'PAYMENT_NOT_FOUND', `Payment ${m[2]} not found`)
  if (p.status !== 'Pending Approval') throw err(409, 'NOT_PENDING', `The payment is ${p.status}`)
  if (typeof b.approved !== 'boolean') throw err(400, 'VALIDATION_FAILED', 'approved must be true or false', [{ field: 'approved', message: 'boolean required' }])
  const hold = b.approved && IC.CX ? IC.CX.approveBlock(c, p) : '' // open SIU referral or confirmed fraud
  if (hold) throw err(422, 'SIU_HOLD', hold)
  IC.decidePayment(c, p, b.approved, u.name)
  return { status: 200, body: claimView(c) }
})
route('POST', '/claims/{n}/closure', ({ req, m }) => {
  const u = auth(req, ['Adjuster', 'Claims Supervisor'])
  const c = claimBy(m[1])
  if (c.status !== 'Open') throw err(409, 'ALREADY_CLOSED', 'The claim is already closed')
  const blockers = IC.closeClaimCheck(c)
  if (blockers.length) throw err(422, 'CANNOT_CLOSE', 'The claim cannot be closed', blockers.map((x) => ({ message: x })))
  c.exposures.forEach((x) => { if (x.status === 'Open') { x.status = 'Closed'; x.reserve = x.paid } })
  c.status = 'Closed'; c.history.push({ t: new Date().toISOString(), what: 'Claim closed', by: u.name }); IC.save()
  return { status: 200, body: claimView(c) }
})

registerClaimsApi({ route, auth, err, readJson, IC, db, claimBy, policyBy, isoToUi, str, claimView, billingView, policyView })

async function handle(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`)
  const path = url.pathname.replace(/^\/api\/v1/, '') || '/'
  if (!url.pathname.startsWith('/api/v1')) throw err(404, 'ROUTE_NOT_FOUND', `No route for ${req.method} ${url.pathname}. The API lives under /api/v1`)
  let pathMatched = false
  for (const r of pathRoutes) {
    const m = r.re.exec(path)
    if (!m) continue
    pathMatched = true
    if (r.method !== req.method) continue
    const out = await r.fn({ req, url, m })
    return send(res, out.status, out.body, out.headers)
  }
  if (pathMatched) throw err(405, 'METHOD_NOT_ALLOWED', `Method ${req.method} is not allowed on ${path}`)
  throw err(404, 'ROUTE_NOT_FOUND', `No route for ${req.method} ${url.pathname}`)
}

createServer(async (req, res) => {
  const started = Date.now()
  try {
    if (req.method === 'OPTIONS') send(res, 204)
    else await handle(req, res)
  } catch (e) {
    if (e instanceof HttpError) send(res, e.status, { error: { code: e.code, message: e.message, ...(e.details ? { details: e.details } : {}) } })
    else { console.error(e); send(res, 500, { error: { code: 'INTERNAL_ERROR', message: 'Unexpected server error' } }) }
  }
  console.log(`${new Date().toISOString().slice(11, 19)} ${req.method.padEnd(6)} ${req.url} -> ${res.statusCode} (${Date.now() - started} ms)`)
}).listen(PORT, () => console.log(`InsureCore practice API running on http://localhost:${PORT}/api/v1  (try GET /api/v1/health)`))
