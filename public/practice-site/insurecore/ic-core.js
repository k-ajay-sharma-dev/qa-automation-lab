// InsureCore PolicyHub: data store, rating engine, underwriting rules, validation and seeded defects.
// An original training application that imitates the workflows of a commercial policy administration system.
var IC = (function () {
  var DB_KEY = 'insurecore.db', DEF_KEY = 'insurecore.defects', USER_KEY = 'insurecore.user'

  var USERS = {
    agent1: { pw: 'Test@123', name: 'Alex Producer', role: 'Producer' },
    uw1: { pw: 'Test@123', name: 'Una Underwriter', role: 'Underwriter' },
    admin1: { pw: 'Test@123', name: 'Adam Admin', role: 'Administrator' },
    bill1: { pw: 'Test@123', name: 'Bella Billing', role: 'Billing Clerk' },
    adj1: { pw: 'Test@123', name: 'Adam Adjuster', role: 'Adjuster' },
    sup1: { pw: 'Test@123', name: 'Sara Supervisor', role: 'Claims Supervisor' },
    locked1: { pw: 'Test@123', name: 'Lena Locked', role: 'Producer', locked: true },
  }

  var STATES = { CA: 520, TX: 480, NY: 610, FL: 640, IL: 450, WA: 400 }
  var LIABILITY = { '50/100': 0.9, '100/300': 1.0, '250/500': 1.25 }
  var COLL = { None: 0, '250': 1.15, '500': 1.0, '1000': 0.85 }
  var COMP = { None: 0, '100': 1.1, '250': 1.0, '500': 0.9 }

  // ---------------- seeded defects (for the "find the bug" exercises) ----------------
  var DEFECTS = [
    { id: 'D01', area: 'Rating', sev: 'High', text: 'The 65+ driver surcharge (x1.15) is not applied.', where: 'Quote screen premium for a driver aged 65 or older is too low.' },
    { id: 'D02', area: 'Validation', sev: 'High', text: 'An effective date in the past is accepted.', where: 'Policy Info step: no error for yesterday or earlier.' },
    { id: 'D03', area: 'Rating', sev: 'Medium', text: 'The multi-car discount for 2 vehicles is 15% instead of 5%.', where: 'Quote screen, discount line.' },
    { id: 'D04', area: 'Navigation', sev: 'Medium', text: 'Going Back from Coverages to Vehicles resets the coverage selections.', where: 'Coverages step after Back then Next.' },
    { id: 'D05', area: 'Validation', sev: 'Medium', text: 'A 16 character VIN is accepted.', where: 'Vehicles step VIN field.' },
    { id: 'D06', area: 'Underwriting', sev: 'High', text: 'Answering Yes to the DUI question does not create an underwriting issue.', where: 'Risk Analysis step shows no referral.' },
    { id: 'D07', area: 'Consistency', sev: 'Medium', text: 'Policy Review shows a total that excludes the $25 policy fee.', where: 'Compare Quote total with Policy Review total.' },
    { id: 'D08', area: 'Cancellation', sev: 'High', text: 'Cancellation refund counts one extra day (off by one).', where: 'Cancel Policy refund amount.' },
    { id: 'D09', area: 'Search', sev: 'Low', text: 'Account search by last name is case sensitive.', where: 'Search "smith" finds nothing but "Smith" works.' },
    { id: 'D10', area: 'Accounts', sev: 'Medium', text: 'A duplicate account (same name and date of birth) is created without warning.', where: 'New Account.' },
    { id: 'D11', area: 'Rating', sev: 'High', text: 'Driver age is calculated from the year only, so a driver whose birthday is after the effective date is treated one year too old.', where: 'Driver aged 24 who turns 25 later in the effective year.' },
    { id: 'D12', area: 'Validation', sev: 'Low', text: 'The accidents field accepts negative numbers.', where: 'Drivers step.' },
    { id: 'D13', area: 'Claims', sev: 'High', text: 'A claim is accepted for a loss date before the policy effective date.', where: 'New Claim, coverage verification.' },
    { id: 'D14', area: 'Claims', sev: 'Medium', text: 'A loss date in the future is accepted.', where: 'New Claim, basic information.' },
    { id: 'D15', area: 'Claims', sev: 'High', text: 'The deductible is not subtracted from the first payment.', where: 'New Payment: net amount equals gross amount.' },
    { id: 'D16', area: 'Claims', sev: 'High', text: 'A payment above the remaining reserve is accepted.', where: 'New Payment on an exposure with a small reserve.' },
    { id: 'D17', area: 'Claims', sev: 'Medium', text: 'An Adjuster payment of exactly $5,000.00 needs approval (limit is "up to and including" $5,000.00).', where: 'Payment boundary at the adjuster authority.' },
    { id: 'D18', area: 'Claims', sev: 'High', text: 'A claim can be closed while exposures are still open.', where: 'Close Claim.' },
    { id: 'D19', area: 'Claims', sev: 'Medium', text: 'Total Paid on the claim summary includes payments that are still pending approval.', where: 'Financials panel after an Adjuster payment above $5,000.' },
    { id: 'D33', area: 'Policy', sev: 'High', text: 'A policy change is not prorated: the full annual difference is charged.', where: 'Change Policy quote screen, prorated amount.' },
    { id: 'D34', area: 'Policy', sev: 'Medium', text: 'A policy change dated before the policy effective date is accepted.', where: 'Change Policy start page.' },
    { id: 'D35', area: 'Policy', sev: 'Medium', text: 'The renewal rate adjustment (3%) is not applied.', where: 'Renewal quote.' },
    { id: 'D36', area: 'Policy', sev: 'Low', text: 'A policy can be renewed more than 60 days before it expires.', where: 'Actions > Renew Policy early in the term.' },
    { id: 'D21', area: 'Billing', sev: 'High', text: 'Installments are rounded up one by one, so the invoices add up to more than the policy total.', where: 'Invoice schedule on a Monthly or Quarterly plan.' },
    { id: 'D22', area: 'Billing', sev: 'Medium', text: 'The installment fee is also charged on the first (down payment) invoice.', where: 'First invoice amount.' },
    { id: 'D23', area: 'Billing', sev: 'High', text: 'A payment is applied to the newest invoice first instead of the oldest.', where: 'Payment allocation when two invoices are open.' },
    { id: 'D24', area: 'Billing', sev: 'Medium', text: 'An overpayment disappears: no credit is shown.', where: 'Pay more than the balance due.' },
    { id: 'D25', area: 'Billing', sev: 'Low', text: 'The past-due notice is sent after 5 days instead of after the 5 day grace period (day 6).', where: 'Run the billing batch on day 5 and day 6 after the due date.' },
    { id: 'D26', area: 'Billing', sev: 'High', text: 'The policy is canceled on the day the notice of cancellation is sent, not on the cancellation date.', where: 'Run the batch on day 11 after the due date.' },
    { id: 'D27', area: 'Billing', sev: 'Medium', text: 'Reversing a payment does not charge the $25 returned payment fee.', where: 'Reverse a payment.' },
    { id: 'D28', area: 'Billing', sev: 'High', text: 'A policy can be reinstated while the cancellation balance is unpaid.', where: 'Reinstate Policy on a policy canceled for non-payment.' },
    { id: 'D29', area: 'Billing', sev: 'Medium', text: 'A check payment is accepted without a check number.', where: 'Make Payment, method Check.' },
    { id: 'D30', area: 'Billing', sev: 'High', text: 'Paying the past-due amount does not stop a pending cancellation.', where: 'Pay in full after the notice of cancellation was sent, then run the batch.' },
    { id: 'D31', area: 'Billing', sev: 'High', text: 'A loss during the lapse before a reinstatement is treated as covered.', where: 'New Claim with a loss date between cancellation and reinstatement.' },
    { id: 'D32', area: 'Billing', sev: 'High', text: 'A refund larger than the credit balance is allowed.', where: 'Issue Refund.' },
    { id: 'D20', area: 'Claims', sev: 'High', text: 'A loss after the policy cancellation date is still treated as covered.', where: 'New Claim on a canceled policy.' },
  ]

  DEFECTS.sort(function (a, b) { return a.id < b.id ? -1 : 1 })

  function safeGet(k) { try { return localStorage.getItem(k) } catch (e) { return null } }
  function safeSet(k, v) { try { localStorage.setItem(k, v) } catch (e) { /* blocked */ } }
  function safeDel(k) { try { localStorage.removeItem(k) } catch (e) { /* blocked */ } }

  // ---------------- dates and money ----------------
  function pad(n) { return (n < 10 ? '0' : '') + n }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) }
  function today() { return iso(new Date()) }
  function addDays(isoStr, n) { var d = new Date(isoStr + 'T00:00:00'); d.setDate(d.getDate() + n); return iso(d) }
  function addMonths(isoStr, n) { var d = new Date(isoStr + 'T00:00:00'); d.setMonth(d.getMonth() + n); return iso(d) }
  function daysBetween(a, b) { return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000) }
  function parseDate(s) {
    var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(s || '').trim())
    if (!m) return null
    var mo = +m[1], d = +m[2], y = +m[3]
    var dt = new Date(y, mo - 1, d)
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null
    return y + '-' + pad(mo) + '-' + pad(d)
  }
  function fmtDate(i) { if (!i) return ''; var p = i.split('-'); return p[1] + '/' + p[2] + '/' + p[0] }
  function money(n) { var v = Number(n) || 0; return (v < 0 ? '-$' : '$') + Math.abs(v).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',') }
  function r2(n) { return Math.round(n * 100) / 100 }

  // ---------------- defects ----------------
  function enabled() { try { return JSON.parse(safeGet(DEF_KEY) || '{"mode":"off","ids":[]}') } catch (e) { return { mode: 'off', ids: [] } } }
  function setDefects(cfg) { safeSet(DEF_KEY, JSON.stringify(cfg)) }
  function def(id) { return enabled().ids.indexOf(id) !== -1 }
  function mysteryPick(n, area) {
    var pool = DEFECTS.filter(function (d) { return !area || (d.area === 'Claims' || d.area === 'Billing' ? d.area : 'Policy') === area }).map(function (d) { return d.id })
    var out = []
    while (out.length < n) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0])
    return out.sort()
  }

  // ---------------- session ----------------
  function currentUser() { try { return JSON.parse(safeGet(USER_KEY) || 'null') } catch (e) { return null } }
  function login(u, p) {
    var rec = USERS[(u || '').trim()]
    if (!u || !p) return { ok: false, msg: 'User name and password are required.' }
    if (!rec || rec.pw !== p) return { ok: false, msg: 'Login failed: the user name or password is incorrect.' }
    if (rec.locked) return { ok: false, msg: 'Your account is locked. Contact your administrator.' }
    var user = { username: u.trim(), name: rec.name, role: rec.role }
    safeSet(USER_KEY, JSON.stringify(user))
    return { ok: true, user: user }
  }
  function logout() { safeDel(USER_KEY) }
  // Training shortcut: log out and log in as another training user in one click (the same as Log Out + Log In)
  function switchUser(u) { var rec = USERS[u]; if (!rec) return { ok: false, msg: 'Unknown user ' + u + '.' }; logout(); return login(u, rec.pw) }
  // the users a lab can switch to (the locked account is a negative test, not a work user)
  function workUsers() { return Object.keys(USERS).filter(function (k) { return !USERS[k].locked }) }
  // switch, then open the application again as that user (the screens read the user once, at load)
  function goAs(u) {
    var r = switchUser(u)
    if (!r.ok) return r
    if (/app\.html$/.test(location.pathname)) { history.replaceState(null, '', 'app.html#/desktop'); location.reload() } else location.href = 'app.html#/desktop'
    return r
  }

  // ---------------- database ----------------
  var db = null
  function load() {
    if (db) return db
    try { db = JSON.parse(safeGet(DB_KEY) || 'null') } catch (e) { db = null }
    if (!db) { db = seed(); save() }
    if (!db.claims) { db.claims = []; db.seq.clm = 7000; seedClaims(db); save() }
    var mig = false
    db.policies.forEach(function (p) { if (!p.billing) { p.billing = buildBilling(p, 'Monthly', p.eff); mig = true } })
    if (mig) save()
    return db
  }
  function save() { safeSet(DB_KEY, JSON.stringify(db)) }
  function reset() { db = null; safeDel(DB_KEY); return load() }
  function nextId(kind) { load(); return ++db.seq[kind] }

  function blankSub(acct, product) {
    var a = acct
    var l = product && product !== AUTO ? LOBS[product] : null
    if (product && product !== AUTO && !l) throw new Error('Unknown product "' + product + '". Registered: ' + Object.keys(LOBS).join(', '))
    var sub = {
      status: 'Draft', maxStep: 0, quote: null, approvals: {}, requests: {}, sel: { drivers: 0, vehicles: 0 },
      data: {
        product: 'Personal Auto', producer: 'Northwind Insurance Agency (NW-001)',
        qual: { cancelled: '', commercial: '', dui: '' },
        info: { eff: fmtDate(addDays(today(), 1)), term: '12 Months', state: a ? a.state : '', priorInsurer: '', priorYears: '', plan: 'Monthly' },
        drivers: [], vehicles: [],
        cov: { liab: '100/300', coll: '500', comp: '250', um: false, rental: false, roadside: false },
      },
    }
    if (l) lobSkeleton(sub, l, a)
    return sub
  }

  function seed() {
    var d = { seq: { acct: 1000, sub: 3000, pol: 5000 }, accounts: [], submissions: [], policies: [] }
    var base = [
      ['Person', 'John', 'Smith', '', '03/14/1985', '210 Main Street', 'Austin', 'TX', '78701', '512-555-0142', 'john.smith@example.com'],
      ['Person', 'Maria', 'Gonzalez', '', '07/02/1990', '48 Palm Avenue', 'San Diego', 'CA', '92101', '619-555-0177', 'maria.g@example.com'],
      ['Person', 'Priya', 'Patel', '', '11/23/1958', '9 Hudson Row', 'New York', 'NY', '10001', '212-555-0190', 'priya.p@example.com'],
      ['Company', '', '', 'Acme Logistics LLC', '', '700 Harbor Blvd', 'Miami', 'FL', '33101', '305-555-0111', 'fleet@acme.example.com'],
    ]
    base.forEach(function (b) {
      d.accounts.push({ id: ++d.seq.acct, type: b[0], first: b[1], last: b[2], company: b[3], dob: b[4], addr: b[5], city: b[6], state: b[7], zip: b[8], phone: b[9], email: b[10], created: today() })
    })
    db = d // rate() reads defect flags only, but keep db set for helpers
    var acct = d.accounts[0]
    var sub = blankSub(acct)
    sub.acct = acct.id; sub.id = ++d.seq.sub
    sub.data.info.eff = fmtDate(addDays(today(), -30))
    sub.data.info.state = 'TX'
    sub.data.qual = { cancelled: 'No', commercial: 'No', dui: 'No' }
    sub.data.drivers = [{ first: 'John', last: 'Smith', dob: '03/14/1985', lic: 'S1234567', licState: 'TX', yrs: '18', accidents: '0', violations: '0' }]
    sub.data.vehicles = [{ vin: '1HGCM82633A004352', year: '2019', make: 'Honda', model: 'Accord', cost: '27500', usage: 'Commute', mileage: '12000', zip: '78701' }]
    sub.quote = rate(sub); sub.status = 'Bound'; sub.maxStep = 8
    d.submissions.push(sub)
    var pol = policyFromSub(sub, d, 'In Force')
    pol.billing = buildBilling(pol, 'Monthly', pol.eff)
    pol.billing.payments.push({ id: 1, date: pol.eff, amount: pol.billing.invoices[0].amount, method: 'Check', ref: '1001', status: 'Applied', by: 'system', reason: '' })
    d.policies.push(pol)
    d.claims = []; d.seq.clm = 7000; seedClaims(d)
    return d
  }

  function policyFromSub(sub, dbRef, status) {
    var eff = parseDate(sub.data.info.eff)
    var months = sub.data.info.term === '6 Months' ? 6 : 12
    var seq = ++dbRef.seq.pol
    var pol = {
      id: seq, number: ((LOBS[sub.data.product] || LOBS[AUTO]).code) + ('0000000' + seq).slice(-7), acct: sub.acct, sub: sub.id, status: status, eff: eff, exp: addMonths(eff, months),
      term: sub.data.info.term, premium: sub.quote.total, premiumBeforeFees: sub.quote.premium, data: JSON.parse(JSON.stringify(sub.data)),
      history: [{ t: new Date().toISOString(), what: 'Submission bound', by: 'system' }], canceled: null, pendingCancel: null, lapse: null,
    }
    pol.billing = buildBilling(pol, sub.data.info.plan || 'Monthly', today())
    return pol
  }

  // ---------------- helpers on records ----------------
  function ageOn(dobIso, onIso) {
    var b = dobIso.split('-').map(Number), o = onIso.split('-').map(Number)
    if (def('D11')) return o[0] - b[0]
    var a = o[0] - b[0]
    if (o[1] < b[1] || (o[1] === b[1] && o[2] < b[2])) a--
    return a
  }
  function acctName(a) { return a.type === 'Company' ? a.company : a.first + ' ' + a.last }

  // ---------------- rating ----------------
  function rate(sub) {
    var l = lobOf(sub)
    if (!l) return rateAuto(sub)
    lobSyncCov(sub)
    return l.rate(sub)
  }
  function rateAuto(sub) {
    var data = sub.data, info = data.info
    var eff = parseDate(info.eff) || today()
    var st = info.state, base = STATES[st] || 500
    var termF = info.term === '6 Months' ? 0.5 : 1
    var worst = 1, driverNote = 'No drivers'
    data.drivers.forEach(function (dr) {
      var dob = parseDate(dr.dob)
      var age = dob ? ageOn(dob, eff) : 30
      var f = 1
      if (age < 25) f = 1.45
      else if (age >= 65 && !def('D01')) f = 1.15
      f += 0.2 * Math.min(3, Math.max(0, +dr.accidents || 0))
      f += 0.1 * Math.max(0, +dr.violations || 0)
      if ((+dr.yrs || 0) < 3) f *= 1.1
      if (f >= worst) { worst = f; driverNote = (dr.first + ' ' + dr.last).trim() + ' (age ' + age + ')' }
    })
    var lines = [], premium = 0
    var cov = data.cov
    data.vehicles.forEach(function (v, i) {
      var vy = +v.year || 2015
      var age = new Date().getFullYear() - vy
      var vAge = age <= 2 ? 1.2 : age <= 7 ? 1.0 : age <= 15 ? 0.85 : 0.75
      var use = v.usage === 'Pleasure' ? 0.9 : v.usage === 'Business' ? 1.2 : 1.0
      var mi = +v.mileage || 0
      var mileF = mi <= 7500 ? 0.9 : mi <= 15000 ? 1.0 : 1.15
      var vb = base * vAge * use * mileF * worst * termF
      var label = 'Vehicle ' + (i + 1) + ' - ' + v.year + ' ' + v.make + ' ' + v.model
      var parts = [['Liability ' + cov.liab, vb * 0.45 * (LIABILITY[cov.liab] || 1)]]
      if (cov.coll !== 'None') parts.push(['Collision (ded. $' + cov.coll + ')', vb * 0.35 * COLL[cov.coll]])
      if (cov.comp !== 'None') parts.push(['Comprehensive (ded. $' + cov.comp + ')', vb * 0.2 * COMP[cov.comp]])
      if (cov.um) parts.push(['Uninsured motorist', 45 * termF])
      if (cov.rental) parts.push(['Rental reimbursement', 30 * termF])
      if (cov.roadside) parts.push(['Roadside assistance', 18 * termF])
      var vt = 0
      parts.forEach(function (p) { p[1] = r2(p[1]); vt += p[1] })
      lines.push({ vehicle: label, parts: parts, total: r2(vt) })
      premium += vt
    })
    var n = data.vehicles.length
    var discPct = n >= 3 ? 0.1 : n === 2 ? (def('D03') ? 0.15 : 0.05) : 0
    var discount = r2(-premium * discPct)
    var adj = (sub.kind === 'Renewal' && !def('D35')) ? r2((premium + discount) * 0.03) : 0
    var sub1 = r2(premium + discount + adj)
    var fee = 25
    var tax = r2(sub1 * 0.025)
    return { lines: lines, discPct: discPct, discount: discount, adjustment: adj, premium: sub1, fee: fee, tax: tax, total: r2(sub1 + fee + tax), ratedDriver: driverNote, factor: Math.round(worst * 1000) / 1000, state: st, at: new Date().toISOString() }
  }

  // ---------------- underwriting ----------------
  function uwIssues(sub) {
    var l = lobOf(sub)
    if (!l) return uwAuto(sub)
    var res = []
    function addl(key, sev, msg) { res.push({ key: key, sev: sev, msg: msg, approved: !!sub.approvals[key], requested: !!sub.requests[key] }) }
    lobSyncCov(sub)
    l.qual.forEach(function (q) {
      if (q.block && sub.data.qual[q.key] === q.when) addl('Q-' + q.key, q.block, q.msg || ('Qualification answer "' + q.label + '" = ' + q.when + '.'))
    })
    ;(l.uw(sub) || []).forEach(function (i) { addl(i.key, i.sev, i.msg) })
    return res
  }
  function uwAuto(sub) {
    var out = [], q = sub.data.qual, eff = parseDate(sub.data.info.eff) || today()
    function add(key, sev, msg) { out.push({ key: key, sev: sev, msg: msg, approved: !!sub.approvals[key], requested: !!sub.requests[key] }) }
    sub.data.drivers.forEach(function (d, i) {
      var nm = (d.first + ' ' + d.last).trim() || 'Driver ' + (i + 1)
      var dob = parseDate(d.dob)
      if (dob && ageOn(dob, eff) < 18) add('U1-d' + i, 'Block Bind', nm + ' is under 18. Underwriter approval is required before binding.')
      if ((+d.accidents || 0) >= 3) add('U2-d' + i, 'Block Quote', nm + ' has 3 or more at-fault accidents in the last 3 years. Risk is not eligible.')
    })
    if (q.dui === 'Yes' && !def('D06')) add('U3', 'Block Bind', 'A DUI conviction in the last 5 years was disclosed. Underwriter approval is required.')
    if (q.commercial === 'Yes') add('U4', 'Block Quote', 'Commercial or ride-share use is not eligible for Personal Auto.')
    if (q.cancelled === 'Yes') add('U7', 'Block Bind', 'Prior insurance was cancelled in the last 3 years. Underwriter approval is required.')
    sub.data.vehicles.forEach(function (v, i) {
      if ((+v.year || 9999) < 1981) add('U5-v' + i, 'Block Quote', 'Vehicle ' + (i + 1) + ' is older than model year 1981 and is not eligible.')
      if ((+v.cost || 0) > 75000) add('U6-v' + i, 'Block Bind', 'Vehicle ' + (i + 1) + ' has a cost new above $75,000. Underwriter approval is required.')
    })
    return out
  }

  // ---------------- validation ----------------
  var STEPS = ['Offerings', 'Qualification', 'Policy Info', 'Drivers', 'Vehicles', 'Coverages', 'Risk Analysis', 'Quote', 'Policy Review']

  function validate(sub, step) {
    var l = lobOf(sub)
    if (l && step !== 2) return lobValidate(sub, step, l)
    return validateAuto(sub, step)
  }
  function validateAuto(sub, step) {
    var e = [], data = sub.data
    function err(path, msg) { e.push({ path: path, msg: msg }) }
    if (step === 1) {
      ;[['cancelled', 'Has the applicant had insurance cancelled or non-renewed in the last 3 years?'], ['commercial', 'Will any vehicle be used for commercial or ride-share driving?'], ['dui', 'Any DUI convictions in the last 5 years?']].forEach(function (q) {
        if (!data.qual[q[0]]) err('qual.' + q[0], 'Qualification: "' + q[1] + '" must be answered.')
      })
    }
    if (step === 2) {
      var i = data.info, eff = parseDate(i.eff)
      if (sub.kind) { /* the effective date of a change or renewal is fixed by the job */ }
      else if (!i.eff) err('info.eff', 'Policy Info: Effective Date is required.')
      else if (!eff) err('info.eff', 'Policy Info: Effective Date must be in the format MM/DD/YYYY.')
      else {
        if (eff < today() && !def('D02')) err('info.eff', 'Policy Info: Effective Date cannot be in the past.')
        if (daysBetween(today(), eff) > 60) err('info.eff', 'Policy Info: Effective Date cannot be more than 60 days in the future.')
      }
      if (!i.state) err('info.state', 'Policy Info: Base State is required.')
      if (!i.plan) err('info.plan', 'Policy Info: Payment Plan is required.')
      if (i.priorInsurer && i.priorInsurer !== 'None' && !i.priorYears) err('info.priorYears', 'Policy Info: Years with prior insurer is required when a prior insurer is selected.')
      if (i.priorYears && !/^\d{1,2}$/.test(i.priorYears)) err('info.priorYears', 'Policy Info: Years with prior insurer must be a whole number from 0 to 99.')
    }
    if (step === 3) {
      if (!data.drivers.length) err('drivers', 'Drivers: at least one driver is required.')
      data.drivers.forEach(function (d, k) {
        var p = 'drivers.' + k + '.', n = 'Driver ' + (k + 1) + ': '
        if (!d.first) err(p + 'first', n + 'First Name is required.')
        if (!d.last) err(p + 'last', n + 'Last Name is required.')
        var dob = parseDate(d.dob)
        if (!d.dob) err(p + 'dob', n + 'Date of Birth is required.')
        else if (!dob) err(p + 'dob', n + 'Date of Birth must be in the format MM/DD/YYYY.')
        else if (dob > today()) err(p + 'dob', n + 'Date of Birth cannot be in the future.')
        else if (ageOn(dob, parseDate(data.info.eff) || today()) < 16) err(p + 'dob', n + 'Driver must be at least 16 years old.')
        if (!d.lic) err(p + 'lic', n + 'License Number is required.')
        else if (!/^[A-Za-z]\d{7}$/.test(d.lic)) err(p + 'lic', n + 'License Number must be one letter followed by 7 digits.')
        if (!d.licState) err(p + 'licState', n + 'License State is required.')
        if (d.yrs === '' || !/^\d{1,2}$/.test(d.yrs)) err(p + 'yrs', n + 'Years Licensed must be a whole number.')
        var acc = d.accidents
        if (acc === '' || isNaN(+acc) || (+acc < 0 && !def('D12')) || +acc !== Math.floor(+acc)) err(p + 'accidents', n + 'At-fault accidents must be a whole number of 0 or more.')
        if (d.violations === '' || !/^\d{1,2}$/.test(d.violations)) err(p + 'violations', n + 'Moving violations must be a whole number of 0 or more.')
      })
      var seen = {}
      data.drivers.forEach(function (d, k) { if (d.lic) { var key = d.lic.toUpperCase(); if (seen[key] !== undefined) err('drivers.' + k + '.lic', 'Driver ' + (k + 1) + ': License Number duplicates Driver ' + (seen[key] + 1) + '.'); seen[key] = k } })
    }
    if (step === 4) {
      if (!data.vehicles.length) err('vehicles', 'Vehicles: at least one vehicle is required.')
      data.vehicles.forEach(function (v, k) {
        var p = 'vehicles.' + k + '.', n = 'Vehicle ' + (k + 1) + ': '
        var vinOk = def('D05') ? /^[A-HJ-NPR-Za-hj-npr-z0-9]{16,17}$/.test(v.vin) : /^[A-HJ-NPR-Za-hj-npr-z0-9]{17}$/.test(v.vin)
        if (!v.vin) err(p + 'vin', n + 'VIN is required.')
        else if (!vinOk) err(p + 'vin', n + 'VIN must be 17 letters and digits (I, O and Q are not allowed).')
        var y = +v.year
        if (!v.year) err(p + 'year', n + 'Model Year is required.')
        else if (!/^\d{4}$/.test(v.year) || y < 1900 || y > new Date().getFullYear() + 1) err(p + 'year', n + 'Model Year must be between 1900 and ' + (new Date().getFullYear() + 1) + '.')
        if (!v.make) err(p + 'make', n + 'Make is required.')
        if (!v.model) err(p + 'model', n + 'Model is required.')
        if (!v.cost) err(p + 'cost', n + 'Cost New is required.')
        else if (!/^\d+$/.test(v.cost) || +v.cost <= 0) err(p + 'cost', n + 'Cost New must be a whole dollar amount greater than 0.')
        if (!v.usage) err(p + 'usage', n + 'Primary Use is required.')
        if (v.mileage === '' || !/^\d+$/.test(v.mileage)) err(p + 'mileage', n + 'Annual Mileage must be a whole number.')
        else if (+v.mileage > 100000) err(p + 'mileage', n + 'Annual Mileage cannot exceed 100,000.')
        if (!/^\d{5}$/.test(v.zip)) err(p + 'zip', n + 'Garaging ZIP must be 5 digits.')
      })
    }
    return e
  }

  function validateAll(sub, upTo) {
    var all = []
    for (var s = 1; s <= upTo; s++) all = all.concat(validate(sub, s).map(function (x) { x.step = s; return x }))
    return all
  }

  // ---------------- cancellation ----------------
  function cancelQuote(pol, dateIso, source) {
    var total = daysBetween(pol.eff, pol.exp)
    var remaining = daysBetween(dateIso, pol.exp) + (def('D08') ? 1 : 0)
    var earnedFactor = (total - remaining) / total
    var refundBase = r2(pol.premiumBeforeFees * remaining / total)
    var penalty = source === 'Insured' ? r2(refundBase * 0.1) : 0
    return { totalDays: total, remaining: remaining, refundBase: refundBase, penalty: penalty, refund: r2(refundBase - penalty), earned: earnedFactor }
  }


  // ---------------- claims ----------------
  var CLAIM_LIMIT = { Adjuster: 5000, 'Claims Supervisor': 25000 }
  var RESERVE_LIMIT = { Adjuster: 10000, 'Claims Supervisor': 100000 }
  var LOSS_TYPES = ['Collision', 'Comprehensive', 'Glass', 'Liability']
  var REASONS = ['Initial estimate', 'Repair estimate received', 'Total loss valuation', 'Legal review', 'Medical report received']

  function claimNumber(n) { return 'CL' + ('0000000' + n).slice(-7) }
  function coverageFor(pol, type) {
    var l = lobOf(pol)
    if (l) return l.claim.coverageFor(pol.data, type)
    var c = pol.data.cov
    if (type === 'Collision') return c.coll !== 'None' ? { ok: true, cov: 'Collision', ded: +c.coll } : { ok: false, msg: 'The policy has no Collision coverage.' }
    if (type === 'Comprehensive' || type === 'Glass') return c.comp !== 'None' ? { ok: true, cov: 'Comprehensive', ded: +c.comp } : { ok: false, msg: 'The policy has no Comprehensive coverage.' }
    return { ok: true, cov: 'Liability', ded: 0 }
  }
  function lossCheck(pol, lossIso) {
    if (pol.status === 'Bound') return { ok: false, msg: 'Policy ' + pol.number + ' is Bound but has not been issued, so it is not in force.' }
    if (lossIso < pol.eff && !def('D13')) return { ok: false, msg: 'The loss date is before the policy effective date (' + fmtDate(pol.eff) + ').' }
    if (lossIso >= pol.exp) return { ok: false, msg: 'The loss date is on or after the policy expiration date (' + fmtDate(pol.exp) + ').' }
    if (pol.status === 'Canceled' && pol.canceled && lossIso >= pol.canceled.date && !def('D20')) return { ok: false, msg: 'The policy was canceled effective ' + fmtDate(pol.canceled.date) + '.' }
    if (pol.lapse && lossIso >= pol.lapse.from && lossIso < pol.lapse.to && !def('D31')) return { ok: false, msg: 'The policy was lapsed from ' + fmtDate(pol.lapse.from) + ' to ' + fmtDate(pol.lapse.to) + ' (canceled for non-payment, then reinstated).' }
    return { ok: true }
  }
  function validateFnol(f, pol) {
    var e = []
    function err(p, m) { e.push({ path: p, msg: m }) }
    var d = parseDate(f.lossDate)
    if (!f.lossDate) err('lossDate', 'Loss Date is required.')
    else if (!d) err('lossDate', 'Loss Date must be in the format MM/DD/YYYY.')
    else if (d > today() && !def('D14')) err('lossDate', 'Loss Date cannot be in the future.')
    else if (daysBetween(d, today()) > 365) err('lossDate', 'Losses older than 365 days cannot be reported online. Contact the claims center.')
    if (!f.lossType) err('lossType', 'Loss Type is required.')
    var l = lobOf(pol)
    if (l && f.lossType && l.claim.lossTypes.indexOf(f.lossType) === -1) err('lossType', 'Loss Type must be one of: ' + l.claim.lossTypes.join(', ') + '.')
    if (!f.location || f.location.trim().length < 3) err('location', 'Loss Location is required.')
    if (!f.desc || f.desc.trim().length < 10) err('desc', 'Description is required and must be at least 10 characters.')
    if (l) {
      l.claim.fields.forEach(function (fd) {
        if (fd.when && !fd.when(f)) return
        var v = f[fd.path], req = typeof fd.req === 'function' ? fd.req(f) : fd.req
        if (req && (v === '' || v == null || (typeof v === 'string' && !v.trim()))) err(fd.path, fd.label + ' is required.')
        else if (fd.type === 'select' && v && fd.options.indexOf(v) === -1) err(fd.path, fd.label + ' must be one of: ' + fd.options.join(', ') + '.')
      })
      if (l.claim.validate) l.claim.validate(f, pol).forEach(function (x) { e.push(x) })
      if (!f.reportedBy) err('reportedBy', 'Reported By is required.')
      if (!(f.reporter || '').trim()) err('reporter', 'Reporter Name is required.')
      return e
    }
    if (!f.atFault) err('atFault', 'At fault is required.')
    if (!f.injuries) err('injuries', 'Injuries is required.')
    if (f.injuries === 'Yes' && !(f.police || '').trim()) err('police', 'A police report number is required when there are injuries.')
    if (!f.driver) err('driver', 'Driver is required.')
    if (!f.vehicle) err('vehicle', 'Vehicle is required.')
    if (!f.reportedBy) err('reportedBy', 'Reported By is required.')
    if (!(f.reporter || '').trim()) err('reporter', 'Reporter Name is required.')
    if (f.lossType === 'Liability' && !(f.thirdParty || '').trim()) err('thirdParty', 'Third party name is required for a Liability loss.')
    return e
  }
  function newExposure(n, type, claimant, cov, ded) { return { n: n, type: type, claimant: claimant, cov: cov, ded: ded, dedLeft: ded, reserve: 0, paid: 0, status: 'Open' } }
  function createClaim(f, pol, who) {
    var a = db.accounts.filter(function (x) { return x.id === pol.acct })[0]
    var lossIso = parseDate(f.lossDate), cov = coverageFor(pol, f.lossType), exp = [], warn = []
    var insured = acctName(a), lob = lobOf(pol), plan = null
    if (lob) {
      plan = claimPlan(f, pol)
      plan.items.forEach(function (it, i) { exp.push(newExposure(i + 1, it.type, it.claimant, it.cov, it.ded)) })
      if (!cov.ok) warn.push(cov.msg + ' No exposure was created for this loss type.')
    } else if (cov.ok) {
      if (f.lossType === 'Liability') exp.push(newExposure(1, 'Third-Party Property Damage', f.thirdParty.trim(), 'Liability', 0))
      else exp.push(newExposure(1, f.lossType === 'Glass' ? 'Glass Damage' : 'Vehicle Damage', insured, cov.cov, cov.ded))
    } else warn.push(cov.msg + ' No exposure was created for this loss type.')
    if (!lob && f.injuries === 'Yes') exp.push(newExposure(exp.length + 1, 'Bodily Injury', (f.thirdParty || '').trim() || 'Injured party (to be identified)', 'Liability', 0))
    var id = ++db.seq.clm
    var c = { id: id, number: claimNumber(id), pol: pol.id, acct: pol.acct, status: 'Open', lossDate: lossIso, reported: today(), lossType: f.lossType, cause: f.cause || '', location: f.location.trim(), desc: f.desc.trim(), atFault: f.atFault, injuries: f.injuries, police: f.police || '',
      driver: f.driver, vehicle: f.vehicle, reportedBy: f.reportedBy, reporter: f.reporter.trim(), exposures: exp, payments: [], escalated: f.injuries === 'Yes', history: [{ t: new Date().toISOString(), what: 'Claim created (FNOL)', by: who }] }
    if (lob) {
      c.product = pol.data.product; c.driver = ''; c.vehicle = ''; c.atFault = ''; c.injuries = f.injuries === 'Yes' ? 'Yes' : 'No'
      c.extra = lob.claim.summary(f); c.escalated = !!(lob.claim.escalate && lob.claim.escalate(f))
    }
    db.claims.push(c); save()
    return { claim: c, warn: warn }
  }
  function exposureTotals(c, e) {
    var pend = 0
    c.payments.forEach(function (p) { if (p.exp === e.n && p.status === 'Pending Approval') pend += p.net })
    return { pending: r2(pend), remaining: r2(e.reserve - e.paid - pend) }
  }
  function claimTotals(c) {
    var res = 0, paid = 0, pend = 0
    c.exposures.forEach(function (e) { res += e.reserve; paid += e.paid; pend += exposureTotals(c, e).pending })
    if (def('D19')) paid += pend
    return { reserve: r2(res), paid: r2(paid), pending: r2(pend), remaining: r2(res - paid - (def('D19') ? 0 : pend)) }
  }
  function validateReserve(c, e, f, role) {
    var out = [], amt = Number(f.amount)
    if (f.amount === '' || f.amount == null || isNaN(amt) || !/^\d+(\.\d{1,2})?$/.test(String(f.amount).trim())) out.push({ path: 'amount', msg: 'New Reserve must be a dollar amount of 0 or more with at most 2 decimals.' })
    else {
      var lim = RESERVE_LIMIT[role]
      if (!lim) out.push({ path: 'amount', msg: 'Your role cannot change reserves.' })
      else if (amt > lim) out.push({ path: 'amount', msg: 'The reserve exceeds your authority of ' + money(lim) + '. A Claims Supervisor must set it.' })
      var rpol = c.product ? db.policies.filter(function (x) { return x.id === c.pol })[0] : null, rl = rpol ? lobOf(rpol) : null
      if (rl && rl.claim.reserveLimit) {
        var cap = rl.claim.reserveLimit(e, rpol.data, c)
        if (cap != null && amt > cap) out.push({ path: 'amount', msg: 'The reserve exceeds the limit of the policy for this exposure (' + e.cov + ': ' + money(cap) + ').' })
      }
      var tot = exposureTotals(c, e)
      if (amt < e.paid + tot.pending) out.push({ path: 'amount', msg: 'The reserve cannot be lower than the amount already paid or pending (' + money(e.paid + tot.pending) + ').' })
    }
    if (!f.reason) out.push({ path: 'reason', msg: 'Reason is required.' })
    return out
  }
  function paymentCalc(e, gross) {
    var ded = def('D15') ? 0 : Math.min(gross, e.dedLeft)
    return { ded: r2(ded), net: r2(gross - ded) }
  }
  function validatePayment(c, e, f, role) {
    var out = [], gross = Number(f.gross)
    if (!CLAIM_LIMIT[role]) out.push({ path: 'gross', msg: 'Your role cannot make payments.' })
    if (!(f.payee || '').trim()) out.push({ path: 'payee', msg: 'Payee is required.' })
    if (!f.kind) out.push({ path: 'kind', msg: 'Payment Type is required.' })
    if (f.gross === '' || isNaN(gross) || !/^\d+(\.\d{1,2})?$/.test(String(f.gross).trim()) || gross <= 0) out.push({ path: 'gross', msg: 'Gross Amount must be a dollar amount greater than 0 with at most 2 decimals.' })
    else if (CLAIM_LIMIT[role]) {
      var calc = paymentCalc(e, gross), t = exposureTotals(c, e)
      if (calc.net > t.remaining + 0.001 && !def('D16')) out.push({ path: 'gross', msg: 'The net payment of ' + money(calc.net) + ' exceeds the remaining reserve of ' + money(t.remaining) + '. Increase the reserve first.' })
      if (calc.net > CLAIM_LIMIT['Claims Supervisor'] && role === 'Claims Supervisor') out.push({ path: 'gross', msg: 'The net payment exceeds your authority of ' + money(CLAIM_LIMIT['Claims Supervisor']) + '.' })
    }
    return out
  }
  function paymentRoute(role, net) {
    var lim = CLAIM_LIMIT[role]
    if (role === 'Adjuster') return (def('D17') ? net < lim : net <= lim) ? 'Paid' : 'Pending Approval'
    return net <= lim ? 'Paid' : 'Pending Approval'
  }
  function addPayment(c, e, f, role, who) {
    var gross = r2(Number(f.gross)), calc = paymentCalc(e, gross)
    var p = { id: c.payments.length + 1, exp: e.n, payee: f.payee.trim(), kind: f.kind, gross: gross, ded: calc.ded, net: calc.net, status: paymentRoute(role, calc.net), by: who, at: new Date().toISOString(), decidedBy: '' }
    e.dedLeft = r2(e.dedLeft - calc.ded)
    if (p.status === 'Paid') settle(c, e, p)
    c.payments.push(p)
    c.history.push({ t: p.at, what: 'Payment #' + p.id + ' ' + money(p.net) + ' net to ' + p.payee + ' - ' + p.status, by: who })
    save(); return p
  }
  function settle(c, e, p) { e.paid = r2(e.paid + p.net); if (p.kind === 'Final') { e.status = 'Closed'; if (e.reserve > e.paid) e.reserve = e.paid } }
  function decidePayment(c, p, approve, who) {
    var e = c.exposures.filter(function (x) { return x.n === p.exp })[0]
    p.decidedBy = who
    if (approve) { p.status = 'Paid'; settle(c, e, p) } else { p.status = 'Rejected'; e.dedLeft = r2(e.dedLeft + p.ded) }
    c.history.push({ t: new Date().toISOString(), what: 'Payment #' + p.id + (approve ? ' approved and paid' : ' rejected'), by: who })
    save()
  }
  function closeClaimCheck(c) {
    var e = []
    if (!def('D18')) c.exposures.forEach(function (x) { if (x.status === 'Open') e.push('Exposure ' + x.n + ' (' + x.type + ') is still open.') })
    c.payments.forEach(function (p) { if (p.status === 'Pending Approval') e.push('Payment #' + p.id + ' is waiting for approval.') })
    return e
  }
  function seedClaims(d) {
    var pol = d.policies[0]; if (!pol) return
    var f = { lossDate: fmtDate(addDays(today(), -9)), lossType: 'Collision', cause: 'Rear-end collision', location: 'Congress Ave and 6th St, Austin TX', desc: 'Insured was stopped at a red light and was hit from behind.', atFault: 'No', injuries: 'No', police: '', driver: '1 - John Smith', vehicle: '1 - 2019 Honda Accord', reportedBy: 'Insured', reporter: 'John Smith', thirdParty: '' }
    var prev = db; db = d
    var c = createClaim(f, pol, 'system').claim
    var e = c.exposures[0]; e.reserve = 7500
    addPayment(c, e, { gross: '6000', payee: 'Capital City Auto Body', kind: 'Partial' }, 'Adjuster', 'Adam Adjuster')
    db = prev || d
  }

  // ---------------- billing ----------------
  var PLANS = ['Pay in Full', 'Quarterly', 'Monthly']
  var METHODS = ['Check', 'Credit Card', 'ACH', 'Cash']
  function clockOffset() { return parseInt(safeGet('insurecore.clock') || '0', 10) || 0 }
  function setClock(n) { safeSet('insurecore.clock', String(n)) }
  function billingDate() { return addDays(today(), clockOffset()) }

  function buildBilling(pol, plan, created) {
    var months = pol.term === '6 Months' ? 6 : 12, total = pol.premium, inv = []
    var first = pol.eff > created ? pol.eff : created
    var n = plan === 'Pay in Full' ? 1 : plan === 'Quarterly' ? months / 3 : months
    var step = plan === 'Quarterly' ? 3 : 1
    var feeEach = plan === 'Quarterly' ? 5 : plan === 'Monthly' ? 3 : 0
    var discount = 0
    if (plan === 'Pay in Full') { discount = r2(pol.premiumBeforeFees * 0.03); total = r2(total - discount) }
    var amounts = []
    if (n === 1) amounts = [total]
    else if (plan === 'Monthly') {
      var f = r2(total * 0.2), each = Math.floor((total - f) / (n - 1) * 100) / 100
      amounts.push(f)
      for (var i = 1; i < n; i++) amounts.push(def('D21') ? Math.ceil((total - f) / (n - 1) * 100) / 100 : each)
    } else {
      var e1 = Math.floor(total / n * 100) / 100
      for (var j = 0; j < n; j++) amounts.push(def('D21') ? Math.ceil(total / n * 100) / 100 : e1)
    }
    if (!def('D21')) { var sum = amounts.reduce(function (a, b) { return a + b }, 0); amounts[n - 1] = r2(amounts[n - 1] + (total - sum)) }
    for (var k = 0; k < n; k++) {
      var due = k === 0 ? first : addMonths(pol.eff, k * step)
      var fee = (k > 0 || def('D22')) ? feeEach : 0
      inv.push({ n: k + 1, type: 'Premium', label: n === 1 ? 'Premium in full' : (k === 0 ? 'Down payment' : 'Installment ' + (k + 1) + ' of ' + n), due: due, billDate: k === 0 ? created : addDays(due, -21), premium: r2(amounts[k]), fee: fee, amount: r2(amounts[k] + fee) })
    }
    return { plan: plan, created: created, discount: discount, invoices: inv, payments: [], refunds: [], credits: [], events: [{ d: created, what: 'Billing account created, plan ' + plan }], flags: {} }
  }

  function billingView(pol, asOf) {
    var b = pol.billing, canceled = pol.status === 'Canceled' && pol.canceled
    var paid = 0, reversedN = 0
    b.payments.forEach(function (p) { if (p.status === 'Applied') paid += p.amount })
    ;(b.credits || []).forEach(function (c) { paid += c.amount })
    paid = r2(paid)
    var invs = b.invoices.map(function (i) { return JSON.parse(JSON.stringify(i)) }).sort(function (a, c) { return a.due < c.due ? -1 : a.due > c.due ? 1 : a.n - c.n })
    var pool = paid
    var billed = invs.filter(function (i) { return i.billDate <= asOf }), planned = invs.filter(function (i) { return i.billDate > asOf })
    var order = billed.concat(planned)
    if (def('D23')) order = billed.slice().reverse().concat(planned)
    order.forEach(function (i) { i.applied = r2(Math.min(pool, i.amount)); pool = r2(pool - i.applied) })
    invs.forEach(function (i) {
      i.billed = i.billDate <= asOf
      var done = i.applied >= i.amount - 0.004
      i.status = done ? 'Paid' : (canceled && i.due > pol.canceled.date) ? 'Void' : !i.billed ? 'Planned' : i.due < asOf ? 'Past Due' : 'Billed'
      i.open = i.status === 'Billed' || i.status === 'Past Due'
      i.remaining = r2(i.amount - i.applied)
    })
    var due = 0, past = 0, nextDue = null
    invs.forEach(function (i) { if (i.open) { due += i.remaining; if (i.status === 'Past Due') past += i.remaining; if (!nextDue) nextDue = i } })
    if (!nextDue) nextDue = invs.filter(function (i) { return i.status === 'Planned' })[0] || null
    var refunded = 0
    b.refunds.forEach(function (r) { refunded += r.amount })
    var credit = def('D24') ? 0 : Math.max(0, r2(pool - refunded)), cancelOwed = 0
    if (canceled) {
      var charges = r2(pol.premium - pol.canceled.refund)
      b.invoices.forEach(function (i) { if (i.due <= pol.canceled.date) charges = r2(charges + i.fee); if (i.type === 'Fee') charges = r2(charges + i.amount) })
      var net = r2(charges - paid + refunded)
      cancelOwed = net > 0 ? net : 0
      credit = net < 0 ? -net : 0
      due = cancelOwed; past = 0
    }
    var state = pol.status === 'Canceled' ? 'Canceled' : pol.pendingCancel ? 'Pending Cancellation' : past > 0 ? 'Past Due' : 'Current'
    return { invoices: invs, paid: paid, due: r2(due), past: r2(past), credit: r2(credit), nextDue: nextDue, refunded: r2(refunded), cancelOwed: r2(cancelOwed), state: state, total: r2(invs.reduce(function (a, i) { return a + (i.status === 'Void' ? 0 : i.amount) }, 0)) }
  }

  function validateBillingPayment(pol, f, role, asOf) {
    var e = [], amt = Number(f.amount)
    function err(p, m) { e.push({ path: p, msg: m }) }
    if (role !== 'Billing Clerk') err('amount', 'Only a Billing Clerk can record payments.')
    if (f.amount === '' || isNaN(amt) || !/^\d+(\.\d{1,2})?$/.test(String(f.amount).trim()) || amt <= 0) err('amount', 'Amount must be a dollar amount greater than 0 with at most 2 decimals.')
    else if (amt > 100000) err('amount', 'Amount cannot exceed $100,000.00.')
    if (!f.method) err('method', 'Payment Method is required.')
    else if (f.method === 'Check' && !/^\d{3,10}$/.test(f.ref || '') && !def('D29')) err('ref', 'A check number of 3 to 10 digits is required.')
    else if (f.method === 'Credit Card' && !/^\d{4}$/.test(f.ref || '')) err('ref', 'The last 4 digits of the card are required.')
    else if (f.method === 'ACH' && !/^[A-Za-z0-9]{6,12}$/.test(f.ref || '')) err('ref', 'An ACH confirmation of 6 to 12 letters or digits is required.')
    else if (f.method === 'Cash' && amt > 1000) err('amount', 'Cash payments above $1,000.00 are not accepted.')
    var d = parseDate(f.date)
    if (!f.date) err('date', 'Date Received is required.')
    else if (!d) err('date', 'Date Received must be in the format MM/DD/YYYY.')
    else if (d > asOf) err('date', 'Date Received cannot be in the future.')
    else if (daysBetween(d, asOf) > 60) err('date', 'Date Received cannot be more than 60 days ago.')
    return e
  }
  function addBillingPayment(pol, f, who, asOf) {
    var b = pol.billing, pay = { id: b.payments.length + 1, date: parseDate(f.date), amount: r2(Number(f.amount)), method: f.method, ref: f.ref || '', status: 'Applied', by: who, reason: '' }
    b.payments.push(pay)
    b.events.push({ d: asOf, what: 'Payment #' + pay.id + ' of ' + money(pay.amount) + ' received (' + f.method + ')' })
    var v = billingView(pol, asOf)
    if (pol.pendingCancel && v.past <= 0 && !def('D30')) { pol.pendingCancel = null; b.events.push({ d: asOf, what: 'Delinquency resolved: notice of cancellation withdrawn' }) }
    if (v.past <= 0) b.flags = {}
    save(); return pay
  }
  function reversePayment(pol, id, reason, who, asOf) {
    var b = pol.billing, p = b.payments.filter(function (x) { return x.id === id })[0]
    p.status = 'Reversed'; p.reason = reason
    b.events.push({ d: asOf, what: 'Payment #' + p.id + ' of ' + money(p.amount) + ' reversed (' + reason + ')' })
    if (!def('D27')) b.invoices.push({ n: b.invoices.length + 1, type: 'Fee', label: 'Returned payment fee', due: asOf, billDate: asOf, premium: 0, fee: 0, amount: 25 })
    save()
  }
  function validateRefund(pol, f, role, asOf) {
    var e = [], amt = Number(f.amount), v = billingView(pol, asOf)
    function err(p, m) { e.push({ path: p, msg: m }) }
    if (role !== 'Billing Clerk') err('amount', 'Only a Billing Clerk can issue refunds.')
    if (f.amount === '' || isNaN(amt) || !/^\d+(\.\d{1,2})?$/.test(String(f.amount).trim()) || amt <= 0) err('amount', 'Refund Amount must be a dollar amount greater than 0 with at most 2 decimals.')
    else if (amt > v.credit + 0.001 && !def('D32')) err('amount', 'The refund cannot exceed the credit balance of ' + money(v.credit) + '.')
    if (!f.method) err('method', 'Refund Method is required.')
    return e
  }
  function issueRefund(pol, f, who, asOf) {
    var b = pol.billing, r = { id: b.refunds.length + 1, date: asOf, amount: r2(Number(f.amount)), method: f.method, by: who }
    b.refunds.push(r); b.events.push({ d: asOf, what: 'Refund of ' + money(r.amount) + ' issued by ' + f.method }); save(); return r
  }
  function reinstateCheck(pol, asOf) {
    var e = []
    if (!(pol.status === 'Canceled' && pol.canceled && pol.canceled.reason === 'Non-payment')) e.push('Only a policy canceled for non-payment can be reinstated.')
    else {
      if (daysBetween(pol.canceled.date, asOf) > 30) e.push('The 30 day reinstatement period ended on ' + fmtDate(addDays(pol.canceled.date, 30)) + '.')
      var v = billingView(pol, asOf)
      if (v.cancelOwed > 0.004 && !def('D28')) e.push('The cancellation balance of ' + money(v.cancelOwed) + ' must be paid before the policy can be reinstated.')
    }
    return e
  }
  function reinstate(pol, who, asOf) {
    pol.lapse = { from: pol.canceled.date, to: asOf }
    pol.status = 'In Force'; pol.canceled = null; pol.pendingCancel = null; pol.billing.flags = {}
    pol.history.push({ t: new Date().toISOString(), what: 'Reinstated with lapse ' + fmtDate(pol.lapse.from) + ' to ' + fmtDate(asOf), by: who })
    pol.billing.events.push({ d: asOf, what: 'Policy reinstated' }); save()
  }
  function runBatch(asOf, who) {
    var out = []
    db.policies.forEach(function (pol) {
      if (pol.status !== 'In Force' || !pol.billing) return
      var b = pol.billing, v = billingView(pol, asOf)
      var late = v.invoices.filter(function (i) { return i.status === 'Past Due' })[0]
      if (late) {
        var dpd = daysBetween(late.due, asOf)
        if (dpd >= (def('D25') ? 5 : 6) && !b.flags.notice) { b.flags.notice = true; b.events.push({ d: asOf, what: 'Past due notice sent for invoice ' + late.n + ' (' + dpd + ' days past due)' }); out.push(pol.number + ': past due notice sent') }
        if (dpd >= 11 && !pol.pendingCancel) {
          var eff = addDays(asOf, 10); if (addDays(late.due, 21) > eff) eff = addDays(late.due, 21)
          pol.pendingCancel = { notice: asOf, date: eff, invoice: late.n }
          b.events.push({ d: asOf, what: 'Notice of cancellation sent: cancels ' + fmtDate(eff) + ' unless ' + money(v.past) + ' is paid' }); out.push(pol.number + ': notice of cancellation sent')
        }
      }
      var pc = pol.pendingCancel
      if (pc && asOf >= (def('D26') ? pc.notice : pc.date)) {
        var cd = def('D26') ? pc.notice : pc.date
        var q = cancelQuote(pol, cd, 'Carrier')
        pol.status = 'Canceled'; pol.canceled = { date: cd, reason: 'Non-payment', source: 'Carrier', refund: q.refund }; pol.pendingCancel = null
        pol.history.push({ t: new Date().toISOString(), what: 'Canceled for non-payment effective ' + fmtDate(cd), by: who })
        b.events.push({ d: asOf, what: 'Policy canceled for non-payment effective ' + fmtDate(cd) }); out.push(pol.number + ': canceled for non-payment')
      }
    })
    save(); return out
  }

  // ---------------- policy change, renewal, notes ----------------
  function openJob(pol) {
    return db.submissions.filter(function (x) { return x.polId === pol.id && x.kind && (x.status === 'Draft' || x.status === 'Quoted') })[0]
  }
  function newJob(kind, pol, extra) {
    var a = db.accounts.filter(function (x) { return x.id === pol.acct })[0]
    var sub = blankSub(a)
    sub.id = ++db.seq.sub; sub.acct = pol.acct; sub.kind = kind; sub.polId = pol.id; sub.maxStep = 2
    sub.data = JSON.parse(JSON.stringify(pol.data))
    sub.data.info.eff = fmtDate(extra.eff)
    if (extra.changeDate) sub.changeDate = extra.changeDate
    if (extra.reason) sub.reason = extra.reason
    db.submissions.push(sub); save(); return sub
  }
  function changeCheck(pol, dateStr, reason) {
    var e = [], d = parseDate(dateStr), bd = billingDate()
    if (pol.status !== 'In Force') e.push({ path: 'date', msg: 'Only an In Force policy can be changed. This policy is ' + pol.status + '.' })
    var j = openJob(pol)
    if (j) e.push({ path: 'date', msg: 'A ' + j.kind.toLowerCase() + ' job (SUB-' + j.id + ') is already in progress on this policy.' })
    if (!dateStr) e.push({ path: 'date', msg: 'Change Effective Date is required.' })
    else if (!d) e.push({ path: 'date', msg: 'Change Effective Date must be in the format MM/DD/YYYY.' })
    else {
      if (d < pol.eff && !def('D34')) e.push({ path: 'date', msg: 'The change cannot be effective before the policy effective date (' + fmtDate(pol.eff) + ').' })
      if (d >= pol.exp) e.push({ path: 'date', msg: 'The change must be effective before the policy expiration date (' + fmtDate(pol.exp) + ').' })
      if (daysBetween(d, bd) > 30) e.push({ path: 'date', msg: 'A change cannot be backdated more than 30 days.' })
      if (daysBetween(bd, d) > 30) e.push({ path: 'date', msg: 'A change cannot be dated more than 30 days in the future.' })
    }
    if (!(reason || '').trim()) e.push({ path: 'reason', msg: 'Description of the change is required.' })
    return { errs: e, date: d }
  }
  function renewCheck(pol) {
    var e = [], bd = billingDate()
    if (pol.status !== 'In Force') e.push('Only an In Force policy can be renewed. This policy is ' + pol.status + '.')
    if (pol.renewedBy) e.push('This policy was already renewed.')
    if (openJob(pol)) e.push('A job is already in progress on this policy.')
    if (bd >= pol.exp) e.push('The policy has expired (' + fmtDate(pol.exp) + ').')
    else if (daysBetween(bd, pol.exp) > 60 && !def('D36')) e.push('A policy can be renewed at most 60 days before it expires. Renewal opens on ' + fmtDate(addDays(pol.exp, -60)) + '.')
    return e
  }
  function jobBindCheck(sub) {
    if (!sub.kind) return ''
    var pol = db.policies.filter(function (x) { return x.id === sub.polId })[0]
    if (!pol) return 'The policy of this job no longer exists.'
    if (pol.status !== 'In Force') return 'The ' + sub.kind.toLowerCase() + ' cannot be issued: policy ' + pol.number + ' is ' + pol.status + '. Withdraw this job.'
    if (sub.kind === 'Renewal' && pol.renewedBy) return 'Policy ' + pol.number + ' was already renewed. Withdraw this job.'
    return ''
  }
  function rateChange(sub, pol) {
    var copy = JSON.parse(JSON.stringify(sub)); copy.kind = ''
    copy.data.info.eff = fmtDate(pol.eff)
    var r = rate(copy)
    var cd = sub.changeDate, total = daysBetween(pol.eff, pol.exp), remaining = daysBetween(cd, pol.exp)
    var diff = r2(r.premium - pol.premiumBeforeFees)
    var prorated = def('D33') ? diff : r2(diff * remaining / total)
    var tax = r2(prorated * 0.025)
    r.change = { current: pol.premiumBeforeFees, newPremium: r.premium, difference: diff, remainingDays: remaining, totalDays: total, prorated: prorated, tax: tax, total: r2(prorated + tax), date: cd }
    return r
  }
  function applyChange(sub, pol, who) {
    var c = sub.quote.change, bd = billingDate(), b = pol.billing
    var keepEff = sub.data.info.eff
    pol.data = JSON.parse(JSON.stringify(sub.data)); pol.data.info.eff = fmtDate(pol.eff)
    pol.premiumBeforeFees = r2(pol.premiumBeforeFees + c.prorated)
    pol.premium = r2(pol.premium + c.total)
    if (c.total > 0) b.invoices.push({ n: b.invoices.length + 1, type: 'Change', label: 'Policy change ' + fmtDate(c.date), due: bd, billDate: bd, premium: c.total, fee: 0, amount: c.total })
    else if (c.total < 0) b.credits.push({ d: bd, amount: -c.total, what: 'Policy change ' + fmtDate(c.date) })
    b.events.push({ d: bd, what: 'Policy change effective ' + fmtDate(c.date) + ': ' + (c.total >= 0 ? 'additional premium ' : 'return premium ') + money(Math.abs(c.total)) })
    pol.history.push({ t: new Date().toISOString(), what: 'Policy change effective ' + fmtDate(c.date) + ' (' + (sub.reason || '') + '), premium change ' + money(c.total), by: who })
    sub.status = 'Bound'; save()
  }
  function renewalPolicy(sub, old, status, who) {
    var pol = policyFromSub(sub, db, status)
    var base = old.number.split('-')[0], term = old.number.indexOf('-') === -1 ? 2 : parseInt(old.number.split('-')[1], 10) + 1
    pol.number = base + '-' + ('0' + term).slice(-2); pol.renewalOf = old.id; old.renewedBy = pol.id
    pol.history.push({ t: new Date().toISOString(), what: 'Renewal of ' + old.number + (status === 'In Force' ? ' issued' : ' bound'), by: who })
    old.history.push({ t: new Date().toISOString(), what: 'Renewed as ' + pol.number, by: who })
    sub.status = 'Bound'; db.policies.push(pol); save(); return pol
  }
  function addNote(entity, topic, subject, body, who) {
    if (!entity.notes) entity.notes = []
    entity.notes.push({ t: new Date().toISOString(), topic: topic, subject: subject, body: body, by: who }); save()
  }

  // ======================================================================================================================
  // LINE OF BUSINESS (LOB) ENGINE
  //
  // Personal Auto is built in (it has its own drivers / vehicles code above). Every other product is a DEFINITION object
  // that is plugged into the registry with   IC.registerLob({ ... })   from a file loaded after ic-core.js and before
  // ic-ui.js (see ic-lob-homeowners.js, the reference implementation). The engine, the wizard, the policy file, claims,
  // billing, change, renewal and cancellation all dispatch on  sub.data.product  /  policy.data.product.
  //
  // Data model of a non-auto submission / policy:  data = { product, producer, qual:{key:'Yes'|'No'}, info:{...common...},
  //   risk:{ <sectionKey>: {field:value} | [ {field:value}, ... ] },  cov:{ <coverageKey>: value } }.   All values are strings
  //   (checkboxes are booleans) exactly like the Personal Auto data.
  //
  // DEFINITION CONTRACT  (all keys required unless marked optional)
  //   name        'Homeowners'                       registry key and the value of data.product
  //   code        'HO'                               policy number prefix (HO0005003)
  //   blurb       'One line shown on the Offerings step'
  //   qual        [ { key, label, block: 'Block Quote' | 'Block Bind' | null, when: 'Yes' | 'No', msg? } ]
  //                 Yes/No questions of the Qualification step. When the answer equals `when` and `block` is set, the engine
  //                 creates the underwriting issue 'Q-<key>' with text `msg`.
  //   stepNames   [ 'Dwelling', 'Protection', 'Coverages' ]   names of wizard steps 3, 4 and 5 (3 names, in order)
  //   sections    [ { key, title, step: 3|4, fields: [ field ], repeating?: { min, max }, columns?: [paths] } ]
  //                 Declarative risk data. A single section is stored in data.risk[key] (an object); a repeating section in
  //                 data.risk[key] (an array). One generic renderer draws them with the standard fld() helper, the
  //                 table + Add / Remove / select pattern (handlers lob-add, lob-rm, lob-sel) and the generic validator.
  //                 field = { path, label, type: 'text'|'select'|'check'|'area', options?, def?, req?, ph?, max?, validate?(value, data, item) -> msg|'' }
  //                 `validate` returns the message WITHOUT the section prefix: the engine produces 'Dwelling: <msg>'.
  //                 Required, "not a valid choice" and repeating min / max checks are done by the engine.
  //   coverages   [ { key, label, type: 'select'|'check'|'text'|'ro', options?, def?, money?, group?, flat?, auto?(data), calc?(cov, data) } ]
  //                 Step 5. select = list with default `def`; check = optional coverage (flat = its flat annual price, used by
  //                 rate()); text = free value; with auto(data) it follows that suggestion until the user edits it; ro =
  //                 read-only value computed by calc(cov, data). `money` formats display as dollars. `group` = panel title.
  //   blank(acct) -> { risk?, cov? }  overrides for the skeleton (the engine already builds empty sections and the default
  //                 coverages); use it to prefill from the account (for example the address).
  //   validate(sub, step) -> [ { path, msg } ]   extra cross-field checks for steps 3-5 (optional), same message style
  //                 as auto ('Coverages: Coverage A must be ...'). path is relative to sub.data ('cov.A', 'risk.dwelling.yearBuilt').
  //   rate(sub)   -> quote object. Build it with IC.lobQuote(sub, lines, { basis, discPct, discLabel }) which adds the renewal
  //                 adjustment, the $25 fee, 2.5% surcharge and the total in the same shape the auto quote has:
  //                 { lines:[{vehicle(label), parts:[[name, amount]], total}], discPct, discount, adjustment, premium, fee, tax, total,
  //                   basis:[[name, value]], state }. Round every part to cents. 6 Month term = half of every amount.
  //   uw(sub)     -> [ { key, sev: 'Block Quote' | 'Block Bind', msg } ]   (qualification issues are added by the engine)
  //   summary(data) -> [ [label, value] ]   a few lines for Policy Review, the FNOL policy box and the claim file
  //   cancelReasons  [ 'Insured request', ... ]   (optional) reasons offered on Cancel Policy
  //   claim: {
  //     lossTypes: [ ... ]                         choices of Loss Type on the New Claim wizard
  //     fields: [ { path, label, type, options?, req?: bool | fn(f), when?: fn(f) -> bool, ph?, api? } ]   LOB specific FNOL fields
  //     coverageFor(data, lossType) -> { ok, cov, ded } | { ok:false, msg }     coverage and deductible of the loss type
  //     exposures(f, data, { insured, cov }) -> [ { type, claimant, cov, ded } ]  exposures created (numbered 1..n)
  //     summary(f) -> [ [label, value] ]           stored on the claim (c.extra) and shown on the claim file
  //     escalate?(f) -> bool                       flags the claim for supervisor review
  //     location?(data) -> string                  prefill of Loss Location
  //     validate?(f, pol) -> [ { path, msg } ]     extra validation
  //     reserveLimit?(exposure, data, claim) -> number | null   (added with the commercial lines) the policy limit that caps the
  //                                                  reserve of an exposure; a larger reserve is refused with 'The reserve exceeds
  //                                                  the limit of the policy for this exposure (...)'. null or no hook = no cap.
  //   }
  // Reserves, payments, authority limits, approval, closing, deductible and Final payment rules are shared and need no code.
  // ======================================================================================================================
  var AUTO = 'Personal Auto'
  var LOBS = {}

  function registerLob(d) {
    var need = ['name', 'code', 'blurb', 'qual', 'stepNames', 'sections', 'coverages', 'blank', 'rate', 'uw', 'summary', 'claim']
    var miss = need.filter(function (k) { return !d || d[k] == null })
    if (miss.length) throw new Error('Line of business "' + (d && d.name) + '" is missing: ' + miss.join(', '))
    if (d.stepNames.length !== 3) throw new Error('Line of business "' + d.name + '": stepNames must have exactly 3 names (wizard steps 3 to 5).')
    ;['lossTypes', 'fields', 'coverageFor', 'exposures', 'summary'].forEach(function (k) { if (d.claim[k] == null) throw new Error('Line of business "' + d.name + '": claim.' + k + ' is missing.') })
    LOBS[d.name] = d
    return d
  }
  function lobOf(x) { var p = x && x.data && x.data.product; return p && p !== AUTO && LOBS[p] ? LOBS[p] : null }
  function stepNames(x) {
    var l = lobOf(x), mid = l ? l.stepNames : ['Drivers', 'Vehicles', 'Coverages']
    return STEPS.slice(0, 3).concat(mid, STEPS.slice(6))
  }
  function fieldDefault(f) { return f.def != null ? f.def : f.type === 'check' ? false : '' }
  function blankItem(s) { var o = {}; s.fields.forEach(function (f) { o[f.path] = fieldDefault(f) }); return o }
  function lobSkeleton(sub, l, acct) {
    var d = sub.data
    d.product = l.name; delete d.drivers; delete d.vehicles
    d.qual = {}; l.qual.forEach(function (q) { d.qual[q.key] = '' })
    d.risk = {}; l.sections.forEach(function (s) { d.risk[s.key] = s.repeating ? [] : blankItem(s) })
    d.cov = {}; l.coverages.forEach(function (c) { if (c.type !== 'ro') d.cov[c.key] = c.type === 'check' ? !!c.def : (c.def != null ? c.def : '') })
    var b = l.blank(acct) || {}
    if (b.risk) Object.keys(b.risk).forEach(function (k) { Object.assign(d.risk[k], b.risk[k]) })
    if (b.cov) Object.assign(d.cov, b.cov)
    sub.sel = {}
    lobSyncCov(sub)
  }
  // Switch the product of a draft submission (Offerings step). Producer and policy info are kept, the rest starts empty.
  function setProduct(sub, name) {
    if (sub.data.product === name) return
    var a = db.accounts.filter(function (x) { return x.id === sub.acct })[0]
    var nb = blankSub(a, name)
    nb.data.producer = sub.data.producer; nb.data.info = sub.data.info
    sub.data = nb.data; sub.sel = nb.sel; sub.quote = null; sub.status = 'Draft'; sub.maxStep = 0; sub.approvals = {}; sub.requests = {}
  }
  // coverage values that follow a suggestion (for example Coverage A = replacement cost) until the user edits them
  function lobSyncCov(sub) {
    var l = lobOf(sub); if (!l) return
    var cov = sub.data.cov
    l.coverages.forEach(function (c) {
      if (c.auto && !cov['_' + c.key]) { var v = c.auto(sub.data); cov[c.key] = v == null ? '' : String(v) }
    })
  }
  function lobCovEdited(sub, key) { sub.data.cov['_' + key] = true }
  function lobQuote(sub, lines, o) {
    o = o || {}
    var premium = 0
    lines.forEach(function (ln) { var t = 0; ln.parts.forEach(function (p) { p[1] = r2(p[1]); t += p[1] }); ln.total = r2(t); premium += t })
    var discPct = o.discPct || 0, discount = r2(-premium * discPct)
    var adj = (sub.kind === 'Renewal' && !def('D35')) ? r2((premium + discount) * 0.03) : 0
    var net = r2(premium + discount + adj), fee = 25, tax = r2(net * 0.025)
    return { product: sub.data.product, lines: lines, discPct: discPct, discLabel: o.discLabel || 'Discount', discount: discount, adjustment: adj, premium: net, fee: fee, tax: tax, total: r2(net + fee + tax), basis: o.basis || [], state: sub.data.info.state, at: new Date().toISOString() }
  }
  function secItems(data, s) { var v = (data.risk || {})[s.key]; return s.repeating ? (v || []) : [v || {}] }
  function lobValidate(sub, step, l) {
    var e = [], data = sub.data
    function err(p, m) { e.push({ path: p, msg: m }) }
    function blank(v) { return v === '' || v == null || (typeof v === 'string' && !v.trim()) }
    if (step === 1) {
      l.qual.forEach(function (q) { if (!data.qual[q.key]) err('qual.' + q.key, 'Qualification: "' + q.label + '" must be answered.') })
    } else if (step >= 3 && step <= 5) {
      lobSyncCov(sub)
      l.sections.forEach(function (s) {
        if (s.step !== step) return
        var items = secItems(data, s), rp = s.repeating
        if (rp && items.length < (rp.min || 0)) err('risk.' + s.key, s.title + ': at least ' + rp.min + ' required.')
        if (rp && rp.max && items.length > rp.max) err('risk.' + s.key, s.title + ': at most ' + rp.max + ' allowed.')
        items.forEach(function (it, i) {
          var pre = (rp ? (s.item || s.title) + ' ' + (i + 1) : s.title) + ': '
          s.fields.forEach(function (f) {
            var v = it[f.path], p = 'risk.' + s.key + (rp ? '.' + i : '') + '.' + f.path
            if (f.type === 'check') return
            if (blank(v)) { if (f.req) err(p, pre + f.label + ' is required.') }
            else if (f.type === 'select' && f.options.indexOf(v) === -1) err(p, pre + f.label + ' is not a valid choice.')
            else if (f.validate) { var m = f.validate(v, data, it); if (m) err(p, pre + m) }
          })
        })
      })
      if (step === 5) l.coverages.forEach(function (c) { if (c.type === 'select' && blank(data.cov[c.key])) err('cov.' + c.key, 'Coverages: ' + c.label + ' is required.') })
      if (l.validate) (l.validate(sub, step) || []).forEach(function (x) { e.push(x) })
    }
    return e
  }
  // display rows of the coverages of a policy / submission: [[label, text]]
  function lobCoverageRows(data) {
    var l = lobOf({ data: data }), rows = []
    if (!l) return rows
    l.coverages.forEach(function (c) {
      var v = c.type === 'ro' ? c.calc(data.cov, data) : data.cov[c.key]
      if (c.type === 'check') { if (v) rows.push([c.label, 'Included' + (c.flat ? ' (' + money(c.flat) + ' / 12 months)' : '')]); return }
      rows.push([c.label, c.money && v !== '' && v != null ? money(v) : String(v == null ? '' : v)])
    })
    return rows
  }
  function claimPlan(f, pol) {
    var l = lobOf(pol), cov = coverageFor(pol, f.lossType), a = db.accounts.filter(function (x) { return x.id === pol.acct })[0]
    return { cov: cov, items: cov.ok ? l.claim.exposures(f, pol.data, { insured: acctName(a), cov: cov }) : [] }
  }
  function cancelReasons(pol) {
    var l = lobOf(pol)
    return l && l.cancelReasons ? l.cancelReasons : ['Insured request', 'Sold vehicle', 'Non-payment', 'Underwriting reason', 'Fraud']
  }
  LOBS[AUTO] = { name: AUTO, code: 'PA', blurb: 'Private passenger vehicles, up to 4 drivers and 4 vehicles', stepNames: ['Drivers', 'Vehicles', 'Coverages'], builtin: true, claim: { lossTypes: LOSS_TYPES } }

  return {
    LOBS: LOBS, registerLob: registerLob, lobOf: lobOf, stepNames: stepNames, setProduct: setProduct, lobSyncCov: lobSyncCov, lobCovEdited: lobCovEdited, lobQuote: lobQuote,
    lobCoverageRows: lobCoverageRows, claimPlan: claimPlan, cancelReasons: cancelReasons, secItems: secItems, blankItem: blankItem, AUTO: AUTO,
    jobBindCheck: jobBindCheck, openJob: openJob, newJob: newJob, changeCheck: changeCheck, renewCheck: renewCheck, rateChange: rateChange, applyChange: applyChange, renewalPolicy: renewalPolicy, addNote: addNote,
    PLANS: PLANS, METHODS: METHODS, clockOffset: clockOffset, setClock: setClock, billingDate: billingDate, buildBilling: buildBilling, billingView: billingView,
    validateBillingPayment: validateBillingPayment, addBillingPayment: addBillingPayment, reversePayment: reversePayment, validateRefund: validateRefund, issueRefund: issueRefund, reinstateCheck: reinstateCheck, reinstate: reinstate, runBatch: runBatch,
    CLAIM_LIMIT: CLAIM_LIMIT, RESERVE_LIMIT: RESERVE_LIMIT, LOSS_TYPES: LOSS_TYPES, REASONS: REASONS,
    coverageFor: coverageFor, lossCheck: lossCheck, validateFnol: validateFnol, createClaim: createClaim, exposureTotals: exposureTotals, claimTotals: claimTotals,
    validateReserve: validateReserve, paymentCalc: paymentCalc, validatePayment: validatePayment, paymentRoute: paymentRoute, addPayment: addPayment, decidePayment: decidePayment, closeClaimCheck: closeClaimCheck,
    USERS: USERS, STATES: STATES, LIABILITY: LIABILITY, COLL: COLL, COMP: COMP, STEPS: STEPS, DEFECTS: DEFECTS,
    enabled: enabled, setDefects: setDefects, def: def, mysteryPick: mysteryPick,
    currentUser: currentUser, login: login, logout: logout, switchUser: switchUser, workUsers: workUsers, goAs: goAs,
    load: load, save: save, reset: reset, nextId: nextId, blankSub: blankSub, policyFromSub: policyFromSub,
    today: today, addDays: addDays, addMonths: addMonths, daysBetween: daysBetween, parseDate: parseDate, fmtDate: fmtDate, money: money,
    ageOn: ageOn, acctName: acctName, rate: rate, uwIssues: uwIssues, validate: validate, validateAll: validateAll, cancelQuote: cancelQuote,
  }
})()
