// InsureCore PolicyHub: POLICY ADMINISTRATION and REINSURANCE extension (no DOM, loaded by the web app and by the REST API after ic-core.js).
// Every rule below is documented in requirements.html sections 26 to 29:
//   26 Rescission of a cancellation and rewrite      27 Non-renewal and producer transfer
//   28 Premium audit (Workers' Compensation, General Liability)      29 Reinsurance (a TRAINING SIMPLIFICATION, not actuarial practice)
// Checks return [{ path, msg }] (path = form field or '' for a general message); actions change the policy, add a Transactions line
// (policy.history; Documents are made from these lines, see DOC-1 and DOC-2) and save.
;(function (IC) {
  var ROLE_PA = ['Producer', 'Underwriter', 'Administrator']
  function r2(n) { return Math.round(n * 100) / 100 }
  function db() { return IC.load() }
  function bd() { return IC.billingDate() }
  function fmt(d) { return IC.fmtDate(d) }
  function money(n) { return IC.money(n) }
  function hist(p, what, who) { p.history.push({ t: new Date().toISOString(), what: what, by: who }); }
  function event(p, what) { if (p.billing) p.billing.events.push({ d: bd(), what: what }) }
  function polById(id) { return db().policies.filter(function (x) { return x.id === id })[0] || null }
  function whole(v, lo, hi) { var s = String(v == null ? '' : v).trim(); return /^\d{1,12}$/.test(s) && +s >= lo && +s <= hi }
  function mk() { var e = []; e.add = function (path, msg) { e.push({ path: path, msg: msg }) }; return e }
  function roleIn(role, list) { return list.indexOf(role) !== -1 }
  function copySub(p, patch) {
    var s = { acct: p.acct, id: null, kind: '', approvals: {}, requests: {}, data: JSON.parse(JSON.stringify(p.data)) }
    if (patch) patch(s)
    return s
  }

  // ====================================================================================================================
  // 26.1 Rescission of a cancellation
  // ====================================================================================================================
  IC.RESCIND_REASONS = ['Insured changed their mind', 'Payment received', 'Cancellation entered in error', 'Underwriting decision reversed']
  // '' = nothing to rescind, 'Future-dated' = canceled with a cancellation date after the billing date, 'Non-payment notice' = notice of cancellation sent
  IC.pendingCancelKind = function (p) {
    if (p.pendingCancel) return 'Non-payment notice'
    if (p.status === 'Canceled' && p.canceled && p.canceled.date > bd()) return 'Future-dated'
    return ''
  }
  IC.rescindCheck = function (p, reason, role) {
    var e = mk(), k = IC.pendingCancelKind(p)
    if (!roleIn(role, ROLE_PA)) e.add('', 'Your role (' + role + ') cannot rescind a cancellation. Required: Producer, Underwriter or Administrator.')
    if (!k) {
      if (p.status === 'Canceled' && p.canceled) e.add('', 'The cancellation took effect on ' + fmt(p.canceled.date) + ' and can no longer be rescinded.' + (p.canceled.reason === 'Non-payment' ? ' Use Reinstate Policy on the billing account (within 30 days).' : ' Use Rewrite Policy.'))
      else e.add('', 'There is no pending cancellation to rescind. The policy is ' + p.status + '.')
    } else {
      var carrier = k === 'Non-payment notice' || p.canceled.source === 'Carrier' || p.canceled.reason === 'Non-payment'
      if (carrier && !roleIn(role, ['Underwriter', 'Administrator'])) e.add('', 'A carrier or non-payment cancellation can only be rescinded by an Underwriter or an Administrator.')
    }
    if (!reason) e.add('reason', 'Reason is required.')
    else if (IC.RESCIND_REASONS.indexOf(reason) === -1) e.add('reason', 'Reason must be one of: ' + IC.RESCIND_REASONS.join(', ') + '.')
    return e
  }
  IC.rescind = function (p, reason, who) {
    var what
    if (p.pendingCancel) {
      what = 'notice of cancellation for ' + fmt(p.pendingCancel.date)
      p.pendingCancel = null; p.billing.flags = {}
      event(p, 'Notice of cancellation rescinded (' + reason + '). A new notice is sent by the billing batch if the past-due amount is still unpaid')
    } else {
      what = 'cancellation effective ' + fmt(p.canceled.date)
      p.status = 'In Force'; p.canceled = null
      event(p, 'Cancellation rescinded (' + reason + '): policy is In Force again')
    }
    hist(p, 'Rescission of ' + what + ' (' + reason + ')', who)
    IC.addNote(p, 'Underwriting', 'Cancellation rescinded', 'The ' + what + ' was rescinded: ' + reason + '.', who)
    IC.save()
  }

  // ====================================================================================================================
  // 26.2 Rewrite (Full Term, New Term)
  // ====================================================================================================================
  IC.REWRITE_TYPES = ['Full Term', 'New Term']
  IC.rewriteCheck = function (p, type, effStr, role) {
    var e = mk(), eff = null
    if (!roleIn(role, ROLE_PA)) e.add('', 'Your role (' + role + ') cannot rewrite a policy. Required: Producer, Underwriter or Administrator.')
    if (IC.REWRITE_TYPES.indexOf(type) === -1) e.add('type', 'Rewrite Type must be Full Term or New Term.')
    if (!(p.status === 'Canceled' && p.canceled)) { e.add('', 'Only a Canceled policy can be rewritten. This policy is ' + p.status + '.'); return e }
    if (p.canceled.reason === 'Fraud') e.add('', 'A policy canceled for fraud cannot be rewritten.')
    var nw = p.rewrittenAs ? polById(p.rewrittenAs) : null
    if (nw && nw.status !== 'Withdrawn') e.add('', 'This policy was already rewritten as ' + nw.number + '.')
    if (p.renewedBy) e.add('', 'This policy was already renewed.')
    if (p.canceled.date > bd()) e.add('', 'The cancellation takes effect on ' + fmt(p.canceled.date) + '. Rescind it instead of rewriting.')
    else {
      var v = IC.billingView(p, bd())
      if (v.cancelOwed > 0.004) e.add('', 'The cancellation balance of ' + money(v.cancelOwed) + ' must be paid before the policy can be rewritten.')
    }
    if (type === 'Full Term' && IC.daysBetween(p.canceled.date, bd()) > 30) e.add('type', 'Rewrite Full Term is only possible within 30 days after the cancellation date (until ' + fmt(IC.addDays(p.canceled.date, 30)) + '). Use Rewrite New Term.')
    if (type === 'New Term') {
      eff = IC.parseDate(effStr)
      if (!effStr) e.add('eff', 'New Effective Date is required for a Rewrite New Term.')
      else if (!eff) e.add('eff', 'New Effective Date must be in the format MM/DD/YYYY.')
      else if (eff < bd()) e.add('eff', 'New Effective Date cannot be in the past.')
      else if (IC.daysBetween(bd(), eff) > 60) e.add('eff', 'New Effective Date cannot be more than 60 days in the future.')
    }
    if (!e.length) {
      var s = copySub(p, function (x) { x.data.info.eff = fmt(type === 'Full Term' ? p.eff : eff) })
      IC.uwIssues(s).filter(function (i) { return i.sev === 'Block Quote' }).forEach(function (i) { e.add('', 'The risk is not eligible for a rewrite: ' + i.msg) })
    }
    return e
  }
  function rewriteSub(p, type, effStr) {
    var eff = type === 'Full Term' ? p.eff : IC.parseDate(effStr)
    return copySub(p, function (x) {
      x.data.info.eff = fmt(eff); x.data.info.term = type === 'Full Term' ? p.term : '12 Months'
      if (type === 'Full Term') x.data.info.plan = 'Pay in Full'
    })
  }
  // the re-rated quote of a rewrite (same rating as a new submission, no renewal adjustment)
  IC.rewriteQuote = function (p, type, effStr) { return IC.rate(rewriteSub(p, type, effStr)) }
  IC.rewrite = function (p, type, effStr, who) {
    var d = db(), sub = rewriteSub(p, type, effStr)
    sub.quote = IC.rate(sub)
    var np = IC.policyFromSub(sub, d, 'Bound')
    np.rewriteOf = p.id; np.rewriteType = type; np.uwReview = { status: 'Pending', requested: bd(), by: who }
    np.history.push({ t: new Date().toISOString(), what: 'Rewrite ' + type + ' of ' + p.number + ' created, waiting for underwriting review', by: who })
    d.policies.push(np)
    p.rewrittenAs = np.id
    hist(p, 'Rewritten as ' + np.number + ' (' + type + ')', who)
    IC.save()
    return np
  }
  IC.rewriteDecisionCheck = function (np, approved, reason, role) {
    var e = mk()
    if (role !== 'Underwriter') e.add('', 'Only an Underwriter can review a rewrite. Your role: ' + role + '.')
    if (!(np.uwReview && np.uwReview.status === 'Pending')) e.add('', 'Policy ' + np.number + ' has no rewrite waiting for underwriting review.')
    if (!approved && !String(reason || '').trim()) e.add('reason', 'A reason is required to decline a rewrite.')
    return e
  }
  IC.rewriteDecide = function (np, approved, reason, who) {
    var old = polById(np.rewriteOf)
    if (approved) {
      np.uwReview.status = 'Approved'; np.uwReview.by = who; np.status = 'In Force'
      hist(np, 'Rewrite approved by underwriter', who); hist(np, 'Policy issued', who)
    } else {
      np.uwReview.status = 'Declined'; np.uwReview.by = who; np.status = 'Withdrawn'
      hist(np, 'Rewrite declined by underwriter (' + String(reason).trim() + ')', who)
      if (old) { old.rewrittenAs = null; hist(old, 'Rewrite ' + np.number + ' declined by underwriter', who) }
    }
    IC.save()
  }
  // Issue Policy on a Bound policy is refused while a rewrite waits for the underwriting review
  IC.issueCheck = function (p) {
    return p.uwReview && p.uwReview.status === 'Pending' ? ['Policy ' + p.number + ' is a rewrite and waits for the underwriting review. An Underwriter must approve it first.'] : []
  }

  // ====================================================================================================================
  // 27.1 Non-renewal
  // ====================================================================================================================
  IC.NONRENEW_REASONS = ['Underwriting decision', 'Loss experience', 'Risk no longer written', 'Material change in risk', 'Producer request']
  IC.NONRENEW_DAYS = 60
  IC.nonRenewLatest = function (p) { return IC.addDays(p.exp, -IC.NONRENEW_DAYS) }
  IC.nonRenewCheck = function (p, f, role) {
    var e = mk(), n = IC.parseDate(f.notice)
    if (!roleIn(role, ROLE_PA)) e.add('', 'Your role (' + role + ') cannot flag a policy for non-renewal. Required: Producer, Underwriter or Administrator.')
    if (p.status !== 'In Force') e.add('', 'Only an In Force policy can be flagged for non-renewal. This policy is ' + p.status + '.')
    if (p.renewedBy) e.add('', 'This policy was already renewed.')
    if (p.nonRenew) e.add('', 'This policy is already non-renewing (notice date ' + fmt(p.nonRenew.notice) + ').')
    var j = IC.openJob(p)
    if (j && j.kind === 'Renewal') e.add('', 'A renewal job (SUB-' + j.id + ') is in progress on this policy. Withdraw it first.')
    if (!f.reason) e.add('reason', 'Reason is required.')
    else if (IC.NONRENEW_REASONS.indexOf(f.reason) === -1) e.add('reason', 'Reason must be one of: ' + IC.NONRENEW_REASONS.join(', ') + '.')
    if (!f.notice) e.add('notice', 'Notice Date is required.')
    else if (!n) e.add('notice', 'Notice Date must be in the format MM/DD/YYYY.')
    else if (n < bd()) e.add('notice', 'Notice Date cannot be in the past.')
    else if (n > IC.nonRenewLatest(p)) e.add('notice', 'The notice must be sent at least ' + IC.NONRENEW_DAYS + ' days before expiration. The latest Notice Date for this policy is ' + fmt(IC.nonRenewLatest(p)) + '.')
    if (f.comment && String(f.comment).length > 200) e.add('comment', 'Comment cannot be longer than 200 characters.')
    return e
  }
  IC.nonRenew = function (p, f, who) {
    var n = IC.parseDate(f.notice)
    p.nonRenew = { status: 'Non-renewing', reason: f.reason, notice: n, flagged: bd(), by: who, comment: String(f.comment || '').trim() }
    hist(p, 'Non-renewal notice scheduled for ' + fmt(n) + ' (' + f.reason + ')', who)
    IC.addNote(p, 'Underwriting', 'Flagged for non-renewal', f.reason + (p.nonRenew.comment ? ': ' + p.nonRenew.comment : '') + '. Notice date ' + fmt(n) + '.', who)
    IC.save()
  }
  IC.nonRenewUndoCheck = function (p, role) {
    var e = mk()
    if (!roleIn(role, ROLE_PA)) e.add('', 'Your role (' + role + ') cannot withdraw a non-renewal.')
    if (!p.nonRenew) e.add('', 'This policy is not flagged for non-renewal.')
    else if (bd() >= p.nonRenew.notice) e.add('', 'The notice of non-renewal was sent on ' + fmt(p.nonRenew.notice) + ' and can no longer be withdrawn.')
    return e
  }
  IC.nonRenewUndo = function (p, who) {
    var nr = p.nonRenew
    p.nonRenew = null
    hist(p, 'Non-renewal withdrawn (was ' + nr.reason + ', notice date ' + fmt(nr.notice) + ')', who)
    IC.save()
  }
  // Renew Policy and Issue Renewal are refused for a non-renewing policy (wraps the core checks)
  var coreRenewCheck = IC.renewCheck
  IC.renewCheck = function (pol) {
    var e = coreRenewCheck(pol)
    if (pol.nonRenew) e.push('The policy is non-renewing (notice date ' + fmt(pol.nonRenew.notice) + ', ' + pol.nonRenew.reason + '). Withdraw the non-renewal first.')
    return e
  }
  var coreJobBindCheck = IC.jobBindCheck
  IC.jobBindCheck = function (sub) {
    var m = coreJobBindCheck(sub)
    if (m || !sub.kind || sub.kind !== 'Renewal') return m
    var pol = polById(sub.polId)
    return pol && pol.nonRenew ? 'Policy ' + pol.number + ' is non-renewing. Withdraw this job or withdraw the non-renewal.' : ''
  }

  // ====================================================================================================================
  // 27.2 Producer transfer
  // ====================================================================================================================
  IC.PRODUCERS = ['Northwind Insurance Agency (NW-001)', 'Lakeside Brokers (LB-114)', 'Direct Sales (DS-000)']
  IC.producerCode = function (s) { var m = /\(([^)]+)\)\s*$/.exec(String(s || '')); return m ? m[1] : '' }
  IC.producerByCode = function (s) {
    var v = String(s || '').trim()
    return IC.PRODUCERS.filter(function (x) { return x === v || IC.producerCode(x).toUpperCase() === v.toUpperCase() })[0] || ''
  }
  IC.PRODUCER_SCOPES = ['This policy only', 'All policies of the account']
  IC.producerTransferCheck = function (p, f, role) {
    var e = mk(), np = IC.producerByCode(f.producer)
    if (!roleIn(role, ['Underwriter', 'Administrator'])) e.add('', 'Only an Underwriter or an Administrator can transfer a producer code. Your role: ' + role + '.')
    if (p.status === 'Withdrawn') e.add('', 'A withdrawn policy cannot be transferred.')
    if (!f.producer) e.add('producer', 'New Producer Code is required.')
    else if (!np) e.add('producer', 'New Producer Code must be one of: ' + IC.PRODUCERS.map(IC.producerCode).join(', ') + '.')
    else if (np === p.data.producer && f.scope !== IC.PRODUCER_SCOPES[1]) e.add('producer', 'The policy already belongs to producer ' + IC.producerCode(np) + '.')
    if (IC.PRODUCER_SCOPES.indexOf(f.scope) === -1) e.add('scope', 'Apply To must be one of: ' + IC.PRODUCER_SCOPES.join(', ') + '.')
    if (!String(f.reason || '').trim()) e.add('reason', 'Reason is required.')
    return e
  }
  IC.producerTransfer = function (p, f, who) {
    var np = IC.producerByCode(f.producer), d = db(), n = 0, reason = String(f.reason).trim()
    var targets = f.scope === IC.PRODUCER_SCOPES[1] ? d.policies.filter(function (x) { return x.acct === p.acct && x.status !== 'Withdrawn' }) : [p]
    targets.forEach(function (x) {
      if (x.data.producer === np) return
      hist(x, 'Producer transferred from ' + IC.producerCode(x.data.producer) + ' to ' + IC.producerCode(np) + ' (' + reason + ')', who)
      x.data.producer = np; n++
    })
    if (f.scope === IC.PRODUCER_SCOPES[1]) d.accounts.filter(function (a) { return a.id === p.acct })[0].producer = np
    IC.addNote(p, 'General', 'Producer transfer', 'Producer code changed to ' + IC.producerCode(np) + ' on ' + n + ' polic' + (n === 1 ? 'y' : 'ies') + ': ' + reason, who)
    IC.save()
    return n
  }
  // a new submission of an account whose producer was transferred starts with that producer
  var coreBlankSub = IC.blankSub
  IC.blankSub = function (a, product) {
    var s = coreBlankSub(a, product)
    if (a && a.producer) s.data.producer = a.producer
    return s
  }

  // ====================================================================================================================
  // 28 Premium audit
  // ====================================================================================================================
  IC.auditKind = function (p) { return p.data.product === "Workers' Compensation" ? 'WC' : p.data.product === 'General Liability' ? 'GL' : '' }
  // the classes that are audited: WC every class (payroll); GL only the classes rated on Sales
  IC.auditRows = function (p) {
    var k = IC.auditKind(p), out = []
    ;((p.data.risk && p.data.risk.classes) || []).forEach(function (c, i) {
      if (k === 'WC') out.push({ i: i, label: c.classCode, base: 'Payroll', estimated: Number(c.payroll) || 0, actual: '' })
      else if (k === 'GL' && c.base === 'Sales') out.push({ i: i, label: c.classCode, base: 'Sales', estimated: Number(c.amount) || 0, actual: '' })
    })
    return out
  }
  IC.auditRequired = function (p) { return IC.auditKind(p) === 'WC' && p.status === 'In Force' && bd() >= p.exp && !(p.audit && p.audit.status === 'Complete') }
  IC.auditStartCheck = function (p, role) {
    var e = mk(), k = IC.auditKind(p)
    if (!roleIn(role, ['Underwriter', 'Administrator'])) e.add('', 'Only an Underwriter or an Administrator can audit a policy. Your role: ' + role + '.')
    if (!k) { e.add('', 'A premium audit applies to Workers\' Compensation and General Liability policies only.'); return e }
    if (p.status !== 'In Force') e.add('', 'Only an In Force policy can be audited. This policy is ' + p.status + '.')
    else if (bd() < p.exp) e.add('', 'The policy has not expired. A premium audit can start on or after the expiration date (' + fmt(p.exp) + ').')
    if (p.audit) e.add('', p.audit.status === 'Complete' ? 'The premium audit of this policy is already complete.' : 'A premium audit is already open on this policy.')
    else if (!IC.auditRows(p).length) e.add('', 'This General Liability policy has no class rated on Sales. There is nothing to audit.')
    return e
  }
  IC.auditStart = function (p, who) {
    p.audit = { status: 'Open', required: IC.auditKind(p) === 'WC', started: bd(), by: who, rows: IC.auditRows(p), result: null }
    hist(p, 'Premium audit started (' + (p.audit.required ? 'required' : 'optional') + ')', who)
    IC.save()
  }
  IC.auditValidate = function (p, actuals) {
    var e = mk(), rows = p.audit ? p.audit.rows : []
    rows.forEach(function (r, k) {
      var v = actuals[k], base = r.base === 'Sales' ? 'Actual Sales' : 'Actual Payroll'
      if (v === '' || v == null) e.add('a' + k, 'Class ' + (r.i + 1) + ': ' + base + ' is required.')
      else if (!whole(v, 0, 1000000000)) e.add('a' + k, 'Class ' + (r.i + 1) + ': ' + base + ' must be a whole dollar amount from 0 to 1,000,000,000.')
    })
    return e
  }
  // final premium = the normal rating (same factors, minimum premium, expense constant) on the actual amounts
  IC.auditCalc = function (p, actuals) {
    var rows = p.audit.rows, k = IC.auditKind(p)
    var s = copySub(p, function (x) {
      rows.forEach(function (r, n) { x.data.risk.classes[r.i][k === 'WC' ? 'payroll' : 'amount'] = String(Number(actuals[n])) })
    })
    var q = IC.rate(s), diff = r2(q.premium - p.premiumBeforeFees), tax = r2(diff * 0.025)
    return { estimated: p.premiumBeforeFees, final: q.premium, difference: diff, tax: tax, total: r2(diff + tax), kind: diff > 0 ? 'Additional premium' : diff < 0 ? 'Return premium' : 'No change', quote: q }
  }
  IC.auditSave = function (p, actuals) { p.audit.rows.forEach(function (r, k) { r.actual = String(actuals[k] == null ? '' : actuals[k]).trim() }); IC.save() }
  IC.auditCompleteCheck = function (p, actuals, role) {
    var e = mk()
    if (!roleIn(role, ['Underwriter', 'Administrator'])) e.add('', 'Only an Underwriter or an Administrator can complete a premium audit. Your role: ' + role + '.')
    if (!p.audit) e.add('', 'No premium audit was started on this policy.')
    else if (p.audit.status === 'Complete') e.add('', 'The premium audit is already complete.')
    else IC.auditValidate(p, actuals).forEach(function (x) { e.push(x) })
    return e
  }
  IC.auditComplete = function (p, actuals, who) {
    var c = IC.auditCalc(p, actuals), b = p.billing, d = bd()
    IC.auditSave(p, actuals)
    p.audit.status = 'Complete'; p.audit.completed = d; p.audit.completedBy = who
    p.audit.result = { estimated: c.estimated, final: c.final, difference: c.difference, tax: c.tax, total: c.total, kind: c.kind }
    p.premiumBeforeFees = c.final; p.premium = r2(p.premium + c.total)
    if (c.total > 0) b.invoices.push({ n: b.invoices.length + 1, type: 'Audit', label: 'Premium audit additional premium', due: d, billDate: d, premium: c.total, fee: 0, amount: c.total })
    else if (c.total < 0) b.credits.push({ d: d, amount: -c.total, what: 'Premium audit return premium' })
    event(p, 'Premium audit completed: ' + c.kind.toLowerCase() + ' ' + money(Math.abs(c.total)))
    hist(p, 'Premium audit completed: final premium ' + money(c.final) + ', ' + c.kind.toLowerCase() + ' ' + money(Math.abs(c.total)), who)
    IC.save()
    return p.audit.result
  }

  // ====================================================================================================================
  // 29 Reinsurance (TRAINING SIMPLIFICATION). Everything is derived from the policy premium and the claim payments, so it follows
  // every issue, endorsement, cancellation and claim payment without a separate ledger.
  // ====================================================================================================================
  var RE_DEFAULT = { qs: 30, ret: 250000, lim: 750000, xolRate: 2 }
  var RE_OVERRIDE = {
    'Personal Auto': { qs: 20, ret: 100000, lim: 400000, xolRate: 1.5 },
    "Workers' Compensation": { qs: 25, ret: 500000, lim: 1500000, xolRate: 3 },
    'Commercial Umbrella': { qs: 40, ret: 500000, lim: 2000000, xolRate: 2.5 },
    'Cyber': { qs: 50, ret: 500000, lim: 1500000, xolRate: 2.5 },
  }
  IC.FAC_REINSURERS = ['Atlas Re', 'Northern Star Re', 'Meridian Re']
  function treatyOf(product) {
    var o = (db().reins || {})[product], b = RE_OVERRIDE[product] || RE_DEFAULT
    var t = { product: product, qs: b.qs, ret: b.ret, lim: b.lim, xolRate: b.xolRate }
    if (o) Object.keys(o).forEach(function (k) { t[k] = o[k] })
    t.capacity = t.ret + t.lim
    return t
  }
  IC.reinsTreaty = treatyOf
  IC.reinsSetup = function () { return Object.keys(IC.LOBS).map(treatyOf) }
  IC.reinsSetupCheck = function (product, f, role) {
    var e = mk()
    if (role !== 'Administrator') e.add('', 'Only an Administrator can change the reinsurance setup. Your role: ' + role + '.')
    if (!IC.LOBS[product]) e.add('product', 'Product must be one of: ' + Object.keys(IC.LOBS).join(', ') + '.')
    if (!/^\d{1,2}$/.test(String(f.qs).trim()) || +f.qs > 80) e.add('qs', 'Quota Share % must be a whole number from 0 to 80.')
    if (!whole(f.ret, 10000, 100000000)) e.add('ret', 'Retention must be a whole dollar amount from 10,000 to 100,000,000.')
    if (!whole(f.lim, 10000, 100000000)) e.add('lim', 'Limit must be a whole dollar amount from 10,000 to 100,000,000.')
    if (!/^\d{1,2}(\.\d{1,2})?$/.test(String(f.xolRate).trim()) || +f.xolRate > 10) e.add('xolRate', 'XoL Rate % must be a number from 0 to 10 with at most 2 decimals.')
    return e
  }
  IC.reinsSetupSave = function (product, f) {
    var d = db(); if (!d.reins) d.reins = {}
    d.reins[product] = { qs: +f.qs, ret: +f.ret, lim: +f.lim, xolRate: +f.xolRate }
    IC.save()
  }
  // loss split, in this order: facultative, then excess of loss on what is left, then quota share on what is left
  IC.reinsSplit = function (loss, t, facPct) {
    var fac = r2(loss * (facPct || 0) / 100), l1 = r2(loss - fac)
    var xol = r2(Math.min(t.lim, Math.max(0, l1 - t.ret))), l2 = r2(l1 - xol)
    var qs = r2(l2 * t.qs / 100)
    return { gross: r2(loss), fac: fac, xol: xol, qs: qs, recovery: r2(fac + xol + qs), retained: r2(l2 - qs) }
  }
  IC.reinsPolicy = function (p) {
    var t = treatyOf(p.data.product), active = p.status === 'In Force' || p.status === 'Canceled'
    var base = active ? r2(p.premiumBeforeFees - (p.canceled ? p.canceled.refund : 0)) : 0
    var facPct = p.fac && p.fac.status === 'Approved' ? p.fac.pct : 0
    var qs = r2(base * t.qs / 100), xol = r2(base * t.xolRate / 100), fac = r2(base * facPct / 100)
    return { treaty: t, active: active, base: base, qs: qs, xol: xol, facPct: facPct, fac: fac, ceded: r2(qs + xol + fac), retained: r2(base - qs - xol - fac) }
  }
  IC.reinsClaim = function (c) {
    var p = polById(c.pol), t = treatyOf(p.data.product), facPct = p.fac && p.fac.status === 'Approved' ? p.fac.pct : 0
    var paid = 0, reserve = 0
    c.exposures.forEach(function (x) { paid += x.paid; reserve += Math.max(x.reserve, x.paid) })
    return { treaty: t, facPct: facPct, paid: IC.reinsSplit(paid, t, facPct), incurred: IC.reinsSplit(reserve, t, facPct) }
  }
  IC.reinsReport = function () {
    var d = db(), rows = [], tot = { base: 0, qs: 0, xol: 0, fac: 0, ceded: 0, retained: 0, paid: 0, recovery: 0, expected: 0 }
    var by = {}
    d.policies.forEach(function (p) {
      var r = IC.reinsPolicy(p); if (!r.active) return
      var b = by[p.data.product] || (by[p.data.product] = { product: p.data.product, policies: 0, base: 0, qs: 0, xol: 0, fac: 0, ceded: 0, retained: 0, paid: 0, recovery: 0, expected: 0 })
      b.policies++; ;['base', 'qs', 'xol', 'fac', 'ceded', 'retained'].forEach(function (k) { b[k] = r2(b[k] + r[k]); tot[k] = r2(tot[k] + r[k]) })
    })
    var claims = d.claims.map(function (c) {
      var p = polById(c.pol), r = IC.reinsClaim(c), b = by[p.data.product]
      if (b) { b.paid = r2(b.paid + r.paid.gross); b.recovery = r2(b.recovery + r.paid.recovery); b.expected = r2(b.expected + r.incurred.recovery) }
      tot.paid = r2(tot.paid + r.paid.gross); tot.recovery = r2(tot.recovery + r.paid.recovery); tot.expected = r2(tot.expected + r.incurred.recovery)
      return { number: c.number, policy: p.number, product: p.data.product, paid: r.paid.gross, recovery: r.paid.recovery, incurred: r.incurred.gross, expected: r.incurred.recovery, retained: r.paid.retained }
    })
    Object.keys(by).forEach(function (k) { rows.push(by[k]) })
    rows.sort(function (a, b) { return a.product < b.product ? -1 : 1 })
    return { products: rows, claims: claims, totals: tot }
  }
  // facultative cession for an exposure above the treaty capacity (retention + limit); needs an underwriter approval
  IC.facCheck = function (p, f, role) {
    var e = mk(), t = treatyOf(p.data.product)
    if (!roleIn(role, ROLE_PA)) e.add('', 'Your role (' + role + ') cannot request a facultative cession.')
    if (!(p.status === 'In Force' || p.status === 'Bound')) e.add('', 'Only an In Force or Bound policy can have a facultative cession. This policy is ' + p.status + '.')
    if (p.fac && (p.fac.status === 'Requested' || p.fac.status === 'Approved')) e.add('', 'A facultative cession is already ' + p.fac.status.toLowerCase() + ' on this policy.')
    if (!String(f.exposure == null ? '' : f.exposure).trim()) e.add('exposure', 'Exposure (sum insured or limit) is required.')
    else if (!whole(f.exposure, 1, 100000000000)) e.add('exposure', 'Exposure must be a whole dollar amount greater than 0.')
    else if (+f.exposure <= t.capacity) e.add('exposure', 'The exposure of ' + money(+f.exposure) + ' is not above the facultative threshold of ' + money(t.capacity) + ' (treaty retention + limit). The treaties cover it.')
    if (!String(f.pct == null ? '' : f.pct).trim()) e.add('pct', 'Cession % is required.')
    else if (!whole(f.pct, 1, 90)) e.add('pct', 'Cession % must be a whole number from 1 to 90.')
    if (!f.reinsurer) e.add('reinsurer', 'Reinsurer is required.')
    else if (IC.FAC_REINSURERS.indexOf(f.reinsurer) === -1) e.add('reinsurer', 'Reinsurer must be one of: ' + IC.FAC_REINSURERS.join(', ') + '.')
    return e
  }
  IC.facRequest = function (p, f, who) {
    p.fac = { status: 'Requested', exposure: +f.exposure, pct: +f.pct, reinsurer: f.reinsurer, by: who, on: bd() }
    hist(p, 'Facultative cession requested: ' + p.fac.pct + '% of ' + money(p.fac.exposure) + ' with ' + f.reinsurer, who)
    IC.save()
  }
  IC.facDecideCheck = function (p, approved, reason, role) {
    var e = mk()
    if (role !== 'Underwriter') e.add('', 'Only an Underwriter can approve or decline a facultative cession. Your role: ' + role + '.')
    if (!(p.fac && p.fac.status === 'Requested')) e.add('', 'There is no facultative cession waiting for approval on this policy.')
    if (!approved && !String(reason || '').trim()) e.add('reason', 'A reason is required to decline a facultative cession.')
    return e
  }
  IC.facDecide = function (p, approved, reason, who) {
    p.fac.status = approved ? 'Approved' : 'Declined'; p.fac.decidedBy = who
    if (!approved) p.fac.reason = String(reason).trim()
    hist(p, 'Facultative cession ' + (approved ? 'approved' : 'declined') + ' by underwriter: ' + p.fac.pct + '% with ' + p.fac.reinsurer + (approved ? '' : ' (' + p.fac.reason + ')'), who)
    IC.save()
  }

  // ====================================================================================================================
  // Documents made from the Transactions lines (see DOC-1 and DOC-2)
  // ====================================================================================================================
  IC.extDocs = function (p) {
    var out = []
    ;(p.history || []).forEach(function (x) {
      var w = x.what
      if (/^Rescission of/.test(w)) out.push({ type: 'Notice', name: 'Rescission notice', t: x.t, text: w + '. The cancellation no longer applies and the policy remains In Force.' })
      else if (/^Rewrite approved/.test(w)) out.push({ type: 'Rewrite', name: 'Rewrite declarations', t: x.t, text: 'Policy ' + p.number + ' replaces ' + (polById(p.rewriteOf) || { number: '' }).number + ' (' + p.rewriteType + '). ' + fmtTerm(p) })
      else if (/^Non-renewal notice/.test(w)) out.push({ type: 'Notice', name: 'Notice of non-renewal', t: x.t, text: w + '. The policy will not be renewed at ' + fmt(p.exp) + '.' })
      else if (/^Non-renewal withdrawn/.test(w)) out.push({ type: 'Notice', name: 'Non-renewal withdrawal letter', t: x.t, text: w })
      else if (/^Premium audit completed/.test(w)) out.push({ type: 'Audit', name: 'Premium audit statement', t: x.t, text: w + (p.audit && p.audit.result ? ' (estimated premium ' + money(p.audit.result.estimated) + ')' : '') })
      else if (/^Producer transferred/.test(w)) out.push({ type: 'Notice', name: 'Producer transfer letter', t: x.t, text: w })
      else if (/^Facultative cession approved/.test(w)) out.push({ type: 'Reinsurance', name: 'Facultative certificate', t: x.t, text: w })
    })
    return out
  }
  function fmtTerm(p) { return fmt(p.eff) + ' to ' + fmt(p.exp) + ' | Total premium ' + money(p.premium) }
})(IC)
