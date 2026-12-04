// InsureCore PolicyHub UI of the POLICY ADMINISTRATION and REINSURANCE extension (rules: ic-ext-policy.js, requirements sections 26 to 29).
// Loaded before ic-ui.js; ic-ui.js calls window.ICPolicyUI(bridge) once and hooks the result into the policy file, the router, the click handler
// and the claim file. Everything else of the application is untouched.
window.ICPolicyUI = function (U) {
  var IC = window.IC, esc = U.esc, panel = U.panel, btn = U.btn, fld = U.fld
  var F = { rsc: null, rw: null, nr: null, au: null, pt: null, fc: null, rs: null }
  var preview = null

  function user() { return U.user() }
  function bd() { return IC.billingDate() }
  function pol(id) { return U.find(U.db().policies, id) }
  function hid() { return location.hash.split('/')[2] }
  function back(p) { return btn('x-back', 'Back', '', 'PolicyAdmin-Back') }
  function side(p, active) { return U.sideLinks('Policy File', [['Summary', '#/policy/' + p.id]], active || '') }
  function denied(p, title, msg) { return U.page('policy', title, '', side(p), '', '<div class="gw-valres"><div class="hd">Not allowed</div><ul><li>' + esc(msg) + '</li></ul></div>') }
  function fail(errs, root) { U.markErrors(root, errs); U.say('err', errs.map(function (x) { return x.msg })); preview = null; U.render() }
  function isUw() { return user().role === 'Underwriter' }
  function kv(rows) { return '<dl class="kv">' + rows.map(function (r) { return '<dt>' + r[0] + '</dt><dd' + (r[2] ? ' id="' + r[2] + '"' : '') + '>' + r[1] + '</dd>' }).join('') + '</dl>' }
  function other(id) { return id ? pol(id) : null }
  function link(p) { return p ? '<a data-nav="#/policy/' + p.id + '">' + esc(p.number) + '</a>' : '' }

  // ---------------- hooks into the policy file ----------------
  function menu(p) {
    var h = '', k = IC.pendingCancelKind(p), bdate = bd(), kind = IC.auditKind(p)
    if (k) h += '<a data-nav="#/policy/' + p.id + '/rescind" id="PolicyFile-Actions-Rescind">Rescind Cancellation</a>'
    if (p.status === 'Canceled' && p.canceled && p.canceled.date <= bdate) h += '<a data-nav="#/policy/' + p.id + '/rewrite/full" id="PolicyFile-Actions-RewriteFull">Rewrite Full Term</a><a data-nav="#/policy/' + p.id + '/rewrite/new" id="PolicyFile-Actions-RewriteNew">Rewrite New Term</a>'
    if (p.status === 'In Force') h += p.nonRenew ? '<a data-act="nr-undo" id="PolicyFile-Actions-NonRenewWithdraw">Withdraw Non-Renewal</a>' : '<a data-nav="#/policy/' + p.id + '/nonrenew" id="PolicyFile-Actions-NonRenew">Flag Non-Renewal</a>'
    if (kind && p.status === 'In Force') h += '<a data-nav="#/policy/' + p.id + '/audit" id="PolicyFile-Actions-Audit">' + (p.audit ? 'Premium Audit' : 'Start Audit') + '</a>'
    if (p.uwReview && p.uwReview.status === 'Pending') h += '<a data-act="rw-approve" id="PolicyFile-Actions-ApproveRewrite">Approve Rewrite</a><a data-act="rw-decline" id="PolicyFile-Actions-DeclineRewrite">Decline Rewrite</a>'
    if (p.status !== 'Withdrawn') h += '<a data-nav="#/policy/' + p.id + '/producer" id="PolicyFile-Actions-Producer">Transfer Producer</a>'
    if (p.status === 'In Force' || p.status === 'Bound') h += '<a data-nav="#/policy/' + p.id + '/facultative" id="PolicyFile-Actions-Facultative">Facultative Cession</a>'
    return h
  }
  function summaryRows(p) {
    var o = other(p.rewriteOf), n = other(p.rewrittenAs), h = ''
    h += '<dt>Producer</dt><dd id="PolicyFile_Summary-Producer">' + esc(p.data.producer) + '</dd>'
    h += '<dt>Renewal Status</dt><dd id="PolicyFile_Summary-RenewalStatus">' + (p.nonRenew ? '<span class="pill warn">Non-renewing</span> notice ' + IC.fmtDate(p.nonRenew.notice) + ' (' + esc(p.nonRenew.reason) + ')' : 'Normal') + '</dd>'
    if (o) h += '<dt>Rewrite of</dt><dd id="PolicyFile_Summary-RewriteOf">' + link(o) + ' (' + p.rewriteType + ')</dd><dt>Underwriting Review</dt><dd id="PolicyFile_Summary-UwReview">' + U.statusPill(p.uwReview.status === 'Pending' ? 'Pending' : p.uwReview.status) + '</dd>'
    if (n) h += '<dt>Rewritten as</dt><dd id="PolicyFile_Summary-RewrittenAs">' + link(n) + '</dd>'
    if (p.audit) h += '<dt>Premium Audit</dt><dd id="PolicyFile_Summary-Audit">' + esc(p.audit.status) + '</dd>'
    return h
  }
  function banners(p) {
    var h = ''
    if (IC.pendingCancelKind(p) === 'Future-dated') h += '<div class="gw-valres warn" id="PolicyFile-FutureCancel"><div class="hd">Pending cancellation</div><ul><li>The cancellation takes effect on ' + IC.fmtDate(p.canceled.date) + '. It can be rescinded until the day before: Actions &gt; Rescind Cancellation.</li></ul></div>'
    if (p.nonRenew) h += '<div class="gw-valres warn" id="PolicyFile-NonRenewing"><div class="hd">Non-renewing</div><ul><li>This policy will not be renewed (' + esc(p.nonRenew.reason) + '). Notice date ' + IC.fmtDate(p.nonRenew.notice) + (bd() < p.nonRenew.notice ? ': the non-renewal can still be withdrawn.' : ': the notice was sent.') + '</li></ul></div>'
    if (IC.auditRequired(p)) h += '<div class="gw-valres warn" id="PolicyFile-AuditDue"><div class="hd">Premium audit required</div><ul><li>The policy expired on ' + IC.fmtDate(p.exp) + '. A Workers\' Compensation premium is final only after the audit: Actions &gt; ' + (p.audit ? 'Premium Audit' : 'Start Audit') + '.</li></ul></div>'
    if (p.uwReview && p.uwReview.status === 'Pending') h += '<div class="gw-valres info" id="PolicyFile-RewritePending"><div class="hd">Underwriting review</div><ul><li>This rewrite of ' + esc((other(p.rewriteOf) || {}).number || '') + ' waits for an Underwriter. It cannot be issued before the approval.</li></ul></div>'
    if (p.fac && p.fac.status === 'Requested') h += '<div class="gw-valres info" id="PolicyFile-FacRequested"><div class="hd">Facultative cession requested</div><ul><li>' + p.fac.pct + '% of ' + IC.money(p.fac.exposure) + ' with ' + esc(p.fac.reinsurer) + ' waits for an Underwriter.</li></ul></div>'
    return h
  }
  function reinsRoles() { return ['Underwriter', 'Administrator', 'Claims Supervisor'].indexOf(user().role) !== -1 }
  function panels(p) {
    var h = ''
    if (p.audit) {
      var a = p.audit, r = a.result
      h += panel('Premium Audit', kv([['Status', U.statusPill(a.status), 'PolicyFile_Audit-Status'], ['Type', a.required ? 'Required (Workers\' Compensation)' : 'Optional (General Liability, Sales)']].concat(r ? [['Estimated premium', IC.money(r.estimated)], ['Final premium', IC.money(r.final), 'PolicyFile_Audit-Final'], [r.kind, IC.money(r.total) + ' (including 2.5% surcharge)', 'PolicyFile_Audit-Total']] : [])))
    }
    if (reinsRoles()) {
      var r2 = IC.reinsPolicy(p), t = r2.treaty
      h += panel('Reinsurance (training simplification)', kv([['Treaty', 'Quota share ' + t.qs + '%, excess of loss ' + IC.money(t.lim) + ' xs ' + IC.money(t.ret) + ' at ' + t.xolRate + '% of premium', 'PolicyFile_Reinsurance-Treaty'], ['Premium base', r2.active ? IC.money(r2.base) : 'Ceded when the policy is issued', 'PolicyFile_Reinsurance-Base'],
        ['Ceded quota share', IC.money(r2.qs), 'PolicyFile_Reinsurance-QS'], ['Ceded excess of loss', IC.money(r2.xol), 'PolicyFile_Reinsurance-XoL'], ['Ceded facultative', IC.money(r2.fac) + (r2.facPct ? ' (' + r2.facPct + '%)' : ''), 'PolicyFile_Reinsurance-Fac'],
        ['Total ceded premium', '<b>' + IC.money(r2.ceded) + '</b>', 'PolicyFile_Reinsurance-Ceded'], ['Retained premium', IC.money(r2.retained), 'PolicyFile_Reinsurance-Retained'],
        ['Facultative cession', p.fac ? esc(p.fac.status) + ': ' + p.fac.pct + '% of ' + IC.money(p.fac.exposure) + ' with ' + esc(p.fac.reinsurer) : 'None', 'PolicyFile_Reinsurance-FacStatus']]))
    }
    return h
  }
  function claimPanel(c) {
    if (!reinsRoles()) return ''
    var r = IC.reinsClaim(c), a = r.paid, i = r.incurred
    return panel('Reinsurance Recovery (training simplification)', '<table class="gw-lv" id="ClaimFile_Reinsurance"><thead><tr><th></th><th class="num">Gross loss</th><th class="num">Facultative</th><th class="num">Excess of loss</th><th class="num">Quota share</th><th class="num">Total recovery</th><th class="num">Retained</th></tr></thead><tbody>' +
      [['On paid', a, 'Paid'], ['On reserve (expected)', i, 'Incurred']].map(function (x) { var s = x[1]; return '<tr id="ClaimFile_Reinsurance-' + x[2] + '"><td>' + x[0] + '</td><td class="num">' + IC.money(s.gross) + '</td><td class="num">' + IC.money(s.fac) + '</td><td class="num">' + IC.money(s.xol) + '</td><td class="num">' + IC.money(s.qs) + '</td><td class="num"><b>' + IC.money(s.recovery) + '</b></td><td class="num">' + IC.money(s.retained) + '</td></tr>' }).join('') +
      '</tbody></table><p class="muted" style="margin:6px 10px">Treaty: quota share ' + r.treaty.qs + '%, excess of loss ' + IC.money(r.treaty.lim) + ' xs ' + IC.money(r.treaty.ret) + (r.facPct ? ', facultative ' + r.facPct + '%' : '') + '. Order: facultative, then excess of loss, then quota share.</p>', true)
  }

  // ---------------- pages ----------------
  function viewRescind(p) {
    var k = IC.pendingCancelKind(p), P = 'RescindCancellation-RescindCancellationScreen-RescindCancellationDV'
    if (!k) return denied(p, 'Rescind Cancellation', IC.rescindCheck(p, 'x', user().role)[0].msg)
    if (!F.rsc) F.rsc = { reason: '' }
    var date = k === 'Future-dated' ? p.canceled.date : p.pendingCancel.date
    return U.page('policy', 'Rescind Cancellation ' + p.number, '', side(p, '#/policy/' + p.id + '/rescind'), btn('rsc-submit', 'Rescind Cancellation', 'primary', 'RescindCancellation-Submit') + back(p),
      panel('Pending Cancellation', kv([['Policy', esc(p.number)], ['Kind', k === 'Future-dated' ? 'Cancellation dated in the future' : 'Notice of cancellation for non-payment'], ['Cancellation date', IC.fmtDate(date), 'RescindCancellation-Date'], ['Last day to rescind', IC.fmtDate(IC.addDays(date, -1))]])) +
      panel('Rescission', fld('rsc', 'Reason', 'reason', P, { type: 'select', options: IC.RESCIND_REASONS, req: 1 }) + '<p class="muted" style="margin-left:190px">A carrier or non-payment cancellation can only be rescinded by an Underwriter or an Administrator.</p>'))
  }
  function viewRewrite(p, kind) {
    var P = 'RewritePolicy-RewritePolicyScreen-RewritePolicyDV'
    if (!(p.status === 'Canceled' && p.canceled)) return denied(p, 'Rewrite Policy', 'Only a Canceled policy can be rewritten. This policy is ' + p.status + '.')
    if (!F.rw || F.rw.pid !== p.id) { F.rw = { pid: p.id, type: kind === 'new' ? 'New Term' : 'Full Term', eff: IC.fmtDate(bd() > p.canceled.date ? bd() : p.canceled.date) }; preview = null }
    var v = IC.billingView(p, bd()), inner = panel('Canceled Policy', kv([['Policy', esc(p.number)], ['Canceled', IC.fmtDate(p.canceled.date) + ' (' + esc(p.canceled.reason) + ', ' + esc(p.canceled.source) + ')'], ['Term', IC.fmtDate(p.eff) + ' - ' + IC.fmtDate(p.exp)], ['Cancellation balance owed', '<span id="RewritePolicy-Owed">' + IC.money(v.cancelOwed) + '</span>']])) +
      panel('Rewrite', fld('rw', 'Rewrite Type', 'type', P, { type: 'radio', options: IC.REWRITE_TYPES, req: 1, refresh: true }) + (F.rw.type === 'New Term' ? fld('rw', 'New Effective Date', 'eff', P, { req: 1, ph: 'MM/DD/YYYY' }) : '') +
        '<p class="muted" style="margin-left:190px">' + (F.rw.type === 'Full Term' ? 'Full Term: same dates as the canceled policy, within 30 days after the cancellation, billed Pay in Full.' : 'New Term: a new 12 month term starting today or later (up to 60 days ahead), on the payment plan of the old policy.') + ' The old balance must be paid. The risk is re-rated and an Underwriter must approve the new policy.</p>')
    if (preview) inner += panel('Rewrite Preview', kv([['Premium', IC.money(preview.premium), 'RewritePolicy-Premium'], ['Policy fee', IC.money(preview.fee)], ['Surcharge', IC.money(preview.tax)], ['Total', '<b>' + IC.money(preview.total) + '</b>', 'RewritePolicy-Total']]))
    return U.page('policy', 'Rewrite Policy ' + p.number, '', side(p, '#/policy/' + p.id + '/rewrite'), btn('rw-preview', 'Preview Premium', '', 'RewritePolicy-Preview') + btn('rw-submit', 'Rewrite Policy', 'primary', 'RewritePolicy-Submit') + back(p), inner)
  }
  function viewNonRenew(p) {
    var P = 'FlagNonRenewal-FlagNonRenewalScreen-FlagNonRenewalDV', latest = IC.nonRenewLatest(p)
    if (p.nonRenew || p.status !== 'In Force') return denied(p, 'Flag Non-Renewal', p.nonRenew ? 'This policy is already non-renewing (notice date ' + IC.fmtDate(p.nonRenew.notice) + ').' : 'Only an In Force policy can be flagged for non-renewal. This policy is ' + p.status + '.')
    if (!F.nr) { var d = IC.addDays(bd(), 7); F.nr = { reason: '', notice: IC.fmtDate(d > latest ? latest : d), comment: '' } }
    return U.page('policy', 'Flag Non-Renewal ' + p.number, '', side(p, '#/policy/' + p.id + '/nonrenew'), btn('nr-submit', 'Flag Non-Renewal', 'primary', 'FlagNonRenewal-Submit') + back(p),
      panel('Policy', kv([['Expiration', IC.fmtDate(p.exp)], ['Latest notice date (60 days before expiration)', '<span id="FlagNonRenewal-Latest">' + IC.fmtDate(latest) + '</span>']])) +
      panel('Non-Renewal', fld('nr', 'Reason', 'reason', P, { type: 'select', options: IC.NONRENEW_REASONS, req: 1 }) + fld('nr', 'Notice Date', 'notice', P, { req: 1, ph: 'MM/DD/YYYY' }) + fld('nr', 'Comment', 'comment', P, { type: 'area' }) +
        '<p class="muted" style="margin-left:190px">The notice goes out on the Notice Date. Until then the non-renewal can be withdrawn (Actions &gt; Withdraw Non-Renewal). Renew Policy is refused while the policy is non-renewing.</p>'))
  }
  function auditForm(p) {
    if (!F.au || F.au.pid !== p.id) { F.au = { pid: p.id }; p.audit.rows.forEach(function (r, k) { F.au['a' + k] = r.actual }); preview = null }
    return F.au
  }
  function actualsOf(p) { return p.audit.rows.map(function (r, k) { return String(F.au['a' + k] == null ? '' : F.au['a' + k]).trim() }) }
  function viewAudit(p) {
    var kind = IC.auditKind(p), side0 = side(p, '#/policy/' + p.id + '/audit')
    if (!kind) return denied(p, 'Premium Audit', 'A premium audit applies to Workers\' Compensation and General Liability policies only.')
    if (!p.audit) {
      var e = IC.auditStartCheck(p, user().role)
      return U.page('policy', 'Premium Audit ' + p.number, '', side0, e.length ? '' : btn('audit-start', 'Start Audit', 'primary', 'PremiumAudit-Start') + back(p),
        panel('Premium Audit', kv([['Policy', esc(p.number)], ['Product', esc(p.data.product)], ['Expiration', IC.fmtDate(p.exp)], ['Audit', kind === 'WC' ? 'Required: the premium is final only after the audit of the actual payroll.' : 'Optional: audits the classes rated on Sales.']]) +
          (e.length ? '<div class="gw-valres" style="margin:8px 0 0"><div class="hd">Audit cannot start</div><ul>' + e.map(function (x) { return '<li>' + esc(x.msg) + '</li>' }).join('') + '</ul></div>' : '<p class="muted">Start Audit opens the audit with the estimated amounts of the policy.</p>')))
    }
    var f = auditForm(p), P = 'PremiumAudit-PremiumAuditScreen-PremiumAuditDV', done = p.audit.status === 'Complete'
    var tbl = '<table class="gw-lv" id="PremiumAudit-ClassesLV"><thead><tr><th>Class</th><th>Basis</th><th class="num">Estimated</th><th class="num">Actual</th></tr></thead><tbody>' + p.audit.rows.map(function (r, k) {
      return '<tr><td>' + (r.i + 1) + ' - ' + esc(r.label) + '</td><td>' + r.base + '</td><td class="num">' + IC.money(r.estimated) + '</td><td class="num">' + (done ? IC.money(Number(r.actual)) : '') + '</td></tr>'
    }).join('') + '</tbody></table>'
    var inner = panel('Audit of ' + p.number, kv([['Status', esc(p.audit.status), 'PremiumAudit-Status'], ['Type', p.audit.required ? 'Required' : 'Optional'], ['Estimated premium before fees', IC.money(done ? p.audit.result.estimated : p.premiumBeforeFees)]]) + tbl)
    if (!done) inner += panel('Actual Amounts', p.audit.rows.map(function (r, k) { return fld('au', 'Class ' + (r.i + 1) + ' - Actual ' + r.base + ' ($)', 'a' + k, P, { req: 1, ph: 'whole dollars' }) }).join(''))
    var res = done ? p.audit.result : preview
    if (res) inner += panel(done ? 'Audit Result' : 'Audit Preview', kv([['Estimated premium', IC.money(res.estimated)], ['Final premium', IC.money(res.final), 'PremiumAudit-Final'], ['Difference', IC.money(res.difference), 'PremiumAudit-Difference'], ['Surcharge 2.5%', IC.money(res.tax)], [res.kind, '<b>' + IC.money(res.total) + '</b>', 'PremiumAudit-Total']]))
    return U.page('policy', 'Premium Audit ' + p.number, esc(p.audit.status), side0, done ? back(p) : btn('audit-preview', 'Calculate', '', 'PremiumAudit-Calculate') + btn('audit-save', 'Save', '', 'PremiumAudit-Save') + btn('audit-complete', 'Complete Audit', 'primary', 'PremiumAudit-Complete') + back(p), inner)
  }
  function viewProducer(p) {
    var P = 'TransferProducer-TransferProducerScreen-TransferProducerDV'
    if (['Underwriter', 'Administrator'].indexOf(user().role) === -1) return denied(p, 'Transfer Producer', 'Only an Underwriter or an Administrator can transfer a producer code. Your role: ' + user().role + '.')
    if (!F.pt) F.pt = { producer: '', scope: IC.PRODUCER_SCOPES[0], reason: '' }
    return U.page('policy', 'Transfer Producer ' + p.number, '', side(p, '#/policy/' + p.id + '/producer'), btn('pt-submit', 'Transfer', 'primary', 'TransferProducer-Submit') + back(p),
      panel('Current Producer', kv([['Producer', '<span id="TransferProducer-Current">' + esc(p.data.producer) + '</span>']])) +
      panel('Transfer', fld('pt', 'New Producer Code', 'producer', P, { type: 'select', options: IC.PRODUCERS, req: 1 }) + fld('pt', 'Apply To', 'scope', P, { type: 'radio', options: IC.PRODUCER_SCOPES, req: 1 }) + fld('pt', 'Reason', 'reason', P, { req: 1 })))
  }
  function viewFacultative(p) {
    var P = 'FacultativeCession-FacultativeCessionScreen-FacultativeCessionDV', t = IC.reinsTreaty(p.data.product), fc = p.fac
    if (!F.fc) F.fc = { exposure: '', pct: '', reinsurer: '' }
    var tb = (fc && fc.status === 'Requested' && isUw() ? btn('fc-approve', 'Approve', 'primary', 'FacultativeCession-Approve') + btn('fc-decline', 'Decline', '', 'FacultativeCession-Decline') : btn('fc-submit', 'Request Cession', 'primary', 'FacultativeCession-Submit')) + back(p)
    return U.page('policy', 'Facultative Cession ' + p.number, '', side(p, '#/policy/' + p.id + '/facultative'), tb,
      panel('Treaty Capacity', kv([['Product', esc(p.data.product)], ['Treaty capacity (retention + limit)', '<span id="FacultativeCession-Threshold">' + IC.money(t.capacity) + '</span>'], ['Current cession', fc ? '<span id="FacultativeCession-Status">' + esc(fc.status) + '</span>: ' + fc.pct + '% of ' + IC.money(fc.exposure) + ' with ' + esc(fc.reinsurer) : 'None']]) + '<p class="muted">An exposure above the treaty capacity needs a facultative cession. An Underwriter must approve it. Training simplification.</p>') +
      panel('Request', fld('fc', 'Exposure ($)', 'exposure', P, { req: 1, ph: 'sum insured or limit' }) + fld('fc', 'Cession %', 'pct', P, { req: 1, ph: '1 to 90' }) + fld('fc', 'Reinsurer', 'reinsurer', P, { type: 'select', options: IC.FAC_REINSURERS, req: 1 })))
  }
  function viewReinsurance() {
    var side0 = U.sideLinks('Reinsurance', [['Treaties and report', '#/reinsurance']], '#/reinsurance')
    if (['Underwriter', 'Administrator'].indexOf(user().role) === -1) return U.page('admin', 'Reinsurance', '', side0, '', '<div class="gw-valres"><div class="hd">Access denied</div><ul><li>You do not have permission to view this page. Required role: Administrator or Underwriter.</li></ul></div>')
    var P = 'Reinsurance-SetupDV', r = IC.reinsReport(), admin = user().role === 'Administrator'
    var setup = IC.reinsSetup()
    var inner = '<div class="gw-valres info" id="Reinsurance-Notice"><div class="hd">Training simplification</div><ul><li>Reinsurance here is a simplified model for testing. Real treaties have many more terms. Order of the loss recovery: facultative, then excess of loss, then quota share.</li></ul></div>'
    inner += panel('Treaties by Product', '<table class="gw-lv" id="Reinsurance-TreatiesLV"><thead><tr><th>Product</th><th class="num">Quota share %</th><th class="num">XoL retention</th><th class="num">XoL limit</th><th class="num">XoL rate %</th><th class="num">Facultative threshold</th></tr></thead><tbody>' + setup.map(function (t, i) {
      return '<tr id="Reinsurance-TreatiesLV-' + i + '"><td>' + esc(t.product) + '</td><td class="num">' + t.qs + '</td><td class="num">' + IC.money(t.ret) + '</td><td class="num">' + IC.money(t.lim) + '</td><td class="num">' + t.xolRate + '</td><td class="num">' + IC.money(t.capacity) + '</td></tr>'
    }).join('') + '</tbody></table>', true)
    if (admin) {
      if (!F.rs) F.rs = { product: '', qs: '', ret: '', lim: '', xolRate: '' }
      if (F.rs.product && F.rs._loaded !== F.rs.product && IC.LOBS[F.rs.product]) { var t = IC.reinsTreaty(F.rs.product); F.rs.qs = String(t.qs); F.rs.ret = String(t.ret); F.rs.lim = String(t.lim); F.rs.xolRate = String(t.xolRate); F.rs._loaded = F.rs.product }
      inner += panel('Change a Treaty (Administrator)', fld('rs', 'Product', 'product', P, { type: 'select', options: Object.keys(IC.LOBS), req: 1, refresh: true }) + fld('rs', 'Quota Share %', 'qs', P, { req: 1 }) + fld('rs', 'XoL Retention ($)', 'ret', P, { req: 1 }) + fld('rs', 'XoL Limit ($)', 'lim', P, { req: 1 }) + fld('rs', 'XoL Rate %', 'xolRate', P, { req: 1 }) +
        '<div style="margin-left:190px">' + btn('rs-save', 'Save Treaty', 'primary', 'Reinsurance-Save') + '</div>')
    }
    inner += panel('Ceded Premium and Recoveries by Product', '<table class="gw-lv" id="Reinsurance-ReportLV"><thead><tr><th>Product</th><th class="num">Policies</th><th class="num">Premium base</th><th class="num">Quota share</th><th class="num">Excess of loss</th><th class="num">Facultative</th><th class="num">Total ceded</th><th class="num">Retained</th><th class="num">Claims paid</th><th class="num">Recovery</th></tr></thead><tbody>' + r.products.map(function (x, i) {
      return '<tr id="Reinsurance-ReportLV-' + i + '"><td>' + esc(x.product) + '</td><td class="num">' + x.policies + '</td><td class="num">' + IC.money(x.base) + '</td><td class="num">' + IC.money(x.qs) + '</td><td class="num">' + IC.money(x.xol) + '</td><td class="num">' + IC.money(x.fac) + '</td><td class="num">' + IC.money(x.ceded) + '</td><td class="num">' + IC.money(x.retained) + '</td><td class="num">' + IC.money(x.paid) + '</td><td class="num">' + IC.money(x.recovery) + '</td></tr>'
    }).join('') + '<tr id="Reinsurance-ReportLV-Total"><td><b>Total</b></td><td></td><td class="num">' + IC.money(r.totals.base) + '</td><td class="num">' + IC.money(r.totals.qs) + '</td><td class="num">' + IC.money(r.totals.xol) + '</td><td class="num">' + IC.money(r.totals.fac) + '</td><td class="num"><b>' + IC.money(r.totals.ceded) + '</b></td><td class="num">' + IC.money(r.totals.retained) + '</td><td class="num">' + IC.money(r.totals.paid) + '</td><td class="num"><b>' + IC.money(r.totals.recovery) + '</b></td></tr></tbody></table>', true)
    inner += panel('Claim Recoveries (' + r.claims.length + ')', r.claims.length ? '<table class="gw-lv" id="Reinsurance-ClaimsLV"><thead><tr><th>Claim</th><th>Policy</th><th>Product</th><th class="num">Paid</th><th class="num">Recovery on paid</th><th class="num">Expected recovery on reserve</th></tr></thead><tbody>' + r.claims.map(function (c, i) {
      return '<tr id="Reinsurance-ClaimsLV-' + i + '"><td>' + esc(c.number) + '</td><td>' + esc(c.policy) + '</td><td>' + esc(c.product) + '</td><td class="num">' + IC.money(c.paid) + '</td><td class="num">' + IC.money(c.recovery) + '</td><td class="num">' + IC.money(c.expected) + '</td></tr>'
    }).join('') + '</tbody></table>' : '<div class="empty">No claims.</div>', true)
    return U.page('admin', 'Reinsurance', 'Report and treaties', side0, '', inner)
  }

  // ---------------- router ----------------
  function route(h) {
    if (h[0] === 'reinsurance') return viewReinsurance()
    if (h[0] !== 'policy' || !h[2]) return null
    var map = { rescind: viewRescind, rewrite: function (p) { return viewRewrite(p, h[3]) }, nonrenew: viewNonRenew, audit: viewAudit, producer: viewProducer, facultative: viewFacultative }
    if (!map[h[2]]) return null
    var p = pol(h[1])
    return p ? map[h[2]](p) : U.notFound('Policy ' + h[1])
  }

  // ---------------- actions ----------------
  function click(act, el) {
    var p = /^(rsc|rw|nr|audit|pt|fc|x|rs)-/.test(act) || /^(rw-approve|rw-decline)$/.test(act) ? pol(hid()) : null
    var role = user().role, who = user().name
    switch (act) {
      case 'x-back': U.go('#/policy/' + hid()); return true
      case 'rsc-submit': {
        var e = IC.rescindCheck(p, F.rsc.reason, role)
        if (e.length) { fail(e, 'rsc'); return true }
        U.modal({ title: 'Rescind Cancellation', body: 'Rescind the cancellation of ' + esc(p.number) + '? The policy stays In Force.', okLabel: 'Rescind', onOk: function () { IC.rescind(p, F.rsc.reason, who); F.rsc = null; U.say('info', ['The cancellation of ' + p.number + ' was rescinded. A Rescission notice was added to the Documents.']); U.go('#/policy/' + p.id) } })
        U.render(); return true
      }
      case 'rw-preview': case 'rw-submit': {
        var e2 = IC.rewriteCheck(p, F.rw.type, F.rw.eff, role)
        if (e2.length) { fail(e2, 'rw'); return true }
        if (act === 'rw-preview') { var q = IC.rewriteQuote(p, F.rw.type, F.rw.eff); preview = { premium: q.premium, fee: q.fee, tax: q.tax, total: q.total }; U.say('info', ['Rewrite premium (re-rated): ' + IC.money(q.total) + '.']); U.markErrors('rw', []); U.render(); return true }
        U.modal({ title: 'Rewrite Policy', body: 'Create a ' + esc(F.rw.type) + ' rewrite of ' + esc(p.number) + '? A new policy number is assigned and an Underwriter must approve it.', okLabel: 'Rewrite', onOk: function () { var np = IC.rewrite(p, F.rw.type, F.rw.eff, who); F.rw = null; U.say('info', ['Policy ' + np.number + ' was created by the rewrite. It waits for the underwriting review.']); U.go('#/policy/' + np.id) } })
        U.render(); return true
      }
      case 'rw-approve': case 'rw-decline': {
        U.closeMenu()
        var pp = pol(hid()), ap = act === 'rw-approve', rv = IC.rewriteDecisionCheck(pp, ap, ap ? '' : 'x', role)
        if (rv.length) { U.say('err', rv.map(function (x) { return x.msg })); U.render(); return true }
        U.modal({ title: ap ? 'Approve Rewrite' : 'Decline Rewrite', body: ap ? 'Approve the rewrite? Policy ' + esc(pp.number) + ' goes In Force.' : 'Decline the rewrite?<br><br><label>Reason <input type="text" id="DeclineRewrite-Reason"></label>', okLabel: ap ? 'Approve' : 'Decline', onOk: function () {
          var rs = document.getElementById('DeclineRewrite-Reason'), reason = rs ? rs.value : '', ee = IC.rewriteDecisionCheck(pp, ap, reason, role)
          if (ee.length) { U.say('err', ee.map(function (x) { return x.msg })); return }
          IC.rewriteDecide(pp, ap, reason, who); U.say('info', [ap ? 'The rewrite was approved. Policy ' + pp.number + ' is In Force.' : 'The rewrite was declined.']) } })
        U.render(); return true
      }
      case 'nr-submit': {
        var e3 = IC.nonRenewCheck(p, F.nr, role)
        if (e3.length) { fail(e3, 'nr'); return true }
        IC.nonRenew(p, F.nr, who); F.nr = null
        U.say('info', ['Policy ' + p.number + ' is flagged as non-renewing. The notice of non-renewal is in the Documents.']); U.go('#/policy/' + p.id); return true
      }
      case 'nr-undo': {
        U.closeMenu()
        var pn = pol(hid()), e4 = IC.nonRenewUndoCheck(pn, role)
        if (e4.length) { U.say('err', ['The non-renewal cannot be withdrawn:'].concat(e4.map(function (x) { return x.msg }))); U.render(); return true }
        U.modal({ title: 'Withdraw Non-Renewal', body: 'Withdraw the non-renewal of ' + esc(pn.number) + '? The policy can then be renewed.', okLabel: 'Withdraw', onOk: function () { IC.nonRenewUndo(pn, who); U.say('info', ['The non-renewal was withdrawn.']) } })
        U.render(); return true
      }
      case 'audit-start': {
        var e5 = IC.auditStartCheck(p, role)
        if (e5.length) { fail(e5, 'au'); return true }
        IC.auditStart(p, who); F.au = null; U.say('info', ['The premium audit was started.']); U.render(); return true
      }
      case 'audit-preview': case 'audit-save': case 'audit-complete': {
        var f = auditForm(p), a = actualsOf(p), ev = IC.auditValidate(p, a)
        if (ev.length) { fail(ev, 'au'); return true }
        if (act === 'audit-save') { IC.auditSave(p, a); U.markErrors('au', []); U.say('info', ['The audit was saved. Status: Open.']); U.render(); return true }
        if (act === 'audit-preview') { preview = IC.auditCalc(p, a); preview.estimated = p.premiumBeforeFees; U.markErrors('au', []); U.say('info', ['Audit preview: ' + preview.kind + ' ' + IC.money(preview.total) + '.']); U.render(); return true }
        var ec = IC.auditCompleteCheck(p, a, role)
        if (ec.length) { fail(ec, 'au'); return true }
        var c = IC.auditCalc(p, a)
        U.modal({ title: 'Complete Audit', body: 'Complete the audit? Final premium <b>' + IC.money(c.final) + '</b>, ' + c.kind.toLowerCase() + ' <b>' + IC.money(Math.abs(c.total)) + '</b> (including surcharge). This cannot be undone.', okLabel: 'Complete Audit', onOk: function () { IC.auditComplete(p, a, who); F.au = null; preview = null; U.say('info', ['The premium audit is complete. ' + c.kind + ': ' + IC.money(c.total) + '.']) } })
        U.render(); return true
      }
      case 'pt-submit': {
        var e6 = IC.producerTransferCheck(p, F.pt, role)
        if (e6.length) { fail(e6, 'pt'); return true }
        var n = IC.producerTransfer(p, F.pt, who); F.pt = null
        U.say('info', ['The producer code was transferred on ' + n + ' polic' + (n === 1 ? 'y' : 'ies') + '.']); U.go('#/policy/' + p.id); return true
      }
      case 'fc-submit': {
        var e7 = IC.facCheck(p, F.fc, role)
        if (e7.length) { fail(e7, 'fc'); return true }
        IC.facRequest(p, F.fc, who); F.fc = null; U.say('info', ['The facultative cession was requested. An Underwriter must approve it.']); U.render(); return true
      }
      case 'fc-approve': case 'fc-decline': {
        var pf = pol(hid()), apf = act === 'fc-approve', e8 = IC.facDecideCheck(pf, apf, apf ? '' : 'x', role)
        if (e8.length) { fail(e8, 'fc'); return true }
        U.modal({ title: apf ? 'Approve Facultative Cession' : 'Decline Facultative Cession', body: apf ? 'Approve the cession of ' + pf.fac.pct + '% to ' + esc(pf.fac.reinsurer) + '?' : 'Decline the cession?<br><br><label>Reason <input type="text" id="DeclineFac-Reason"></label>', okLabel: apf ? 'Approve' : 'Decline', onOk: function () {
          var rs = document.getElementById('DeclineFac-Reason'), reason = rs ? rs.value : '', ee = IC.facDecideCheck(pf, apf, reason, role)
          if (ee.length) { U.say('err', ee.map(function (x) { return x.msg })); return }
          IC.facDecide(pf, apf, reason, who); U.say('info', ['The facultative cession was ' + (apf ? 'approved.' : 'declined.')]) } })
        U.render(); return true
      }
      case 'rs-save': {
        var e9 = IC.reinsSetupCheck(F.rs.product, F.rs, role)
        if (e9.length) { fail(e9, 'rs'); return true }
        IC.reinsSetupSave(F.rs.product, F.rs); U.say('info', ['The treaty of ' + F.rs.product + ' was saved.']); U.markErrors('rs', []); U.render(); return true
      }
    }
    return false
  }

  return {
    root: function (r) { return F[r] || null },
    menu: menu, summaryRows: summaryRows, banners: banners, panels: panels, claimPanel: claimPanel, route: route, click: click,
    docs: function (p) { return IC.extDocs(p) },
    reset: function () { F = { rsc: null, rw: null, nr: null, au: null, pt: null, fc: null, rs: null }; preview = null },
  }
}
