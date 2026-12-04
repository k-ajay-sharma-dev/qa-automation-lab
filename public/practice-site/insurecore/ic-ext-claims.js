// InsureCore extension: claims (reopen, subrogation, salvage, litigation, SIU fraud hold, vendors, activities) and billing
// (write-off, producer commission, disbursement, collections, payment plan change). Logic only: no screens (see ic-ext-claims-ui.js).
// Loaded after ic-core.js and the ic-lob-*.js files, in the browser (app.html) and in the REST API (scripts/insurecore-api.mjs).
// Everything lives in  IC.CX . Data is stored lazily on the claim (c.reopened, c.subro, c.salvage, c.lit, c.siu, c.vendors, c.activities)
// and on the billing account (b.writeoffs, b.disb, b.collections, b.planChanges), so old saved data keeps working.
// It also wraps a few core functions (validatePayment, addPayment, closeClaimCheck, billingView, addBillingPayment) to add its rules.
// Rules are SIMPLIFIED for training: the notes called "Training simplification" in requirements.html sections 30 to 33 say where.
;(function (IC) {
  if (IC.CX) return
  var CX = IC.CX = {}
  var AMT = /^\d+(\.\d{1,2})?$/

  function r2(n) { return Math.round(n * 100) / 100 }
  function money(n) { return IC.money(n) }
  function db() { return IC.load() }
  function stamp() { return new Date().toISOString() }
  function amt(v) { var s = String(v == null ? '' : v).trim(); return AMT.test(s) ? Number(s) : NaN }
  function txt(v) { return String(v == null ? '' : v).trim() }
  function isCl(role) { return role === 'Adjuster' || role === 'Claims Supervisor' }
  function polOf(c) { return db().policies.filter(function (p) { return p.id === c.pol })[0] }
  function hist(c, what, by) { c.history.push({ t: stamp(), what: what, by: by }) }
  function note(ent, topic, subject, body, who) { IC.addNote(ent, topic, subject, body, who) }
  function nextId(list) { var m = 0; (list || []).forEach(function (x) { if (x.id > m) m = x.id }); return m + 1 }
  function expOf(c, n) { return c.exposures.filter(function (e) { return String(e.n) === String(n) })[0] }
  function sum(list, fn) { var t = 0; (list || []).forEach(function (x) { t += fn(x) }); return r2(t) }

  // ---------------------------------------------------------------- constants (documented in requirements.html sections 30 to 33)
  CX.REOPEN_REASONS = ['New information received', 'Supplemental damage found', 'Payment error', 'Litigation filed', 'Subrogation or salvage opportunity']
  CX.REOPEN_MAX = 2
  CX.REOPEN_DAYS = 365
  CX.SUBRO_BASES = ['Other driver at fault', 'Product defect', 'Contractor negligence', 'Property owner negligence', 'Other']
  CX.SUBRO_METHODS = ['Check', 'ACH', 'Arbitration award', 'Offset against another claim']
  CX.SUBRO_CLOSE = ['Recovered in full', 'Settled for less', 'Uncollectible', 'Statute of limitations']
  CX.LIT_THRESHOLD = 10000
  CX.LIT_MAX = 100000
  CX.SIU_REASONS = ['Inconsistent statements', 'Loss soon after policy start', 'Staged loss indicators', 'Inflated damages', 'Prior similar claims', 'Other']
  CX.SIU_DECISIONS = ['Cleared', 'Confirmed']
  CX.VENDOR_MAX = 5
  CX.ACT_OWNERS = ['Adjuster', 'Claims Supervisor']
  CX.ACT_PRIORITY = ['Normal', 'High']
  CX.VENDORS = [
    { id: 'V-101', name: 'Capital City Auto Body', type: 'Repair Shop', status: 'Approved', w9: true, city: 'Austin TX' },
    { id: 'V-102', name: 'Lone Star Collision', type: 'Repair Shop', status: 'Approved', w9: true, city: 'Round Rock TX' },
    { id: 'V-103', name: 'Budget Body Works', type: 'Repair Shop', status: 'Approved', w9: false, city: 'Pflugerville TX' },
    { id: 'V-104', name: 'Quick Fix Glass', type: 'Repair Shop', status: 'Suspended', w9: true, city: 'Austin TX' },
    { id: 'V-201', name: 'Precision Appraisals LLC', type: 'Appraiser', status: 'Approved', w9: true, city: 'Dallas TX' },
    { id: 'V-202', name: 'Summit Loss Appraisers', type: 'Appraiser', status: 'Approved', w9: true, city: 'Houston TX' },
    { id: 'V-301', name: 'Harbor and Pike Law', type: 'Attorney', status: 'Approved', w9: true, city: 'Austin TX' },
    { id: 'V-302', name: 'Redwood Defense Group', type: 'Attorney', status: 'Approved', w9: true, city: 'Dallas TX' },
    { id: 'V-401', name: 'Austin Family Clinic', type: 'Medical Provider', status: 'Approved', w9: true, city: 'Austin TX' },
    { id: 'V-402', name: 'Riverside Orthopedics', type: 'Medical Provider', status: 'Approved', w9: true, city: 'San Antonio TX' },
  ]
  CX.WRITEOFF_LIMIT = { 'Billing Clerk': 50, Administrator: 500 }
  CX.WRITEOFF_REASONS = ['Small balance', 'Uncollectible', 'Billing error', 'Customer goodwill']
  CX.COMMISSION = { 'Personal Auto': 0.10, Homeowners: 0.12, 'Commercial Property': 0.125, 'General Liability': 0.10, "Workers' Compensation": 0.08, 'Commercial Auto': 0.10, Businessowners: 0.14,
    'Personal Umbrella': 0.15, 'Dwelling Fire': 0.12, 'Commercial Umbrella': 0.12, 'Inland Marine': 0.12, 'Professional Liability': 0.15, Cyber: 0.15 }
  CX.COMMISSION_DEFAULT = 0.10
  CX.DIRECT_CODE = 'DS-000'
  CX.DISB_MIN = 5
  CX.DISB_THRESHOLD = 500
  CX.DISB_REASONS = ['Overpayment', 'Return premium after cancellation', 'Return premium after policy change', 'Other']
  CX.DISB_METHODS = ['Check', 'ACH']
  CX.COLL_DAYS = 30
  CX.COLL_MIN = 25
  CX.COLL_AGENCIES = ['Northstar Recovery', 'Apex Collections']
  CX.COLL_RECALL = ['Paid in full', 'Settlement agreed', 'Agency error', 'Customer dispute']
  CX.PLAN_FEE = 10
  CX.INSTALL_FEE = { 'Pay in Full': 0, Quarterly: 5, Monthly: 3 }

  // ================================================================ CLAIM TOTALS (net paid / net incurred)
  CX.recovered = function (c) { return sum(c.salvage, function (s) { return s.received || 0 }) + (c.subro ? c.subro.recovered || 0 : 0) }
  CX.totals = function (c) {
    var t = IC.claimTotals(c), salv = sum(c.salvage, function (s) { return s.received || 0 }), rec = c.subro ? r2(c.subro.recovered || 0) : 0
    var out = 0
    c.exposures.forEach(function (e) { if (e.status === 'Open') out += Math.max(0, e.reserve - e.paid) })
    out = r2(out)
    var grossPaid = sum(c.payments, function (p) { return p.status === 'Paid' ? p.gross : 0 })
    return { reserve: t.reserve, paid: t.paid, pending: t.pending, outstanding: out, grossIncurred: r2(t.paid + out), salvage: salv, subrogation: rec, netPaid: r2(t.paid - salv - rec), netIncurred: r2(t.paid - salv - rec + out),
      legalReserve: c.lit && c.lit.status === 'Active' ? c.lit.legalReserve : 0, grossPaid: grossPaid }
  }

  // ================================================================ 1. REOPEN
  CX.closedOn = function (c) {
    var d = null
    c.history.forEach(function (h) { if (h.what === 'Claim closed') d = String(h.t).slice(0, 10) })
    return d
  }
  CX.reopenCheck = function (c, f, role) {
    var e = [], n = (c.reopened || []).length
    function err(p, m) { e.push({ path: p, msg: m }) }
    if (c.status !== 'Closed') err('reason', 'Only a closed claim can be reopened.')
    if (role !== 'Claims Supervisor') err('reason', 'Only a Claims Supervisor can reopen a closed claim.')
    if (n >= CX.REOPEN_MAX) err('reason', 'This claim was already reopened ' + n + ' times. A claim cannot be reopened more than ' + CX.REOPEN_MAX + ' times.')
    var cl = CX.closedOn(c)
    if (cl && IC.daysBetween(cl, IC.today()) > CX.REOPEN_DAYS) err('reason', 'A claim closed more than ' + CX.REOPEN_DAYS + ' days ago cannot be reopened (closed ' + IC.fmtDate(cl) + ').')
    if (!f.reason) err('reason', 'Reopen Reason is required.')
    else if (CX.REOPEN_REASONS.indexOf(f.reason) === -1) err('reason', 'Reopen Reason must be one of: ' + CX.REOPEN_REASONS.join(', ') + '.')
    if (txt(f.explanation).length < 10) err('explanation', 'Explanation is required and must be at least 10 characters.')
    if (c.exposures.length) {
      var a = amt(f.reserve), ex = f.exposure ? expOf(c, f.exposure) : c.exposures[0]
      if (!ex) err('exposure', 'Exposure ' + f.exposure + ' does not exist on this claim.')
      if (isNaN(a) || a <= 0) err('reserve', 'Additional Reserve must be a dollar amount above 0 with at most 2 decimals. A reopened claim needs a new reserve.')
      else if (ex) IC.validateReserve(c, ex, { amount: r2(ex.paid + a).toFixed(2), reason: 'Reopen' }, role).forEach(function (x) { err('reserve', x.msg) })
    }
    return e
  }
  // reopens ONE exposure (default exposure 1): its reserve = amount paid + additional reserve; the other exposures stay closed
  CX.reopen = function (c, f, who) {
    var a = c.exposures.length ? amt(f.reserve) : 0, n = (c.reopened = c.reopened || []).length + 1
    var ex = c.exposures.length ? (f.exposure ? expOf(c, f.exposure) : c.exposures[0]) : null
    if (ex) { ex.status = 'Open'; ex.reserve = r2(ex.paid + a) }
    c.status = 'Open'
    c.reopened.push({ n: n, at: stamp(), by: who, reason: f.reason, explanation: txt(f.explanation), reserve: a, exp: ex ? ex.n : 0 })
    hist(c, 'Claim reopened (' + n + ' of ' + CX.REOPEN_MAX + '): ' + f.reason + (ex ? '; exposure ' + ex.n + ' reopened with a reserve of ' + money(ex.reserve) : ''), who)
    note(c, 'General', 'Claim reopened', f.reason + '. ' + txt(f.explanation), who)
    IC.save(); return c
  }

  // ================================================================ 5. SIU (fraud hold)
  CX.siuOpen = function (c) { return !!(c.siu && c.siu.status === 'Open') }
  CX.siuIndicators = function (c) {
    var out = [], pol = polOf(c)
    if (pol && IC.daysBetween(pol.eff, c.lossDate) >= 0 && IC.daysBetween(pol.eff, c.lossDate) <= 30) out.push('Loss ' + IC.daysBetween(pol.eff, c.lossDate) + ' days after the policy started (30 days or less)')
    if (c.reopened && c.reopened.length) out.push('Claim was reopened ' + c.reopened.length + ' time(s)')
    return out
  }
  CX.siuReferCheck = function (c, f, role) {
    var e = []
    function err(p, m) { e.push({ path: p, msg: m }) }
    if (!isCl(role)) err('reason', 'Only an Adjuster or a Claims Supervisor can refer a claim to SIU.')
    if (c.status !== 'Open') err('reason', 'Only an open claim can be referred to SIU.')
    if (CX.siuOpen(c)) err('reason', 'The claim already has an open SIU referral.')
    else if (c.siu && c.siu.status === 'Confirmed') err('reason', 'Fraud was already confirmed on this claim.')
    if (!f.reason) err('reason', 'Referral Reason is required.')
    else if (CX.SIU_REASONS.indexOf(f.reason) === -1) err('reason', 'Referral Reason must be one of: ' + CX.SIU_REASONS.join(', ') + '.')
    if (txt(f.desc).length < 10) err('desc', 'Description is required and must be at least 10 characters.')
    return e
  }
  CX.siuRefer = function (c, f, who) {
    var round = (c.siuLog || []).length + 1
    c.siu = { status: 'Open', round: round, reason: f.reason, desc: txt(f.desc), by: who, at: stamp(), decidedBy: '', decidedAt: '', decision: '' }
    ;(c.siuLog = c.siuLog || []).push({ round: round, at: stamp(), by: who, what: 'Referred: ' + f.reason })
    hist(c, 'Referred to SIU (' + f.reason + '): payments are blocked', who)
    note(c, 'General', 'SIU referral', f.reason + '. ' + txt(f.desc), who)
    IC.save(); return c
  }
  CX.siuDecideCheck = function (c, f, role, who) {
    var e = []
    function err(p, m) { e.push({ path: p, msg: m }) }
    if (role !== 'Claims Supervisor' && role !== 'Administrator') err('decision', 'Only a Claims Supervisor or an Administrator can decide an SIU referral.')
    if (!CX.siuOpen(c)) err('decision', 'The claim has no open SIU referral.')
    else if (c.siu.by === who) err('decision', 'The person who made the referral cannot decide it. Ask another Supervisor or the Administrator.')
    if (!f.decision) err('decision', 'Decision is required.')
    else if (CX.SIU_DECISIONS.indexOf(f.decision) === -1) err('decision', 'Decision must be Cleared or Confirmed.')
    if (txt(f.note).length < 10) err('note', 'Decision Note is required and must be at least 10 characters.')
    return e
  }
  CX.siuDecide = function (c, f, who) {
    var s = c.siu, rejected = 0
    s.status = f.decision; s.decision = f.decision; s.decidedBy = who; s.decidedAt = stamp(); s.decisionNote = txt(f.note)
    c.siuLog.push({ round: s.round, at: stamp(), by: who, what: f.decision + ': ' + txt(f.note) })
    if (f.decision === 'Confirmed') c.payments.forEach(function (p) { if (p.status === 'Pending Approval') { IC.decidePayment(c, p, false, who); rejected++ } })
    hist(c, 'SIU referral ' + f.decision.toLowerCase() + (f.decision === 'Confirmed' ? ': payments stay blocked' + (rejected ? ', ' + rejected + ' pending payment(s) rejected' : '') : ': payments are allowed again'), who)
    note(c, 'General', 'SIU decision: ' + f.decision, txt(f.note), who)
    IC.save(); return c
  }
  CX.paymentBlock = function (c) {
    if (CX.siuOpen(c)) return 'Payments are blocked: the claim has an open SIU (fraud) referral. A Claims Supervisor or Administrator must clear it first.'
    if (c.siu && c.siu.status === 'Confirmed') return 'Payments are blocked: fraud was confirmed by SIU on this claim.'
    return ''
  }
  CX.approveBlock = function (c, p) {
    if (CX.siuOpen(c)) return 'The payment cannot be approved while the claim has an open SIU (fraud) referral.'
    if (c.siu && c.siu.status === 'Confirmed') return 'The payment cannot be approved: fraud was confirmed by SIU on this claim.'
    return ''
  }

  // ================================================================ 6. VENDORS
  CX.vendor = function (id) { return CX.VENDORS.filter(function (v) { return v.id === id })[0] || null }
  CX.vendorAssign = function (c, id) { return (c.vendors || []).filter(function (a) { return String(a.id) === String(id) })[0] || null }
  function isInjury(e) { return /Bodily|Injury|Medical/.test(e.type) }
  CX.vendorCheck = function (c, f, role) {
    var e = [], v = CX.vendor(f.vendorId)
    function err(p, m) { e.push({ path: p, msg: m }) }
    if (!isCl(role)) err('vendorId', 'Only an Adjuster or a Claims Supervisor can assign a vendor.')
    if (c.status !== 'Open') err('vendorId', 'A vendor can be assigned only to an open claim.')
    if (!f.vendorId) err('vendorId', 'Vendor is required.')
    else if (!v) err('vendorId', 'Vendor ' + f.vendorId + ' does not exist.')
    else if (v.status !== 'Approved') err('vendorId', 'Vendor ' + v.name + ' is ' + v.status + ' and cannot be assigned.')
    var ex = null, active = (c.vendors || []).filter(function (a) { return a.status === 'Active' })
    if (f.exposure !== '' && f.exposure != null) {
      ex = expOf(c, f.exposure)
      if (!ex) err('exposure', 'Exposure ' + f.exposure + ' does not exist on this claim.')
    }
    if (v && v.status === 'Approved') {
      if (active.some(function (a) { return a.vendorId === v.id && String(a.exp || '') === String(ex ? ex.n : '') })) err('vendorId', 'Vendor ' + v.name + ' is already assigned' + (ex ? ' to exposure ' + ex.n : ' to this claim') + '.')
      if (ex && v.type === 'Repair Shop' && isInjury(ex)) err('exposure', 'A Repair Shop cannot be assigned to an injury exposure (' + ex.type + ').')
      if (ex && v.type === 'Medical Provider' && !isInjury(ex)) err('exposure', 'A Medical Provider can only be assigned to an injury exposure. Exposure ' + ex.n + ' is ' + ex.type + '.')
    }
    if (active.length >= CX.VENDOR_MAX) err('vendorId', 'A claim can have at most ' + CX.VENDOR_MAX + ' active vendors. Release one first.')
    return e
  }
  CX.vendorAdd = function (c, f, who) {
    var v = CX.vendor(f.vendorId), ex = f.exposure !== '' && f.exposure != null ? expOf(c, f.exposure) : null
    c.vendors = c.vendors || []
    var a = { id: nextId(c.vendors), vendorId: v.id, name: v.name, type: v.type, exp: ex ? ex.n : 0, status: 'Active', note: txt(f.note), by: who, at: stamp() }
    c.vendors.push(a)
    hist(c, 'Vendor assigned: ' + v.name + ' (' + v.type + ')' + (ex ? ' on exposure ' + ex.n : ''), who)
    IC.save(); return a
  }
  CX.vendorReleaseCheck = function (c, a, role) {
    var e = []
    if (!isCl(role)) e.push('Only an Adjuster or a Claims Supervisor can release a vendor.')
    if (!a) e.push('The vendor assignment does not exist.')
    else if (a.status !== 'Active') e.push('The vendor assignment is already released.')
    return e
  }
  CX.vendorRelease = function (c, a, who) { a.status = 'Released'; a.releasedBy = who; hist(c, 'Vendor released: ' + a.name, who); IC.save() }
  CX.vendorPaid = function (c, a) { return sum(c.payments, function (p) { return p.vendorAssign === a.id && p.status === 'Paid' ? p.net : 0 }) }

  // ================================================================ 2. SUBROGATION
  CX.subroFlagCheck = function (c, f, role) {
    var e = [], paid = CX.totals(c).grossPaid
    function err(p, m) { e.push({ path: p, msg: m }) }
    if (!isCl(role)) err('party', 'Only an Adjuster or a Claims Supervisor can open a subrogation file.')
    if (c.subro) err('party', 'This claim already has a subrogation file (status ' + c.subro.status + ').')
    if (paid <= 0) err('target', 'Subrogation needs a payment: nothing has been paid on this claim yet.')
    if (txt(f.party).length < 3) err('party', 'Responsible Party is required (at least 3 characters).')
    if (!f.basis) err('basis', 'Basis of Recovery is required.')
    else if (CX.SUBRO_BASES.indexOf(f.basis) === -1) err('basis', 'Basis of Recovery must be one of: ' + CX.SUBRO_BASES.join(', ') + '.')
    var a = amt(f.target)
    if (isNaN(a) || a <= 0) err('target', 'Target Amount must be a dollar amount above 0 with at most 2 decimals.')
    else if (paid > 0 && a > paid) err('target', 'Target Amount cannot exceed the gross amount paid on the claim (' + money(paid) + ').')
    return e
  }
  CX.subroFlag = function (c, f, who) {
    c.subro = { status: 'Open', party: txt(f.party), insurer: txt(f.insurer), basis: f.basis, target: r2(amt(f.target)), recovered: 0, recoveries: [], by: who, at: stamp(), demandOn: '', closeReason: '' }
    hist(c, 'Subrogation opened against ' + c.subro.party + ': target ' + money(c.subro.target), who)
    IC.save(); return c.subro
  }
  CX.subroDemand = function (c, who) {
    var s = c.subro
    if (!s || s.status !== 'Open') return 'Only an Open subrogation file can have a demand sent.'
    s.status = 'In Recovery'; s.demandOn = IC.today(); hist(c, 'Subrogation demand sent to ' + s.party, who); IC.save(); return ''
  }
  CX.subroRecoverCheck = function (c, f, role) {
    var e = [], s = c.subro
    function err(p, m) { e.push({ path: p, msg: m }) }
    if (!isCl(role)) err('amount', 'Only an Adjuster or a Claims Supervisor can record a recovery.')
    if (!s) err('amount', 'This claim has no subrogation file.')
    else if (s.status !== 'Open' && s.status !== 'In Recovery') err('amount', 'A recovery cannot be recorded: the subrogation file is ' + s.status + '.')
    var a = amt(f.amount), d = IC.parseDate(f.date)
    if (isNaN(a) || a <= 0) err('amount', 'Recovery Amount must be a dollar amount above 0 with at most 2 decimals.')
    else if (s && (s.status === 'Open' || s.status === 'In Recovery') && a > r2(s.target - s.recovered) + 0.001) err('amount', 'The recovery of ' + money(a) + ' exceeds the outstanding target of ' + money(r2(s.target - s.recovered)) + '.')
    if (!f.method) err('method', 'Method is required.')
    else if (CX.SUBRO_METHODS.indexOf(f.method) === -1) err('method', 'Method must be one of: ' + CX.SUBRO_METHODS.join(', ') + '.')
    if (!f.date) err('date', 'Date Received is required.')
    else if (!d) err('date', 'Date Received must be in the format MM/DD/YYYY.')
    else if (d > IC.today()) err('date', 'Date Received cannot be in the future.')
    return e
  }
  CX.subroRecover = function (c, f, who) {
    var s = c.subro, a = r2(amt(f.amount))
    s.recoveries.push({ id: s.recoveries.length + 1, date: IC.parseDate(f.date), amount: a, method: f.method, ref: txt(f.ref), by: who })
    s.recovered = r2(s.recovered + a)
    s.status = s.recovered >= s.target - 0.001 ? 'Recovered' : 'In Recovery'
    hist(c, 'Subrogation recovery ' + money(a) + ' from ' + s.party + ' (' + f.method + '): recovered ' + money(s.recovered) + ' of ' + money(s.target) + ', status ' + s.status, who)
    IC.save(); return s
  }
  CX.subroCloseCheck = function (c, f, role) {
    var e = [], s = c.subro
    function err(p, m) { e.push({ path: p, msg: m }) }
    if (!isCl(role)) err('reason', 'Only an Adjuster or a Claims Supervisor can close a subrogation file.')
    if (!s) err('reason', 'This claim has no subrogation file.')
    else if (s.status === 'Closed') err('reason', 'The subrogation file is already closed.')
    if (!f.reason) err('reason', 'Close Reason is required.')
    else if (CX.SUBRO_CLOSE.indexOf(f.reason) === -1) err('reason', 'Close Reason must be one of: ' + CX.SUBRO_CLOSE.join(', ') + '.')
    else if (s && s.status !== 'Closed') {
      var full = s.recovered >= s.target - 0.001
      if (f.reason === 'Recovered in full' && !full) err('reason', 'Recovered in full needs the whole target (' + money(s.target) + '). Recovered so far: ' + money(s.recovered) + '.')
      if (f.reason !== 'Recovered in full' && full) err('reason', 'The target was recovered in full: choose Recovered in full.')
      if (!full && role !== 'Claims Supervisor') err('reason', 'Closing a recovery for less than the target needs a Claims Supervisor.')
    }
    return e
  }
  CX.subroClose = function (c, f, who) {
    var s = c.subro; s.status = 'Closed'; s.closeReason = f.reason; s.closedBy = who; s.closedOn = IC.today()
    hist(c, 'Subrogation file closed (' + f.reason + '): recovered ' + money(s.recovered) + ' of ' + money(s.target), who)
    note(c, 'General', 'Subrogation closed', f.reason + '. Recovered ' + money(s.recovered) + ' of ' + money(s.target) + '.', who)
    IC.save(); return s
  }

  // ================================================================ 3. SALVAGE
  CX.isProperty = function (e) { return /Damage/.test(e.type) }
  CX.salvageReceived = function (c, n) { return sum(c.salvage, function (s) { return s.exp === n ? s.received || 0 : 0 }) }
  CX.salvageAddCheck = function (c, f, role) {
    var e = [], ex = f.exposure ? expOf(c, f.exposure) : null
    function err(p, m) { e.push({ path: p, msg: m }) }
    if (!isCl(role)) err('exposure', 'Only an Adjuster or a Claims Supervisor can record salvage.')
    if (c.status !== 'Open') err('exposure', 'Salvage can be recorded only on an open claim.')
    if (!f.exposure) err('exposure', 'Exposure is required.')
    else if (!ex) err('exposure', 'Exposure ' + f.exposure + ' does not exist on this claim.')
    else if (!CX.isProperty(ex)) err('exposure', 'Salvage applies to property damage exposures only. Exposure ' + ex.n + ' is ' + ex.type + '.')
    if (txt(f.desc).length < 3) err('desc', 'Description is required (at least 3 characters).')
    var a = amt(f.est)
    if (isNaN(a) || a <= 0) err('est', 'Estimated Value must be a dollar amount above 0 with at most 2 decimals.')
    return e
  }
  CX.salvageAdd = function (c, f, who) {
    c.salvage = c.salvage || []
    var s = { id: nextId(c.salvage), exp: Number(f.exposure), desc: txt(f.desc), est: r2(amt(f.est)), status: 'Identified', received: 0, buyer: '', date: '', by: who }
    c.salvage.push(s); hist(c, 'Salvage recorded on exposure ' + s.exp + ': ' + s.desc + ', estimated ' + money(s.est), who); IC.save(); return s
  }
  CX.salvageSaleCheck = function (c, s, f, role) {
    var e = []
    function err(p, m) { e.push({ path: p, msg: m }) }
    if (!isCl(role)) err('amount', 'Only an Adjuster or a Claims Supervisor can record a salvage sale.')
    if (!s) { err('amount', 'The salvage item does not exist.'); return e }
    if (c.status !== 'Open') err('amount', 'Salvage can be changed only on an open claim.')
    if (s.status !== 'Identified') err('amount', 'This salvage item was already sold.')
    var a = amt(f.amount), d = IC.parseDate(f.date), ex = expOf(c, s.exp)
    if (isNaN(a) || a <= 0) err('amount', 'Amount Received must be a dollar amount above 0 with at most 2 decimals.')
    else if (ex) {
      var got = CX.salvageReceived(c, s.exp)
      if (a + got > ex.paid + 0.001) err('amount', 'Salvage received cannot exceed the amount paid on exposure ' + ex.n + ' (paid ' + money(ex.paid) + ', salvage already received ' + money(got) + ').')
    }
    if (txt(f.buyer).length < 3) err('buyer', 'Buyer is required (at least 3 characters).')
    if (!f.date) err('date', 'Date Received is required.')
    else if (!d) err('date', 'Date Received must be in the format MM/DD/YYYY.')
    else if (d > IC.today()) err('date', 'Date Received cannot be in the future.')
    return e
  }
  CX.salvageSale = function (c, s, f, who) {
    s.status = 'Sold'; s.received = r2(amt(f.amount)); s.buyer = txt(f.buyer); s.date = IC.parseDate(f.date); s.soldBy = who
    hist(c, 'Salvage sold: ' + s.desc + ' for ' + money(s.received) + ' to ' + s.buyer + ' (net paid reduced)', who); IC.save(); return s
  }

  // ================================================================ 4. LITIGATION
  CX.litActive = function (c) { return !!(c.lit && c.lit.status === 'Active') }
  CX.litFlagCheck = function (c, f, role) {
    var e = []
    function err(p, m) { e.push({ path: p, msg: m }) }
    if (!isCl(role)) err('attorney', 'Only an Adjuster or a Claims Supervisor can flag litigation.')
    if (c.status !== 'Open') err('attorney', 'Litigation can be flagged only on an open claim.')
    if (c.lit) err('attorney', 'This claim already has a litigation file (status ' + c.lit.status + ').')
    if (txt(f.attorney).length < 3) err('attorney', 'Defense Attorney is required (at least 3 characters).')
    if (!/^[A-Za-z0-9-]{4,20}$/.test(txt(f.caseNo))) err('caseNo', 'Case Number is required: 4 to 20 letters, digits or hyphens.')
    litReserveCheck(f.legal, role, err)
    return e
  }
  function litReserveCheck(v, role, err) {
    var a = amt(v), lim = IC.RESERVE_LIMIT[role]
    if (isNaN(a)) err('legal', 'Legal Reserve must be a dollar amount of 0 or more with at most 2 decimals.')
    else if (lim && a > lim) err('legal', 'The legal reserve exceeds your authority of ' + money(lim) + '.')
  }
  CX.litFlag = function (c, f, who) {
    c.lit = { status: 'Active', attorney: txt(f.attorney), caseNo: txt(f.caseNo).toUpperCase(), court: txt(f.court), legalReserve: r2(amt(f.legal)), since: IC.today(), by: who, settlements: [] }
    c.escalated = true
    hist(c, 'Litigation flagged: attorney ' + c.lit.attorney + ', case ' + c.lit.caseNo + ', legal reserve ' + money(c.lit.legalReserve), who)
    note(c, 'General', 'Litigation', 'Suit filed, case ' + c.lit.caseNo + ', defense attorney ' + c.lit.attorney + '.', who)
    IC.save(); return c.lit
  }
  CX.litReserveCheck = function (c, f, role) {
    var e = []
    function err(p, m) { e.push({ path: p, msg: m }) }
    if (!isCl(role)) err('legal', 'Only an Adjuster or a Claims Supervisor can change the legal reserve.')
    if (!CX.litActive(c)) err('legal', 'The claim has no active litigation.')
    litReserveCheck(f.legal, role, err)
    return e
  }
  CX.litReserve = function (c, f, who) {
    var old = c.lit.legalReserve; c.lit.legalReserve = r2(amt(f.legal))
    hist(c, 'Legal reserve changed from ' + money(old) + ' to ' + money(c.lit.legalReserve), who); IC.save(); return c.lit
  }
  CX.litPending = function (c) { return c.lit && c.lit.settlements ? c.lit.settlements.filter(function (s) { return s.status === 'Pending Approval' })[0] || null : null }
  CX.litSettleCheck = function (c, f, role) {
    var e = []
    function err(p, m) { e.push({ path: p, msg: m }) }
    if (!isCl(role)) err('amount', 'Only an Adjuster or a Claims Supervisor can request a settlement.')
    if (!CX.litActive(c)) err('amount', 'The claim has no active litigation.')
    else if (CX.litPending(c)) err('amount', 'A settlement is already waiting for approval.')
    var a = amt(f.amount)
    if (isNaN(a) || a <= 0) err('amount', 'Settlement Amount must be a dollar amount above 0 with at most 2 decimals.')
    else if (a > CX.LIT_MAX) err('amount', 'A settlement above ' + money(CX.LIT_MAX) + ' cannot be approved in this system: refer it to the home office.')
    if (txt(f.basis).length < 10) err('basis', 'Settlement Basis is required (at least 10 characters).')
    return e
  }
  CX.litSettle = function (c, f, role, who) {
    var a = r2(amt(f.amount)), needs = role === 'Adjuster' && a > CX.LIT_THRESHOLD
    var s = { id: c.lit.settlements.length + 1, amount: a, basis: txt(f.basis), by: who, at: stamp(), status: needs ? 'Pending Approval' : 'Approved', decidedBy: needs ? '' : who }
    c.lit.settlements.push(s)
    if (!needs) { c.lit.status = 'Settled'; c.lit.settledOn = IC.today(); c.lit.settledAmount = a }
    hist(c, 'Litigation settlement of ' + money(a) + (needs ? ' requested: waiting for Claims Supervisor approval (above ' + money(CX.LIT_THRESHOLD) + ')' : ' approved: litigation settled'), who)
    IC.save(); return s
  }
  CX.litDecideCheck = function (c, f, role) {
    var e = [], s = CX.litPending(c)
    function err(p, m) { e.push({ path: p, msg: m }) }
    if (role !== 'Claims Supervisor') err('decision', 'Only a Claims Supervisor can approve or reject a settlement.')
    if (!s) err('decision', 'No settlement is waiting for approval.')
    if (f.decision !== 'Approve' && f.decision !== 'Reject') err('decision', 'Decision must be Approve or Reject.')
    else if (f.decision === 'Reject' && txt(f.note).length < 10) err('note', 'A reason of at least 10 characters is required to reject.')
    return e
  }
  CX.litDecide = function (c, f, who) {
    var s = CX.litPending(c), ok = f.decision === 'Approve'
    s.status = ok ? 'Approved' : 'Rejected'; s.decidedBy = who; s.decisionNote = txt(f.note)
    if (ok) { c.lit.status = 'Settled'; c.lit.settledOn = IC.today(); c.lit.settledAmount = s.amount }
    hist(c, 'Litigation settlement of ' + money(s.amount) + (ok ? ' approved: litigation settled' : ' rejected (' + txt(f.note) + ')'), who)
    note(c, 'General', 'Settlement ' + (ok ? 'approved' : 'rejected'), ok ? 'Settlement of ' + money(s.amount) + ' approved.' : txt(f.note), who)
    IC.save(); return s
  }
  CX.litDismissCheck = function (c, role) {
    var e = []
    if (!isCl(role)) e.push('Only an Adjuster or a Claims Supervisor can dismiss litigation.')
    if (!CX.litActive(c)) e.push('The claim has no active litigation.')
    else if (CX.litPending(c)) e.push('A settlement is waiting for approval. Decide it first.')
    return e
  }
  CX.litDismiss = function (c, who) { c.lit.status = 'Dismissed'; c.lit.dismissedOn = IC.today(); hist(c, 'Litigation dismissed (suit withdrawn or dismissed)', who); IC.save(); return c.lit }

  // ================================================================ 7. ACTIVITIES and claims search
  CX.activityCheck = function (c, f, role) {
    var e = [], d = IC.parseDate(f.due)
    function err(p, m) { e.push({ path: p, msg: m }) }
    if (!isCl(role)) err('subject', 'Only an Adjuster or a Claims Supervisor can create an activity.')
    var s = txt(f.subject)
    if (s.length < 3 || s.length > 80) err('subject', 'Subject is required: 3 to 80 characters.')
    if (!f.due) err('due', 'Due Date is required.')
    else if (!d) err('due', 'Due Date must be in the format MM/DD/YYYY.')
    else if (d < IC.today()) err('due', 'Due Date cannot be in the past.')
    else if (IC.daysBetween(IC.today(), d) > 365) err('due', 'Due Date cannot be more than 365 days away.')
    if (!f.owner) err('owner', 'Assigned To is required.')
    else if (CX.ACT_OWNERS.indexOf(f.owner) === -1) err('owner', 'Assigned To must be Adjuster or Claims Supervisor.')
    if (!f.priority) err('priority', 'Priority is required.')
    else if (CX.ACT_PRIORITY.indexOf(f.priority) === -1) err('priority', 'Priority must be Normal or High.')
    return e
  }
  CX.activityAdd = function (c, f, who) {
    c.activities = c.activities || []
    var a = { id: nextId(c.activities), subject: txt(f.subject), due: IC.parseDate(f.due), owner: f.owner, priority: f.priority, status: 'Open', by: who, at: stamp() }
    c.activities.push(a); hist(c, 'Activity created: ' + a.subject + ' (due ' + IC.fmtDate(a.due) + ', ' + a.owner + ')', who); IC.save(); return a
  }
  CX.activityDoneCheck = function (c, a, role) {
    var e = []
    if (!a) return ['The activity does not exist.']
    if (a.status !== 'Open') e.push('The activity is already completed.')
    if (!isCl(role)) e.push('Only an Adjuster or a Claims Supervisor can complete an activity.')
    else if (role !== a.owner && role !== 'Claims Supervisor') e.push('This activity is assigned to ' + a.owner + '. Only the assignee or a Claims Supervisor can complete it.')
    return e
  }
  CX.activityDone = function (c, a, who) { a.status = 'Completed'; a.doneBy = who; a.doneAt = stamp(); hist(c, 'Activity completed: ' + a.subject, who); IC.save() }
  // derived (automatic) activities of one claim: [{ type, subject, owner, due }]
  CX.autoActivities = function (c) {
    var out = []
    if (CX.siuOpen(c)) out.push({ type: 'Decide SIU referral', owner: 'Claims Supervisor', due: '' })
    if (CX.litPending(c)) out.push({ type: 'Approve litigation settlement', owner: 'Claims Supervisor', due: '' })
    if (c.subro && c.subro.status === 'Open') out.push({ type: 'Send subrogation demand', owner: 'Adjuster', due: '' })
    ;(c.salvage || []).forEach(function (s) { if (s.status === 'Identified' && c.status === 'Open') out.push({ type: 'Sell salvage', owner: 'Adjuster', due: '', subject: s.desc }) })
    return out
  }
  CX.activitiesFor = function (role) {
    var out = []
    db().claims.forEach(function (c) {
      ;(c.activities || []).forEach(function (a) { if (a.status === 'Open' && (a.owner === role)) out.push({ type: (a.priority === 'High' ? 'High: ' : '') + 'Claim activity', subject: c.number + ': ' + a.subject, claim: c, due: a.due }) })
      CX.autoActivities(c).forEach(function (a) { if (a.owner === role) out.push({ type: a.type, subject: c.number + (a.subject ? ': ' + a.subject : ''), claim: c, due: a.due }) })
    })
    return out
  }
  CX.claimSearch = function (list, f) {
    return list.filter(function (c) {
      if (f.clit === 'Yes' && !CX.litActive(c)) return false
      if (f.clit === 'No' && CX.litActive(c)) return false
      if (f.csiu) { var st = c.siu ? c.siu.status : 'None'; if (st !== f.csiu) return false }
      if (f.csubro) { var ss = c.subro ? c.subro.status : 'None'; if (ss !== f.csubro) return false }
      return true
    })
  }

  // ---- wrapped core functions (the UI and the API call IC.xxx at call time, so the new rules apply everywhere)
  var corePay = IC.validatePayment
  IC.validatePayment = function (c, e, f, role) {
    var a = f && f.vendorAssign ? CX.vendorAssign(c, f.vendorAssign) : null, extra = []
    if (f && f.vendorAssign) {
      var v = a ? CX.vendor(a.vendorId) : null
      if (!a || a.status !== 'Active') extra.push({ path: 'vendorAssign', msg: 'The vendor assignment does not exist or was released.' })
      else {
        f.payee = a.name
        if (a.exp && a.exp !== e.n) extra.push({ path: 'vendorAssign', msg: 'Vendor ' + a.name + ' is assigned to exposure ' + a.exp + ', not to exposure ' + e.n + '.' })
        if (v && v.status !== 'Approved') extra.push({ path: 'vendorAssign', msg: 'Vendor ' + a.name + ' is ' + v.status + ' and cannot be paid.' })
        if (v && !v.w9) extra.push({ path: 'vendorAssign', msg: 'Vendor ' + a.name + ' has no W-9 on file. Payments to this vendor are not allowed.' })
      }
    }
    var out = corePay.apply(this, arguments), b = CX.paymentBlock(c)
    if (b) out.unshift({ path: 'gross', msg: b })
    return out.concat(extra)
  }
  var coreAdd = IC.addPayment
  IC.addPayment = function (c, e, f, role, who) {
    var a = f && f.vendorAssign ? CX.vendorAssign(c, f.vendorAssign) : null
    if (a) f.payee = a.name
    var p = coreAdd.apply(this, arguments)
    if (a) { p.vendorAssign = a.id; p.vendorId = a.vendorId; IC.save() }
    return p
  }
  var coreClose = IC.closeClaimCheck
  IC.closeClaimCheck = function (c) {
    var e = coreClose.apply(this, arguments)
    if (CX.siuOpen(c)) e.push('The claim has an open SIU (fraud) referral. Decide it first.')
    if (CX.litActive(c)) e.push('Litigation is still active (case ' + c.lit.caseNo + '). Settle or dismiss it first.')
    return e
  }

  // ================================================================ BILLING
  var coreView = IC.billingView
  IC.billingView = function (pol, asOf) {
    var v = coreView.apply(this, arguments), w = CX.writtenOff(pol)
    v.writtenOff = w
    if (w) v.paid = r2(v.paid - w)
    return v
  }
  var corePayAdd = IC.addBillingPayment
  IC.addBillingPayment = function (pol, f, who, asOf) {
    var pay = corePayAdd.apply(this, arguments), co = pol.billing.collections
    if (co && co.status === 'In Collections') {
      pay.collections = true; pay.agency = co.agency
      pol.billing.events.push({ d: asOf, what: 'Payment #' + pay.id + ' of ' + money(pay.amount) + ' received while the account is in collections (' + co.agency + '): the agency must be told' })
      IC.save()
    }
    return pay
  }
  function bil(pol) { var b = pol.billing; if (!b.writeoffs) b.writeoffs = []; if (!b.disb) b.disb = []; if (!b.planChanges) b.planChanges = []; if (!b.credits) b.credits = []; return b }
  function pnote(pol, subject, body, who) { note(pol, 'Payment', subject, body, who) }
  function phist(pol, what, who) { pol.history.push({ t: stamp(), what: what, by: who }) }
  function bevent(pol, d, what) { bil(pol).events.push({ d: d, what: what }) }

  // ---------------- 1. write-off
  CX.writtenOff = function (pol) { return sum(pol.billing.writeoffs, function (w) { return w.amount }) }
  CX.inCollections = function (pol) { return !!(pol.billing.collections && pol.billing.collections.status === 'In Collections') }
  CX.writeOffBase = function (pol, asOf) { var v = IC.billingView(pol, asOf); return pol.status === 'Canceled' && pol.canceled ? v.cancelOwed : v.past }
  CX.writeOffCheck = function (pol, f, role, asOf) {
    var e = [], lim = CX.WRITEOFF_LIMIT[role]
    function err(p, m) { e.push({ path: p, msg: m }) }
    if (!lim) { err('amount', 'Only a Billing Clerk or an Administrator can write off a balance.'); return e }
    if (CX.inCollections(pol)) err('amount', 'The account is in collections. Recall it from collections before writing off a balance.')
    var base = CX.writeOffBase(pol, asOf), a = amt(f.amount)
    if (base <= 0.004) err('amount', 'There is no past-due balance to write off.')
    if (isNaN(a) || a <= 0) err('amount', 'Write-off Amount must be a dollar amount above 0 with at most 2 decimals.')
    else {
      if (base > 0.004 && a > base + 0.001) err('amount', 'The write-off cannot exceed the past-due balance of ' + money(base) + '.')
      if (a > lim) err('amount', role === 'Billing Clerk' ? 'The write-off exceeds your authority of ' + money(lim) + '. An Administrator (admin1) can write off up to ' + money(CX.WRITEOFF_LIMIT.Administrator) + '.' : 'The write-off exceeds the Administrator limit of ' + money(lim) + '. Send the account to collections instead.')
    }
    if (!f.reason) err('reason', 'Reason is required.')
    else if (CX.WRITEOFF_REASONS.indexOf(f.reason) === -1) err('reason', 'Reason must be one of: ' + CX.WRITEOFF_REASONS.join(', ') + '.')
    return e
  }
  CX.writeOff = function (pol, f, who, asOf, role) {
    var b = bil(pol), a = r2(amt(f.amount)), w = { id: nextId(b.writeoffs), date: asOf, amount: a, reason: f.reason, by: who, role: role || '' }
    b.writeoffs.push(w); b.credits.push({ d: asOf, amount: a, what: 'Write-off: ' + f.reason, type: 'Writeoff' })
    bevent(pol, asOf, 'Write-off #' + w.id + ' of ' + money(a) + ' (' + f.reason + ') by ' + who)
    phist(pol, 'Billing write-off of ' + money(a) + ' (' + f.reason + ')', who)
    pnote(pol, 'Write-off', money(a) + ' written off: ' + f.reason + '.', who)
    IC.save(); return w
  }

  // ---------------- 2. producer commission (per invoice)
  CX.commissionRate = function (pol) {
    var prod = String((pol.data && pol.data.producer) || '')
    if (prod.indexOf('(' + CX.DIRECT_CODE + ')') !== -1) return 0
    var r = CX.COMMISSION[pol.data && pol.data.product]
    return r == null ? CX.COMMISSION_DEFAULT : r
  }
  CX.commission = function (pol, asOf) {
    var v = IC.billingView(pol, asOf), rate = CX.commissionRate(pol), lines = [], pool = v.paid, alloc = {}
    // the money paid (without write-offs) is applied to the oldest billed invoice first, like the account does: a written-off amount earns no commission
    v.invoices.filter(function (i) { return i.billed }).concat(v.invoices.filter(function (i) { return !i.billed })).forEach(function (i) {
      if (i.status === 'Void') return
      var a = r2(Math.min(pool, i.amount)); alloc[i.n] = a; pool = r2(pool - a)
    })
    v.invoices.forEach(function (i) {
      if ((i.type !== 'Premium' && i.type !== 'Change') || i.status === 'Void') return
      var frac = i.amount > 0 ? Math.min(1, (alloc[i.n] || 0) / i.amount) : 0
      lines.push({ n: i.n, label: i.label, premium: i.premium, paidPct: r2(frac * 100), full: r2(rate * i.premium), earned: r2(rate * i.premium * frac) })
    })
    var earned = sum(lines, function (l) { return l.earned }), charge = 0, unearned = 0
    if (pol.status === 'Canceled' && pol.canceled) {
      unearned = IC.cancelQuote(pol, pol.canceled.date, 'Carrier').refundBase
      charge = Math.min(earned, r2(rate * unearned))
    }
    return { producer: String((pol.data && pol.data.producer) || ''), product: pol.data && pol.data.product, rate: rate, lines: lines, earned: earned, unearnedPremium: unearned, chargeback: r2(charge), net: r2(earned - charge), canceled: !!(pol.status === 'Canceled' && pol.canceled) }
  }

  // ---------------- 3. disbursement (refund check)
  CX.disbPending = function (pol) { return sum(pol.billing.disb, function (d) { return d.status === 'Pending Approval' ? d.amount : 0 }) }
  CX.disbAvailable = function (pol, asOf) { return r2(IC.billingView(pol, asOf).credit - CX.disbPending(pol)) }
  CX.disbCheck = function (pol, f, role, asOf) {
    var e = [], a = amt(f.amount)
    function err(p, m) { e.push({ path: p, msg: m }) }
    if (role !== 'Billing Clerk') err('amount', 'Only a Billing Clerk can create a disbursement.')
    var avail = CX.disbAvailable(pol, asOf)
    if (isNaN(a) || a <= 0) err('amount', 'Amount must be a dollar amount above 0 with at most 2 decimals.')
    else if (a < CX.DISB_MIN) err('amount', 'A disbursement must be at least ' + money(CX.DISB_MIN) + '. Smaller credit balances stay on the account.')
    else if (a > avail + 0.001) err('amount', 'The disbursement cannot exceed the available credit balance of ' + money(Math.max(0, avail)) + ' (credit balance minus disbursements waiting for approval).')
    if (txt(f.payee).length < 3) err('payee', 'Payee is required (at least 3 characters).')
    if (!f.method) err('method', 'Method is required.')
    else if (CX.DISB_METHODS.indexOf(f.method) === -1) err('method', 'Method must be Check or ACH.')
    if (!f.reason) err('reason', 'Reason is required.')
    else if (CX.DISB_REASONS.indexOf(f.reason) === -1) err('reason', 'Reason must be one of: ' + CX.DISB_REASONS.join(', ') + '.')
    return e
  }
  function disbIssue(pol, d, asOf, who) {
    var b = bil(pol)
    d.status = 'Issued'; d.issuedOn = asOf; d.ref = (d.method === 'Check' ? 'CHK' : 'ACH') + ('000000' + (900000 + d.id + pol.id)).slice(-6)
    b.refunds.push({ id: b.refunds.length + 1, date: asOf, amount: d.amount, method: d.method, by: who, disb: d.id })
    bevent(pol, asOf, 'Disbursement #' + d.id + ' of ' + money(d.amount) + ' issued by ' + d.method + ' to ' + d.payee + ' (' + d.ref + ')')
  }
  CX.disbCreate = function (pol, f, who, asOf) {
    var b = bil(pol), a = r2(amt(f.amount)), d = { id: nextId(b.disb), date: asOf, amount: a, payee: txt(f.payee), method: f.method, reason: f.reason, by: who, status: 'Pending Approval', approvedBy: '' }
    b.disb.push(d)
    if (a > CX.DISB_THRESHOLD) bevent(pol, asOf, 'Disbursement #' + d.id + ' of ' + money(a) + ' to ' + d.payee + ' waits for Administrator approval (above ' + money(CX.DISB_THRESHOLD) + ')')
    else disbIssue(pol, d, asOf, who)
    phist(pol, 'Disbursement #' + d.id + ' ' + money(a) + ' ' + d.status, who)
    IC.save(); return d
  }
  CX.disbDecideCheck = function (pol, d, approve, reason, role, who, asOf) {
    var e = []
    if (role !== 'Administrator') e.push('Only an Administrator can approve or reject a disbursement.')
    if (!d) return ['The disbursement does not exist.']
    if (d.status !== 'Pending Approval') e.push('The disbursement is ' + d.status + ', not waiting for approval.')
    else if (approve && d.amount > IC.billingView(pol, asOf).credit + 0.001) e.push('The credit balance is now lower than the disbursement of ' + money(d.amount) + '.')
    if (!approve && txt(reason).length < 5) e.push('A reason of at least 5 characters is required to reject.')
    return e
  }
  CX.disbDecide = function (pol, d, approve, reason, who, asOf) {
    d.approvedBy = who
    if (approve) disbIssue(pol, d, asOf, who)
    else { d.status = 'Rejected'; d.rejectReason = txt(reason); bevent(pol, asOf, 'Disbursement #' + d.id + ' of ' + money(d.amount) + ' rejected (' + txt(reason) + ')') }
    IC.save(); return d
  }
  CX.disbVoidCheck = function (pol, d, reason, role, asOf) {
    var e = []
    if (role !== 'Billing Clerk' && role !== 'Administrator') e.push('Only a Billing Clerk or an Administrator can void a disbursement.')
    if (!d) return ['The disbursement does not exist.']
    if (d.status !== 'Issued') e.push('Only an Issued disbursement can be voided. This one is ' + d.status + '.')
    else if (role === 'Billing Clerk' && d.issuedOn !== asOf) e.push('A Billing Clerk can void a disbursement only on the day it was issued (' + IC.fmtDate(d.issuedOn) + '). An Administrator can void it later.')
    if (txt(reason).length < 5) e.push('A reason of at least 5 characters is required.')
    return e
  }
  CX.disbVoid = function (pol, d, reason, who, asOf) {
    var b = bil(pol)
    d.status = 'Voided'; d.voidReason = txt(reason); d.voidedBy = who
    b.refunds = b.refunds.filter(function (r) { return r.disb !== d.id })
    bevent(pol, asOf, 'Disbursement #' + d.id + ' of ' + money(d.amount) + ' voided (' + txt(reason) + '): the credit is back on the account')
    IC.save(); return d
  }

  // ---------------- 4. collections
  CX.collStatus = function (pol) { var c = pol.billing.collections; return c ? c.status : 'None' }
  CX.collEligible = function (pol, asOf) {
    var v = IC.billingView(pol, asOf), canceled = pol.status === 'Canceled' && pol.canceled, bal, days = 0, late
    if (canceled) { bal = v.cancelOwed; days = IC.daysBetween(pol.canceled.date, asOf) }
    else { bal = v.past; late = v.invoices.filter(function (i) { return i.status === 'Past Due' })[0]; days = late ? IC.daysBetween(late.due, asOf) : 0 }
    var msg = ''
    if (CX.inCollections(pol)) msg = 'The account is already in collections (' + pol.billing.collections.agency + ').'
    else if (bal < CX.COLL_MIN) msg = 'The balance of ' + money(bal) + ' is below the collections minimum of ' + money(CX.COLL_MIN) + '.'
    else if (days < CX.COLL_DAYS) msg = (canceled ? 'The policy was canceled ' + days + ' days ago' : 'The oldest past-due invoice is ' + days + ' days past due') + '. Collections need at least ' + CX.COLL_DAYS + ' days.'
    return { ok: !msg, msg: msg, balance: bal, days: days, canceled: !!canceled }
  }
  CX.collSendCheck = function (pol, f, role, asOf) {
    var e = [], el = CX.collEligible(pol, asOf)
    function err(p, m) { e.push({ path: p, msg: m }) }
    if (role !== 'Billing Clerk') err('agency', 'Only a Billing Clerk can send an account to collections.')
    if (!f.agency) err('agency', 'Collection Agency is required.')
    else if (CX.COLL_AGENCIES.indexOf(f.agency) === -1) err('agency', 'Collection Agency must be one of: ' + CX.COLL_AGENCIES.join(', ') + '.')
    if (!el.ok) err('agency', el.msg)
    return e
  }
  CX.collSend = function (pol, f, who, asOf) {
    var b = bil(pol), el = CX.collEligible(pol, asOf)
    var prev = b.collections && b.collections.history ? b.collections.history : []
    b.collections = { status: 'In Collections', agency: f.agency, sentOn: asOf, balance: el.balance, by: who, history: prev.concat([{ d: asOf, what: 'Sent to ' + f.agency + ', balance ' + money(el.balance) }]) }
    bevent(pol, asOf, 'Account sent to collections (' + f.agency + '), balance ' + money(el.balance) + ', ' + el.days + ' days past due')
    phist(pol, 'Sent to collections (' + f.agency + ')', who)
    pnote(pol, 'Collections', 'Sent to ' + f.agency + ', balance ' + money(el.balance) + '.', who)
    IC.save(); return b.collections
  }
  CX.collRecallCheck = function (pol, f, role, asOf) {
    var e = []
    function err(p, m) { e.push({ path: p, msg: m }) }
    if (role !== 'Billing Clerk' && role !== 'Administrator') err('reason', 'Only a Billing Clerk or an Administrator can recall an account from collections.')
    if (!CX.inCollections(pol)) err('reason', 'The account is not in collections.')
    if (!f.reason) err('reason', 'Recall Reason is required.')
    else if (CX.COLL_RECALL.indexOf(f.reason) === -1) err('reason', 'Recall Reason must be one of: ' + CX.COLL_RECALL.join(', ') + '.')
    else if (f.reason === 'Paid in full' && CX.inCollections(pol)) {
      var bal = CX.collBalance(pol, asOf)
      if (bal > 0.004) err('reason', 'Paid in full needs a balance of 0.00. The balance is still ' + money(bal) + '.')
    }
    return e
  }
  CX.collBalance = function (pol, asOf) { var v = IC.billingView(pol, asOf); return pol.status === 'Canceled' && pol.canceled ? v.cancelOwed : v.past }
  CX.collRecall = function (pol, f, who, asOf) {
    var c = pol.billing.collections
    c.status = 'Recalled'; c.recalledOn = asOf; c.recallReason = f.reason; c.history.push({ d: asOf, what: 'Recalled: ' + f.reason })
    bevent(pol, asOf, 'Account recalled from collections (' + c.agency + '): ' + f.reason)
    phist(pol, 'Recalled from collections (' + f.reason + ')', who)
    pnote(pol, 'Collections', 'Recalled from ' + c.agency + ': ' + f.reason + '.', who)
    IC.save(); return c
  }

  // ---------------- 5. payment plan change
  CX.planSchedule = function (pol, plan, asOf) {
    var b = pol.billing, months = pol.term === '6 Months' ? 6 : 12, step = plan === 'Quarterly' ? 3 : plan === 'Monthly' ? 1 : months
    var keep = [], planned = []
    b.invoices.forEach(function (i) { if (i.type === 'Premium' && i.billDate > asOf) planned.push(i); else keep.push(i) })
    if (!planned.length) return null
    var total = sum(planned, function (i) { return i.premium }), dues = []
    if (plan === 'Pay in Full') dues.push({ due: planned.slice().sort(function (a, c) { return a.due < c.due ? -1 : 1 })[0].due, k: 0 })
    else for (var k = 1; k * step < months; k++) { var due = IC.addMonths(pol.eff, k * step); if (IC.addDays(due, -21) > asOf) dues.push({ due: due, k: k }) }
    if (!dues.length) return null
    var n = dues.length, base = Math.floor(total / n * 100) / 100, fee = CX.INSTALL_FEE[plan], num = 0, out = []
    keep.forEach(function (i) { if (i.n > num) num = i.n })
    dues.forEach(function (dd, j) {
      var p = j === n - 1 ? r2(total - base * (n - 1)) : base
      out.push({ n: num + 1 + j, type: 'Premium', label: plan === 'Pay in Full' ? 'Premium in full (remaining balance)' : 'Installment ' + (dd.k + 1) + ' of ' + (months / step), due: dd.due, billDate: IC.addDays(dd.due, -21), premium: p, fee: fee, amount: r2(p + fee) })
    })
    return { keep: keep, planned: planned, added: out, total: total }
  }
  CX.planFee = function (pol) { return (pol.billing.planChanges || []).length ? CX.PLAN_FEE : 0 }
  CX.planCheck = function (pol, f, role, asOf) {
    var e = [], v = IC.billingView(pol, asOf)
    function err(p, m) { e.push({ path: p, msg: m }) }
    if (role !== 'Billing Clerk') err('plan', 'Only a Billing Clerk can change the payment plan.')
    if (pol.status !== 'In Force') err('plan', 'Only an In Force policy can change its payment plan. This policy is ' + pol.status + '.')
    else if (pol.pendingCancel) err('plan', 'A policy with a notice of cancellation cannot change its payment plan.')
    else if (v.past > 0.004) err('plan', 'The account is past due by ' + money(v.past) + '. Pay the past-due amount first.')
    if (!f.plan) err('plan', 'New Payment Plan is required.')
    else if (IC.PLANS.indexOf(f.plan) === -1) err('plan', 'New Payment Plan must be one of: ' + IC.PLANS.join(', ') + '.')
    else if (f.plan === pol.billing.plan) err('plan', 'The policy is already on the ' + f.plan + ' plan.')
    else if (pol.status === 'In Force') {
      if (!CX.planSchedule(pol, f.plan, asOf)) err('plan', 'The ' + f.plan + ' plan cannot be used: there is no unbilled installment left to reschedule in this term.')
    }
    return e
  }
  CX.planPreview = function (pol, plan, asOf) {
    var s = CX.planSchedule(pol, plan, asOf)
    return s ? { plan: plan, fee: CX.planFee(pol), total: s.total, removed: s.planned.length, added: s.added } : null
  }
  CX.planChange = function (pol, f, who, asOf) {
    var b = bil(pol), s = CX.planSchedule(pol, f.plan, asOf), fee = CX.planFee(pol), from = b.plan
    b.invoices = s.keep.concat(s.added)
    if (fee > 0) b.invoices.push({ n: b.invoices.reduce(function (m, i) { return i.n > m ? i.n : m }, 0) + 1, type: 'Fee', label: 'Payment plan change fee', due: asOf, billDate: asOf, premium: 0, fee: 0, amount: fee })
    b.plan = f.plan
    b.planChanges.push({ id: b.planChanges.length + 1, date: asOf, from: from, to: f.plan, fee: fee, by: who, rescheduled: s.total, invoices: s.added.length })
    bevent(pol, asOf, 'Payment plan changed from ' + from + ' to ' + f.plan + ': ' + money(s.total) + ' rescheduled into ' + s.added.length + ' invoice(s)' + (fee ? ', change fee ' + money(fee) : ', no fee (first change of the term)'))
    phist(pol, 'Payment plan changed from ' + from + ' to ' + f.plan, who)
    pnote(pol, 'Payment plan change', from + ' to ' + f.plan + ', fee ' + money(fee) + '.', who)
    IC.save(); return b.planChanges[b.planChanges.length - 1]
  }

  // ================================================================ views for the REST API
  CX.claimView = function (c) {
    var t = CX.totals(c)
    return {
      netPaid: t.netPaid, netIncurred: t.netIncurred, grossIncurred: t.grossIncurred, outstandingReserve: t.outstanding, salvageReceived: t.salvage, subrogationRecovered: t.subrogation,
      reopenCount: (c.reopened || []).length, reopened: (c.reopened || []).map(function (r) { return { number: r.n, date: r.at, by: r.by, reason: r.reason, exposure: r.exp || undefined, additionalReserve: r.reserve } }),
      siu: c.siu ? { status: c.siu.status, reason: c.siu.reason, referredBy: c.siu.by, decidedBy: c.siu.decidedBy || undefined, note: c.siu.decisionNote || undefined } : null,
      litigation: c.lit ? { status: c.lit.status, attorney: c.lit.attorney, caseNumber: c.lit.caseNo, court: c.lit.court || undefined, legalReserve: c.lit.legalReserve, settlements: c.lit.settlements.map(function (s) { return { id: s.id, amount: s.amount, status: s.status, requestedBy: s.by, decidedBy: s.decidedBy || undefined } }) } : null,
      subrogation: c.subro ? { status: c.subro.status, responsibleParty: c.subro.party, basis: c.subro.basis, targetAmount: c.subro.target, recovered: c.subro.recovered, recoveries: c.subro.recoveries.map(function (r) { return { id: r.id, date: r.date, amount: r.amount, method: r.method } }), closeReason: c.subro.closeReason || undefined } : null,
      salvage: (c.salvage || []).map(function (s) { return { id: s.id, exposure: s.exp, description: s.desc, estimatedValue: s.est, status: s.status, received: s.received, buyer: s.buyer || undefined } }),
      vendors: (c.vendors || []).map(function (a) { return { id: a.id, vendorId: a.vendorId, name: a.name, type: a.type, exposure: a.exp || undefined, status: a.status, paid: CX.vendorPaid(c, a) } }),
      activities: (c.activities || []).map(function (a) { return { id: a.id, subject: a.subject, dueDate: a.due, assignedTo: a.owner, priority: a.priority, status: a.status } }),
    }
  }
  CX.billingView = function (pol, asOf) {
    var b = pol.billing, co = b.collections, com = CX.commission(pol, asOf)
    return {
      writtenOff: CX.writtenOff(pol), writeOffs: (b.writeoffs || []).map(function (w) { return { id: w.id, date: w.date, amount: w.amount, reason: w.reason, by: w.by } }),
      collections: co ? { status: co.status, agency: co.agency, sentOn: co.sentOn, balanceAtReferral: co.balance, recalledOn: co.recalledOn || undefined, recallReason: co.recallReason || undefined } : null,
      disbursements: (b.disb || []).map(function (d) { return { id: d.id, date: d.date, amount: d.amount, payee: d.payee, method: d.method, reason: d.reason, status: d.status, reference: d.ref || undefined, createdBy: d.by, decidedBy: d.approvedBy || undefined } }),
      planChanges: (b.planChanges || []).map(function (p) { return { date: p.date, from: p.from, to: p.to, fee: p.fee } }),
      paymentsInCollections: b.payments.filter(function (x) { return x.collections }).map(function (x) { return { id: x.id, agency: x.agency, amount: x.amount } }),
      commission: { rate: com.rate, earned: com.earned, chargeback: com.chargeback, net: com.net },
    }
  }
})(IC)
