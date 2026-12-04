// InsureCore PolicyHub: data store, rating engine, underwriting rules, validation and seeded defects.
// An original training application that imitates the workflows of a commercial policy administration system.
var IC = (function () {
  var DB_KEY = 'insurecore.db', DEF_KEY = 'insurecore.defects', USER_KEY = 'insurecore.user'

  var USERS = {
    agent1: { pw: 'Test@123', name: 'Alex Producer', role: 'Producer' },
    uw1: { pw: 'Test@123', name: 'Una Underwriter', role: 'Underwriter' },
    admin1: { pw: 'Test@123', name: 'Adam Admin', role: 'Administrator' },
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
  ]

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
  function mysteryPick(n) {
    var pool = DEFECTS.map(function (d) { return d.id })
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

  // ---------------- database ----------------
  var db = null
  function load() {
    if (db) return db
    try { db = JSON.parse(safeGet(DB_KEY) || 'null') } catch (e) { db = null }
    if (!db) { db = seed(); save() }
    return db
  }
  function save() { safeSet(DB_KEY, JSON.stringify(db)) }
  function reset() { db = null; safeDel(DB_KEY); return load() }
  function nextId(kind) { load(); return ++db.seq[kind] }

  function blankSub(acct) {
    var a = acct
    return {
      status: 'Draft', maxStep: 0, quote: null, approvals: {}, requests: {}, sel: { drivers: 0, vehicles: 0 },
      data: {
        product: 'Personal Auto', producer: 'Northwind Insurance Agency (NW-001)',
        qual: { cancelled: '', commercial: '', dui: '' },
        info: { eff: fmtDate(addDays(today(), 1)), term: '12 Months', state: a ? a.state : '', priorInsurer: '', priorYears: '' },
        drivers: [], vehicles: [],
        cov: { liab: '100/300', coll: '500', comp: '250', um: false, rental: false, roadside: false },
      },
    }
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
    d.policies.push(pol)
    return d
  }

  function policyFromSub(sub, dbRef, status) {
    var eff = parseDate(sub.data.info.eff)
    var months = sub.data.info.term === '6 Months' ? 6 : 12
    var seq = ++dbRef.seq.pol
    return {
      id: seq, number: 'PA' + ('0000000' + seq).slice(-7), acct: sub.acct, sub: sub.id, status: status, eff: eff, exp: addMonths(eff, months),
      term: sub.data.info.term, premium: sub.quote.total, premiumBeforeFees: sub.quote.premium, data: JSON.parse(JSON.stringify(sub.data)),
      history: [{ t: new Date().toISOString(), what: 'Submission bound', by: 'system' }], canceled: null,
    }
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
    var sub1 = r2(premium + discount)
    var fee = 25
    var tax = r2(sub1 * 0.025)
    return { lines: lines, discPct: discPct, discount: discount, premium: sub1, fee: fee, tax: tax, total: r2(sub1 + fee + tax), ratedDriver: driverNote, factor: Math.round(worst * 1000) / 1000, state: st, at: new Date().toISOString() }
  }

  // ---------------- underwriting ----------------
  function uwIssues(sub) {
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
    var e = [], data = sub.data
    function err(path, msg) { e.push({ path: path, msg: msg }) }
    if (step === 1) {
      ;[['cancelled', 'Has the applicant had insurance cancelled or non-renewed in the last 3 years?'], ['commercial', 'Will any vehicle be used for commercial or ride-share driving?'], ['dui', 'Any DUI convictions in the last 5 years?']].forEach(function (q) {
        if (!data.qual[q[0]]) err('qual.' + q[0], 'Qualification: "' + q[1] + '" must be answered.')
      })
    }
    if (step === 2) {
      var i = data.info, eff = parseDate(i.eff)
      if (!i.eff) err('info.eff', 'Policy Info: Effective Date is required.')
      else if (!eff) err('info.eff', 'Policy Info: Effective Date must be in the format MM/DD/YYYY.')
      else {
        if (eff < today() && !def('D02')) err('info.eff', 'Policy Info: Effective Date cannot be in the past.')
        if (daysBetween(today(), eff) > 60) err('info.eff', 'Policy Info: Effective Date cannot be more than 60 days in the future.')
      }
      if (!i.state) err('info.state', 'Policy Info: Base State is required.')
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

  return {
    USERS: USERS, STATES: STATES, LIABILITY: LIABILITY, COLL: COLL, COMP: COMP, STEPS: STEPS, DEFECTS: DEFECTS,
    enabled: enabled, setDefects: setDefects, def: def, mysteryPick: mysteryPick,
    currentUser: currentUser, login: login, logout: logout,
    load: load, save: save, reset: reset, nextId: nextId, blankSub: blankSub, policyFromSub: policyFromSub,
    today: today, addDays: addDays, addMonths: addMonths, daysBetween: daysBetween, parseDate: parseDate, fmtDate: fmtDate, money: money,
    ageOn: ageOn, acctName: acctName, rate: rate, uwIssues: uwIssues, validate: validate, validateAll: validateAll, cancelQuote: cancelQuote,
  }
})()
