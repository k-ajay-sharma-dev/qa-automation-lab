// InsureCore extension screens for claims (reopen, subrogation, salvage, litigation, SIU hold, vendors, activities, search flags)
// and billing (write-off, commission statement, disbursement, collections, payment plan change).
// Browser only. The rules are in ic-ext-claims.js (IC.CX). This file is loaded BEFORE ic-ui.js, which calls  ICX.init(helpers)  and the hooks below.
;(function () {
  var CX = window.IC && window.IC.CX
  if (!CX) return
  var H = null
  var X = window.ICX = { forms: { xf: null } }
  X.init = function (h) { H = h }
  X.resetForms = function () { X.forms.xf = null }

  function esc(s) { return H.esc(s) }
  function db() { return H.db() }
  function role() { return H.user.role }
  function isCl() { return role() === 'Adjuster' || role() === 'Claims Supervisor' }
  function money(n) { return IC.money(n) }
  function find(list, id) { return H.find(list, id) }
  function cls(s) {
    if (/^(Cleared|Settled|Approved|Issued|Recovered|Sold|Completed|Dismissed|Recalled|Active|Released)$/.test(s)) return s === 'Active' || s === 'Released' ? 'warn' : 'ok'
    if (/^(Confirmed|Rejected|Voided|In Collections|Suspended)$/.test(s)) return 'bad'
    return 'warn'
  }
  function pill(s) { return '<span class="pill ' + cls(s) + '">' + esc(s) + '</span>' }
  function kv(rows) { return '<dl class="kv">' + rows.map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd' + (r[2] ? ' id="' + r[2] + '"' : '') + '>' + r[1] + '</dd>' }).join('') + '</dl>' }
  function tbl(id, head, rows, numCols) {
    return '<table class="gw-lv" id="' + id + '"><thead><tr>' + head.map(function (h, i) { return '<th' + (numCols && numCols.indexOf(i) !== -1 ? ' class="num"' : '') + '>' + h + '</th>' }).join('') + '</tr></thead><tbody>' + rows.map(function (r) {
      return '<tr>' + r.map(function (x, i) { return '<td' + (numCols && numCols.indexOf(i) !== -1 ? ' class="num"' : '') + '>' + x + '</td>' }).join('') + '</tr>'
    }).join('') + '</tbody></table>'
  }
  function nav(href, label, id) { return '<a class="gw-btn sm" data-nav="' + href + '"' + (id ? ' id="' + id + '"' : '') + '>' + label + '</a>' }
  function idBtn(act, label, dataId, elId) { return H.btn(act, label, 'sm', elId).replace('data-act', 'data-id="' + dataId + '" data-act') }
  function hint(t) { return '<p class="muted" style="margin:6px 12px">' + t + '</p>' }
  function simp(t) { return '<p class="muted" style="margin:6px 12px"><i>Training simplification:</i> ' + t + '</p>' }
  function body(inner) { return '<div style="padding:8px 12px">' + inner + '</div>' }
  function hashParts() { return (location.hash || '').replace(/^#\//, '').split('/') }
  function who() { return H.user.name }

  // ======================================================================= claim file hooks
  X.flags = function (c) {
    var o = ''
    if (CX.siuOpen(c)) o += '<span class="pill bad" title="Open SIU referral">SIU</span> '
    else if (c.siu && c.siu.status === 'Confirmed') o += '<span class="pill bad" title="Fraud confirmed">FRAUD</span> '
    if (CX.litActive(c)) o += '<span class="pill warn" title="Litigation">LIT</span> '
    if (c.subro && c.subro.status !== 'Closed') o += '<span class="pill warn" title="Subrogation">SUBRO</span> '
    return o
  }
  X.claimBanner = function (c) {
    var o = ''
    if (CX.siuOpen(c)) o += '<div class="gw-valres" id="ClaimFile-SIUBanner"><div class="hd">SIU hold</div><ul><li>This claim was referred to SIU on ' + new Date(c.siu.at).toLocaleDateString() + ' (' + esc(c.siu.reason) + '). Payments are blocked until a Claims Supervisor or Administrator clears the referral.</li></ul></div>'
    else if (c.siu && c.siu.status === 'Confirmed') o += '<div class="gw-valres" id="ClaimFile-SIUBanner"><div class="hd">Fraud confirmed</div><ul><li>SIU confirmed fraud on this claim. Payments stay blocked.</li></ul></div>'
    if (CX.litActive(c)) o += '<div class="gw-valres warn" id="ClaimFile-LitigationBanner"><div class="hd">Litigation</div><ul><li>Case ' + esc(c.lit.caseNo) + ', defense attorney ' + esc(c.lit.attorney) + '. The claim cannot be closed until the litigation is settled or dismissed.</li></ul></div>'
    return o
  }
  X.finRows = function (c) {
    var t = CX.totals(c)
    return '<dt>Salvage received</dt><dd id="ClaimFile_Financials-Salvage">' + money(t.salvage) + '</dd><dt>Subrogation recovered</dt><dd id="ClaimFile_Financials-Subrogation">' + money(t.subrogation) + '</dd>' +
      '<dt>Net paid</dt><dd id="ClaimFile_Financials-NetPaid">' + money(t.netPaid) + '</dd><dt>Outstanding reserve</dt><dd id="ClaimFile_Financials-Outstanding">' + money(t.outstanding) + '</dd>' +
      '<dt>Net incurred</dt><dd id="ClaimFile_Financials-NetIncurred">' + money(t.netIncurred) + '</dd>' + (t.legalReserve ? '<dt>Legal reserve (expense)</dt><dd id="ClaimFile_Financials-Legal">' + money(t.legalReserve) + '</dd>' : '') +
      ((c.reopened || []).length ? '<dt>Times reopened</dt><dd id="ClaimFile_Financials-Reopened">' + c.reopened.length + ' of ' + CX.REOPEN_MAX + '</dd>' : '')
  }
  X.claimMenu = function (c) {
    var r = role(), cl = isCl(), open = c.status === 'Open', o = ''
    function item(show, ok, href, label, id) { if (!show) return; o += ok ? '<a data-nav="#/claim/' + c.id + '/' + href + '" id="ClaimFile-Actions-' + id + '">' + label + '</a>' : '<a class="off">' + label + '</a>' }
    item(open, cl && !CX.siuOpen(c), 'siu', 'Refer to SIU', 'SIU')
    item(CX.siuOpen(c), r === 'Claims Supervisor' || r === 'Administrator', 'siudecide', 'Decide SIU Referral', 'SIUDecide')
    item(open && !c.lit, cl, 'litigation', 'Flag Litigation', 'Litigation')
    item(!c.subro, cl, 'subro', 'Open Subrogation', 'Subrogation')
    item(open, cl, 'salvage', 'Record Salvage', 'Salvage')
    item(open, cl, 'vendor', 'Assign Vendor', 'Vendor')
    item(true, cl, 'activity', 'New Activity', 'Activity')
    return o
  }
  X.payFields = function (c, e) {
    var act = (c.vendors || []).filter(function (a) { return a.status === 'Active' && (!a.exp || a.exp === e.n) })
    if (!act.length) return ''
    var cur = (H.form('pay') || {}).vendorAssign || ''
    return '<div class="gw-row"><label class="gw-lbl" for="NewPayment-NewPaymentScreen-NewPaymentDV-vendorAssign">Vendor Payee</label><div class="gw-val"><select id="NewPayment-NewPaymentScreen-NewPaymentDV-vendorAssign" data-root="pay" data-bind="vendorAssign"><option value="">&lt;none&gt;</option>' +
      act.map(function (a) { return '<option value="' + a.id + '"' + (String(cur) === String(a.id) ? ' selected' : '') + '>' + esc(a.name) + ' (' + esc(a.type) + ')</option>' }).join('') + '</select></div></div>' +
      '<p class="muted" style="margin-left:190px">When a vendor is chosen, the vendor becomes the payee (a vendor without a W-9 on file cannot be paid).</p>'
  }
  X.claimPanels = function (c) {
    var o = '', cl = isCl(), open = c.status === 'Open', r = role(), id = c.id
    // ---- subrogation
    var s = c.subro, sb
    if (!s) sb = '<div class="empty">No subrogation file.</div>' + (cl ? body(nav('#/claim/' + id + '/subro', 'Open Subrogation File', 'ClaimFile-Subrogation-Flag')) : '')
    else sb = body(kv([['Status', pill(s.status), 'ClaimFile_Subrogation-Status'], ['Responsible party', esc(s.party) + (s.insurer ? ' (' + esc(s.insurer) + ')' : '')], ['Basis', esc(s.basis)], ['Target amount', money(s.target), 'ClaimFile_Subrogation-Target'], ['Recovered', money(s.recovered), 'ClaimFile_Subrogation-Recovered'], ['Outstanding target', money(Math.max(0, s.target - s.recovered)), 'ClaimFile_Subrogation-Outstanding']]) +
      (s.recoveries.length ? tbl('ClaimFile-RecoveriesLV', ['#', 'Received', 'Method', 'Reference', 'Amount', 'By'], s.recoveries.map(function (x) { return [x.id, IC.fmtDate(x.date), esc(x.method), esc(x.ref), money(x.amount), esc(x.by)] }), [4]) : '') +
      (s.closeReason ? '<p>Closed: ' + esc(s.closeReason) + '</p>' : '') +
      (cl && s.status !== 'Closed' ? '<div class="gw-toolbar" style="margin:6px 0 0">' + (s.status === 'Open' ? H.btn('x-subro-demand', 'Send Demand', 'sm', 'ClaimFile-Subrogation-Demand') : '') + (s.status === 'Open' || s.status === 'In Recovery' ? nav('#/claim/' + id + '/recovery', 'Record Recovery', 'ClaimFile-Subrogation-Recovery') : '') + nav('#/claim/' + id + '/subroclose', 'Close File', 'ClaimFile-Subrogation-Close') + '</div>' : ''))
    o += H.panel('Subrogation', sb + simp('one responsible party, one recovery file per claim; recoveries reduce the net paid and the net incurred (requirement SUB-5).'), true)
    // ---- salvage
    var sv = c.salvage || []
    o += H.panel('Salvage (' + sv.length + ')', (sv.length ? tbl('ClaimFile-SalvageLV', ['#', 'Exp.', 'Description', 'Estimated', 'Status', 'Received', 'Buyer', ''], sv.map(function (x, i) {
      return [x.id, x.exp, esc(x.desc), money(x.est), pill(x.status), money(x.received), esc(x.buyer), cl && open && x.status === 'Identified' ? nav('#/claim/' + id + '/sale/' + x.id, 'Record Sale', 'ClaimFile-SalvageLV-' + i + '-Sale') : '']
    }), [3, 5]) : '<div class="empty">No salvage recorded.</div>') + simp('salvage is sold once, to one buyer, and never for more than was paid on the exposure.'), true)
    // ---- litigation
    var l = c.lit, lb
    if (!l) lb = '<div class="empty">No litigation.</div>' + (cl && open ? body(nav('#/claim/' + id + '/litigation', 'Flag Litigation', 'ClaimFile-Litigation-Flag')) : '')
    else {
      var pend = CX.litPending(c)
      lb = body(kv([['Status', pill(l.status), 'ClaimFile_Litigation-Status'], ['Defense attorney', esc(l.attorney)], ['Case number', esc(l.caseNo), 'ClaimFile_Litigation-Case'], ['Court', esc(l.court || '-')], ['Legal reserve (expense)', money(l.legalReserve), 'ClaimFile_Litigation-LegalReserve'], ['Flagged', IC.fmtDate(l.since) + ' by ' + esc(l.by)]]) +
        (l.settlements.length ? tbl('ClaimFile-SettlementsLV', ['#', 'Amount', 'Basis', 'Requested by', 'Status', 'Decided by'], l.settlements.map(function (x) { return [x.id, money(x.amount), esc(x.basis), esc(x.by), pill(x.status), esc(x.decidedBy || '')] }), [1]) : '') +
        (cl && l.status === 'Active' ? '<div class="gw-toolbar" style="margin:6px 0 0">' + nav('#/claim/' + id + '/legal', 'Change Legal Reserve', 'ClaimFile-Litigation-Legal') + (pend ? '' : nav('#/claim/' + id + '/settlement', 'Request Settlement', 'ClaimFile-Litigation-Settle')) + (pend ? '' : H.btn('x-lit-dismiss', 'Dismiss Litigation', 'sm', 'ClaimFile-Litigation-Dismiss')) + (pend && r === 'Claims Supervisor' ? nav('#/claim/' + id + '/litdecide', 'Decide Settlement', 'ClaimFile-Litigation-Decide') : '') + '</div>' : ''))
    }
    o += H.panel('Litigation', lb + simp('one lawsuit per claim; the legal reserve is shown apart from the indemnity reserve; a settlement above ' + money(CX.LIT_THRESHOLD) + ' requested by an Adjuster needs a Claims Supervisor.'), true)
    // ---- SIU
    var u = c.siu, ub
    if (!u) ub = '<div class="empty">No SIU referral.</div>' + (cl && open ? body(nav('#/claim/' + id + '/siu', 'Refer to SIU', 'ClaimFile-SIU-Refer')) : '')
    else ub = body(kv([['Status', pill(u.status), 'ClaimFile_SIU-Status'], ['Reason', esc(u.reason)], ['Referred by', esc(u.by) + ' on ' + new Date(u.at).toLocaleDateString()], ['Description', esc(u.desc)], ['Decision', u.decision ? esc(u.decision) + ' by ' + esc(u.decidedBy) + ': ' + esc(u.decisionNote) : 'Pending']]) +
      (CX.siuOpen(c) && (r === 'Claims Supervisor' || r === 'Administrator') ? '<div class="gw-toolbar" style="margin:6px 0 0">' + nav('#/claim/' + id + '/siudecide', 'Decide Referral', 'ClaimFile-SIU-Decide') + '</div>' : '') +
      (cl && open && !CX.siuOpen(c) && u.status === 'Cleared' ? '<div class="gw-toolbar" style="margin:6px 0 0">' + nav('#/claim/' + id + '/siu', 'Refer Again', 'ClaimFile-SIU-Refer') + '</div>' : ''))
    var ind = CX.siuIndicators(c)
    o += H.panel('SIU Referral', ub + (ind.length ? hint('Red flags on file: ' + ind.map(esc).join('; ') + '.') : '') + simp('SIU is one referral at a time; the person who made it cannot decide it; Confirmed rejects the payments waiting for approval and blocks all payments.'), true)
    // ---- vendors
    var vs = c.vendors || []
    o += H.panel('Vendors (' + vs.length + ')', (vs.length ? tbl('ClaimFile-VendorsLV', ['#', 'Vendor', 'Type', 'Exposure', 'Status', 'Paid', ''], vs.map(function (a, i) {
      return [a.id, esc(a.name), esc(a.type), a.exp || 'Whole claim', pill(a.status), money(CX.vendorPaid(c, a)), cl && a.status === 'Active' ? idBtn('x-vendor-release', 'Release', a.id, 'ClaimFile-VendorsLV-' + i + '-Release') : '']
    }), [5]) : '<div class="empty">No vendors assigned.</div>') + simp('vendors come from a fixed approved-vendor list; a suspended vendor or one without a W-9 cannot be paid.'), true)
    // ---- activities
    var ac = c.activities || [], auto = CX.autoActivities(c)
    o += H.panel('Activities (' + (ac.length + auto.length) + ')', (ac.length || auto.length ? tbl('ClaimFile-ActivitiesLV', ['Subject', 'Assigned to', 'Due', 'Priority', 'Status', ''], auto.map(function (a) { return [esc(a.type) + (a.subject ? ': ' + esc(a.subject) : '') + ' <span class="muted">(automatic)</span>', esc(a.owner), '', '', pill('Open'), ''] }).concat(ac.map(function (a, i) {
      return [esc(a.subject), esc(a.owner), IC.fmtDate(a.due), esc(a.priority), pill(a.status), a.status === 'Open' && cl ? idBtn('x-act-done', 'Complete', a.id, 'ClaimFile-ActivitiesLV-' + i + '-Complete') : '']
    }))) : '<div class="empty">No activities.</div>') + (cl ? body(nav('#/claim/' + id + '/activity', 'New Activity', 'ClaimFile-Activities-New')) : ''), true)
    return o
  }

  // ======================================================================= generic form screens
  function pick(list, label) { return list }
  function fldp(P, label, path, o) { return H.fld('xf', label, path, P, o) }
  function expOpts(c, filter) { return c.exposures.filter(filter || function () { return true }).map(function (e) { return String(e.n) }) }
  function claimBack(c) { return '#/claim/' + c.id }
  function billBack(p) { return '#/billing/' + p.id }
  function polOfClaim(c) { return find(db().policies, c.pol) }

  var SC = {}
  // ---- claims
  SC.reopen = { kind: 'claim', title: 'Reopen Claim', P: 'ReopenClaim-ReopenClaimScreen-ReopenClaimDV', S: 'ReopenClaim', panel: 'Reopen', ok: function () { return role() === 'Claims Supervisor' }, deny: 'Only a Claims Supervisor can reopen a closed claim.',
    init: function () { return { reason: '', explanation: '', exposure: '1', reserve: '' } },
    info: function (c) { return H.panel('Closed claim', kv([['Claim', esc(c.number)], ['Status', pill(c.status)], ['Times reopened', (c.reopened || []).length + ' of ' + CX.REOPEN_MAX], ['Closed on', IC.fmtDate(CX.closedOn(c) || '') || 'unknown'], ['Total paid', money(IC.claimTotals(c).paid)]]) + (c.exposures.length ? tbl('ReopenClaim-ExposuresLV', ['#', 'Type', 'Paid', 'Reserve', 'Status'], c.exposures.map(function (e) { return [e.n, esc(e.type), money(e.paid), money(e.reserve), pill(e.status)] }), [2, 3]) : '')) },
    fields: function (c, P) { return fldp(P, 'Reopen Reason', 'reason', { req: 1, type: 'select', options: CX.REOPEN_REASONS }) + fldp(P, 'Explanation', 'explanation', { req: 1, type: 'area' }) + (c.exposures.length ? fldp(P, 'Exposure to Reopen', 'exposure', { req: 1, type: 'select', options: expOpts(c) }) + fldp(P, 'Additional Reserve ($)', 'reserve', { req: 1 }) + hint('The chosen exposure opens again with the reserve reset to the amount paid plus the additional reserve. The other exposures stay closed.') : '') },
    check: function (c, f) { return CX.reopenCheck(c, f, role()) }, apply: function (c, f) { CX.reopen(c, f, who()); var r = c.reopened[c.reopened.length - 1], ex = r.exp && c.exposures.filter(function (x) { return x.n === r.exp })[0]; return ['Claim ' + c.number + ' was reopened (' + c.reopened.length + ' of ' + CX.REOPEN_MAX + ').' + (ex ? ' Exposure ' + ex.n + ' is open with a reserve of ' + money(ex.reserve) + '.' : '')] } }
  SC.siu = { kind: 'claim', title: 'Refer to SIU', P: 'SIUReferral-SIUReferralScreen-SIUReferralDV', S: 'SIUReferral', panel: 'Referral', ok: isCl, deny: 'Only an Adjuster or a Claims Supervisor can refer a claim to SIU.',
    init: function () { return { reason: '', desc: '' } },
    info: function (c) { var ind = CX.siuIndicators(c); return H.panel('Red flags found', ind.length ? '<ul style="margin:0;padding-left:18px">' + ind.map(function (x) { return '<li>' + esc(x) + '</li>' }).join('') + '</ul>' : '<div class="empty">No automatic red flags.</div>') },
    fields: function (c, P) { return fldp(P, 'Referral Reason', 'reason', { req: 1, type: 'select', options: CX.SIU_REASONS }) + fldp(P, 'Description', 'desc', { req: 1, type: 'area' }) + hint('While the referral is open, payments on this claim are blocked and the claim cannot be closed.') },
    check: function (c, f) { return CX.siuReferCheck(c, f, role()) }, apply: function (c, f) { CX.siuRefer(c, f, who()); return ['Claim ' + c.number + ' was referred to SIU. Payments are blocked.'] } }
  SC.siudecide = { kind: 'claim', title: 'Decide SIU Referral', P: 'SIUDecision-SIUDecisionScreen-SIUDecisionDV', S: 'SIUDecision', panel: 'Decision', ok: function () { return role() === 'Claims Supervisor' || role() === 'Administrator' }, deny: 'Only a Claims Supervisor or an Administrator can decide an SIU referral.',
    init: function () { return { decision: '', note: '' } },
    info: function (c) { return c.siu ? H.panel('Referral', kv([['Status', pill(c.siu.status)], ['Reason', esc(c.siu.reason)], ['Referred by', esc(c.siu.by)], ['Description', esc(c.siu.desc)]])) : '' },
    fields: function (c, P) { return fldp(P, 'Decision', 'decision', { req: 1, type: 'radio', options: CX.SIU_DECISIONS }) + fldp(P, 'Decision Note', 'note', { req: 1, type: 'area' }) + hint('Cleared: payments are allowed again. Confirmed: payments waiting for approval are rejected and payments stay blocked.') },
    check: function (c, f) { return CX.siuDecideCheck(c, f, role(), who()) }, apply: function (c, f) { CX.siuDecide(c, f, who()); return ['The SIU referral of ' + c.number + ' was ' + f.decision.toLowerCase() + '.'] } }
  SC.subro = { kind: 'claim', title: 'Open Subrogation', P: 'Subrogation-SubrogationScreen-SubrogationDV', S: 'Subrogation', panel: 'Recovery file', ok: isCl, deny: 'Only an Adjuster or a Claims Supervisor can open a subrogation file.',
    init: function () { return { party: '', insurer: '', basis: '', target: '' } },
    info: function (c) { return H.panel('Paid on the claim', kv([['Gross paid', money(CX.totals(c).grossPaid)], ['Net paid', money(IC.claimTotals(c).paid)]])) },
    fields: function (c, P) { return fldp(P, 'Responsible Party', 'party', { req: 1 }) + fldp(P, 'Party Insurer', 'insurer') + fldp(P, 'Basis of Recovery', 'basis', { req: 1, type: 'select', options: CX.SUBRO_BASES }) + fldp(P, 'Target Amount ($)', 'target', { req: 1 }) + hint('The target cannot exceed the gross amount paid (net payments plus the deductible applied).') },
    check: function (c, f) { return CX.subroFlagCheck(c, f, role()) }, apply: function (c, f) { CX.subroFlag(c, f, who()); return ['A subrogation file was opened against ' + c.subro.party + ' with a target of ' + money(c.subro.target) + '.'] } }
  SC.recovery = { kind: 'claim', title: 'Record Recovery', P: 'Recovery-RecoveryScreen-RecoveryDV', S: 'Recovery', panel: 'Recovery', ok: isCl, deny: 'Only an Adjuster or a Claims Supervisor can record a recovery.',
    init: function () { return { amount: '', method: '', ref: '', date: IC.fmtDate(IC.today()) } },
    info: function (c) { var s = c.subro; return s ? H.panel('Subrogation', kv([['Status', pill(s.status)], ['Target', money(s.target)], ['Recovered', money(s.recovered)], ['Outstanding target', money(Math.max(0, s.target - s.recovered))]])) : '' },
    fields: function (c, P) { return fldp(P, 'Recovery Amount ($)', 'amount', { req: 1 }) + fldp(P, 'Method', 'method', { req: 1, type: 'select', options: CX.SUBRO_METHODS }) + fldp(P, 'Reference', 'ref', { ph: 'check # or award #' }) + fldp(P, 'Date Received', 'date', { req: 1, ph: 'MM/DD/YYYY' }) },
    check: function (c, f) { return CX.subroRecoverCheck(c, f, role()) }, apply: function (c, f) { CX.subroRecover(c, f, who()); return ['Recovery recorded. Recovered ' + money(c.subro.recovered) + ' of ' + money(c.subro.target) + ', status ' + c.subro.status + '. Net incurred is now ' + money(CX.totals(c).netIncurred) + '.'] } }
  SC.subroclose = { kind: 'claim', title: 'Close Subrogation File', P: 'SubrogationClose-SubrogationCloseScreen-SubrogationCloseDV', S: 'SubrogationClose', panel: 'Close', ok: isCl, deny: 'Only an Adjuster or a Claims Supervisor can close a subrogation file.',
    init: function () { return { reason: '' } },
    info: function (c) { var s = c.subro; return s ? H.panel('Subrogation', kv([['Status', pill(s.status)], ['Target', money(s.target)], ['Recovered', money(s.recovered)]])) : '' },
    fields: function (c, P) { return fldp(P, 'Close Reason', 'reason', { req: 1, type: 'select', options: CX.SUBRO_CLOSE }) + hint('Closing for less than the target needs a Claims Supervisor.') },
    check: function (c, f) { return CX.subroCloseCheck(c, f, role()) }, apply: function (c, f) { CX.subroClose(c, f, who()); return ['The subrogation file was closed (' + f.reason + ').'] } }
  SC.salvage = { kind: 'claim', title: 'Record Salvage', P: 'Salvage-SalvageScreen-SalvageDV', S: 'Salvage', panel: 'Salvage item', ok: isCl, deny: 'Only an Adjuster or a Claims Supervisor can record salvage.',
    init: function (c) { return { exposure: '', desc: '', est: '' } },
    info: function (c) { return H.panel('Exposures', tbl('Salvage-ExposuresLV', ['#', 'Type', 'Paid', 'Property loss'], c.exposures.map(function (e) { return [e.n, esc(e.type), money(e.paid), CX.isProperty(e) ? 'Yes' : 'No'] }), [2]), true) },
    fields: function (c, P) { return fldp(P, 'Exposure', 'exposure', { req: 1, type: 'select', options: expOpts(c) }) + fldp(P, 'Description', 'desc', { req: 1 }) + fldp(P, 'Estimated Value ($)', 'est', { req: 1 }) },
    check: function (c, f) { return CX.salvageAddCheck(c, f, role()) }, apply: function (c, f) { CX.salvageAdd(c, f, who()); return ['Salvage was recorded on exposure ' + f.exposure + '.'] } }
  SC.sale = { kind: 'claim', title: 'Record Salvage Sale', P: 'SalvageSale-SalvageSaleScreen-SalvageSaleDV', S: 'SalvageSale', panel: 'Sale', ok: isCl, deny: 'Only an Adjuster or a Claims Supervisor can record a salvage sale.',
    init: function () { return { amount: '', buyer: '', date: IC.fmtDate(IC.today()) } },
    info: function (c, item) { var s = (c.salvage || []).filter(function (x) { return String(x.id) === String(item) })[0], e = s && c.exposures.filter(function (x) { return x.n === s.exp })[0]; return s ? H.panel('Salvage item', kv([['Description', esc(s.desc)], ['Estimated value', money(s.est)], ['Exposure', s.exp + (e ? ' (paid ' + money(e.paid) + ')' : '')], ['Status', pill(s.status)]])) : '' },
    fields: function (c, P) { return fldp(P, 'Amount Received ($)', 'amount', { req: 1 }) + fldp(P, 'Buyer', 'buyer', { req: 1 }) + fldp(P, 'Date Received', 'date', { req: 1, ph: 'MM/DD/YYYY' }) + hint('The amount received reduces the net paid. It cannot be more than was paid on the exposure.') },
    check: function (c, f, item) { var s = (c.salvage || []).filter(function (x) { return String(x.id) === String(item) })[0]; return CX.salvageSaleCheck(c, s, f, role()) },
    apply: function (c, f, item) { var s = (c.salvage || []).filter(function (x) { return String(x.id) === String(item) })[0]; CX.salvageSale(c, s, f, who()); return ['Salvage sold for ' + money(s.received) + '. Net paid is now ' + money(CX.totals(c).netPaid) + '.'] } }
  SC.litigation = { kind: 'claim', title: 'Flag Litigation', P: 'Litigation-LitigationScreen-LitigationDV', S: 'Litigation', panel: 'Lawsuit', ok: isCl, deny: 'Only an Adjuster or a Claims Supervisor can flag litigation.',
    init: function () { return { attorney: '', caseNo: '', court: '', legal: '0.00' } },
    info: function (c) { var at = (c.vendors || []).filter(function (a) { return a.type === 'Attorney' && a.status === 'Active' }); return at.length ? H.panel('Attorneys assigned to this claim', '<ul style="margin:0;padding-left:18px">' + at.map(function (a) { return '<li>' + esc(a.name) + '</li>' }).join('') + '</ul>') : '' },
    fields: function (c, P) { return fldp(P, 'Defense Attorney', 'attorney', { req: 1 }) + fldp(P, 'Case Number', 'caseNo', { req: 1, ph: 'CV-2026-1234' }) + fldp(P, 'Court', 'court') + fldp(P, 'Legal Reserve ($)', 'legal', { req: 1 }) + hint('Your reserve authority: ' + money(IC.RESERVE_LIMIT[role()] || 0) + '. The claim is flagged for supervisor review and cannot be closed while litigation is active.') },
    check: function (c, f) { return CX.litFlagCheck(c, f, role()) }, apply: function (c, f) { CX.litFlag(c, f, who()); return ['Litigation was flagged on ' + c.number + ' (case ' + c.lit.caseNo + ').'] } }
  SC.legal = { kind: 'claim', title: 'Change Legal Reserve', P: 'LegalReserve-LegalReserveScreen-LegalReserveDV', S: 'LegalReserve', panel: 'Legal reserve', ok: isCl, deny: 'Only an Adjuster or a Claims Supervisor can change the legal reserve.',
    init: function (c) { return { legal: c.lit ? c.lit.legalReserve.toFixed(2) : '' } },
    info: function (c) { return c.lit ? H.panel('Litigation', kv([['Case', esc(c.lit.caseNo)], ['Current legal reserve', money(c.lit.legalReserve)]])) : '' },
    fields: function (c, P) { return fldp(P, 'Legal Reserve ($)', 'legal', { req: 1 }) + hint('Your reserve authority: ' + money(IC.RESERVE_LIMIT[role()] || 0) + '.') },
    check: function (c, f) { return CX.litReserveCheck(c, f, role()) }, apply: function (c, f) { CX.litReserve(c, f, who()); return ['The legal reserve is now ' + money(c.lit.legalReserve) + '.'] } }
  SC.settlement = { kind: 'claim', title: 'Request Litigation Settlement', P: 'Settlement-SettlementScreen-SettlementDV', S: 'Settlement', panel: 'Settlement', ok: isCl, deny: 'Only an Adjuster or a Claims Supervisor can request a settlement.',
    init: function () { return { amount: '', basis: '' } },
    info: function (c) { return c.lit ? H.panel('Litigation', kv([['Case', esc(c.lit.caseNo)], ['Legal reserve', money(c.lit.legalReserve)]])) : '' },
    fields: function (c, P) { return fldp(P, 'Settlement Amount ($)', 'amount', { req: 1 }) + fldp(P, 'Settlement Basis', 'basis', { req: 1, type: 'area' }) + hint('An Adjuster request above ' + money(CX.LIT_THRESHOLD) + ' waits for a Claims Supervisor. A Supervisor can approve up to ' + money(CX.LIT_MAX) + '.') },
    check: function (c, f) { return CX.litSettleCheck(c, f, role()) }, apply: function (c, f) { var s = CX.litSettle(c, f, role(), who()); return [s.status === 'Approved' ? 'The settlement of ' + money(s.amount) + ' was approved. The litigation is settled.' : 'The settlement of ' + money(s.amount) + ' is waiting for Claims Supervisor approval.'] } }
  SC.litdecide = { kind: 'claim', title: 'Decide Litigation Settlement', P: 'SettlementDecision-SettlementDecisionScreen-SettlementDecisionDV', S: 'SettlementDecision', panel: 'Decision', ok: function () { return role() === 'Claims Supervisor' }, deny: 'Only a Claims Supervisor can approve or reject a settlement.',
    init: function () { return { decision: '', note: '' } },
    info: function (c) { var s = CX.litPending(c); return s ? H.panel('Settlement waiting for approval', kv([['Amount', money(s.amount)], ['Requested by', esc(s.by)], ['Basis', esc(s.basis)]])) : '<div class="gw-valres warn"><div class="hd">Nothing to decide</div><ul><li>No settlement is waiting for approval.</li></ul></div>' },
    fields: function (c, P) { return fldp(P, 'Decision', 'decision', { req: 1, type: 'radio', options: ['Approve', 'Reject'] }) + fldp(P, 'Note', 'note', { type: 'area' }) + hint('A reason is required to reject.') },
    check: function (c, f) { return CX.litDecideCheck(c, f, role()) }, apply: function (c, f) { var s = CX.litDecide(c, f, who()); return ['The settlement of ' + money(s.amount) + ' was ' + s.status.toLowerCase() + '.'] } }
  SC.vendor = { kind: 'claim', title: 'Assign Vendor', P: 'Vendor-VendorScreen-VendorDV', S: 'Vendor', panel: 'Vendor', ok: isCl, deny: 'Only an Adjuster or a Claims Supervisor can assign a vendor.',
    init: function () { return { vendorId: '', exposure: '', note: '' } },
    info: function (c) { return H.panel('Approved vendor list', tbl('Vendor-ListLV', ['ID', 'Vendor', 'Type', 'Status', 'W-9'], CX.VENDORS.map(function (v) { return [v.id, esc(v.name), esc(v.type), pill(v.status), v.w9 ? 'On file' : 'Missing'] })), true) },
    fields: function (c, P) { return fldp(P, 'Vendor ID', 'vendorId', { req: 1, type: 'select', options: CX.VENDORS.map(function (v) { return v.id }) }) + fldp(P, 'Exposure', 'exposure', { type: 'select', options: expOpts(c) }) + fldp(P, 'Note', 'note') + hint('Leave Exposure empty to assign the vendor to the whole claim.') },
    check: function (c, f) { return CX.vendorCheck(c, f, role()) }, apply: function (c, f) { var a = CX.vendorAdd(c, f, who()); return ['Vendor ' + a.name + ' was assigned to ' + c.number + '.'] } }
  SC.activity = { kind: 'claim', title: 'New Activity', P: 'Activity-ActivityScreen-ActivityDV', S: 'Activity', panel: 'Activity', ok: isCl, deny: 'Only an Adjuster or a Claims Supervisor can create an activity.',
    init: function () { return { subject: '', due: IC.fmtDate(IC.addDays(IC.today(), 7)), owner: 'Adjuster', priority: 'Normal' } },
    info: function () { return '' },
    fields: function (c, P) { return fldp(P, 'Subject', 'subject', { req: 1 }) + fldp(P, 'Due Date', 'due', { req: 1, ph: 'MM/DD/YYYY' }) + fldp(P, 'Assigned To', 'owner', { req: 1, type: 'select', options: CX.ACT_OWNERS }) + fldp(P, 'Priority', 'priority', { req: 1, type: 'select', options: CX.ACT_PRIORITY }) },
    check: function (c, f) { return CX.activityCheck(c, f, role()) }, apply: function (c, f) { var a = CX.activityAdd(c, f, who()); return ['Activity "' + a.subject + '" was created for the ' + a.owner + '.'] } }

  // ---- billing
  function clerk() { return role() === 'Billing Clerk' }
  SC.writeoff = { kind: 'bill', title: 'Write Off Balance', P: 'WriteOff-WriteOffScreen-WriteOffDV', S: 'WriteOff', panel: 'Write-off', ok: function () { return !!CX.WRITEOFF_LIMIT[role()] }, deny: 'Only a Billing Clerk or an Administrator can write off a balance.',
    init: function (p) { return { amount: '', reason: '' } },
    info: function (p) { var asOf = IC.billingDate(); return H.panel('Account', kv([['Past-due balance', money(CX.writeOffBase(p, asOf)), 'WriteOff-PastDue'], ['In collections', CX.inCollections(p) ? 'Yes' : 'No'], ['Your write-off authority', money(CX.WRITEOFF_LIMIT[role()] || 0), 'WriteOff-Limit'], ['Already written off', money(CX.writtenOff(p))]])) },
    fields: function (p, P) { return fldp(P, 'Write-off Amount ($)', 'amount', { req: 1 }) + fldp(P, 'Reason', 'reason', { req: 1, type: 'select', options: CX.WRITEOFF_REASONS }) + hint('A Billing Clerk writes off up to ' + money(CX.WRITEOFF_LIMIT['Billing Clerk']) + '; an Administrator up to ' + money(CX.WRITEOFF_LIMIT.Administrator) + '. Larger balances go to collections.') },
    check: function (p, f) { return CX.writeOffCheck(p, f, role(), IC.billingDate()) }, apply: function (p, f) { var w = CX.writeOff(p, f, who(), IC.billingDate(), role()); return ['A write-off of ' + money(w.amount) + ' was recorded (' + w.reason + ').'] } }
  SC.disb = { kind: 'bill', title: 'New Disbursement', P: 'Disbursement-DisbursementScreen-DisbursementDV', S: 'Disbursement', panel: 'Refund check', ok: clerk, deny: 'Only a Billing Clerk can create a disbursement.',
    init: function (p) { var a = CX.disbAvailable(p, IC.billingDate()); return { amount: a > 0 ? a.toFixed(2) : '', payee: '', method: '', reason: '' } },
    info: function (p) { var asOf = IC.billingDate(), v = IC.billingView(p, asOf); return H.panel('Credit balance', kv([['Credit balance', money(v.credit), 'Disbursement-Credit'], ['Waiting for approval', money(CX.disbPending(p))], ['Available', money(CX.disbAvailable(p, asOf)), 'Disbursement-Available']])) },
    fields: function (p, P) { return fldp(P, 'Amount ($)', 'amount', { req: 1 }) + fldp(P, 'Payee', 'payee', { req: 1 }) + fldp(P, 'Method', 'method', { req: 1, type: 'select', options: CX.DISB_METHODS }) + fldp(P, 'Reason', 'reason', { req: 1, type: 'select', options: CX.DISB_REASONS }) + hint('At least ' + money(CX.DISB_MIN) + '. Above ' + money(CX.DISB_THRESHOLD) + ' an Administrator must approve it.') },
    check: function (p, f) { return CX.disbCheck(p, f, role(), IC.billingDate()) }, apply: function (p, f) { var d = CX.disbCreate(p, f, who(), IC.billingDate()); return [d.status === 'Issued' ? 'Disbursement #' + d.id + ' of ' + money(d.amount) + ' was issued (' + d.ref + ').' : 'Disbursement #' + d.id + ' of ' + money(d.amount) + ' waits for Administrator approval.'] } }
  SC.disbdecide = { kind: 'bill', title: 'Decide Disbursement', P: 'DisbursementDecision-DisbursementDecisionScreen-DisbursementDecisionDV', S: 'DisbursementDecision', panel: 'Decision', ok: function () { return role() === 'Administrator' }, deny: 'Only an Administrator can approve or reject a disbursement.',
    init: function () { return { decision: '', note: '' } },
    info: function (p, item) { var d = (p.billing.disb || []).filter(function (x) { return String(x.id) === String(item) })[0]; return d ? H.panel('Disbursement #' + d.id, kv([['Amount', money(d.amount)], ['Payee', esc(d.payee)], ['Method', d.method], ['Reason', esc(d.reason)], ['Created by', esc(d.by)], ['Status', pill(d.status)]])) : '' },
    fields: function (p, P) { return fldp(P, 'Decision', 'decision', { req: 1, type: 'radio', options: ['Approve', 'Reject'] }) + fldp(P, 'Reason', 'note') + hint('A reason of at least 5 characters is required to reject.') },
    check: function (p, f, item) { var d = (p.billing.disb || []).filter(function (x) { return String(x.id) === String(item) })[0]; if (f.decision !== 'Approve' && f.decision !== 'Reject') return [{ path: 'decision', msg: 'Decision is required.' }]; return CX.disbDecideCheck(p, d, f.decision === 'Approve', f.note, role(), who(), IC.billingDate()).map(function (m) { return { path: f.decision === 'Reject' ? 'note' : 'decision', msg: m } }) },
    apply: function (p, f, item) { var d = (p.billing.disb || []).filter(function (x) { return String(x.id) === String(item) })[0]; CX.disbDecide(p, d, f.decision === 'Approve', f.note, who(), IC.billingDate()); return ['Disbursement #' + d.id + ' was ' + d.status.toLowerCase() + '.'] } }
  SC.disbvoid = { kind: 'bill', title: 'Void Disbursement', P: 'DisbursementVoid-DisbursementVoidScreen-DisbursementVoidDV', S: 'DisbursementVoid', panel: 'Void', ok: function () { return clerk() || role() === 'Administrator' }, deny: 'Only a Billing Clerk or an Administrator can void a disbursement.',
    init: function () { return { reason: '' } },
    info: function (p, item) { var d = (p.billing.disb || []).filter(function (x) { return String(x.id) === String(item) })[0]; return d ? H.panel('Disbursement #' + d.id, kv([['Amount', money(d.amount)], ['Payee', esc(d.payee)], ['Reference', esc(d.ref || '')], ['Issued on', IC.fmtDate(d.issuedOn || d.date)], ['Status', pill(d.status)]])) : '' },
    fields: function (p, P) { return fldp(P, 'Void Reason', 'reason', { req: 1 }) + hint('A Billing Clerk can void only on the day of issue. The credit returns to the account.') },
    check: function (p, f, item) { var d = (p.billing.disb || []).filter(function (x) { return String(x.id) === String(item) })[0]; return CX.disbVoidCheck(p, d, f.reason, role(), IC.billingDate()).map(function (m) { return { path: 'reason', msg: m } }) },
    apply: function (p, f, item) { var d = (p.billing.disb || []).filter(function (x) { return String(x.id) === String(item) })[0]; CX.disbVoid(p, d, f.reason, who(), IC.billingDate()); return ['Disbursement #' + d.id + ' was voided. The credit of ' + money(d.amount) + ' is back on the account.'] } }
  SC.collect = { kind: 'bill', title: 'Send to Collections', P: 'Collections-CollectionsScreen-CollectionsDV', S: 'Collections', panel: 'Agency', ok: clerk, deny: 'Only a Billing Clerk can send an account to collections.',
    init: function () { return { agency: '' } },
    info: function (p) { var el = CX.collEligible(p, IC.billingDate()); return H.panel('Eligibility', kv([['Balance', money(el.balance), 'Collections-Balance'], ['Days past due', el.days + (el.canceled ? ' (since cancellation)' : ''), 'Collections-Days'], ['Rule', 'at least ' + CX.COLL_DAYS + ' days and ' + money(CX.COLL_MIN)], ['Eligible', el.ok ? 'Yes' : 'No: ' + esc(el.msg), 'Collections-Eligible']])) },
    fields: function (p, P) { return fldp(P, 'Collection Agency', 'agency', { req: 1, type: 'select', options: CX.COLL_AGENCIES }) },
    check: function (p, f) { return CX.collSendCheck(p, f, role(), IC.billingDate()) }, apply: function (p, f) { var c = CX.collSend(p, f, who(), IC.billingDate()); return ['The account was sent to ' + c.agency + ' with a balance of ' + money(c.balance) + '.'] } }
  SC.recall = { kind: 'bill', title: 'Recall from Collections', P: 'CollectionsRecall-CollectionsRecallScreen-CollectionsRecallDV', S: 'CollectionsRecall', panel: 'Recall', ok: function () { return clerk() || role() === 'Administrator' }, deny: 'Only a Billing Clerk or an Administrator can recall an account from collections.',
    init: function () { return { reason: '' } },
    info: function (p) { var c = p.billing.collections; return c ? H.panel('Collections', kv([['Status', pill(c.status)], ['Agency', esc(c.agency)], ['Sent', IC.fmtDate(c.sentOn)], ['Balance at referral', money(c.balance)], ['Balance now', money(CX.collBalance(p, IC.billingDate()))]])) : '' },
    fields: function (p, P) { return fldp(P, 'Recall Reason', 'reason', { req: 1, type: 'select', options: CX.COLL_RECALL }) + hint('Paid in full needs a balance of 0.00.') },
    check: function (p, f) { return CX.collRecallCheck(p, f, role(), IC.billingDate()) }, apply: function (p, f) { CX.collRecall(p, f, who(), IC.billingDate()); return ['The account was recalled from collections (' + f.reason + ').'] } }
  SC.plan = { kind: 'bill', title: 'Change Payment Plan', P: 'PlanChange-PlanChangeScreen-PlanChangeDV', S: 'PlanChange', panel: 'New plan', ok: clerk, deny: 'Only a Billing Clerk can change the payment plan.',
    init: function () { return { plan: '' } },
    info: function (p) {
      var f = X.forms.xf || {}, pv = f.plan && f.plan !== p.billing.plan ? CX.planPreview(p, f.plan, IC.billingDate()) : null
      return H.panel('Current plan', kv([['Plan', esc(p.billing.plan), 'PlanChange-Current'], ['Plan changes this term', String((p.billing.planChanges || []).length)], ['Fee for the next change', money(CX.planFee(p)), 'PlanChange-Fee']])) +
        (pv ? H.panel('New schedule preview (' + esc(pv.plan) + ')', tbl('PlanChange-PreviewLV', ['#', 'Description', 'Due', 'Premium', 'Fee', 'Amount'], pv.added.map(function (i) { return [i.n, esc(i.label), IC.fmtDate(i.due), money(i.premium), money(i.fee), money(i.amount)] }), [3, 4, 5]) + hint(pv.removed + ' unbilled invoice(s) with ' + money(pv.total) + ' of premium are replaced. Invoices already billed or paid stay as they are.'), true) : '')
    },
    fields: function (p, P) { return fldp(P, 'New Payment Plan', 'plan', { req: 1, type: 'select', options: IC.PLANS.filter(function (x) { return x !== p.billing.plan }), refresh: true }) + hint('The first change of a term is free; every later change costs ' + money(CX.PLAN_FEE) + '.') },
    check: function (p, f) { return CX.planCheck(p, f, role(), IC.billingDate()) }, apply: function (p, f) { var ch = CX.planChange(p, f, who(), IC.billingDate()); return ['The payment plan changed from ' + ch.from + ' to ' + ch.to + '. ' + money(ch.rescheduled) + ' was rescheduled into ' + ch.invoices + ' invoice(s)' + (ch.fee ? ', fee ' + money(ch.fee) + '.' : ', no fee.')] } }

  var CLAIM_KINDS = ['reopen', 'siu', 'siudecide', 'subro', 'recovery', 'subroclose', 'salvage', 'sale', 'litigation', 'legal', 'settlement', 'litdecide', 'vendor', 'activity']
  var BILL_KINDS = ['writeoff', 'disb', 'disbdecide', 'disbvoid', 'collect', 'recall', 'plan']

  function ent(kind, id) { return kind === 'claim' ? find(db().claims, id) : find(db().policies, id) }
  function screenPage(S, e, item) {
    var isC = S.kind === 'claim', num = e.number
    var side = isC ? H.claimSide('') + H.sideLinks('This claim', [['Summary', '#/claim/' + e.id]], '') : H.billSide(e.id)
    var section = isC ? 'claim' : 'billing'
    if (!S.ok()) return H.page(section, S.title, '', side, '', '<div class="gw-valres"><div class="hd">Access denied</div><ul><li>' + esc(S.deny) + ' Your role: ' + esc(role()) + '.</li></ul></div>')
    if (!X.forms.xf) X.forms.xf = S.init(e, item)
    var tb = H.btn('x-submit', 'Submit', 'primary', S.S + '-Submit') + H.btn('x-cancel', 'Cancel', '', S.S + '-Cancel')
    return H.page(section, S.title + ' - ' + num, '', side, tb, S.info(e, item) + H.panel(S.panel, S.fields(e, S.P)))
  }
  // route: h = ['claim', id, kind, item] or ['billing', id, kind, item]; returns html or null
  X.route = function (h) {
    var kind = h[2], S = SC[kind]
    if (!S) return null
    if (h[0] === 'claim' && CLAIM_KINDS.indexOf(kind) === -1) return null
    if (h[0] === 'billing' && BILL_KINDS.indexOf(kind) === -1) return null
    var e = ent(S.kind, h[1])
    if (!e) return H.notFound(S.kind === 'claim' ? 'Claim ' + h[1] : 'Billing account ' + h[1])
    return screenPage(S, e, h[3])
  }
  function submit() {
    var h = hashParts(), S = SC[h[2]], e = ent(S.kind, h[1]), F = X.forms.xf || {}, errs = S.check(e, F, h[3])
    if (errs.length) { H.markErrors('xf', errs); H.say('err', errs.map(function (x) { return x.msg })); H.render(); return }
    var msgs = S.apply(e, F, h[3])
    H.say('info', msgs); H.go(S.kind === 'claim' ? claimBack(e) : billBack(e))
  }

  // ======================================================================= click handler hook (returns true when handled)
  X.act = function (act, el) {
    var h = hashParts(), c, p
    switch (act) {
      case 'x-submit': submit(); return true
      case 'x-cancel': H.go(h[0] === 'claim' ? '#/claim/' + h[1] : '#/billing/' + h[1]); return true
      case 'claim-reopen': H.closeMenu(); H.go('#/claim/' + h[1] + '/reopen'); return true
      case 'pay-approve':
        c = find(db().claims, h[1]); var b = CX.approveBlock(c)
        if (b) { H.say('err', [b]); H.render(); return true }
        return false
      case 'x-subro-demand': c = find(db().claims, h[1]); var m = CX.subroDemand(c, who()); H.say(m ? 'err' : 'info', [m || 'The demand was sent. The subrogation file is In Recovery.']); H.render(); return true
      case 'x-lit-dismiss':
        c = find(db().claims, h[1]); var le = CX.litDismissCheck(c, role())
        if (le.length) { H.say('err', le); H.render(); return true }
        CX.litDismiss(c, who()); H.say('info', ['Litigation was dismissed.']); H.render(); return true
      case 'x-vendor-release':
        c = find(db().claims, h[1]); var a = CX.vendorAssign(c, el.getAttribute('data-id')), ve = CX.vendorReleaseCheck(c, a, role())
        if (ve.length) { H.say('err', ve); H.render(); return true }
        CX.vendorRelease(c, a, who()); H.say('info', ['Vendor ' + a.name + ' was released.']); H.render(); return true
      case 'x-act-done':
        c = find(db().claims, h[1]); var ac = (c.activities || []).filter(function (x) { return String(x.id) === el.getAttribute('data-id') })[0], ae = CX.activityDoneCheck(c, ac, role())
        if (ae.length) { H.say('err', ae); H.render(); return true }
        CX.activityDone(c, ac, who()); H.say('info', ['Activity "' + ac.subject + '" was completed.']); H.render(); return true
    }
    return false
  }

  // ======================================================================= billing account hooks
  X.billMenu = function (p) {
    var cl = clerk(), r = role(), v = IC.billingView(p, IC.billingDate()), o = ''
    function item(ok, href, label, id) { o += ok ? '<a data-nav="#/billing/' + p.id + '/' + href + '" id="BillingAccount-Actions-' + id + '">' + label + '</a>' : '<a class="off">' + label + '</a>' }
    item(!!CX.WRITEOFF_LIMIT[r], 'writeoff', 'Write Off Balance', 'WriteOff')
    item(cl, 'disb', 'New Disbursement', 'Disbursement')
    if (CX.inCollections(p)) item(cl || r === 'Administrator', 'recall', 'Recall from Collections', 'Recall'); else item(cl, 'collect', 'Send to Collections', 'Collections')
    item(cl, 'plan', 'Change Payment Plan', 'PlanChange')
    return o
  }
  X.billBanner = function (p) {
    var co = p.billing.collections
    if (co && co.status === 'In Collections') return '<div class="gw-valres warn" id="BillingAccount-CollectionsBanner"><div class="hd">In collections</div><ul><li>Sent to ' + esc(co.agency) + ' on ' + IC.fmtDate(co.sentOn) + ' with a balance of ' + money(co.balance) + '. Payments received now are flagged for the agency.</li></ul></div>'
    return ''
  }
  X.billPanels = function (p, v) {
    var asOf = IC.billingDate(), b = p.billing, o = '', cm = CX.commission(p, asOf), r = role(), cl = clerk()
    // commission statement
    o += H.panel('Commission Statement', body(kv([['Producer', esc(cm.producer), 'BillingAccount-Commission-Producer'], ['Product', esc(cm.product)], ['Commission rate', (cm.rate * 100).toFixed(2).replace(/\.?0+$/, '') + '%', 'BillingAccount-Commission-Rate'], ['Commission earned', money(cm.earned), 'BillingAccount-Commission-Earned']].concat(cm.canceled ? [['Chargeback on cancellation', money(-cm.chargeback), 'BillingAccount-Commission-Chargeback'], ['Net commission', money(cm.net), 'BillingAccount-Commission-Net']] : [['Net commission', money(cm.net), 'BillingAccount-Commission-Net']]))) +
      tbl('BillingAccount-CommissionLV', ['Invoice', 'Description', 'Premium', 'Paid', 'Commission at 100%', 'Commission earned'], cm.lines.map(function (l) { return [l.n, esc(l.label), money(l.premium), l.paidPct + '%', money(l.full), money(l.earned)] }), [2, 3, 4, 5]) +
      simp('commission is earned in proportion to the share of each invoice that is paid; it is reversed on the unearned premium when the policy is canceled (never more than was earned).'), true)
    // write-offs
    var w = b.writeoffs || []
    if (w.length) o += H.panel('Write-offs (' + w.length + ')', tbl('BillingAccount-WriteOffsLV', ['#', 'Date', 'Amount', 'Reason', 'By'], w.map(function (x) { return [x.id, IC.fmtDate(x.date), money(x.amount), esc(x.reason), esc(x.by)] }), [2]), true)
    // disbursements
    var d = b.disb || []
    o += H.panel('Disbursements (' + d.length + ')', d.length ? tbl('BillingAccount-DisbursementsLV', ['#', 'Date', 'Payee', 'Method', 'Reason', 'Amount', 'Status', 'Reference', ''], d.map(function (x, i) {
      var act = ''
      if (x.status === 'Pending Approval' && r === 'Administrator') act = nav('#/billing/' + p.id + '/disbdecide/' + x.id, 'Decide', 'BillingAccount-DisbursementsLV-' + i + '-Decide')
      if (x.status === 'Issued' && (cl || r === 'Administrator')) act = nav('#/billing/' + p.id + '/disbvoid/' + x.id, 'Void', 'BillingAccount-DisbursementsLV-' + i + '-Void')
      return [x.id, IC.fmtDate(x.date), esc(x.payee), x.method, esc(x.reason), money(x.amount), pill(x.status), esc(x.ref || ''), act]
    }), [5]) + simp('a disbursement above ' + money(CX.DISB_THRESHOLD) + ' needs the Administrator; the credit waits (is reserved) until it is decided.') : '<div class="empty">No disbursements.</div>', true)
    // collections
    var co = b.collections, el = CX.collEligible(p, asOf)
    o += H.panel('Collections', body(kv([['Status', co ? pill(co.status) : 'Not in collections', 'BillingAccount-Collections-Status'], ['Agency', co ? esc(co.agency) : '-'], ['Eligible to send', co && co.status === 'In Collections' ? 'Already sent' : (el.ok ? 'Yes' : 'No: ' + esc(el.msg)), 'BillingAccount-Collections-Eligible']]) +
      (co && co.history ? tbl('BillingAccount-CollectionsLV', ['Date', 'Event'], co.history.map(function (x) { return [IC.fmtDate(x.d), esc(x.what)] })) : '')) + simp('an account can be sent after ' + CX.COLL_DAYS + ' days past due (or ' + CX.COLL_DAYS + ' days after cancellation) with a balance of at least ' + money(CX.COLL_MIN) + '.'), true)
    // plan changes
    var pc = b.planChanges || []
    if (pc.length) o += H.panel('Payment Plan Changes (' + pc.length + ')', tbl('BillingAccount-PlanChangesLV', ['#', 'Date', 'From', 'To', 'Fee', 'By'], pc.map(function (x) { return [x.id, IC.fmtDate(x.date), x.from, x.to, money(x.fee), esc(x.by)] }), [4]), true)
    return o
  }

  // ======================================================================= desktop activities, claim search
  X.activities = function (user, add) {
    CX.activitiesFor(user.role).forEach(function (a) { add(a.type, a.subject, '#/claim/' + a.claim.id, a.due) })
    if (user.role === 'Administrator') {
      db().claims.forEach(function (c) { if (CX.siuOpen(c)) add('Decide SIU referral', c.number + ': ' + c.siu.reason, '#/claim/' + c.id + '/siudecide', '') })
      db().policies.forEach(function (p) { (p.billing.disb || []).forEach(function (d) { if (d.status === 'Pending Approval') add('Approve disbursement', p.number + ': ' + money(d.amount) + ' to ' + d.payee, '#/billing/' + p.id + '/disbdecide/' + d.id, '') }) })
    }
    if (user.role === 'Billing Clerk') db().policies.forEach(function (p) { if (CX.collEligible(p, IC.billingDate()).ok) add('Send to collections', p.number + ': ' + money(CX.collEligible(p, IC.billingDate()).balance) + ' unpaid', '#/billing/' + p.id + '/collect', '') })
  }
  X.claimSearchFields = function (P) {
    return H.fld('search', 'Litigation active', 'clit', P, { type: 'select', options: ['Yes', 'No'] }) + H.fld('search', 'SIU referral', 'csiu', P, { type: 'select', options: ['None', 'Open', 'Cleared', 'Confirmed'] }) + H.fld('search', 'Subrogation', 'csubro', P, { type: 'select', options: ['None', 'Open', 'In Recovery', 'Recovered', 'Closed'] })
  }
  X.filterClaims = function (list, f) { return CX.claimSearch(list, f) }
})()
