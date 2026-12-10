// InsureCore PolicyHub UI: desktop, accounts, submission wizard, policy file, cancellation, administration and the Test Lab.
;(function () {
  var user = IC.currentUser()
  if (!user) { location.replace('index.html'); return }
  var db = IC.load()
  var $app = document.getElementById('app')
  var XC = window.ICX || null // claims and billing extension (ic-ext-claims-ui.js): reopen, subrogation, salvage, litigation, SIU, vendors, write-off, commission, disbursement, collections, plan change

  var flash = null // { kind: 'err'|'info'|'warn', list: [] }
  var errPaths = {}
  var keepFlash = false
  var modal = null
  var openMenu = ''
  var lab = { open: false, key: false }
  var X = null // policy administration and reinsurance extension (ic-xui-policy.js), created at the end of this file
  var acctForm = null, searchForm = { first: '', last: '', acct: '', state: '', policy: '', claim: '', cstatus: '' }, searchRes = null
  var cancelForm = null, cancelPreview = null
  var fnol = null, resForm = null, payForm = null, payPreview = null, bpay = null, bref = null, chgForm = null, noteForm = null, bpayPrefill = null, ws = { open: false }

  var PRODUCERS = ['Northwind Insurance Agency (NW-001)', 'Lakeside Brokers (LB-114)', 'Direct Sales (DS-000)']
  var PRIORS = ['None', 'Safe Harbor Mutual', 'Continental Auto', 'Redwood Casualty', 'Other']
  var STATE_LIST = Object.keys(IC.STATES)

  // ---------------- small helpers ----------------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] }) }
  function getPath(o, p) { var parts = p.split('.'); for (var i = 0; i < parts.length; i++) { if (o == null) return undefined; o = o[parts[i]] } return o }
  function setPath(o, p, v) { var parts = p.split('.'); for (var i = 0; i < parts.length - 1; i++) o = o[parts[i]]; o[parts[parts.length - 1]] = v }
  function find(list, id) { for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return list[i]; return null }
  function go(h) { keepFlash = true; if (location.hash === h) render(); else location.hash = h }
  function say(kind, list) { flash = { kind: kind, list: list } }
  function rootObj(root) {
    if (root === 'sub') return curSub ? curSub.data : {}
    if (root === 'acct') return acctForm
    if (root === 'search') return searchForm
    if (root === 'cancel') return cancelForm
    if (root === 'fnol') return fnol
    if (root === 'res') return resForm
    if (root === 'pay') return payForm
    if (root === 'bpay') return bpay
    if (root === 'chg') return chgForm
    if (root === 'note') return noteForm
    if (root === 'bref') return bref
    var xr = X ? X.root(root) : null // policy administration forms (ic-xui-policy.js)
    if (xr) return xr
    if (XC && root in XC.forms) return XC.forms[root] || {}
    return {}
  }
  function isErr(root, path) { return !!errPaths[root + ':' + path] }
  function markErrors(root, errs) { errPaths = {}; errs.forEach(function (e) { errPaths[root + ':' + e.path] = true }) }

  // ---------------- form field builder ----------------
  function fld(root, label, path, prefix, o) {
    o = o || {}
    var v = getPath(rootObj(root), path); if (v == null) v = ''
    var id = o.id || (prefix + '-' + path.replace(/\./g, '-'))
    var bind = ' data-root="' + root + '" data-bind="' + path + '"' + (o.refresh ? ' data-refresh="1"' : '')
    var input
    if (o.type === 'select') {
      input = '<select id="' + id + '"' + bind + '><option value="">&lt;none&gt;</option>' +
        o.options.map(function (op) { return '<option value="' + esc(op) + '"' + (String(v) === String(op) ? ' selected' : '') + '>' + esc(op) + '</option>' }).join('') + '</select>'
    } else if (o.type === 'radio') {
      input = '<div class="radios" id="' + id + '">' + o.options.map(function (op, i) {
        return '<label><input type="radio" name="' + id + '" id="' + id + '_' + i + '" value="' + esc(op) + '"' + bind + (String(v) === String(op) ? ' checked' : '') + '> ' + esc(op) + '</label>'
      }).join('') + '</div>'
    } else if (o.type === 'area') {
      input = '<textarea id="' + id + '"' + bind + ' rows="3">' + esc(v) + '</textarea>'
    } else if (o.type === 'check') {
      input = '<input type="checkbox" id="' + id + '"' + bind + (v ? ' checked' : '') + '>'
    } else if (o.type === 'ro') {
      input = '<div class="ro" id="' + id + '">' + esc(v) + '</div>'
    } else {
      input = '<input type="text" id="' + id + '"' + bind + ' value="' + esc(v) + '"' + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.max ? ' maxlength="' + o.max + '"' : '') + '>'
    }
    return '<div class="gw-row' + (isErr(root, path) ? ' err' : '') + '"><label class="gw-lbl" for="' + id + '">' + esc(label) + (o.req ? '<span class="req">*</span>' : '') + '</label><div class="gw-val">' + input + '</div></div>'
  }

  function flashHtml() {
    if (!flash || !flash.list.length) return ''
    var t = flash.kind === 'err' ? 'Validation Results' : flash.kind === 'warn' ? 'Warnings' : 'Information'
    return '<div class="gw-valres ' + (flash.kind === 'err' ? '' : flash.kind) + '" id="WebMessageWorksheet" role="alert"><div class="hd"><span>' + t + '</span><a data-act="clear-flash" id="WebMessageWorksheet-clearLink">Clear</a></div><ul>' +
      flash.list.map(function (m) { return '<li>' + esc(m) + '</li>' }).join('') + '</ul></div>'
  }

  // ---------------- shell ----------------
  // The layout follows the five common areas of an InsuranceSuite screen: Tab Bar (top), Info Bar (context of the
  // open job or file), Sidebar (Actions menu and menu links), Screen Area (title, toolbar, cards) and the Workspace
  // (the worksheet docked at the bottom of the wizard).
  function tab(name, href, active, items) {
    return '<div class="gw-tab' + (active ? ' active' : '') + '" id="TabBar-' + name.replace(/\s/g, '') + 'Tab"><a data-nav="' + href + '" class="tl">' + name + '</a>' +
      (items ? '<span class="dd" aria-hidden="true">&#9662;</span><div class="menu">' + items.map(function (i) { return '<a data-nav="' + i[1] + '">' + i[0] + '</a>' }).join('') + '</div>' : '') + '</div>'
  }
  var ICONS = {
    job: '<svg viewBox="0 0 24 24" width="22" height="22"><rect x="3" y="12" width="18" height="9" rx="1" fill="#e8e8e8"/><path d="M12 3v10m-4-4 4 4 4-4" stroke="#3fae49" stroke-width="2.6" fill="none"/></svg>',
    file: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M2 6h8l2 2h10v12H2z" fill="#f6b73c"/><path d="M2 9h20v11H2z" fill="#fcd16b"/></svg>',
    acct: '<svg viewBox="0 0 24 24" width="20" height="20"><circle cx="12" cy="8" r="4" fill="#d9d9d9"/><path d="M4 21c0-5 4-7 8-7s8 2 8 7z" fill="#d9d9d9"/></svg>',
    claim: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M12 2 3 6v6c0 5 4 9 9 10 5-1 9-5 9-10V6z" fill="#5aa9e6"/><path d="m8 12 3 3 5-6" stroke="#fff" stroke-width="2.2" fill="none"/></svg>',
    lob: '<svg viewBox="0 0 24 24" width="22" height="22"><rect x="1" y="9" width="14" height="8" rx="1" fill="#5d7fb8"/><path d="M15 11h4l3 3v3h-7z" fill="#7d9bd0"/><circle cx="6" cy="18" r="2.2" fill="#333"/><circle cx="18" cy="18" r="2.2" fill="#333"/></svg>',
    bill: '<svg viewBox="0 0 24 24" width="20" height="20"><rect x="3" y="5" width="18" height="14" rx="2" fill="#7cc08a"/><rect x="3" y="8" width="18" height="3" fill="#3d7d4a"/></svg>'
  }
  // Info Bar: derived from the route, so every screen of a job or file shows the same context (as in the product)
  function infoBar() {
    var h = (location.hash || '#/desktop').replace(/^#\//, '').split('/'), it = []
    function acctLink(a) { return '<span class="ib-acct">Account # <a data-nav="#/account/' + a.id + '" id="InfoBar-AccountNumber">' + a.id + '</a></span>' }
    function polLink(p) { return '<span class="ib-acct">Policy # <a data-nav="#/policy/' + p.id + '" id="InfoBar-PolicyNumber">' + p.number + '</a></span>' }
    try {
      if (h[0] === 'submission') {
        var s = find(db.submissions, h[1]); if (!s) return ''
        var sa = find(db.accounts, s.acct), uwr = IC.uwIssues(s).some(function (i) { return i.requested && !i.approved })
        it = [ICONS.job + '<span id="InfoBar-Job">' + (s.kind ? jobName(s) : 'Submission') + ' SUB-' + s.id + ' (' + esc(s.status) + ')</span>', ICONS.lob + '<span>' + esc(s.data.product) + '</span>',
          'Eff. ' + esc((s.data.info && s.data.info.eff) || '--'), '<b>' + esc(IC.acctName(sa)) + '</b>', acctLink(sa)]
        if (s.polId) { var sp = find(db.policies, s.polId); if (sp) it.push(polLink(sp)) }
        it.push('Underwriter: <b>Una Underwriter</b>')
        if (uwr) it.push('<b id="InfoBar-UWReview">Under UW Review</b>')
      } else if (h[0] === 'policy' || (h[0] === 'billing' && h[1])) {
        var p = find(db.policies, h[1]); if (!p) return ''
        var pa = find(db.accounts, p.acct)
        it = [(h[0] === 'billing' ? ICONS.bill + '<span>Billing</span>' : ICONS.file + '<span>Policy File</span>'), ICONS.lob + '<span>' + esc(p.data.product) + '</span>', '<b>' + esc(IC.acctName(pa)) + '</b>', acctLink(pa), polLink(p),
          '<span id="InfoBar-Status">' + esc(p.status) + (p.status === 'In Force' ? ' (Exp. ' + IC.fmtDate(p.exp) + ')' : '') + '</span>']
      } else if (h[0] === 'account' && h[1] !== 'new') {
        var a = find(db.accounts, h[1]); if (!a) return ''
        it = [ICONS.acct + '<span>Account File</span>', '<b>' + esc(IC.acctName(a)) + '</b>', acctLink(a), esc(a.city) + ', ' + esc(a.state)]
      } else if (h[0] === 'claim') {
        var c = find(db.claims, h[1]); if (!c) return ''
        var cp = find(db.policies, c.pol), ca = find(db.accounts, c.acct)
        it = [ICONS.claim + '<span>Claim <b>' + c.number + '</b> (' + esc(c.status) + ')</span>', cp ? 'Pol: <a data-nav="#/policy/' + cp.id + '">' + cp.number + '</a>' : '', ca ? 'Ins: <b>' + esc(IC.acctName(ca)) + '</b>' : '', 'DoL: ' + IC.fmtDate(c.lossDate), c.lossType ? esc(c.lossType) : '']
      }
    } catch (e) { return '' }
    it = it.filter(Boolean)
    return it.length ? '<div class="gw-infobar" id="InfoBar">' + it.map(function (x) { return '<span class="ib">' + x + '</span>' }).join('') + '</div>' : ''
  }

  function shell(section, inner) {
    var sysDate = IC.fmtDate(IC.billingDate())
    return '<div class="gw-tabbar"><span class="logo">Insure<b>Core</b> <i>PolicyHub</i><sup>&reg;</sup></span>' +
      '<div class="gw-tabs">' + tab('Desktop', '#/desktop', section === 'desktop', [['My Activities', '#/desktop'], ['My Submissions', '#/desktop'], ['My Policies', '#/desktop']]) +
      tab('Account', '#/search', section === 'account', [['New Account...', '#/account/new'], ['Search Accounts', '#/search']]) +
      tab('Policy', '#/search', section === 'policy', [['Search Policies', '#/search']]) +
      tab('Claim', '#/search', section === 'claim', [['New Claim...', '#/fnol'], ['Search Claims', '#/search']]) +
      tab('Billing', '#/billing', section === 'billing', [['Billing Accounts', '#/billing']]) +
      tab('Search', '#/search', section === 'search', [['Accounts', '#/search'], ['Policies', '#/search'], ['Claims', '#/search']]) +
      tab('Administration', '#/admin', section === 'admin', [['Users and Batch Processes', '#/admin'], ['Reinsurance', '#/reinsurance']]) + '</div>' +
      '<span class="env" id="TabBar-Env">Env: training</span><span class="env' + (IC.clockOffset() ? ' shifted' : '') + '"' + (IC.clockOffset() ? ' id="TabBar-BillingDate"' : '') + '>SystemDate: ' + sysDate + '</span><span class="sp"></span>' +
      '<span class="quick"><input type="text" id="TabBar-PolicyNumberSearchItem" placeholder="Go to (Alt+/)" title="QuickJump: a policy number, a claim number, an account number, or Desktop, NewAccount, NewClaim, Search, Billing" data-quick="1"><a class="qj-go" data-act="quick-search" id="TabBar-PolicyNumberSearchItem-go" title="Go">&#9654;</a></span>' +
      '<span class="unsaved" title="Unsaved work: none">&#128427;</span>' +
      '<span class="user" id="TabBar-UserInfo" title="Options">' + switchUserHtml() + '<a data-act="logout" id="TabBar-Logout">Log Out</a></span></div>' +
      infoBar() + inner + labHtml() + (modal ? modalHtml() : '')
  }

  // Sidebar Actions: a screen that offers an "Actions" menu in its toolbar shows it in the Actions box at the top of
  // the sidebar instead (same ids, same items), as in the product. Other screens get the general actions.
  var ACT_RE = /<span class="gw-menu( open)?"><button type="button" class="gw-btn[^"]*" data-act="(menu-[\w-]+)" id="([^"]+)">Actions &#9662;<\/button>(<div class="items"[^>]*>[\s\S]*?<\/div>)<\/span>/
  function sideActions(section, toolbar) {
    var m = ACT_RE.exec(toolbar || '')
    if (m) return { toolbar: toolbar.replace(m[0], ''), html: '<div class="gw-actions gw-menu' + (m[1] || '') + '"><button type="button" class="gw-actbtn" data-act="' + m[2] + '" id="' + m[3] + '"><u>A</u>ctions <span class="arr">&#8600;</span></button>' + m[4] + '</div>' }
    var h = (location.hash || '').split('/'), items = [['New Account', '#/account/new', 'Actions-NewAccount']]
    if (h[1] === 'account' && h[2] && h[2] !== 'new') items.unshift(['New Submission', '', 'Actions-NewSubmission'])
    items.push(['New Claim', '#/fnol', 'Actions-NewClaim'], ['Search Accounts', '#/search', 'Actions-Search'], ['Billing Accounts', '#/billing', 'Actions-Billing'], ['Desktop', '#/desktop', 'Actions-Desktop'])
    return { toolbar: toolbar, html: '<div class="gw-actions gw-menu' + (openMenu === 'side' ? ' open' : '') + '"><button type="button" class="gw-actbtn" data-act="menu-side" id="Sidebar-Actions"><u>A</u>ctions <span class="arr">&#8600;</span></button><div class="items" id="Sidebar-Actions-menu">' +
      items.map(function (i) { return i[1] ? '<a data-nav="' + i[1] + '" id="' + i[2] + '">' + i[0] + '</a>' : '<a data-act="new-sub" id="' + i[2] + '">' + i[0] + '</a>' }).join('') + '</div></div>' }
  }

  function page(section, title, meta, side, toolbar, content) {
    var sa = sideActions(section, toolbar)
    return shell(section, '<div class="gw-body"><div class="gw-side">' + sa.html + side + '</div><div class="gw-main"><div class="gw-title"><h1 id="PageTitle">' + title + '</h1><span class="meta">' + (meta || '') + '</span></div>' +
      (sa.toolbar ? '<div class="gw-toolbar">' + sa.toolbar + '</div>' : '') + flashHtml() + content + '</div></div>')
  }
  function sideLinks(title, links, activeHref) {
    return '<h4>' + title + '</h4>' + links.map(function (l) { return '<a data-nav="' + l[1] + '" class="' + (l[1] === activeHref ? 'active' : '') + '">' + l[0] + '</a>' }).join('')
  }
  // Tools links at the bottom of the sidebar scroll to a panel of the screen (Notes, Documents, History ...)
  function sideTools(list) {
    return '<h4 class="tools">Tools</h4>' + list.map(function (t) { return '<a data-act="scroll-to" data-target="' + panelId(t[1]) + '" id="Sidebar-Tools-' + t[0].replace(/\s/g, '') + '">' + t[0] + '</a>' }).join('')
  }
  function panelId(title) { return 'Card-' + String(title).replace(/<[^>]*>/g, '').replace(/\(.*$/, '').replace(/[^A-Za-z0-9]+/g, '') }
  var usedPanelIds = {}
  function panel(title, inner, tight, right) {
    var pid = panelId(title), n = usedPanelIds[pid] = (usedPanelIds[pid] || 0) + 1
    if (n > 1) pid += '-' + n
    return '<div class="gw-panel" id="' + pid + '"><div class="hd"><span>' + title + '</span>' + (right || '') + '</div><div class="bd' + (tight ? ' tight' : '') + '">' + inner + '</div></div>' }
  function btn(act, label, extra, id) { return '<button type="button" class="gw-btn ' + (extra || '') + '" data-act="' + act + '"' + (id ? ' id="' + id + '"' : '') + '>' + label + '</button>' }
  function statusPill(s) { var c = /Force|Bound|Issued|Approved|Paid|Current/.test(s) ? 'ok' : /Cancel|Withdrawn|Reject|Void|Past Due|Reversed|Lapse/.test(s) ? 'bad' : 'warn'; return '<span class="pill ' + c + '">' + esc(s) + '</span>' }

  // ---------------- list views: sorting, paging, row selection, toolbar ----------------
  var lv = {}
  function lvTable(id, cols, items, o) {
    o = o || {}
    var st = lv[id] || (lv[id] = { sort: null, page: 0, sel: {}, keys: [] })
    var list = items.slice()
    if (st.sort) { var sc = cols[st.sort.c]; list.sort(function (a, b) { var x = sc.val(a), y = sc.val(b); return (x < y ? -1 : x > y ? 1 : 0) * st.sort.d }) }
    var size = o.pageSize || 0, pages = size ? Math.max(1, Math.ceil(list.length / size)) : 1
    if (st.page >= pages) st.page = pages - 1
    var view = size ? list.slice(st.page * size, (st.page + 1) * size) : list
    st.keys = o.select ? view.filter(function (it) { return !o.canSelect || o.canSelect(it) }).map(function (it, i) { return String(o.key(it)) }) : []
    var head = '<tr>' + (o.select ? '<th style="width:26px"><input type="checkbox" id="' + id + '-selectAll" data-act="lv-all" data-lv="' + id + '"></th>' : '') + cols.map(function (c, i) {
      var arrow = st.sort && st.sort.c === i ? (st.sort.d > 0 ? ' &#9650;' : ' &#9660;') : ''
      return '<th class="' + (c.num ? 'num ' : '') + (c.val ? 'sortable' : '') + '"' + (c.val ? ' id="' + id + '-header-' + i + '" data-act="lv-sort" data-lv="' + id + '" data-col="' + i + '"' : '') + '>' + c.label + arrow + '</th>'
    }).join('') + '</tr>'
    var rows = view.map(function (it, i) {
      var key = o.select ? String(o.key(it)) : i, on = !!st.sel[key], can = !o.canSelect || o.canSelect(it)
      return '<tr' + (o.rowId ? ' id="' + o.rowId(it, i) + '"' : '') + (on ? ' class="sel"' : '') + '>' + (o.select ? '<td><input type="checkbox" id="' + id + '-' + i + '-select" data-act="lv-check" data-lv="' + id + '" data-key="' + esc(key) + '"' + (on ? ' checked' : '') + (can ? '' : ' disabled') + '></td>' : '') +
        cols.map(function (c) { return '<td' + (c.num ? ' class="num"' : '') + '>' + c.html(it, i) + '</td>' }).join('') + '</tr>'
    }).join('')
    var pager = pages > 1 ? '<div class="lv-pager" id="' + id + '-pager"><a class="gw-btn sm' + (st.page === 0 ? ' disabled' : '') + '" data-act="lv-page" data-lv="' + id + '" data-d="-1" id="' + id + '-prev">&lsaquo; Previous</a> <span id="' + id + '-pageinfo">Page ' + (st.page + 1) + ' of ' + pages + '</span> (' + list.length + ' items) <a class="gw-btn sm' + (st.page >= pages - 1 ? ' disabled' : '') + '" data-act="lv-page" data-lv="' + id + '" data-d="1" id="' + id + '-next">Next &rsaquo;</a></div>' : ''
    return (o.toolbar ? '<div class="lv-tb">' + o.toolbar + '</div>' : '') + '<table class="gw-lv" id="' + id + '"><thead>' + head + '</thead><tbody>' + rows + '</tbody></table>' + pager
  }
  function lvSelected(id) { var st = lv[id]; return st ? Object.keys(st.sel).filter(function (k) { return st.sel[k] }) : [] }

  // ---------------- Test Lab (not part of the application under test) ----------------
  function labHtml() {
    var cfg = IC.enabled(), n = cfg.ids.length
    var h = '<button class="lab-fab" data-act="lab-toggle" id="TestLab-toggle">Test Lab' + (n ? '<span class="badge-defects">' + n + '</span>' : '') + '</button>'
    if (!lab.open) return h
    h += '<div class="lab-panel" id="TestLab-panel"><div class="hd"><span>Test Lab</span><a data-act="lab-toggle" style="color:#fff">close</a></div><div class="bd">' +
      '<p>This panel is for testers. It is <b>not</b> part of the application under test.</p>' +
      '<h4>Test users (password Test@123)</h4><table><tr><td><code>agent1</code></td><td>Producer</td></tr><tr><td><code>uw1</code></td><td>Underwriter</td></tr><tr><td><code>admin1</code></td><td>Administrator</td></tr><tr><td><code>adj1</code></td><td>Adjuster (pays up to $5,000)</td></tr><tr><td><code>sup1</code></td><td>Claims Supervisor (up to $25,000)</td></tr><tr><td><code>bill1</code></td><td>Billing Clerk</td></tr><tr><td><code>locked1</code></td><td>locked</td></tr></table>' +
      '<h4>Documents</h4><a href="requirements.html" target="_blank">Business requirements and rating rules</a>' +
      '<h4>Data</h4>' + btn('lab-reset', 'Reset all data', 'sm') +
      '<h4>Billing date (simulated)</h4><p style="margin:0 0 4px">Billing date: <b id="TestLab-billingDate">' + IC.fmtDate(IC.billingDate()) + '</b> (today ' + (IC.clockOffset() >= 0 ? '+' : '') + IC.clockOffset() + ' days)</p>' +
      btn('lab-clock', '+1 day', 'sm', 'TestLab-clock1').replace('data-act', 'data-n="1" data-act') + btn('lab-clock', '+7 days', 'sm', 'TestLab-clock7').replace('data-act', 'data-n="7" data-act') + btn('lab-clock', '+30 days', 'sm', 'TestLab-clock30').replace('data-act', 'data-n="30" data-act') + btn('lab-clock', '+1 year', 'sm', 'TestLab-clock365').replace('data-act', 'data-n="365" data-act') + btn('lab-clock', 'Reset', 'sm', 'TestLab-clock0').replace('data-act', 'data-n="0" data-act') + '<br>' + btn('lab-batch', 'Run billing batch now', 'sm', 'TestLab-batch') +
      '<h4>Defect mode</h4><p style="margin:0 0 4px">Status: <b>' + (cfg.mode === 'off' ? 'Off - app behaves correctly' : cfg.mode === 'mystery' ? n + ' hidden defects active' : n + ' defects active') + '</b></p>' +
      btn('lab-off', 'Defects off', 'sm', 'TestLab-off') + btn('lab-mystery', 'Mystery: policy (5 hidden)', 'sm', 'TestLab-mystery') + btn('lab-mystery-billing', 'Mystery: billing (5 hidden)', 'sm', 'TestLab-mysteryBilling') + btn('lab-mystery-claims', 'Mystery: claims (5 hidden)', 'sm', 'TestLab-mysteryClaims') + btn('lab-all', 'Enable all ' + IC.DEFECTS.length, 'sm', 'TestLab-all') +
      '<h4>Answer key</h4>' + btn('lab-key', lab.key ? 'Hide answer key' : 'Reveal answer key (spoilers)', 'sm', 'TestLab-key')
    if (lab.key) {
      h += '<table class="lab-key">' + IC.DEFECTS.map(function (d) {
        var on = cfg.ids.indexOf(d.id) !== -1
        return '<tr style="' + (on ? 'background:#f1ecfb' : 'opacity:.55') + '"><td>' + d.id + (on ? ' *' : '') + '</td><td><b>' + d.area + '</b> (' + d.sev + ')<br>' + esc(d.text) + '<br><i>' + esc(d.where) + '</i></td></tr>'
      }).join('') + '</table><p>* active now. Faded rows are not active.</p>'
    }
    return h + '</div></div>'
  }

  function modalHtml() {
    return '<div class="gw-ov"><div class="gw-modal" role="dialog" id="ConfirmDialog"><div class="hd">' + esc(modal.title) + '</div><div class="bd">' + modal.body + '</div><div class="ft">' +
      btn('modal-ok', modal.okLabel || 'OK', 'primary', 'ConfirmDialog-OK') + (modal.noCancel ? '' : btn('modal-cancel', 'Cancel', '', 'ConfirmDialog-Cancel')) + '</div></div></div>'
  }

  // ---------------- desktop ----------------
  function viewDesktop() {
    var subs = db.submissions.filter(function (s) { return s.status === 'Draft' || s.status === 'Quoted' })
    var pend = db.submissions.filter(function (s) { return (s.status === 'Draft' || s.status === 'Quoted') && IC.uwIssues(s).some(function (i) { return i.requested && !i.approved }) })
    var inner = ''
    if (user.role === 'Underwriter') {
      inner += panel('Approval Requests (' + pend.length + ')', pend.length ? '<table class="gw-lv" id="DesktopApprovals"><thead><tr><th>Submission</th><th>Account</th><th>Pending issues</th><th>Status</th></tr></thead><tbody>' +
        pend.map(function (s) {
          var a = find(db.accounts, s.acct), n = IC.uwIssues(s).filter(function (i) { return i.requested && !i.approved }).length
          return '<tr><td><a data-nav="#/submission/' + s.id + '/6">SUB-' + s.id + '</a></td><td>' + esc(IC.acctName(a)) + '</td><td>' + n + '</td><td>' + statusPill(s.status) + '</td></tr>'
        }).join('') + '</tbody></table>' : '<div class="empty">No approvals waiting.</div>', true)
    }
    inner += panel('My Open Submissions (' + subs.length + ')', subs.length ? lvTable('DesktopSubmissions', [
      { label: 'Submission', val: function (s) { return s.id }, html: function (s) { return '<a data-nav="#/submission/' + s.id + '/' + s.maxStep + '">SUB-' + s.id + '</a>' } },
      { label: 'Account', val: function (s) { return IC.acctName(find(db.accounts, s.acct)) }, html: function (s) { var a = find(db.accounts, s.acct); return '<a data-nav="#/account/' + a.id + '">' + esc(IC.acctName(a)) + '</a>' } },
      { label: 'Product', val: function (s) { return s.data.product + (s.kind || '') }, html: function (s) { return esc(s.data.product) + (s.kind ? ' <span class="muted">(' + s.kind + ')</span>' : '') } },
      { label: 'Status', val: function (s) { return s.status }, html: function (s) { return statusPill(s.status) } },
      { label: 'Step', val: function (s) { return s.maxStep }, html: function (s) { return IC.stepNames(s)[Math.min(s.maxStep, 8)] } }],
      subs, { select: true, key: function (s) { return s.id }, pageSize: 8, toolbar: btn('sub-withdraw-sel', 'Withdraw Selected', 'sm', 'DesktopSubmissions-Withdraw') }) : '<div class="empty">You have no open submissions. Use Account &gt; New Account to start.</div>', true)
    inner += claimsDesktop() + billingDesktop()
    inner += panel('Recent Policies', policyTable(db.policies.slice().reverse().slice(0, 6), 'DesktopPoliciesLV'), true)
    return page('desktop', 'Desktop', 'Welcome, ' + esc(user.name), sideLinks('Desktop', [['My Desktop', '#/desktop'], ['New Account', '#/account/new'], ['Search', '#/search']], '#/desktop'), '', activitiesPanel() + inner)
  }

  function policyTable(list, id) {
    if (!list.length) return '<div class="empty">No policies.</div>'
    return lvTable(id || 'PoliciesLV', [
      { label: 'Policy #', val: function (p) { return p.number }, html: function (p) { return '<a data-nav="#/policy/' + p.id + '">' + p.number + '</a>' } },
      { label: 'Account', val: function (p) { return IC.acctName(find(db.accounts, p.acct)) }, html: function (p) { return esc(IC.acctName(find(db.accounts, p.acct))) } },
      { label: 'Effective', val: function (p) { return p.eff }, html: function (p) { return IC.fmtDate(p.eff) } },
      { label: 'Expiration', val: function (p) { return p.exp }, html: function (p) { return IC.fmtDate(p.exp) } },
      { label: 'Status', val: function (p) { return p.status }, html: function (p) { return statusPill(p.status) } },
      { label: 'Total premium', num: true, val: function (p) { return p.premium }, html: function (p) { return IC.money(p.premium) } }], list, { pageSize: 8 })
  }

  // ---------------- search ----------------
  function viewSearch() {
    var P = 'SearchPage-AccountSearch'
    var inner = panel('Account Search', '<div class="gw-cols"><div>' + fld('search', 'Last Name / Company', 'last', P, { ph: 'contains' }) + fld('search', 'First Name', 'first', P) + '</div><div>' +
      fld('search', 'Account Number', 'acct', P) + fld('search', 'State', 'state', P, { type: 'select', options: STATE_LIST }) + '</div></div>' +
      '<div class="gw-toolbar" style="margin:0 0 0 190px">' + btn('search-accts', 'Search', 'primary', P + '-Search') + btn('search-reset', 'Reset', '', P + '-Reset') + '</div>')
    inner += panel('Policy Search', fld('search', 'Policy Number', 'policy', 'SearchPage-PolicySearch') + '<div class="gw-toolbar" style="margin:0 0 0 190px">' + btn('search-pols', 'Search', 'primary', 'SearchPage-PolicySearch-Search') + '</div>')
    inner += panel('Claim Search', fld('search', 'Claim Number', 'claim', 'SearchPage-ClaimSearch', { ph: 'CL0007001' }) + fld('search', 'Status', 'cstatus', 'SearchPage-ClaimSearch', { type: 'select', options: ['Open', 'Closed'] }) + (XC ? XC.claimSearchFields('SearchPage-ClaimSearch') : '') + '<div class="gw-toolbar" style="margin:0 0 0 190px">' + btn('search-claims', 'Search', 'primary', 'SearchPage-ClaimSearch-Search') + '</div>')
    if (searchRes) {
      if (searchRes.claims) inner += panel('Claim Results (' + searchRes.claims.length + ')', claimTable(searchRes.claims), true)
      if (searchRes.accounts) {
        inner += panel('Account Results (' + searchRes.accounts.length + ')', searchRes.accounts.length ? lvTable('AccountResultsLV', [
          { label: 'Account #', val: function (a) { return a.id }, html: function (a, i) { return '<a id="AccountResultsLV-' + i + '-AccountNumber" data-nav="#/account/' + a.id + '">' + a.id + '</a>' } },
          { label: 'Name', val: function (a) { return IC.acctName(a) }, html: function (a) { return esc(IC.acctName(a)) } },
          { label: 'Type', val: function (a) { return a.type }, html: function (a) { return a.type } },
          { label: 'City', val: function (a) { return a.city }, html: function (a) { return esc(a.city) } },
          { label: 'State', val: function (a) { return a.state }, html: function (a) { return a.state } }],
          searchRes.accounts, { select: true, key: function (a) { return a.id }, pageSize: 8, toolbar: btn('acct-sub-sel', 'New Submission', 'sm', 'AccountResultsLV-NewSubmission') }) : '<div class="empty">No accounts matched your search criteria.</div>', true)
      }
      if (searchRes.policies) inner += panel('Policy Results (' + searchRes.policies.length + ')', policyTable(searchRes.policies, 'PolicyResultsLV'), true)
    }
    return page('search', 'Search', '', sideLinks('Search', [['Accounts and Policies', '#/search'], ['New Account', '#/account/new']], '#/search'), '', inner)
  }

  function runAccountSearch() {
    var s = searchForm
    var norm = function (x) { return IC.def('D09') ? String(x || '') : String(x || '').toLowerCase() }
    var res = db.accounts.filter(function (a) {
      if (s.acct && String(a.id) !== s.acct.trim()) return false
      if (s.state && a.state !== s.state) return false
      if (s.last && norm(a.type === 'Company' ? a.company : a.last).indexOf(norm(s.last.trim())) === -1) return false
      if (s.first && norm(a.first).indexOf(norm(s.first.trim())) === -1) return false
      return true
    })
    searchRes = { accounts: res }
  }

  // ---------------- accounts ----------------
  function viewNewAccount() {
    if (!acctForm) acctForm = { type: 'Person', first: '', last: '', company: '', dob: '', addr: '', city: '', state: '', zip: '', phone: '', email: '' }
    var P = 'NewAccount-NewAccountScreen-NewAccountDV', f = acctForm
    var left = fld('acct', 'Account Type', 'type', P, { type: 'radio', options: ['Person', 'Company'], refresh: true })
    if (f.type === 'Person') left += fld('acct', 'First Name', 'first', P, { req: 1 }) + fld('acct', 'Last Name', 'last', P, { req: 1 }) + fld('acct', 'Date of Birth', 'dob', P, { req: 1, ph: 'MM/DD/YYYY' })
    else left += fld('acct', 'Company Name', 'company', P, { req: 1 })
    left += fld('acct', 'Phone', 'phone', P, { ph: '555-555-5555' }) + fld('acct', 'Email', 'email', P)
    var right = fld('acct', 'Address', 'addr', P, { req: 1 }) + fld('acct', 'City', 'city', P, { req: 1 }) + fld('acct', 'State', 'state', P, { req: 1, type: 'select', options: STATE_LIST }) + fld('acct', 'ZIP Code', 'zip', P, { req: 1, max: 5 })
    var tb = btn('acct-create', 'Create Account', 'primary', 'NewAccount-NewAccountScreen-Update') + btn('acct-cancel', 'Cancel', '', 'NewAccount-NewAccountScreen-Cancel')
    return page('account', 'New Account', '', sideLinks('Account', [['New Account', '#/account/new'], ['Search Accounts', '#/search']], '#/account/new'), tb,
      panel('Account Information', '<div class="gw-cols"><div>' + left + '</div><div>' + right + '</div></div>') + '<p class="muted">* Required field</p>')
  }

  function createAccount() {
    var f = acctForm, e = []
    function err(p, m) { e.push({ path: p, msg: m }) }
    if (f.type === 'Person') {
      if (!f.first.trim()) err('first', 'First Name is required.')
      if (!f.last.trim()) err('last', 'Last Name is required.')
      var d = IC.parseDate(f.dob)
      if (!f.dob) err('dob', 'Date of Birth is required.')
      else if (!d) err('dob', 'Date of Birth must be in the format MM/DD/YYYY.')
      else if (d > IC.today()) err('dob', 'Date of Birth cannot be in the future.')
    } else if (!f.company.trim()) err('company', 'Company Name is required.')
    if (!f.addr.trim()) err('addr', 'Address is required.')
    if (!f.city.trim()) err('city', 'City is required.')
    if (!f.state) err('state', 'State is required.')
    if (!f.zip) err('zip', 'ZIP Code is required.')
    else if (!/^\d{5}$/.test(f.zip)) err('zip', 'ZIP Code must be 5 digits.')
    if (f.phone && !/^\d{3}-\d{3}-\d{4}$/.test(f.phone)) err('phone', 'Phone must be in the format 555-555-5555.')
    if (f.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) err('email', 'Email address is not valid.')
    if (!e.length && !IC.def('D10')) {
      var dup = db.accounts.filter(function (a) { return f.type === 'Person' ? (a.type === 'Person' && a.first.toLowerCase() === f.first.trim().toLowerCase() && a.last.toLowerCase() === f.last.trim().toLowerCase() && a.dob === f.dob) : (a.type === 'Company' && a.company.toLowerCase() === f.company.trim().toLowerCase()) })[0]
      if (dup) err('first', 'A matching account already exists (Account ' + dup.id + '). Open the existing account instead.')
    }
    if (e.length) { markErrors('acct', e); say('err', e.map(function (x) { return x.msg })); render(); return }
    var a = { id: IC.nextId('acct'), type: f.type, first: f.first.trim(), last: f.last.trim(), company: f.company.trim(), dob: f.dob, addr: f.addr.trim(), city: f.city.trim(), state: f.state, zip: f.zip, phone: f.phone, email: f.email, created: IC.today() }
    db.accounts.push(a); IC.save(); acctForm = null
    say('info', ['Account ' + a.id + ' was created.']); go('#/account/' + a.id)
  }

  function viewAccount(id) {
    var a = find(db.accounts, id)
    if (!a) return notFound('Account ' + id)
    var subs = db.submissions.filter(function (s) { return s.acct === a.id })
    var pols = db.policies.filter(function (p) { return p.acct === a.id })
    var tb = btn('new-sub', 'New Submission', 'primary', 'AccountFile-NewSubmission')
    var inner = panel('Account Summary', '<dl class="kv" id="AccountFile_Summary"><dt>Account Number</dt><dd id="AccountFile_Summary-AccountNumber">' + a.id + '</dd><dt>Name</dt><dd>' + esc(IC.acctName(a)) + '</dd><dt>Type</dt><dd>' + a.type + '</dd>' +
      (a.type === 'Person' ? '<dt>Date of Birth</dt><dd>' + esc(a.dob) + '</dd>' : '') + '<dt>Address</dt><dd>' + esc(a.addr) + ', ' + esc(a.city) + ', ' + a.state + ' ' + a.zip + '</dd><dt>Phone</dt><dd>' + esc(a.phone || '-') + '</dd><dt>Email</dt><dd>' + esc(a.email || '-') + '</dd></dl>')
    inner += panel('Submissions (' + subs.length + ')', subs.length ? '<table class="gw-lv"><thead><tr><th>Submission</th><th>Product</th><th>Status</th><th class="num">Quoted total</th></tr></thead><tbody>' + subs.map(function (s) {
      var open = s.status === 'Draft' || s.status === 'Quoted'
      return '<tr><td>' + (open ? '<a data-nav="#/submission/' + s.id + '/' + s.maxStep + '">SUB-' + s.id + '</a>' : 'SUB-' + s.id) + '</td><td>' + esc(s.data.product) + '</td><td>' + statusPill(s.status) + '</td><td class="num">' + (s.quote ? IC.money(s.quote.total) : '-') + '</td></tr>'
    }).join('') + '</tbody></table>' : '<div class="empty">No submissions.</div>', true)
    inner += panel('Policies (' + pols.length + ')', policyTable(pols, 'AccountPoliciesLV'), true)
    inner += notesPanel(a, 'account:' + a.id)
    return page('account', 'Account File Summary', '', sideLinks('Account File', [['Summary', '#/account/' + a.id], ['Search Accounts', '#/search']], '#/account/' + a.id) +
      sideTools([['Submissions', 'Submissions'], ['Policies', 'Policies'], ['Notes', 'Notes']]), tb, inner)
  }

  function notFound(what) {
    return page('desktop', 'Not found', '', sideLinks('Desktop', [['My Desktop', '#/desktop']], ''), '', panel('Error', '<p>' + esc(what) + ' could not be found.</p>'))
  }

  // ---------------- submission wizard ----------------
  var curSub = null, curAcct = null, curStep = 0

  function roIf(c, o) { return c ? Object.assign({}, o, { type: 'ro' }) : o }
  function jobFirst(sub) { return sub.kind ? 2 : 0 }
  function jobName(sub) { return sub.kind === 'Change' ? 'Policy Change' : sub.kind === 'Renewal' ? 'Renewal' : sub.data.product + ' Submission' }
  // Sidebar of a job: the job and its status, the "Policy Contract" steps (indented), then Risk Analysis, Quote and
  // Policy Review, then Tools. Steps that cannot be reached yet are greyed out.
  function sideSteps(sub) {
    var names = IC.stepNames(sub)
    function step(n, i, sub2) {
      var reach = i <= sub.maxStep && (i < 7 || sub.quote)
      var cls = 'step ' + (sub2 ? 'sub ' : '') + (i === curStep ? 'active ' : '') + (reach ? 'ok' : 'locked')
      return '<div class="' + cls + '" id="SubmissionWizard-Step-' + n.replace(/\s/g, '') + '"' + (reach ? ' data-act="goto-step" data-step="' + i + '"' : '') + '><span class="tick">' + (i < sub.maxStep && i !== curStep ? '&#10003;' : '') + '</span>' + n + '</div>'
    }
    var out = '<div class="gw-jobhd"><div class="t" id="Sidebar-JobTitle">' + (sub.kind ? jobName(sub) : 'Submission') + ' SUB-' + sub.id + '</div><div class="s" id="Sidebar-JobStatus">' + esc(sub.status) + '</div></div>'
    out += '<h4 class="grp">&#9662; Policy Contract</h4>'
    names.forEach(function (n, i) { if (i >= jobFirst(sub) && i <= 5) out += step(n, i, true) })
    names.forEach(function (n, i) { if (i > 5) out += step(n, i, false) })
    return out + '<h4 class="tools">Tools</h4><a data-nav="#/account/' + sub.acct + '" id="Sidebar-Tools-Account">Account File</a>' + (sub.polId ? '<a data-nav="#/policy/' + sub.polId + '" id="Sidebar-Tools-PolicyFile">Policy File</a>' : '') + '<a data-act="ws-toggle" id="Sidebar-Tools-Worksheet">Worksheet</a>'
  }

  function viewSubmission(id, step) {
    var sub = find(db.submissions, id)
    if (!sub) return notFound('Submission ' + id)
    curSub = sub; curAcct = find(db.accounts, sub.acct); curStep = Math.max(jobFirst(sub), Math.min(8, +step || 0))
    if (sub.status === 'Bound' || sub.status === 'Withdrawn') return page('account', 'SUB-' + sub.id, '', sideLinks('Submission', [['Back to account', '#/account/' + sub.acct]], ''), '', panel('Submission closed', '<p>This submission is ' + sub.status + ' and can no longer be edited.</p>'))
    if (curStep >= 7 && !sub.quote) curStep = 6
    // Close Options holds Withdraw Transaction (as in the product); the id SubmissionWizard-Withdraw stays on that item
    var closeOpts = '<span class="gw-menu' + (openMenu === 'close' ? ' open' : '') + '"><button type="button" class="gw-btn" data-act="menu-close" id="SubmissionWizard-CloseOptions"><u>C</u>lose Options &#9662;</button><div class="items" id="SubmissionWizard-CloseOptions-menu"><a data-act="withdraw" id="SubmissionWizard-Withdraw">Withdraw Transaction</a></div></span>'
    var tb = btn('step-back', '&lt; Back', '', 'SubmissionWizard-Back') + btn('step-next', 'Next &gt;', 'primary', 'SubmissionWizard-Next') +
      (sub.maxStep >= 5 || curStep >= 5 ? btn('quote', '<u>Q</u>uote', '', 'SubmissionWizard-Quote') : '') + btn('save-draft', '<u>S</u>ave Draft', '', 'SubmissionWizard-SaveDraft') + closeOpts
    if (curStep === 8) {
      tb = btn('step-back', '&lt; Back', '', 'SubmissionWizard-Back') + '<span class="gw-menu' + (openMenu === 'bind' ? ' open' : '') + '"><button type="button" class="gw-btn primary" data-act="menu-bind" id="SubmissionWizard-BindOptions">Bind Options &#9662;</button><div class="items" id="SubmissionWizard-BindOptions-menu">' +
        (sub.kind === 'Change' ? '' : '<a data-act="bind-only" id="SubmissionWizard-BindOptions-BindOnly">Bind Only</a>') + '<a data-act="bind-issue" id="SubmissionWizard-BindOptions-Issue">' + (sub.kind === 'Change' ? 'Issue Change' : sub.kind === 'Renewal' ? 'Issue Renewal' : 'Issue Policy') + '</a></div></span>' + btn('save-draft', '<u>S</u>ave Draft', '', 'SubmissionWizard-SaveDraft') + closeOpts
    }
    var meta = statusPill(sub.status)
    var first = jobFirst(sub), total = IC.stepNames(sub).length - first
    var title = IC.stepNames(sub)[curStep] + (curStep <= 6 ? ' (Step ' + (curStep - first + 1) + ' of ' + total + ')' : '')
    return page(sub.kind ? 'policy' : 'account', title, meta, sideSteps(sub), tb, wizardStep(sub)) + worksheetHtml(sub)
  }

  function worksheetHtml(sub) {
    var issues = IC.uwIssues(sub), q = sub.quote
    var blockQ = issues.filter(function (i) { return i.sev === 'Block Quote' }).length, blockB = issues.filter(function (i) { return i.sev === 'Block Bind' && !i.approved }).length
    var summary = (q ? 'Total ' + (q.change ? 'change ' + IC.money(q.change.total) : 'cost ' + IC.money(q.total)) : 'Not quoted') + ' &nbsp;|&nbsp; Issues: ' + issues.length + (blockQ ? ' (' + blockQ + ' block quote)' : '') + (blockB ? ' (' + blockB + ' block bind)' : '')
    var body = ''
    if (ws.open) {
      body = '<div class="ws-body" id="SubmissionWizard-Worksheet-body">' +
        (q ? '<table class="gw-lv"><tbody><tr><td>Premium</td><td class="num">' + IC.money(q.premium) + '</td><td>Policy fee</td><td class="num">' + IC.money(q.fee) + '</td><td>Surcharge</td><td class="num">' + IC.money(q.tax) + '</td><td><b>Total</b></td><td class="num"><b>' + IC.money(q.total) + '</b></td></tr></tbody></table>' : '<div class="empty">No quote yet. Use Quote when the steps up to Coverages are complete.</div>') +
        (issues.length ? '<table class="gw-lv"><thead><tr><th>Type</th><th>Underwriting issue</th><th>Status</th></tr></thead><tbody>' + issues.map(function (i) { return '<tr><td>' + i.sev + '</td><td>' + esc(i.msg) + '</td><td>' + (i.approved ? 'Approved' : i.requested ? 'Approval requested' : 'Open') + '</td></tr>' }).join('') + '</tbody></table>' : '<div class="empty">No underwriting issues.</div>') + '</div>'
    }
    return '<div class="ws-dock" id="SubmissionWizard-Worksheet"><div class="ws-bar"><b>Worksheet</b> &nbsp; <span id="SubmissionWizard-Worksheet-summary">' + summary + '</span><a class="gw-btn sm" data-act="ws-toggle" id="SubmissionWizard-Worksheet-toggle">' + (ws.open ? 'Collapse &#9662;' : 'Expand &#9652;') + '</a></div>' + body + '</div>'
  }

  function startSubmission(acctId) {
    var a = find(db.accounts, acctId)
    var ns = IC.blankSub(a); ns.id = IC.nextId('sub'); ns.acct = a.id; db.submissions.push(ns); IC.save()
    say('info', ['Submission SUB-' + ns.id + ' was created for account ' + a.id + '.']); go('#/submission/' + ns.id + '/0')
  }
  function wizardStep(sub) {
    var d = sub.data
    switch (curStep) {
      case 0: {
        var P = 'SubmissionWizard-OfferingScreen'
        return panel('Offerings', '<table class="gw-lv" id="' + P + '-OfferingLV"><thead><tr><th></th><th>Product</th><th>Description</th></tr></thead><tbody>' +
          Object.keys(IC.LOBS).map(function (n, i) {
            var on = d.product === n
            return '<tr class="' + (on ? 'sel' : '') + '"><td><input type="radio" name="' + P + '-OfferingLV" value="' + esc(n) + '" data-root="sub" data-bind="product" data-refresh="1"' + (on ? ' checked' : '') + ' id="' + P + '-OfferingLV-' + i + '-select"></td><td>' + esc(n) + '</td><td>' + esc(IC.LOBS[n].blurb) + '</td></tr>'
          }).join('') + '</tbody></table>', true) +
          panel('Producer', fld('sub', 'Producer Code', 'producer', P, { type: 'select', options: PRODUCERS, req: 1 }))
      }
      case 1: {
        var Q = 'SubmissionWizard-QualificationScreen'
        var qlob = IC.lobOf(sub)
        if (qlob) return panel('Qualification Questions', qlob.qual.map(function (q) { return fld('sub', q.label, 'qual.' + q.key, Q, { type: 'radio', options: ['Yes', 'No'], req: 1 }) }).join(''))
        return panel('Qualification Questions', fld('sub', 'Insurance cancelled or non-renewed in the last 3 years?', 'qual.cancelled', Q, { type: 'radio', options: ['Yes', 'No'], req: 1 }) +
          fld('sub', 'Any vehicle used for commercial or ride-share driving?', 'qual.commercial', Q, { type: 'radio', options: ['Yes', 'No'], req: 1 }) +
          fld('sub', 'Any DUI convictions in the last 5 years?', 'qual.dui', Q, { type: 'radio', options: ['Yes', 'No'], req: 1 }))
      }
      case 2: {
        var I = 'SubmissionWizard-PolicyInfoScreen-PolicyInfoDV'
        return panel('Policy Information', '<div class="gw-cols"><div>' + fld('sub', 'Effective Date', 'info.eff', I, roIf(sub.kind, { req: 1, ph: 'MM/DD/YYYY' })) + fld('sub', 'Term', 'info.term', I, roIf(sub.kind, { type: 'select', options: ['6 Months', '12 Months'], req: 1 })) +
          fld('sub', 'Base State', 'info.state', I, roIf(sub.kind, { type: 'select', options: STATE_LIST, req: 1, refresh: true })) + fld('sub', 'Payment Plan', 'info.plan', I, roIf(sub.kind === 'Change', { type: 'select', options: IC.PLANS, req: 1 })) + '</div><div>' +
          fld('sub', 'Prior Insurer', 'info.priorInsurer', I, { type: 'select', options: PRIORS, refresh: true }) +
          (d.info.priorInsurer && d.info.priorInsurer !== 'None' ? fld('sub', 'Years with Prior Insurer', 'info.priorYears', I, { req: 1 }) : '') + '</div></div>') +
          panel('Named Insured', '<dl class="kv"><dt>Account</dt><dd>' + esc(IC.acctName(curAcct)) + '</dd><dt>Address</dt><dd>' + esc(curAcct.addr) + ', ' + esc(curAcct.city) + ', ' + curAcct.state + ' ' + curAcct.zip + '</dd></dl>')
      }
      case 3: case 4: case 5:
        if (IC.lobOf(sub)) return lobStep(sub, curStep)
        break
    }
    switch (curStep) {
      case 3: return listStep(sub, 'drivers', 'Drivers', ['Name', 'Date of Birth', 'License #', 'Accidents'], function (x) { return [esc((x.first + ' ' + x.last).trim() || '(new driver)'), esc(x.dob), esc(x.lic), esc(x.accidents)] }, driverForm)
      case 4: return listStep(sub, 'vehicles', 'Vehicles', ['Vehicle', 'VIN', 'Usage', 'Cost New'], function (x) { return [esc(((x.year || '') + ' ' + (x.make || '') + ' ' + (x.model || '')).trim() || '(new vehicle)'), esc(x.vin), esc(x.usage), x.cost ? IC.money(x.cost) : ''] }, vehicleForm)
      case 5: {
        var C = 'SubmissionWizard-CoverageScreen'
        return panel('Policy-level Coverages', fld('sub', 'Bodily Injury / Property Liability', 'cov.liab', C, { type: 'select', options: Object.keys(IC.LIABILITY), req: 1 }) +
          fld('sub', 'Collision Deductible', 'cov.coll', C, { type: 'select', options: ['None', '250', '500', '1000'], req: 1 }) +
          fld('sub', 'Comprehensive Deductible', 'cov.comp', C, { type: 'select', options: ['None', '100', '250', '500'], req: 1 })) +
          panel('Optional Coverages', fld('sub', 'Uninsured Motorist', 'cov.um', C, { type: 'check' }) + fld('sub', 'Rental Reimbursement', 'cov.rental', C, { type: 'check' }) + fld('sub', 'Roadside Assistance', 'cov.roadside', C, { type: 'check' }))
      }
      case 6: return riskStep(sub)
      case 7: return quoteStep(sub)
      case 8: return reviewStep(sub)
    }
    return ''
  }

  function listStep(sub, key, title, cols, rowFn, formFn) {
    var list = sub.data[key], sel = Math.min(sub.sel[key], list.length - 1)
    var P = 'SubmissionWizard-' + title + 'Screen-' + title + 'LV'
    var addBtns = btn('add-' + key, 'Add ' + (key === 'drivers' ? 'Driver' : 'Vehicle'), 'sm', P + '-Add') + (key === 'drivers' && curAcct.type === 'Person' ? ' ' + btn('add-holder', 'Add Account Holder', 'sm', P + '-AddHolder') : '') + ' ' + btn('rm-' + key, 'Remove', 'sm', P + '-Remove')
    var inner = panel(title + ' (' + list.length + ')', list.length ? '<table class="gw-lv" id="' + P + '"><thead><tr>' + cols.map(function (c) { return '<th>' + c + '</th>' }).join('') + '</tr></thead><tbody>' +
      list.map(function (x, i) { return '<tr class="' + (i === sel ? 'sel' : '') + '" data-act="sel-' + key + '" data-idx="' + i + '" id="' + P + '-' + i + '">' + rowFn(x).map(function (c) { return '<td>' + c + '</td>' }).join('') + '</tr>' }).join('') + '</tbody></table>' :
      '<div class="empty" id="' + P + '-empty">No ' + key + ' have been added.</div>', true, addBtns)
    if (list.length) inner += panel((key === 'drivers' ? 'Driver ' : 'Vehicle ') + (sel + 1) + ' Details', formFn(sel, 'SubmissionWizard-' + title + 'Screen-' + title + 'DV'))
    return inner
  }
  // ---------------- generic line of business steps (declarative sections and coverages, see ic-core.js) ----------------
  function capKey(k) { return k.charAt(0).toUpperCase() + k.slice(1) }
  function lobFieldHtml(f, path, prefix, id) {
    var o = { req: f.req ? 1 : 0, id: id }
    if (f.type) o.type = f.type
    if (f.options) o.options = f.options
    if (f.ph) o.ph = f.ph
    if (f.max) o.max = f.max
    return fld('sub', f.label, path, prefix, o)
  }
  function lobFieldCols(s, base, P, idp) {
    var half = Math.ceil(s.fields.length / 2)
    var cols = [s.fields.slice(0, half), s.fields.slice(half)]
    return '<div class="gw-cols">' + cols.map(function (c) { return '<div>' + c.map(function (f) { return lobFieldHtml(f, base + '.' + f.path, P, P + '-' + idp + f.path) }).join('') + '</div>' }).join('') + '</div>'
  }
  function lobStep(sub, step) {
    var l = IC.lobOf(sub), out = ''
    if (step === 5) return lobCovStep(sub, l)
    l.sections.forEach(function (s) {
      if (s.step !== step) return
      var cap = capKey(s.key), P = 'SubmissionWizard-' + cap + 'Screen-' + cap + 'DV'
      if (!s.repeating) { out += panel(s.title, lobFieldCols(s, 'risk.' + s.key, P, '')); return }
      var list = sub.data.risk[s.key], sel = Math.min(sub.sel[s.key] || 0, list.length - 1), LV = 'SubmissionWizard-' + cap + 'Screen-' + cap + 'LV'
      var colDefs = (s.columns || s.fields.slice(0, 4).map(function (f) { return f.path })).map(function (p) { return s.fields.filter(function (f) { return f.path === p })[0] })
      var item = s.item || s.title
      var addBtns = btn('lob-add', 'Add ' + item, 'sm', LV + '-Add').replace('data-act', 'data-sec="' + s.key + '" data-act') + ' ' + btn('lob-rm', 'Remove', 'sm', LV + '-Remove').replace('data-act', 'data-sec="' + s.key + '" data-act')
      out += panel(s.title + ' (' + list.length + ')', list.length ? '<table class="gw-lv" id="' + LV + '"><thead><tr>' + colDefs.map(function (f) { return '<th>' + esc(f.label) + '</th>' }).join('') + '</tr></thead><tbody>' +
        list.map(function (x, i) { return '<tr class="' + (i === sel ? 'sel' : '') + '" data-act="lob-sel" data-sec="' + s.key + '" data-idx="' + i + '" id="' + LV + '-' + i + '">' + colDefs.map(function (f) { return '<td>' + esc(x[f.path]) + '</td>' }).join('') + '</tr>' }).join('') + '</tbody></table>' :
        '<div class="empty" id="' + LV + '-empty">No ' + esc(s.title.toLowerCase()) + ' have been added.</div>', true, addBtns)
      if (list.length) out += panel(item + ' ' + (sel + 1) + ' Details', lobFieldCols(s, 'risk.' + s.key + '.' + sel, P, s.key + '-' + sel + '-'))
    })
    return out
  }
  function lobCovStep(sub, l) {
    IC.lobSyncCov(sub)
    var C = 'SubmissionWizard-CoverageScreen', groups = [], by = {}
    l.coverages.forEach(function (c) { var g = c.group || 'Coverages'; if (!by[g]) { by[g] = []; groups.push(g) } by[g].push(c) })
    return groups.map(function (g) {
      return panel(g, by[g].map(function (c) {
        var lbl = c.label + (c.flat ? ' - ' + IC.money(c.flat) + ' per 12 months' : '')
        if (c.type === 'ro') return '<div class="gw-row"><label class="gw-lbl" for="' + C + '-cov-' + c.key + '">' + esc(lbl) + '</label><div class="gw-val"><div class="ro" id="' + C + '-cov-' + c.key + '">' + IC.money(c.calc(sub.data.cov, sub.data)) + '</div></div></div>'
        return fld('sub', lbl, 'cov.' + c.key, C, { type: c.type, options: c.options, req: c.type === 'check' ? 0 : 1 })
      }).join(''))
    }).join('')
  }
  function lobRoPanels(d) {
    var l = IC.lobOf({ data: d }), out = ''
    l.sections.forEach(function (s) {
      var v = d.risk[s.key]
      if (!s.repeating) out += panel(s.title, '<dl class="kv">' + s.fields.map(function (f) { return '<dt>' + esc(f.label) + '</dt><dd>' + (f.type === 'check' ? (v[f.path] ? 'Yes' : 'No') : esc(v[f.path])) + '</dd>' }).join('') + '</dl>')
      else out += panel(s.title, '<table class="gw-lv"><thead><tr>' + s.fields.map(function (f) { return '<th>' + esc(f.label) + '</th>' }).join('') + '</tr></thead><tbody>' + v.map(function (x) { return '<tr>' + s.fields.map(function (f) { return '<td>' + esc(x[f.path]) + '</td>' }).join('') + '</tr>' }).join('') + '</tbody></table>', true)
    })
    out += panel('Coverages', '<dl class="kv" id="PolicyFile_Coverages">' + IC.lobCoverageRows(d).map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>' }).join('') + '</dl>')
    return out
  }
  function lobKv(d) { return IC.lobOf({ data: d }).summary(d).map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>' }).join('') }

  function driverForm(i, P) {
    var b = 'drivers.' + i + '.'
    return '<div class="gw-cols"><div>' + fld('sub', 'First Name', b + 'first', P, { req: 1 }) + fld('sub', 'Last Name', b + 'last', P, { req: 1 }) + fld('sub', 'Date of Birth', b + 'dob', P, { req: 1, ph: 'MM/DD/YYYY' }) +
      fld('sub', 'License Number', b + 'lic', P, { req: 1, ph: 'A1234567' }) + '</div><div>' + fld('sub', 'License State', b + 'licState', P, { type: 'select', options: STATE_LIST, req: 1 }) + fld('sub', 'Years Licensed', b + 'yrs', P, { req: 1 }) +
      fld('sub', 'At-fault Accidents (3 yrs)', b + 'accidents', P, { req: 1 }) + fld('sub', 'Moving Violations (3 yrs)', b + 'violations', P, { req: 1 }) + '</div></div>'
  }
  function vehicleForm(i, P) {
    var b = 'vehicles.' + i + '.'
    return '<div class="gw-cols"><div>' + fld('sub', 'VIN', b + 'vin', P, { req: 1, max: 20 }) + fld('sub', 'Model Year', b + 'year', P, { req: 1 }) + fld('sub', 'Make', b + 'make', P, { req: 1 }) + fld('sub', 'Model', b + 'model', P, { req: 1 }) +
      '</div><div>' + fld('sub', 'Cost New ($)', b + 'cost', P, { req: 1 }) + fld('sub', 'Primary Use', b + 'usage', P, { type: 'select', options: ['Pleasure', 'Commute', 'Business'], req: 1 }) + fld('sub', 'Annual Mileage', b + 'mileage', P, { req: 1 }) + fld('sub', 'Garaging ZIP', b + 'zip', P, { req: 1, max: 5 }) + '</div></div>'
  }

  function riskStep(sub) {
    var issues = IC.uwIssues(sub)
    var canApprove = user.role === 'Underwriter'
    var body = issues.length ? '<table class="gw-lv" id="SubmissionWizard-RiskAnalysisScreen-UWIssuesLV"><thead><tr><th>Type</th><th>Description</th><th>Status</th><th></th></tr></thead><tbody>' + issues.map(function (i, k) {
      var st = i.approved ? statusPill('Approved') : i.sev === 'Block Quote' ? '<span class="pill bad">Not eligible</span>' : i.requested ? '<span class="pill warn">Approval requested</span>' : '<span class="pill warn">Open</span>'
      var act = ''
      if (i.sev === 'Block Bind' && !i.approved) act = canApprove && i.requested ? btn('uw-approve', 'Approve', 'sm', 'UWIssuesLV-' + k + '-Approve').replace('data-act', 'data-key="' + i.key + '" data-act') : !canApprove && !i.requested ? btn('uw-request', 'Request Approval', 'sm', 'UWIssuesLV-' + k + '-Request').replace('data-act', 'data-key="' + i.key + '" data-act') : ''
      return '<tr><td>' + i.sev + '</td><td>' + esc(i.msg) + '</td><td>' + st + '</td><td>' + act + '</td></tr>'
    }).join('') + '</tbody></table>' : '<div class="empty" id="SubmissionWizard-RiskAnalysisScreen-NoIssues">No underwriting issues were found.</div>'
    return panel('Underwriting Issues', body, true) + '<p class="muted">Block Quote issues must be corrected before a quote can be produced. Block Bind issues can be quoted but need Underwriter approval before binding.</p>'
  }

  function quoteStep(sub) {
    var q = sub.quote
    var rows = q.lines.map(function (v) {
      return '<tr class="grp"><td colspan="2">' + esc(v.vehicle) + '</td></tr>' + v.parts.map(function (p) { return '<tr><td>&nbsp;&nbsp;' + esc(p[0]) + '</td><td class="num">' + IC.money(p[1]) + '</td></tr>' }).join('')
    }).join('')
    rows += q.discount ? '<tr><td>' + esc(q.discLabel || 'Multi-car discount') + ' (' + Math.round(q.discPct * 100) + '%)</td><td class="num" id="QuoteScreen-Discount">' + IC.money(q.discount) + '</td></tr>' : ''
    rows += q.adjustment ? '<tr><td>Renewal rate adjustment (3%)</td><td class="num" id="QuoteScreen-Adjustment">' + IC.money(q.adjustment) + '</td></tr>' : ''
    rows += '<tr class="grp"><td>Premium</td><td class="num" id="QuoteScreen-Premium">' + IC.money(q.premium) + '</td></tr><tr><td>Policy fee</td><td class="num" id="QuoteScreen-Fee">' + IC.money(q.fee) + '</td></tr><tr><td>State surcharge (2.5%)</td><td class="num" id="QuoteScreen-Tax">' + IC.money(q.tax) + '</td></tr>' +
      '<tr class="bigrow"><td>Total Cost</td><td class="num" id="QuoteScreen-TotalCost">' + IC.money(q.total) + '</td></tr>'
    var chg = q.change ? panel('Policy Change - effective ' + IC.fmtDate(q.change.date), '<dl class="kv"><dt>Current term premium</dt><dd>' + IC.money(q.change.current) + '</dd><dt>New term premium</dt><dd id="QuoteScreen-ChangeNew">' + IC.money(q.change.newPremium) + '</dd><dt>Difference</dt><dd>' + IC.money(q.change.difference) + '</dd><dt>Days remaining</dt><dd id="QuoteScreen-ChangeDays">' + q.change.remainingDays + ' of ' + q.change.totalDays + '</dd><dt>Prorated change</dt><dd id="QuoteScreen-ChangeProrated">' + IC.money(q.change.prorated) + '</dd><dt>Surcharge (2.5%)</dt><dd>' + IC.money(q.change.tax) + '</dd><dt>Total change</dt><dd id="QuoteScreen-ChangeTotal" style="font-size:14px">' + IC.money(q.change.total) + '</dd></dl>') : ''
    return chg + panel('Quote - ' + esc(sub.data.info.term) + ' term, effective ' + esc(sub.data.info.eff), '<table class="gw-lv" id="QuoteScreen-RatingLV"><tbody>' + rows + '</tbody></table>', true) +
      (q.basis ? panel('Rating Basis', '<dl class="kv" id="QuoteScreen-RatingBasis">' + q.basis.map(function (b) { return '<dt>' + esc(b[0]) + '</dt><dd>' + esc(b[1]) + '</dd>' }).join('') + '</dl>') :
        panel('Rating Basis', '<dl class="kv"><dt>Base state</dt><dd>' + q.state + '</dd><dt>Highest-risk driver</dt><dd>' + esc(q.ratedDriver) + '</dd><dt>Driver factor</dt><dd id="QuoteScreen-DriverFactor">' + q.factor + '</dd></dl>'))
  }

  function reviewStep(sub) {
    var q = sub.quote, d = sub.data
    var total = q.change ? q.change.total : IC.def('D07') ? q.total - q.fee : q.total
    var issues = IC.uwIssues(sub).filter(function (i) { return i.sev === 'Block Bind' && !i.approved })
    return panel('Policy Review', '<dl class="kv"><dt>Account</dt><dd>' + esc(IC.acctName(curAcct)) + '</dd><dt>Product</dt><dd>' + esc(d.product) + '</dd><dt>Producer</dt><dd>' + esc(d.producer) + '</dd><dt>Effective</dt><dd id="PolicyReview-Effective">' + esc(d.info.eff) + '</dd><dt>Term</dt><dd>' + esc(d.info.term) + '</dd><dt>Base state</dt><dd>' + d.info.state + '</dd>' +
      (IC.lobOf(sub) ? lobKv(d) : '<dt>Drivers</dt><dd>' + d.drivers.map(function (x) { return esc(x.first + ' ' + x.last) }).join(', ') + '</dd><dt>Vehicles</dt><dd>' + d.vehicles.map(function (x) { return esc(x.year + ' ' + x.make + ' ' + x.model) }).join(', ') + '</dd>' +
      '<dt>Liability</dt><dd>' + d.cov.liab + '</dd><dt>Collision / Comp</dt><dd>' + d.cov.coll + ' / ' + d.cov.comp + '</dd>') + '<dt>' + (q.change ? 'Total Change' : 'Total Cost') + '</dt><dd id="PolicyReview-TotalCost" style="font-size:14px">' + IC.money(total) + '</dd></dl>') +
      (q.change ? '' : panel('Payment Schedule (' + esc(d.info.plan || 'Monthly') + ')', billingPreview(sub), true)) +
      (issues.length ? '<div class="gw-valres warn"><div class="hd">Binding is blocked</div><ul>' + issues.map(function (i) { return '<li>' + esc(i.msg) + (i.requested ? ' (approval requested)' : '') + '</li>' }).join('') + '</ul></div>' : '')
  }

  // ---------------- wizard actions ----------------
  function touch(sub) { if (sub.quote) { sub.quote = null; sub.status = 'Draft'; if (sub.maxStep > 6) sub.maxStep = 6 } IC.save() }

  function stepNext() {
    var sub = curSub
    if (curStep === 6) return doQuote()
    var errs = IC.validate(sub, curStep)
    if (errs.length) { markErrors('sub', errs); say('err', errs.map(function (e) { return e.msg })); render(); return }
    if (curStep >= 8) return
    var nx = curStep + 1
    flash = null; errPaths = {} // the step passed validation: old messages go away, as in the product
    sub.maxStep = Math.max(sub.maxStep, nx); IC.save()
    go('#/submission/' + sub.id + '/' + nx)
  }
  function stepBack() {
    if (curStep === jobFirst(curSub)) { go(curSub.polId ? '#/policy/' + curSub.polId : '#/account/' + curSub.acct); return }
    if (curStep === 5 && IC.def('D04') && !IC.lobOf(curSub)) { curSub.data.cov = { liab: '100/300', coll: '500', comp: '250', um: false, rental: false, roadside: false }; IC.save() }
    go('#/submission/' + curSub.id + '/' + (curStep - 1))
  }
  function doQuote() {
    var sub = curSub
    var errs = IC.validateAll(sub, 5)
    if (errs.length) {
      var first = errs[0].step
      markErrors('sub', errs.filter(function (e) { return e.step === first }))
      say('err', errs.map(function (e) { return e.msg }))
      sub.maxStep = Math.max(sub.maxStep, first); IC.save()
      curStep = first; render(); return
    }
    var blockers = IC.uwIssues(sub).filter(function (i) { return i.sev === 'Block Quote' })
    sub.maxStep = Math.max(sub.maxStep, 6); IC.save()
    if (blockers.length) { say('err', ['A quote cannot be produced until the following issues are resolved:'].concat(blockers.map(function (b) { return b.msg }))); if (curStep !== 6) { go('#/submission/' + sub.id + '/6') } else render(); return }
    sub.quote = sub.kind === 'Change' ? IC.rateChange(sub, find(db.policies, sub.polId)) : IC.rate(sub); sub.status = 'Quoted'; sub.maxStep = Math.max(sub.maxStep, 7); IC.save()
    say('info', [sub.quote.change ? 'The quote was produced. Total change: ' + IC.money(sub.quote.change.total) + '.' : 'The quote was produced. Total cost: ' + IC.money(sub.quote.total) + '.'])
    go('#/submission/' + sub.id + '/7')
  }
  function doBind(issue) {
    var sub = curSub
    var open = IC.uwIssues(sub).filter(function (i) { return i.sev === 'Block Bind' && !i.approved })
    if (open.length) { say('err', ['Bind is blocked. Underwriter approval is required for:'].concat(open.map(function (i) { return i.msg }))); render(); return }
    var errs = IC.validateAll(sub, 5)
    if (errs.length) { say('err', errs.map(function (e) { return e.msg })); render(); return }
    var jbe = IC.jobBindCheck(sub)
    if (jbe) { say('err', [jbe]); render(); return }
    if (sub.kind === 'Change') {
      var cp = find(db.policies, sub.polId); IC.applyChange(sub, cp, user.name)
      say('info', ['The policy change was issued. Premium change: ' + IC.money(sub.quote.change.total) + '.']); go('#/policy/' + cp.id); return
    }
    if (sub.kind === 'Renewal') {
      var rp = IC.renewalPolicy(sub, find(db.policies, sub.polId), issue ? 'In Force' : 'Bound', user.name)
      say('info', ['Renewal ' + rp.number + ' was ' + (issue ? 'issued and is In Force.' : 'bound.')]); go('#/policy/' + rp.id); return
    }
    var pol = IC.policyFromSub(sub, db, issue ? 'In Force' : 'Bound')
    if (issue) pol.history.push({ t: new Date().toISOString(), what: 'Policy issued', by: user.name })
    sub.status = 'Bound'; db.policies.push(pol); IC.save()
    say('info', ['Policy ' + pol.number + ' was ' + (issue ? 'issued and is In Force.' : 'bound. Use Actions > Issue Policy to put it In Force.')]); go('#/policy/' + pol.id)
  }

  // ---------------- policy file ----------------
  function viewPolicy(id) {
    var p = find(db.policies, id)
    if (!p) return notFound('Policy ' + id)
    var a = find(db.accounts, p.acct), d = p.data
    var canAct = p.status === 'In Force' || p.status === 'Bound'
    var tb = '<span class="gw-menu' + (openMenu === 'actions' ? ' open' : '') + '"><button type="button" class="gw-btn" data-act="menu-actions" id="PolicyFile-Actions">Actions &#9662;</button><div class="items" id="PolicyFile-Actions-menu">' +
      (p.status === 'Bound' ? '<a data-act="issue-pol" id="PolicyFile-Actions-Issue">Issue Policy</a>' : '') + (p.status === 'In Force' ? '<a data-nav="#/policy/' + p.id + '/change" id="PolicyFile-Actions-Change">Change Policy</a><a data-act="renew-pol" id="PolicyFile-Actions-Renew">Renew Policy</a>' : '<a class="off">Change Policy</a><a class="off">Renew Policy</a>') + (canAct ? '<a data-nav="#/policy/' + p.id + '/cancel" id="PolicyFile-Actions-Cancel">Cancel Policy</a>' : '<a class="off">Cancel Policy</a>') + (X ? X.menu(p) : '') + '</div></span>'
    var inner = panel('Policy Summary', '<dl class="kv"><dt>Policy Number</dt><dd id="PolicyFile_Summary-PolicyNumber">' + p.number + '</dd><dt>Status</dt><dd id="PolicyFile_Summary-Status">' + statusPill(p.status) + '</dd><dt>Account</dt><dd><a data-nav="#/account/' + a.id + '">' + esc(IC.acctName(a)) + '</a></dd>' +
      '<dt>Product</dt><dd>' + esc(d.product) + '</dd><dt>Effective</dt><dd>' + IC.fmtDate(p.eff) + '</dd><dt>Expiration</dt><dd>' + IC.fmtDate(p.exp) + '</dd><dt>Term</dt><dd>' + p.term + '</dd><dt>Total Premium</dt><dd id="PolicyFile_Summary-Premium">' + IC.money(p.premium) + '</dd>' +
      (p.renewalOf ? '<dt>Renewal of</dt><dd><a data-nav="#/policy/' + p.renewalOf + '">' + esc(find(db.policies, p.renewalOf).number) + '</a></dd>' : '') + (p.renewedBy ? '<dt>Renewed as</dt><dd><a data-nav="#/policy/' + p.renewedBy + '">' + esc(find(db.policies, p.renewedBy).number) + '</a></dd>' : '') +
      (p.canceled ? '<dt>Canceled</dt><dd>' + IC.fmtDate(p.canceled.date) + ' (' + esc(p.canceled.reason) + '), refund ' + IC.money(p.canceled.refund) + '</dd>' : '') + (X ? X.summaryRows(p) : '') + '</dl>')
    if (IC.lobOf(p)) inner += lobRoPanels(d)
    else {
      inner += panel('Drivers', '<table class="gw-lv"><thead><tr><th>Name</th><th>Date of Birth</th><th>License</th><th>Accidents</th></tr></thead><tbody>' + d.drivers.map(function (x) { return '<tr><td>' + esc(x.first + ' ' + x.last) + '</td><td>' + esc(x.dob) + '</td><td>' + esc(x.lic) + '</td><td>' + esc(x.accidents) + '</td></tr>' }).join('') + '</tbody></table>', true)
      inner += panel('Vehicles', '<table class="gw-lv"><thead><tr><th>Vehicle</th><th>VIN</th><th>Usage</th><th class="num">Cost new</th></tr></thead><tbody>' + d.vehicles.map(function (x) { return '<tr><td>' + esc(x.year + ' ' + x.make + ' ' + x.model) + '</td><td>' + esc(x.vin) + '</td><td>' + esc(x.usage) + '</td><td class="num">' + IC.money(x.cost) + '</td></tr>' }).join('') + '</tbody></table>', true)
    }
    inner += (X ? X.panels(p) : '') + documentsPanel(p)
    inner += notesPanel(p, 'policy:' + p.id)
    inner += panel('Transactions', '<table class="gw-lv"><thead><tr><th>When</th><th>Transaction</th><th>By</th></tr></thead><tbody>' + p.history.map(function (h) { return '<tr><td>' + new Date(h.t).toLocaleString() + '</td><td>' + esc(h.what) + '</td><td>' + esc(h.by) + '</td></tr>' }).join('') + '</tbody></table>', true)
    return page('policy', 'Summary', statusPill(p.status), sideLinks('Policy File', [['Summary', '#/policy/' + p.id], ['Billing', '#/billing/' + p.id], ['Change Policy', '#/policy/' + p.id + '/change'], ['Cancel Policy', '#/policy/' + p.id + '/cancel']], '#/policy/' + p.id) +
      sideTools([['Notes', 'Notes'], ['Documents', 'Documents'], ['History', 'Transactions']]), tb, (IC.openJob(p) ? '<div class="gw-valres info" id="PolicyFile-OpenJob"><div class="hd">Job in progress</div><ul><li>' + IC.openJob(p).kind + ' SUB-' + IC.openJob(p).id + ' is open. <a data-nav="#/submission/' + IC.openJob(p).id + '/' + IC.openJob(p).maxStep + '">Continue</a></li></ul></div>' : '') + (p.pendingCancel ? '<div class="gw-valres warn" id="PolicyFile-PendingCancel"><div class="hd">Pending cancellation</div><ul><li>A notice of cancellation was sent. The policy cancels on ' + IC.fmtDate(p.pendingCancel.date) + ' unless the past-due amount is paid.</li></ul></div>' : '') + (p.lapse ? '<div class="gw-valres warn"><div class="hd">Lapse in coverage</div><ul><li>Coverage lapsed from ' + IC.fmtDate(p.lapse.from) + ' to ' + IC.fmtDate(p.lapse.to) + '.</li></ul></div>' : '') + (X ? X.banners(p) : '') + inner)
  }

  function viewCancel(id) {
    var p = find(db.policies, id)
    if (!p) return notFound('Policy ' + id)
    if (!(p.status === 'In Force' || p.status === 'Bound')) return page('policy', 'Cancel Policy', '', sideLinks('Policy File', [['Summary', '#/policy/' + p.id]], ''), '', panel('Not allowed', '<p>Only In Force or Bound policies can be canceled. This policy is ' + p.status + '.</p>'))
    if (!cancelForm || cancelForm.pid !== p.id) { cancelForm = { pid: p.id, reason: '', source: 'Insured', date: IC.fmtDate(IC.today() > p.eff ? IC.today() : p.eff) }; cancelPreview = null }
    var P = 'CancelPolicy-CancelPolicyScreen-CancelPolicyDV'
    var inner = panel('Cancellation Details', fld('cancel', 'Policy', 'pid', P, { type: 'ro' }).replace('>' + p.id + '<', '>' + p.number + '<') + fld('cancel', 'Source', 'source', P, { type: 'radio', options: ['Insured', 'Carrier'], req: 1 }) +
      fld('cancel', 'Reason', 'reason', P, { type: 'select', options: IC.cancelReasons(p), req: 1 }) + fld('cancel', 'Cancellation Date', 'date', P, { req: 1, ph: 'MM/DD/YYYY' }))
    if (cancelPreview) {
      var c = cancelPreview
      inner += panel('Refund Preview', '<dl class="kv"><dt>Term days</dt><dd>' + c.totalDays + '</dd><dt>Unearned days</dt><dd id="CancelPolicy-RemainingDays">' + c.remaining + '</dd><dt>Pro-rata refund</dt><dd id="CancelPolicy-ProRata">' + IC.money(c.refundBase) + '</dd><dt>Short-rate penalty</dt><dd>' + IC.money(-c.penalty) + '</dd><dt>Refund due</dt><dd id="CancelPolicy-Refund" style="font-size:14px">' + IC.money(c.refund) + '</dd></dl>')
    }
    var tb = btn('cancel-preview', 'Preview Refund', '', 'CancelPolicy-Preview') + btn('cancel-start', 'Cancel Policy', 'primary', 'CancelPolicy-Submit') + btn('cancel-back', 'Back', '', 'CancelPolicy-Back')
    return page('policy', 'Cancel Policy ' + p.number, '', sideLinks('Policy File', [['Summary', '#/policy/' + p.id], ['Cancel Policy', '#/policy/' + p.id + '/cancel']], '#/policy/' + p.id + '/cancel'), tb, inner)
  }
  function cancelValidate(p) {
    var e = [], f = cancelForm, dt = IC.parseDate(f.date)
    if (!f.reason) e.push({ path: 'reason', msg: 'Reason is required.' })
    if (!f.date) e.push({ path: 'date', msg: 'Cancellation Date is required.' })
    else if (!dt) e.push({ path: 'date', msg: 'Cancellation Date must be in the format MM/DD/YYYY.' })
    else if (dt < p.eff) e.push({ path: 'date', msg: 'Cancellation Date cannot be before the policy effective date.' })
    else if (dt > p.exp) e.push({ path: 'date', msg: 'Cancellation Date cannot be after the policy expiration date.' })
    else if (f.source === 'Insured' && dt < IC.today()) e.push({ path: 'date', msg: 'Cancellation Date cannot be in the past for an insured-requested cancellation.' })
    else if (f.source === 'Carrier' && IC.daysBetween(IC.today(), dt) < 10) e.push({ path: 'date', msg: 'A carrier cancellation requires at least 10 days notice.' })
    return e
  }

  // ---------------- claims ----------------
  function isClaimsUser() { return user.role === 'Adjuster' || user.role === 'Claims Supervisor' }
  function claimSide(active) { return sideLinks('Claims', [['New Claim', '#/fnol'], ['Search Claims', '#/search']], active) }
  function denied(section, title, msg) {
    return page(section, title, '', claimSide(''), '', '<div class="gw-valres"><div class="hd">Access denied</div><ul><li>' + msg + '</li></ul></div>')
  }
  function claimTable(list, id) {
    if (!list.length) return '<div class="empty">No claims matched your search criteria.</div>'
    id = id || 'ClaimResultsLV'
    return lvTable(id, [
      { label: 'Claim #', val: function (c) { return c.number }, html: function (c, i) { return '<a id="' + id + '-' + i + '-Number" data-nav="#/claim/' + c.id + '">' + c.number + '</a>' } },
      { label: 'Account', val: function (c) { return IC.acctName(find(db.accounts, c.acct)) }, html: function (c) { return esc(IC.acctName(find(db.accounts, c.acct))) } },
      { label: 'Loss date', val: function (c) { return c.lossDate }, html: function (c) { return IC.fmtDate(c.lossDate) } },
      { label: 'Loss type', val: function (c) { return c.lossType }, html: function (c) { return c.lossType } },
      { label: 'Status', val: function (c) { return c.status }, html: function (c) { return statusPill(c.status) } },
      { label: 'Reserve', num: true, val: function (c) { return IC.claimTotals(c).reserve }, html: function (c) { return IC.money(IC.claimTotals(c).reserve) } },
      { label: 'Paid', num: true, val: function (c) { return IC.claimTotals(c).paid }, html: function (c) { return IC.money(IC.claimTotals(c).paid) } },
      { label: 'Flags', html: function (c) { return XC ? XC.flags(c) : '' } }], list, { pageSize: 8 })
  }
  function claimsDesktop() {
    if (!isClaimsUser()) return ''
    var out = ''
    if (user.role === 'Claims Supervisor') {
      var pend = []
      db.claims.forEach(function (c) { c.payments.forEach(function (p) { if (p.status === 'Pending Approval') pend.push({ c: c, p: p }) }) })
      out += panel('Payments Awaiting Approval (' + pend.length + ')', pend.length ? '<table class="gw-lv" id="DesktopPaymentApprovals"><thead><tr><th>Claim</th><th>Payee</th><th class="num">Net amount</th><th>Requested by</th></tr></thead><tbody>' + pend.map(function (x) {
        return '<tr><td><a data-nav="#/claim/' + x.c.id + '">' + x.c.number + '</a></td><td>' + esc(x.p.payee) + '</td><td class="num">' + IC.money(x.p.net) + '</td><td>' + esc(x.p.by) + '</td></tr>'
      }).join('') + '</tbody></table>' : '<div class="empty">No payments waiting.</div>', true)
    }
    var open = db.claims.filter(function (c) { return c.status === 'Open' })
    return out + panel('Open Claims (' + open.length + ')', claimTable(open, 'DesktopClaimsLV'), true)
  }
  function runClaimSearch() {
    var s = searchForm, n = (s.claim || '').trim().toUpperCase()
    searchRes = { claims: db.claims.filter(function (c) { return (!n || c.number.indexOf(n) !== -1) && (!s.cstatus || c.status === s.cstatus) }) }
    if (XC) searchRes.claims = XC.filterClaims(searchRes.claims, s)
  }

  function viewFnol() {
    if (!isClaimsUser()) return denied('claim', 'New Claim', 'Only an Adjuster or a Claims Supervisor can create a claim. Your role: ' + esc(user.role) + '.')
    if (!fnol) fnol = { step: 0, policyNo: '', pol: null, lossDate: '', lossType: '', cause: '', location: '', atFault: '', injuries: '', police: '', desc: '', driver: '', vehicle: '', reportedBy: '', reporter: '', thirdParty: '' }
    var pol = fnol.pol ? find(db.policies, fnol.pol) : null
    var names = ['Find Policy', 'Basic Information', 'Review and Finish']
    var side = '<h4>New Claim</h4>' + names.map(function (n, i) { return '<div class="step locked ' + (i === fnol.step ? 'active' : '') + '" id="FNOLWizard-Step-' + n.replace(/\s/g, '') + '">' + n + '</div>' }).join('')
    var tb = (fnol.step > 0 ? btn('fnol-back', '&lt; Back', '', 'FNOLWizard-Back') : '') + (fnol.step < 2 ? btn('fnol-next', 'Next &gt;', 'primary', 'FNOLWizard-Next') : btn('fnol-finish', 'Finish', 'primary', 'FNOLWizard-Finish')) + btn('fnol-cancel', 'Cancel', '', 'FNOLWizard-Cancel')
    var inner = ''
    if (fnol.step === 0) {
      var P0 = 'FNOLWizard-FindPolicyScreen'
      inner = panel('Find Policy', fld('fnol', 'Policy Number', 'policyNo', P0, { req: 1, ph: 'PA0005001' }) + '<div class="gw-toolbar" style="margin:0 0 0 190px">' + btn('fnol-find', 'Search', 'primary', P0 + '-Search') + '</div>')
      if (pol) inner += panel('Selected Policy', polKv(pol))
    } else if (fnol.step === 1) {
      var P1 = 'FNOLWizard-BasicInfoScreen-BasicInfoDV'
      var flob = IC.lobOf(pol)
      if (flob) {
        var ff = flob.claim.fields.filter(function (x) { return !x.when || x.when(fnol) })
        inner = panel('Policy ' + pol.number, polKv(pol)) +
          panel('Loss Details', '<div class="gw-cols"><div>' + fld('fnol', 'Loss Date', 'lossDate', P1, { req: 1, ph: 'MM/DD/YYYY' }) + fld('fnol', 'Loss Type', 'lossType', P1, { req: 1, type: 'select', options: flob.claim.lossTypes, refresh: true }) +
            fld('fnol', 'Cause', 'cause', P1, { ph: 'e.g. kitchen grease fire' }) + fld('fnol', 'Loss Location', 'location', P1, { req: 1 }) + '</div><div>' +
            ff.map(function (x) { return fld('fnol', x.label, x.path, P1, { req: typeof x.req === 'function' ? (x.req(fnol) ? 1 : 0) : (x.req ? 1 : 0), type: x.type, options: x.options, ph: x.ph }) }).join('') + '</div></div>' +
            fld('fnol', 'Description', 'desc', P1, { req: 1, type: 'area' })) +
          panel('Reporter', fld('fnol', 'Reported By', 'reportedBy', P1, { req: 1, type: 'select', options: ['Insured', 'Third party', 'Agent', 'Police'] }) + fld('fnol', 'Reporter Name', 'reporter', P1, { req: 1 }))
      } else {
      var drivers = pol.data.drivers.map(function (d, i) { return (i + 1) + ' - ' + d.first + ' ' + d.last }), vehs = pol.data.vehicles.map(function (v, i) { return (i + 1) + ' - ' + v.year + ' ' + v.make + ' ' + v.model })
      inner = panel('Policy ' + pol.number, polKv(pol)) +
        panel('Loss Details', '<div class="gw-cols"><div>' + fld('fnol', 'Loss Date', 'lossDate', P1, { req: 1, ph: 'MM/DD/YYYY' }) + fld('fnol', 'Loss Type', 'lossType', P1, { req: 1, type: 'select', options: IC.LOSS_TYPES, refresh: true }) +
          fld('fnol', 'Cause', 'cause', P1, { ph: 'e.g. rear-end collision' }) + fld('fnol', 'Loss Location', 'location', P1, { req: 1 }) + fld('fnol', 'At fault', 'atFault', P1, { req: 1, type: 'radio', options: ['Yes', 'No', 'Unknown'] }) + '</div><div>' +
          fld('fnol', 'Injuries', 'injuries', P1, { req: 1, type: 'radio', options: ['Yes', 'No'], refresh: true }) + (fnol.injuries === 'Yes' ? fld('fnol', 'Police Report #', 'police', P1, { req: 1 }) : '') +
          fld('fnol', 'Driver', 'driver', P1, { req: 1, type: 'select', options: drivers }) + fld('fnol', 'Vehicle', 'vehicle', P1, { req: 1, type: 'select', options: vehs }) +
          (fnol.lossType === 'Liability' || fnol.injuries === 'Yes' ? fld('fnol', 'Third Party Name', 'thirdParty', P1, { req: fnol.lossType === 'Liability' ? 1 : 0 }) : '') + '</div></div>' +
          fld('fnol', 'Description', 'desc', P1, { req: 1, type: 'area' })) +
        panel('Reporter', fld('fnol', 'Reported By', 'reportedBy', P1, { req: 1, type: 'select', options: ['Insured', 'Third party', 'Agent', 'Police'] }) + fld('fnol', 'Reporter Name', 'reporter', P1, { req: 1 }))
      }
    } else {
      var lossIso = IC.parseDate(fnol.lossDate), lc = IC.lossCheck(pol, lossIso), cv = IC.coverageFor(pol, fnol.lossType)
      var ex = [], rlob = IC.lobOf(pol)
      if (rlob) IC.claimPlan(fnol, pol).items.forEach(function (it) { ex.push(esc(it.type) + (it.claimant ? ' (' + esc(it.claimant) + ')' : '') + ' - ' + esc(it.cov) + ', deductible ' + IC.money(it.ded)) })
      else if (cv.ok) ex.push(fnol.lossType === 'Liability' ? 'Third-Party Property Damage (' + esc(fnol.thirdParty) + ') - Liability' : (fnol.lossType === 'Glass' ? 'Glass Damage' : 'Vehicle Damage') + ' - ' + cv.cov + ', deductible ' + IC.money(cv.ded))
      if (!rlob && fnol.injuries === 'Yes') ex.push('Bodily Injury - Liability')
      inner = panel('Coverage Verification', '<dl class="kv"><dt>Policy in force on loss date</dt><dd id="FNOLReview-PolicyCheck">' + (lc.ok ? '<span class="pill ok">Verified</span>' : '<span class="pill bad">Not verified</span> ' + esc(lc.msg)) + '</dd>' +
        '<dt>Coverage for ' + esc(fnol.lossType) + '</dt><dd id="FNOLReview-CoverageCheck">' + (cv.ok ? '<span class="pill ok">' + cv.cov + '</span>' : '<span class="pill bad">None</span> ' + esc(cv.msg)) + '</dd></dl>') +
        panel('Exposures that will be created', ex.length ? '<ul style="margin:0;padding-left:18px">' + ex.map(function (x) { return '<li>' + x + '</li>' }).join('') + '</ul>' : '<div class="empty">None. No coverage applies to this loss type.</div>') +
        panel('Loss Summary', '<dl class="kv"><dt>Loss date</dt><dd>' + esc(fnol.lossDate) + '</dd><dt>Type</dt><dd>' + esc(fnol.lossType) + '</dd><dt>Location</dt><dd>' + esc(fnol.location) + '</dd>' + (rlob ? rlob.claim.summary(fnol).map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>' }).join('') : '<dt>At fault</dt><dd>' + esc(fnol.atFault) + '</dd><dt>Injuries</dt><dd>' + esc(fnol.injuries) + '</dd><dt>Driver / Vehicle</dt><dd>' + esc(fnol.driver) + ' / ' + esc(fnol.vehicle) + '</dd>') + '</dl>')
    }
    return page('claim', 'New Claim - ' + names[fnol.step], '', side, tb, inner)
  }
  function polKv(p) {
    var a = find(db.accounts, p.acct)
    return '<dl class="kv"><dt>Policy</dt><dd>' + p.number + ' ' + statusPill(p.status) + '</dd><dt>Insured</dt><dd>' + esc(IC.acctName(a)) + '</dd><dt>Term</dt><dd>' + IC.fmtDate(p.eff) + ' - ' + IC.fmtDate(p.exp) + '</dd>' + (IC.lobOf(p) ? '<dt>Product</dt><dd>' + esc(p.data.product) + '</dd>' + lobKv(p.data) : '<dt>Collision / Comp ded.</dt><dd>' + p.data.cov.coll + ' / ' + p.data.cov.comp + '</dd>') + '</dl>'
  }
  function fnolNext() {
    if (fnol.step === 0) {
      if (!fnol.pol) { say('err', ['Search for a policy and select it before continuing.']); render(); return }
      flash = null; fnol.step = 1
      var np = find(db.policies, fnol.pol), nl = IC.lobOf(np)
      if (nl && !fnol.location && nl.claim.location) fnol.location = nl.claim.location(np.data)
    } else if (fnol.step === 1) {
      var errs = IC.validateFnol(fnol, find(db.policies, fnol.pol))
      if (errs.length) { markErrors('fnol', errs); say('err', errs.map(function (e) { return e.msg })); render(); return }
      flash = null; errPaths = {}; fnol.step = 2
    }
    render()
  }
  function fnolFinish() {
    var pol = find(db.policies, fnol.pol), lc = IC.lossCheck(pol, IC.parseDate(fnol.lossDate))
    if (!lc.ok) { say('err', ['Coverage cannot be verified: ' + lc.msg, 'Go Back and correct the loss date or choose another policy.']); render(); return }
    var r = IC.createClaim(fnol, pol, user.name)
    var msgs = ['Claim ' + r.claim.number + ' was created.'].concat(r.warn)
    if (r.claim.escalated) msgs.push(r.claim.product && r.claim.injuries !== 'Yes' ? 'The claim is flagged for Claims Supervisor review.' : 'Injuries were reported: the claim is flagged for Claims Supervisor review.')
    fnol = null; say(r.warn.length ? 'warn' : 'info', msgs); go('#/claim/' + r.claim.id)
  }

  function viewClaim(id) {
    var c = find(db.claims, id)
    if (!c) return notFound('Claim ' + id)
    var pol = find(db.policies, c.pol), a = find(db.accounts, c.acct), t = IC.claimTotals(c)
    var work = isClaimsUser() && c.status === 'Open', sup = user.role === 'Claims Supervisor'
    var tb = '<span class="gw-menu' + (openMenu === 'claim' ? ' open' : '') + '"><button type="button" class="gw-btn" data-act="menu-claim" id="ClaimFile-Actions">Actions &#9662;</button><div class="items" id="ClaimFile-Actions-menu">' +
      (c.status === 'Open' ? (isClaimsUser() ? '<a data-act="claim-close" id="ClaimFile-Actions-Close">Close Claim</a>' : '<a class="off">Close Claim</a>') : (sup ? '<a data-act="claim-reopen" id="ClaimFile-Actions-Reopen">Reopen Claim</a>' : '<a class="off">Reopen Claim</a>')) + (XC ? XC.claimMenu(c) : '') + '</div></span>'
    var inner = (XC ? XC.claimBanner(c) : '') + panel('Claim Summary', '<div class="gw-cols"><dl class="kv"><dt>Claim Number</dt><dd id="ClaimFile_Summary-Number">' + c.number + '</dd><dt>Status</dt><dd id="ClaimFile_Summary-Status">' + statusPill(c.status) + '</dd><dt>Policy</dt><dd><a data-nav="#/policy/' + pol.id + '">' + pol.number + '</a></dd><dt>Insured</dt><dd>' + esc(IC.acctName(a)) + '</dd><dt>Reported</dt><dd>' + IC.fmtDate(c.reported) + ' by ' + esc(c.reporter) + ' (' + c.reportedBy + ')</dd></dl>' +
      '<dl class="kv"><dt>Loss date</dt><dd>' + IC.fmtDate(c.lossDate) + '</dd><dt>Loss type</dt><dd>' + c.lossType + '</dd><dt>Location</dt><dd>' + esc(c.location) + '</dd>' + (c.product ? (c.extra || []).map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>' }).join('') + (c.escalated ? '<dt>Review</dt><dd><span class="pill warn">Supervisor review</span></dd>' : '') : '<dt>At fault</dt><dd>' + c.atFault + '</dd><dt>Injuries</dt><dd>' + c.injuries + (c.escalated ? ' <span class="pill warn">Supervisor review</span>' : '') + '</dd><dt>Driver / Vehicle</dt><dd>' + esc(c.driver) + ' / ' + esc(c.vehicle) + '</dd>') + '</dl></div><p style="margin:6px 0 0">' + esc(c.desc) + '</p>')
    if (c.product && IC.lobOf(pol)) inner += panel('Risk Summary', '<dl class="kv" id="ClaimFile_RiskSummary"><dt>Product</dt><dd>' + esc(c.product) + '</dd>' + lobKv(pol.data) + '</dl>')
    inner += panel('Financials','<dl class="kv"><dt>Total Reserve</dt><dd id="ClaimFile_Financials-Reserve">' + IC.money(t.reserve) + '</dd><dt>Total Paid</dt><dd id="ClaimFile_Financials-Paid">' + IC.money(t.paid) + '</dd><dt>Pending approval</dt><dd id="ClaimFile_Financials-Pending">' + IC.money(t.pending) + '</dd><dt>Remaining Reserve</dt><dd id="ClaimFile_Financials-Remaining">' + IC.money(t.remaining) + '</dd>' + (XC ? XC.finRows(c) : '') + '</dl>')
    inner += panel('Exposures (' + c.exposures.length + ')', c.exposures.length ? '<table class="gw-lv" id="ClaimFile-ExposuresLV"><thead><tr><th>#</th><th>Type</th><th>Claimant</th><th>Coverage</th><th class="num">Deductible left</th><th class="num">Reserve</th><th class="num">Paid</th><th class="num">Remaining</th><th>Status</th><th></th></tr></thead><tbody>' + c.exposures.map(function (e, i) {
      var et = IC.exposureTotals(c, e), acts = ''
      if (work && e.status === 'Open') acts = '<a class="gw-btn sm" id="ClaimFile-ExposuresLV-' + i + '-Reserve" data-nav="#/claim/' + c.id + '/reserve/' + e.n + '">Set Reserve</a> <a class="gw-btn sm" id="ClaimFile-ExposuresLV-' + i + '-Pay" data-nav="#/claim/' + c.id + '/payment/' + e.n + '">New Payment</a> ' + btn('exp-close', 'Close', 'sm', 'ClaimFile-ExposuresLV-' + i + '-Close').replace('data-act', 'data-n="' + e.n + '" data-act')
      return '<tr><td>' + e.n + '</td><td>' + e.type + '</td><td>' + esc(e.claimant) + '</td><td>' + e.cov + '</td><td class="num">' + IC.money(e.dedLeft) + '</td><td class="num">' + IC.money(e.reserve) + '</td><td class="num">' + IC.money(e.paid) + '</td><td class="num">' + IC.money(et.remaining) + '</td><td>' + statusPill(e.status) + '</td><td>' + acts + '</td></tr>'
    }).join('') + '</tbody></table>' : '<div class="empty">No exposures. No coverage applied to this loss.</div>', true)
    inner += panel('Payments (' + c.payments.length + ')', c.payments.length ? '<table class="gw-lv" id="ClaimFile-PaymentsLV"><thead><tr><th>#</th><th>Exp.</th><th>Payee</th><th>Type</th><th class="num">Gross</th><th class="num">Deductible</th><th class="num">Net</th><th>Status</th><th>By</th><th></th></tr></thead><tbody>' + c.payments.map(function (p, i) {
      var acts = p.status === 'Pending Approval' && sup ? btn('pay-approve', 'Approve', 'sm', 'ClaimFile-PaymentsLV-' + i + '-Approve').replace('data-act', 'data-id="' + p.id + '" data-act') + ' ' + btn('pay-reject', 'Reject', 'sm', 'ClaimFile-PaymentsLV-' + i + '-Reject').replace('data-act', 'data-id="' + p.id + '" data-act') : ''
      return '<tr><td>' + p.id + '</td><td>' + p.exp + '</td><td>' + esc(p.payee) + '</td><td>' + p.kind + '</td><td class="num">' + IC.money(p.gross) + '</td><td class="num">' + IC.money(p.ded) + '</td><td class="num">' + IC.money(p.net) + '</td><td>' + statusPill(p.status) + '</td><td>' + esc(p.by) + '</td><td>' + acts + '</td></tr>'
    }).join('') + '</tbody></table>' : '<div class="empty">No payments.</div>', true)
    if (XC) inner += XC.claimPanels(c)
    inner += panel('History', '<table class="gw-lv"><tbody>' + c.history.slice().reverse().map(function (h) { return '<tr><td>' + new Date(h.t).toLocaleString() + '</td><td>' + esc(h.what) + '</td><td>' + esc(h.by) + '</td></tr>' }).join('') + '</tbody></table>', true)
    inner += (X ? X.claimPanel(c) : '') + notesPanel(c, 'claim:' + c.id)
    if (!isClaimsUser()) inner = '<div class="gw-valres warn"><div class="hd">Read only</div><ul><li>Your role (' + esc(user.role) + ') can view claims but not change them.</li></ul></div>' + inner
    return page('claim', 'Claim ' + c.number, esc(IC.acctName(a)) + ' | ' + c.status, claimSide('') + sideLinks('This claim', [['Summary', '#/claim/' + c.id], ['Policy ' + pol.number, '#/policy/' + pol.id]], '#/claim/' + c.id), tb, inner)
  }

  function expOf(c, n) { return c.exposures.filter(function (e) { return String(e.n) === String(n) })[0] }
  function viewReserve(id, n) {
    var c = find(db.claims, id), e = c && expOf(c, n)
    if (!e) return notFound('Exposure')
    if (!isClaimsUser()) return denied('claim', 'Set Reserve', 'Your role (' + esc(user.role) + ') cannot change reserves.')
    if (c.status !== 'Open' || e.status !== 'Open') return denied('claim', 'Set Reserve', 'The claim or the exposure is closed.')
    if (!resForm) resForm = { amount: String(e.reserve), reason: '' }
    var P = 'SetReserve-SetReserveScreen-SetReserveDV', et = IC.exposureTotals(c, e)
    return page('claim', 'Set Reserve - Exposure ' + e.n, c.number, claimSide(''), btn('res-submit', 'Update', 'primary', 'SetReserve-Update') + btn('res-cancel', 'Cancel', '', 'SetReserve-Cancel'),
      panel('Exposure', '<dl class="kv"><dt>Type</dt><dd>' + e.type + '</dd><dt>Claimant</dt><dd>' + esc(e.claimant) + '</dd><dt>Current reserve</dt><dd id="SetReserve-Current">' + IC.money(e.reserve) + '</dd><dt>Paid / pending</dt><dd>' + IC.money(e.paid) + ' / ' + IC.money(et.pending) + '</dd></dl>') +
      panel('New Reserve', fld('res', 'New Reserve ($)', 'amount', P, { req: 1 }) + fld('res', 'Reason', 'reason', P, { req: 1, type: 'select', options: IC.REASONS }) + '<p class="muted" style="margin-left:190px">Your reserve authority: ' + IC.money(IC.RESERVE_LIMIT[user.role]) + '</p>'))
  }
  function viewPayment(id, n) {
    var c = find(db.claims, id), e = c && expOf(c, n)
    if (!e) return notFound('Exposure')
    if (!isClaimsUser()) return denied('claim', 'New Payment', 'Your role (' + esc(user.role) + ') cannot make payments.')
    if (c.status !== 'Open' || e.status !== 'Open') return denied('claim', 'New Payment', 'The claim or the exposure is closed.')
    if (!payForm) payForm = { payee: e.claimant, kind: 'Partial', gross: '' }
    var P = 'NewPayment-NewPaymentScreen-NewPaymentDV', et = IC.exposureTotals(c, e)
    var inner = panel('Exposure', '<dl class="kv"><dt>Type</dt><dd>' + e.type + ' - ' + e.cov + '</dd><dt>Reserve</dt><dd>' + IC.money(e.reserve) + '</dd><dt>Remaining reserve</dt><dd id="NewPayment-Remaining">' + IC.money(et.remaining) + '</dd><dt>Deductible left to apply</dt><dd id="NewPayment-DedLeft">' + IC.money(e.dedLeft) + '</dd></dl>') +
      panel('Payment', fld('pay', 'Payee', 'payee', P, { req: 1 }) + fld('pay', 'Payment Type', 'kind', P, { req: 1, type: 'radio', options: ['Partial', 'Final'] }) + fld('pay', 'Gross Amount ($)', 'gross', P, { req: 1 }) + (XC ? XC.payFields(c, e) : '') +
        '<p class="muted" style="margin-left:190px">Your payment authority: ' + IC.money(IC.CLAIM_LIMIT[user.role]) + '. A Final payment closes the exposure.</p>')
    if (payPreview) inner += panel('Payment Preview', '<dl class="kv"><dt>Gross</dt><dd>' + IC.money(payPreview.gross) + '</dd><dt>Deductible applied</dt><dd id="NewPayment-Ded">' + IC.money(-payPreview.ded) + '</dd><dt>Net payment</dt><dd id="NewPayment-Net" style="font-size:14px">' + IC.money(payPreview.net) + '</dd><dt>Routing</dt><dd id="NewPayment-Route">' + (payPreview.route === 'Paid' ? 'Paid immediately' : 'Sent to a Claims Supervisor for approval') + '</dd></dl>')
    return page('claim', 'New Payment - Exposure ' + e.n, c.number, claimSide(''), btn('pay-preview', 'Preview', '', 'NewPayment-Preview') + btn('pay-submit', 'Submit', 'primary', 'NewPayment-Submit') + btn('pay-cancel', 'Cancel', '', 'NewPayment-Cancel'), inner)
  }

  // ---------------- billing ----------------
  function isBillingUser() { return user.role === 'Billing Clerk' }
  function billSide(id) { return sideLinks('Billing', [['Billing Accounts', '#/billing']].concat(id ? [['This account', '#/billing/' + id], ['Make Payment', '#/billing/' + id + '/pay'], ['Issue Refund', '#/billing/' + id + '/refund']] : []), '') }
  function billingPreview(sub) {
    var q = sub.quote
    if (!q) return '<div class="empty">No quote.</div>'
    var eff = IC.parseDate(sub.data.info.eff)
    var b = IC.buildBilling({ term: sub.data.info.term, eff: eff, premium: q.total, premiumBeforeFees: q.premium }, sub.data.info.plan || 'Monthly', IC.today())
    return '<table class="gw-lv" id="PolicyReview-ScheduleLV"><thead><tr><th>#</th><th>Description</th><th>Due</th><th class="num">Premium</th><th class="num">Fee</th><th class="num">Amount</th></tr></thead><tbody>' + b.invoices.map(function (i) {
      return '<tr><td>' + i.n + '</td><td>' + i.label + '</td><td>' + IC.fmtDate(i.due) + '</td><td class="num">' + IC.money(i.premium) + '</td><td class="num">' + IC.money(i.fee) + '</td><td class="num">' + IC.money(i.amount) + '</td></tr>'
    }).join('') + '</tbody></table>' + (b.discount ? '<p class="muted" style="margin:6px 10px">Pay in full discount applied: ' + IC.money(b.discount) + '</p>' : '')
  }
  function billingDesktop() {
    if (!isBillingUser()) return ''
    var asOf = IC.billingDate(), rows = []
    db.policies.forEach(function (p) { var v = IC.billingView(p, asOf); if (v.state === 'Past Due' || v.state === 'Pending Cancellation') rows.push({ p: p, v: v }) })
    return panel('Delinquent Accounts (' + rows.length + ')', rows.length ? '<table class="gw-lv" id="DesktopDelinquent"><thead><tr><th>Policy</th><th>State</th><th class="num">Past due</th></tr></thead><tbody>' + rows.map(function (x) {
      return '<tr><td><a data-nav="#/billing/' + x.p.id + '">' + x.p.number + '</a></td><td>' + statusPill(x.v.state) + '</td><td class="num">' + IC.money(x.v.past) + '</td></tr>'
    }).join('') + '</tbody></table>' : '<div class="empty">No delinquent accounts.</div>', true)
  }
  function viewBillingList() {
    var asOf = IC.billingDate()
    var items = db.policies.map(function (p) { return { p: p, v: IC.billingView(p, asOf), a: find(db.accounts, p.acct) } })
    return page('billing', 'Billing Accounts', 'Billing date ' + IC.fmtDate(asOf), billSide(0), '', panel('Accounts', lvTable('BillingAccountsLV', [
      { label: 'Policy', val: function (x) { return x.p.number }, html: function (x) { return '<a id="BillingAccountsLV-' + x.p.id + '-Policy" data-nav="#/billing/' + x.p.id + '">' + x.p.number + '</a>' } },
      { label: 'Insured', val: function (x) { return IC.acctName(x.a) }, html: function (x) { return esc(IC.acctName(x.a)) } },
      { label: 'Plan', val: function (x) { return x.p.billing.plan }, html: function (x) { return x.p.billing.plan } },
      { label: 'State', val: function (x) { return x.v.state }, html: function (x) { return statusPill(x.v.state) } },
      { label: 'Balance due', num: true, val: function (x) { return x.v.due }, html: function (x) { return IC.money(x.v.due) } },
      { label: 'Past due', num: true, val: function (x) { return x.v.past }, html: function (x) { return IC.money(x.v.past) } },
      { label: 'Credit', num: true, val: function (x) { return x.v.credit }, html: function (x) { return IC.money(x.v.credit) } }], items, { pageSize: 8 }), true))
  }
  function viewBilling(id) {
    var p = find(db.policies, id)
    if (!p) return notFound('Billing account')
    var asOf = IC.billingDate(), v = IC.billingView(p, asOf), b = p.billing, a = find(db.accounts, p.acct), clerk = isBillingUser()
    var canReinstate = p.status === 'Canceled' && p.canceled && p.canceled.reason === 'Non-payment'
    var tb = '<span class="gw-menu' + (openMenu === 'bill' ? ' open' : '') + '"><button type="button" class="gw-btn" data-act="menu-bill" id="BillingAccount-Actions">Actions &#9662;</button><div class="items" id="BillingAccount-Actions-menu">' +
      (clerk ? '<a data-nav="#/billing/' + p.id + '/pay" id="BillingAccount-Actions-Pay">Make Payment</a><a data-nav="#/billing/' + p.id + '/refund" id="BillingAccount-Actions-Refund">Issue Refund</a>' : '<a class="off">Make Payment</a><a class="off">Issue Refund</a>') +
      (canReinstate ? (clerk ? '<a data-act="bill-reinstate" id="BillingAccount-Actions-Reinstate">Reinstate Policy</a>' : '<a class="off">Reinstate Policy</a>') : '') + (XC ? XC.billMenu(p) : '') + '</div></span>'
    var inner = XC ? XC.billBanner(p) : ''
    if (!clerk) inner += '<div class="gw-valres warn"><div class="hd">Read only</div><ul><li>Your role (' + esc(user.role) + ') can view billing but not change it.</li></ul></div>'
    if (p.pendingCancel) inner += '<div class="gw-valres warn" id="BillingAccount-PendingCancel"><div class="hd">Pending cancellation</div><ul><li>Notice sent ' + IC.fmtDate(p.pendingCancel.notice) + '. The policy cancels on ' + IC.fmtDate(p.pendingCancel.date) + ' unless ' + IC.money(v.past) + ' is paid.</li></ul></div>'
    inner += panel('Account Summary', '<div class="gw-cols"><dl class="kv"><dt>Policy</dt><dd><a data-nav="#/policy/' + p.id + '">' + p.number + '</a> ' + statusPill(p.status) + '</dd><dt>Insured</dt><dd>' + esc(IC.acctName(a)) + '</dd><dt>Payment plan</dt><dd id="BillingAccount-Plan">' + b.plan + '</dd><dt>Account state</dt><dd id="BillingAccount-State">' + statusPill(v.state) + '</dd><dt>Billing date</dt><dd>' + IC.fmtDate(asOf) + '</dd></dl>' +
      '<dl class="kv"><dt>Total charges</dt><dd id="BillingAccount-Total">' + IC.money(v.total) + '</dd><dt>Total paid</dt><dd id="BillingAccount-Paid">' + IC.money(v.paid) + '</dd><dt>Balance due</dt><dd id="BillingAccount-Due">' + IC.money(v.due) + '</dd><dt>Past due</dt><dd id="BillingAccount-PastDue">' + IC.money(v.past) + '</dd><dt>Credit balance</dt><dd id="BillingAccount-Credit">' + IC.money(v.credit) + '</dd>' +
      (v.nextDue ? '<dt>Next invoice</dt><dd>#' + v.nextDue.n + ' due ' + IC.fmtDate(v.nextDue.due) + ' ' + IC.money(v.nextDue.remaining) + '</dd>' : '') + '</dl></div>')
    v.invoices.forEach(function (i, k) { i.k = k })
    inner += panel('Invoices', lvTable('BillingAccount-InvoicesLV', [
      { label: '#', val: function (i) { return i.n }, html: function (i) { return i.n } },
      { label: 'Description', val: function (i) { return i.label }, html: function (i) { return i.label + (i.fee ? ' <span class="muted">(fee ' + IC.money(i.fee) + ')</span>' : '') } },
      { label: 'Bill date', val: function (i) { return i.billDate }, html: function (i) { return IC.fmtDate(i.billDate) } },
      { label: 'Due', val: function (i) { return i.due }, html: function (i) { return IC.fmtDate(i.due) } },
      { label: 'Amount', num: true, val: function (i) { return i.amount }, html: function (i) { return IC.money(i.amount) } },
      { label: 'Applied', num: true, val: function (i) { return i.applied }, html: function (i) { return IC.money(i.applied) } },
      { label: 'Remaining', num: true, val: function (i) { return i.remaining }, html: function (i) { return IC.money(i.remaining) } },
      { label: 'Status', val: function (i) { return i.status }, html: function (i) { return statusPill(i.status) } }],
      v.invoices, { select: clerk, key: function (i) { return i.n }, canSelect: function (i) { return i.open }, rowId: function (i) { return 'BillingAccount-InvoicesLV-' + i.k }, toolbar: clerk ? btn('inv-pay-sel', 'Pay Selected', 'sm', 'BillingAccount-InvoicesLV-PaySelected') : '' }), true)
    inner += panel('Payments (' + b.payments.length + ')', b.payments.length ? '<table class="gw-lv" id="BillingAccount-PaymentsLV"><thead><tr><th>#</th><th>Received</th><th>Method</th><th>Reference</th><th class="num">Amount</th><th>Status</th><th>By</th><th></th></tr></thead><tbody>' + b.payments.map(function (x, k) {
      return '<tr><td>' + x.id + '</td><td>' + IC.fmtDate(x.date) + '</td><td>' + x.method + '</td><td>' + esc(x.ref) + '</td><td class="num">' + IC.money(x.amount) + '</td><td>' + statusPill(x.status) + (x.collections ? ' <span class="pill warn" title="Received while in collections">Collections</span>' : '') + (x.reason ?' <span class="muted">' + esc(x.reason) + '</span>' : '') + '</td><td>' + esc(x.by) + '</td><td>' + (clerk && x.status === 'Applied' ? btn('bill-reverse', 'Reverse', 'sm', 'BillingAccount-PaymentsLV-' + k + '-Reverse').replace('data-act', 'data-id="' + x.id + '" data-act') : '') + '</td></tr>'
    }).join('') + '</tbody></table>' : '<div class="empty">No payments received.</div>', true)
    if (b.refunds.length) inner += panel('Refunds', '<table class="gw-lv"><thead><tr><th>#</th><th>Date</th><th>Method</th><th class="num">Amount</th><th>By</th></tr></thead><tbody>' + b.refunds.map(function (r) { return '<tr><td>' + r.id + '</td><td>' + IC.fmtDate(r.date) + '</td><td>' + r.method + '</td><td class="num">' + IC.money(r.amount) + '</td><td>' + esc(r.by) + '</td></tr>' }).join('') + '</tbody></table>', true)
    if (XC) inner += XC.billPanels(p, v)
    inner += panel('Account History', '<table class="gw-lv" id="BillingAccount-EventsLV"><tbody>' + b.events.slice().reverse().map(function (e) { return '<tr><td style="width:90px">' + IC.fmtDate(e.d) + '</td><td>' + esc(e.what) + '</td></tr>' }).join('') + '</tbody></table>', true)
    return page('billing', 'Billing - ' + p.number, esc(IC.acctName(a)) + ' | Billing date ' + IC.fmtDate(asOf), billSide(p.id), tb, inner)
  }
  function viewBillPay(id) {
    var p = find(db.policies, id)
    if (!p) return notFound('Billing account')
    if (!isBillingUser()) return page('billing', 'Make Payment', '', billSide(0), '', '<div class="gw-valres"><div class="hd">Access denied</div><ul><li>Only a Billing Clerk can record payments. Your role: ' + esc(user.role) + '.</li></ul></div>')
    var asOf = IC.billingDate(), v = IC.billingView(p, asOf)
    if (!bpay) { bpay = { amount: bpayPrefill != null ? bpayPrefill : v.due > 0 ? v.due.toFixed(2) : '', method: '', ref: '', date: IC.fmtDate(asOf) }; bpayPrefill = null }
    var P = 'MakePayment-MakePaymentScreen-MakePaymentDV'
    return page('billing', 'Make Payment - ' + p.number, '', billSide(p.id), btn('bill-pay-submit', 'Submit', 'primary', 'MakePayment-Submit') + btn('bill-cancel', 'Cancel', '', 'MakePayment-Cancel'),
      panel('Account', '<dl class="kv"><dt>Balance due</dt><dd id="MakePayment-Due">' + IC.money(v.due) + '</dd><dt>Past due</dt><dd>' + IC.money(v.past) + '</dd><dt>Credit balance</dt><dd>' + IC.money(v.credit) + '</dd></dl>') +
      panel('Payment', fld('bpay', 'Amount ($)', 'amount', P, { req: 1 }) + fld('bpay', 'Payment Method', 'method', P, { req: 1, type: 'select', options: IC.METHODS }) + fld('bpay', 'Reference', 'ref', P, { ph: 'check # / last 4 / ACH confirmation' }) + fld('bpay', 'Date Received', 'date', P, { req: 1, ph: 'MM/DD/YYYY' }) +
        '<p class="muted" style="margin-left:190px">Payments are applied to the oldest open invoice first. An amount above the balance due becomes a credit.</p>'))
  }
  function viewBillRefund(id) {
    var p = find(db.policies, id)
    if (!p) return notFound('Billing account')
    if (!isBillingUser()) return page('billing', 'Issue Refund', '', billSide(0), '', '<div class="gw-valres"><div class="hd">Access denied</div><ul><li>Only a Billing Clerk can issue refunds. Your role: ' + esc(user.role) + '.</li></ul></div>')
    var v = IC.billingView(p, IC.billingDate())
    if (!bref) bref = { amount: v.credit > 0 ? v.credit.toFixed(2) : '', method: '' }
    var P = 'IssueRefund-IssueRefundScreen-IssueRefundDV'
    return page('billing', 'Issue Refund - ' + p.number, '', billSide(p.id), btn('bill-refund-submit', 'Submit', 'primary', 'IssueRefund-Submit') + btn('bill-cancel', 'Cancel', '', 'IssueRefund-Cancel'),
      panel('Account', '<dl class="kv"><dt>Credit balance</dt><dd id="IssueRefund-Credit">' + IC.money(v.credit) + '</dd></dl>') + panel('Refund', fld('bref', 'Refund Amount ($)', 'amount', P, { req: 1 }) + fld('bref', 'Refund Method', 'method', P, { req: 1, type: 'select', options: ['Check', 'ACH'] })))
  }

  // ---------------- notes, activities, policy change ----------------
  function notesPanel(ent, key) {
    if (!noteForm) noteForm = { topic: 'General', subject: '', body: '' }
    var P = 'Notes-' + key.split(':')[0]
    var list = (ent.notes || []).slice().reverse()
    return panel('Notes (' + list.length + ')', (list.length ? '<table class="gw-lv" id="' + P + '-NotesLV"><thead><tr><th>Date</th><th>Topic</th><th>Subject</th><th>Note</th><th>Author</th></tr></thead><tbody>' + list.map(function (n) {
      return '<tr><td>' + new Date(n.t).toLocaleDateString() + '</td><td>' + esc(n.topic) + '</td><td>' + esc(n.subject) + '</td><td>' + esc(n.body) + '</td><td>' + esc(n.by) + '</td></tr>'
    }).join('') + '</tbody></table>' : '<div class="empty">No notes.</div>') +
      '<div style="padding:10px 12px;border-top:1px solid #e3e8ee">' + fld('note', 'Topic', 'topic', P, { type: 'select', options: ['General', 'Customer contact', 'Underwriting', 'Payment', 'Coverage'] }) + fld('note', 'Subject', 'subject', P, { req: 1 }) + fld('note', 'Note', 'body', P, { req: 1, type: 'area' }) +
      '<div style="margin-left:190px">' + btn('note-add', 'Add Note', 'sm', P + '-Add').replace('data-act', 'data-ent="' + key + '" data-act') + '</div></div>', true)
  }
  // Documents are generated from the policy history, like a document-production queue
  function policyDocs(p) {
    var docs = [], h = p.history || []
    if (h.length) docs.push({ type: 'Declarations', name: 'Declarations page ' + p.number, t: h[0].t, text: 'Policy ' + p.number + ' | ' + IC.fmtDate(p.eff) + ' to ' + IC.fmtDate(p.exp) + ' | ' + p.term + ' | Total premium ' + IC.money(p.premium) })
    h.forEach(function (x) {
      var w = x.what
      if (/^Policy change/.test(w)) docs.push({ type: 'Endorsement', name: 'Endorsement', t: x.t, text: w })
      else if (/^Renewal of/.test(w)) docs.push({ type: 'Renewal', name: 'Renewal declarations', t: x.t, text: w })
      else if (/^Reinstated/.test(w)) docs.push({ type: 'Notice', name: 'Reinstatement notice', t: x.t, text: w })
      else if (/^Cancel/.test(w)) docs.push({ type: 'Notice', name: 'Cancellation confirmation', t: x.t, text: w })
    })
    if (p.pendingCancel) docs.push({ type: 'Notice', name: 'Notice of cancellation', t: p.pendingCancel.sent || (h.length ? h[h.length - 1].t : new Date().toISOString()), text: 'This policy will be canceled on ' + IC.fmtDate(p.pendingCancel.date) + ' for non-payment unless the past-due amount is paid.' })
    if (X) docs = docs.concat(X.docs(p))
    return docs
  }
  function documentsPanel(p) {
    var docs = policyDocs(p), P = 'PolicyFile_Documents'
    return panel('Documents (' + docs.length + ')', '<table class="gw-lv" id="' + P + 'LV"><thead><tr><th>Name</th><th>Type</th><th>Date</th><th>Status</th></tr></thead><tbody>' + docs.map(function (d, i) {
      return '<tr><td><a data-act="doc-view" data-i="' + i + '" data-pol="' + p.id + '" id="' + P + 'LV-' + i + '-Name">' + esc(d.name) + '</a></td><td>' + d.type + '</td><td>' + new Date(d.t).toLocaleDateString() + '</td><td>Final</td></tr>'
    }).join('') + '</tbody></table>', true)
  }
  function activitiesPanel() {
    var rows = [], asOf = IC.billingDate()
    function add(type, subject, href, due) { rows.push({ type: type, subject: subject, href: href, due: due || '' }) }
    db.submissions.forEach(function (s) {
      if (s.status !== 'Draft' && s.status !== 'Quoted') return
      var a = find(db.accounts, s.acct)
      if (s.kind) add(s.kind + ' in progress', IC.acctName(a) + ' - SUB-' + s.id, '#/submission/' + s.id + '/' + s.maxStep, '')
      else if (user.role === 'Producer' || user.role === 'Administrator') add('Complete submission', IC.acctName(a) + ' - SUB-' + s.id, '#/submission/' + s.id + '/' + s.maxStep, '')
      if (user.role === 'Underwriter') IC.uwIssues(s).forEach(function (i) { if (i.requested && !i.approved) add('Approve underwriting issue', 'SUB-' + s.id + ': ' + i.msg, '#/submission/' + s.id + '/6', '') })
    })
    if (user.role === 'Producer' || user.role === 'Underwriter')
      db.policies.forEach(function (p) { if (p.status === 'In Force' && !p.renewedBy && !p.nonRenew && asOf < p.exp && IC.daysBetween(asOf, p.exp) <= 60) add('Renew policy', p.number + ' expires ' + IC.fmtDate(p.exp), '#/policy/' + p.id, p.exp) })
    if (user.role === 'Claims Supervisor') db.claims.forEach(function (c) {
      c.payments.forEach(function (p) { if (p.status === 'Pending Approval') add('Approve payment', c.number + ': ' + IC.money(p.net) + ' to ' + p.payee, '#/claim/' + c.id, '') })
      if (c.escalated && c.status === 'Open') add('Review injury claim', c.number, '#/claim/' + c.id, '')
    })
    if (user.role === 'Billing Clerk') db.policies.forEach(function (p) {
      var v = IC.billingView(p, asOf)
      if (v.state === 'Past Due') add('Collect past due', p.number + ': ' + IC.money(v.past) + ' past due', '#/billing/' + p.id, '')
      if (v.state === 'Pending Cancellation') add('Pending cancellation', p.number + ' cancels ' + IC.fmtDate(p.pendingCancel.date), '#/billing/' + p.id, p.pendingCancel.date)
    })
    if (XC) XC.activities(user, add)
    return panel('My Activities (' + rows.length + ')', rows.length ? '<table class="gw-lv" id="DesktopActivitiesLV"><thead><tr><th>Activity</th><th>Subject</th><th>Due</th></tr></thead><tbody>' + rows.map(function (r, i) {
      return '<tr><td>' + esc(r.type) + '</td><td><a id="DesktopActivitiesLV-' + i + '-Subject" data-nav="' + r.href + '">' + esc(r.subject) + '</a></td><td>' + (r.due ? IC.fmtDate(r.due) : '') + '</td></tr>'
    }).join('') + '</tbody></table>' : '<div class="empty">You have no open activities.</div>', true)
  }
  function viewPolicyChange(id) {
    var p = find(db.policies, id)
    if (!p) return notFound('Policy ' + id)
    var side = sideLinks('Policy File', [['Summary', '#/policy/' + p.id], ['Change Policy', '#/policy/' + p.id + '/change']], '#/policy/' + p.id + '/change')
    if (p.status !== 'In Force') return page('policy', 'Change Policy', '', side, '', panel('Not allowed', '<p>Only an In Force policy can be changed. This policy is ' + p.status + '.</p>'))
    if (!chgForm) chgForm = { date: IC.fmtDate(IC.billingDate() > p.eff ? IC.billingDate() : p.eff), reason: '' }
    var P = 'StartPolicyChange-StartPolicyChangeScreen-StartPolicyChangeDV'
    return page('policy', 'Change Policy ' + p.number, '', side, btn('chg-start', 'Next &gt;', 'primary', 'StartPolicyChange-Next') + btn('chg-cancel', 'Cancel', '', 'StartPolicyChange-Cancel'),
      panel('Policy Change', '<dl class="kv"><dt>Policy term</dt><dd>' + IC.fmtDate(p.eff) + ' - ' + IC.fmtDate(p.exp) + '</dd></dl>' + fld('chg', 'Effective Date of Change', 'date', P, { req: 1, ph: 'MM/DD/YYYY' }) + fld('chg', 'Description', 'reason', P, { req: 1 })))
  }

  // ---------------- administration ----------------
  function viewAdmin() {
    var side = sideLinks('Administration', [['Users', '#/admin']], '#/admin')
    if (user.role !== 'Administrator') return page('admin', 'Administration', '', side, '', '<div class="gw-valres"><div class="hd">Access denied</div><ul><li>You do not have permission to view this page. Required role: Administrator.</li></ul></div>')
    return page('admin', 'Users', '', side, '', panel('Batch Processes', '<p>Billing date: <b>' + IC.fmtDate(IC.billingDate()) + '</b></p>' + btn('run-batch', 'Run Billing Batch', 'primary', 'Admin-RunBillingBatch') + '<p class="muted">Sends past-due notices, notices of cancellation and cancels policies for non-payment.</p>') + panel('Users', '<table class="gw-lv" id="AdminUsersLV"><thead><tr><th>User Name</th><th>Name</th><th>Role</th><th>Status</th></tr></thead><tbody>' + Object.keys(IC.USERS).map(function (k) {
      var u = IC.USERS[k]
      return '<tr><td>' + k + '</td><td>' + esc(u.name) + '</td><td>' + u.role + '</td><td>' + (u.locked ? '<span class="pill bad">Locked</span>' : '<span class="pill ok">Active</span>') + '</td></tr>'
    }).join('') + '</tbody></table>', true))
  }

  // ---------------- render and routing ----------------
  function render() {
    var y = window.scrollY
    usedPanelIds = {}
    var h = (location.hash || '#/desktop').replace(/^#\//, '').split('/')
    var out
    try {
      var xo = X ? X.route(h) : null // pages of the policy administration extension
      if (xo == null && XC) xo = XC.route(h) // pages of the claims and billing extension
      if (xo != null) out = xo
      else if (h[0] === 'desktop' || !h[0]) out = viewDesktop()
      else if (h[0] === 'search') out = viewSearch()
      else if (h[0] === 'account') out = h[1] === 'new' ? viewNewAccount() : viewAccount(h[1])
      else if (h[0] === 'submission') out = viewSubmission(h[1], h[2])
      else if (h[0] === 'policy') out = h[2] === 'cancel' ? viewCancel(h[1]) : h[2] === 'change' ? viewPolicyChange(h[1]) : viewPolicy(h[1])
      else if (h[0] === 'billing') out = h[1] ? (h[2] === 'pay' ? viewBillPay(h[1]) : h[2] === 'refund' ? viewBillRefund(h[1]) : viewBilling(h[1])) : viewBillingList()
      else if (h[0] === 'fnol') out = viewFnol()
      else if (h[0] === 'claim') out = h[2] === 'reserve' ? viewReserve(h[1], h[3]) : h[2] === 'payment' ? viewPayment(h[1], h[3]) : viewClaim(h[1])
      else if (h[0] === 'admin') out = viewAdmin()
      else out = notFound('Page ' + h.join('/'))
    } catch (err) {
      out = shell('desktop', '<div class="gw-main"><div class="gw-valres"><div class="hd">Unexpected error</div><ul><li>' + esc(err.message) + '</li></ul></div></div>')
      if (window.console) console.error(err)
    }
    $app.innerHTML = out
    window.scrollTo(0, y)
    if (window.ICLab) window.ICLab.refresh()
  }

  window.addEventListener('hashchange', function () {
    if (!keepFlash) { flash = null; errPaths = {} }
    keepFlash = false; openMenu = ''
    if (!/^#\/account\/new/.test(location.hash)) acctForm = null
    if (!/^#\/fnol/.test(location.hash)) fnol = null
    resForm = null; payForm = null; payPreview = null; bpay = null; bref = null; chgForm = null; noteForm = null
    if (X) X.reset()
    if (XC) XC.resetForms()
    if (!/\/cancel$/.test(location.hash)) { cancelForm = null; cancelPreview = null }
    lv = {}; window.scrollTo(0, 0); render()
  })

  document.addEventListener('change', function (e) {
    var t = e.target
    var bind = t.getAttribute && t.getAttribute('data-bind')
    if (!bind) return
    var root = t.getAttribute('data-root')
    var v = t.type === 'checkbox' ? t.checked : t.value
    var obj = rootObj(root)
    if (root === 'sub' && bind === 'product') { IC.setProduct(curSub, v); IC.save(); errPaths = {}; render(); return }
    if (root === 'sub') {
      setPath(obj, bind, v); touch(curSub)
      var clob = IC.lobOf(curSub)
      if (clob && /^cov\./.test(bind)) clob.coverages.forEach(function (c) { if (c.auto && 'cov.' + c.key === bind) { if (v === '') delete curSub.data.cov['_' + c.key]; else IC.lobCovEdited(curSub, c.key); IC.save() } })
    } else setPath(obj, bind, v)
    if (errPaths[root + ':' + bind]) delete errPaths[root + ':' + bind]
    if (t.getAttribute('data-refresh')) { render() }
  })

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.getAttribute && e.target.getAttribute('data-quick')) { quickSearch() }
    // Alt+/ puts the cursor in the QuickJump box, Escape closes an open menu
    if (e.altKey && (e.key === '/' || e.code === 'Slash')) { e.preventDefault(); var qj = document.getElementById('TabBar-PolicyNumberSearchItem'); if (qj) qj.focus() }
    if (e.key === 'Escape' && openMenu) { openMenu = ''; render() }
  })

  // QuickJump: a policy number, a claim number, an account number or a command (Desktop, NewAccount, NewClaim, Search, Billing, Admin)
  var JUMPS = { DESKTOP: '#/desktop', NEWACCOUNT: '#/account/new', NEWCLAIM: '#/fnol', SEARCH: '#/search', BILLING: '#/billing', ADMIN: '#/admin', ADMINISTRATION: '#/admin' }
  function quickSearch() {
    var v = (document.getElementById('TabBar-PolicyNumberSearchItem').value || '').trim().toUpperCase()
    if (!v) { say('err', ['Enter a policy number to search.']); render(); return }
    var cmd = v.replace(/[\s_-]/g, '')
    if (JUMPS[cmd]) { go(JUMPS[cmd]); return }
    if (/^\d+$/.test(v) && find(db.accounts, +v)) { go('#/account/' + (+v)); return }
    if (/^SUB-?\d+$/.test(v)) { var js = find(db.submissions, +v.replace(/\D/g, '')); if (js && (js.status === 'Draft' || js.status === 'Quoted')) { go('#/submission/' + js.id + '/' + js.maxStep); return } }
    if (/^CL/.test(v)) { var cl = db.claims.filter(function (x) { return x.number === v })[0]; if (!cl) { say('err', ['No claim was found with number ' + v + '.']); render(); return } go('#/claim/' + cl.id); return }
    var p = db.policies.filter(function (x) { return x.number === v })[0]
    if (!p) { say('err', ['No policy was found with number ' + v + '.']); render(); return }
    go('#/policy/' + p.id)
  }

  // Switch User: the signed-in user, and a list to log out and in as another training user without the login page
  // (lab steps change roles often). The first option is the current user; picking another one switches.
  function switchUserHtml() {
    return '<select id="TabBar-SwitchUser" aria-label="Signed in as ' + esc(user.name) + '. Switch User" title="Switch User: log in as another training user">' +
      '<option value="" id="TabBar-UserName">' + esc(user.name) + ' (' + esc(user.role) + ')</option><optgroup label="Switch User to">' +
      IC.workUsers().filter(function (k) { return k !== user.username }).map(function (k) { return '<option value="' + k + '">' + k + ' - ' + esc(IC.USERS[k].role) + '</option>' }).join('') + '</optgroup></select>'
  }
  document.addEventListener('change', function (e) {
    if (e.target && e.target.id === 'TabBar-SwitchUser' && e.target.value) IC.goAs(e.target.value)
  })

  document.addEventListener('click', function (e) {
    var nav = e.target.closest && e.target.closest('[data-nav]')
    if (nav && !e.target.closest('[data-act]')) { e.preventDefault(); var h = nav.getAttribute('data-nav'); if (location.hash === h) { flash = null; render() } else location.hash = h; return }
    var el = e.target.closest && e.target.closest('[data-act]')
    if (!el) { if (openMenu) { openMenu = ''; render() } return }
    var act = el.getAttribute('data-act'), sub = curSub
    if (XC && XC.act(act, el)) return // claims and billing extension actions (also replaces Reopen Claim and guards Approve payment)
    switch (act) {
      case 'logout': IC.logout(); location.href = 'index.html'; return
      case 'quick-search': quickSearch(); return
      case 'clear-flash': flash = null; errPaths = {}; render(); return
      case 'lab-toggle': lab.open = !lab.open; render(); return
      case 'lab-key': lab.key = !lab.key; render(); return
      case 'lab-off': IC.setDefects({ mode: 'off', ids: [] }); render(); return
      case 'lab-mystery': IC.setDefects({ mode: 'mystery', ids: IC.mysteryPick(5, 'Policy') }); lab.key = false; render(); return
      case 'lab-mystery-billing': IC.setDefects({ mode: 'mystery', ids: IC.mysteryPick(5, 'Billing') }); lab.key = false; render(); return
      case 'lab-clock': IC.setClock(el.getAttribute('data-n') === '0' ? 0 : IC.clockOffset() + parseInt(el.getAttribute('data-n'), 10)); render(); return
      case 'lab-batch': case 'run-batch':
        var bo = IC.runBatch(IC.billingDate(), user.name); say(bo.length ? 'info' : 'warn', bo.length ? ['Billing batch run for ' + IC.fmtDate(IC.billingDate()) + ':'].concat(bo) : ['Billing batch run for ' + IC.fmtDate(IC.billingDate()) + ': nothing to do.']); render(); return
      case 'lab-mystery-claims': IC.setDefects({ mode: 'mystery', ids: IC.mysteryPick(5, 'Claims') }); lab.key = false; render(); return
      case 'lab-all': IC.setDefects({ mode: 'all', ids: IC.DEFECTS.map(function (d) { return d.id }) }); render(); return
      case 'lab-reset': modal = { title: 'Reset all data', body: 'All accounts, submissions and policies you created will be deleted and the sample data restored. Continue?', okLabel: 'Reset', onOk: function () { db = IC.reset(); location.hash = '#/desktop'; flash = null } }; render(); return
      case 'modal-cancel': modal = null; render(); return
      case 'modal-ok': var m = modal; modal = null; if (m && m.onOk) m.onOk(); render(); return
      case 'search-accts': runAccountSearch(); render(); return
      case 'search-reset': searchForm = { first: '', last: '', acct: '', state: '', policy: '', claim: '', cstatus: '' }; searchRes = null; render(); return
      case 'search-pols':
        var pn = (searchForm.policy || '').trim().toUpperCase()
        searchRes = { policies: db.policies.filter(function (p) { return !pn || p.number.indexOf(pn) !== -1 }) }; render(); return
      case 'acct-create': createAccount(); return
      case 'acct-cancel': acctForm = null; go('#/desktop'); return
      case 'new-sub': startSubmission(+location.hash.split('/')[2]); return
      case 'goto-step': go('#/submission/' + sub.id + '/' + el.getAttribute('data-step')); return
      case 'step-next': stepNext(); return
      case 'step-back': stepBack(); return
      case 'quote': doQuote(); return
      case 'save-draft': IC.save(); say('info', ['Draft saved.']); render(); return
      case 'withdraw': modal = { title: 'Withdraw Transaction', body: 'Withdraw submission SUB-' + sub.id + '? It can no longer be edited.', okLabel: 'Withdraw', onOk: function () { sub.status = 'Withdrawn'; IC.save(); say('info', ['Submission SUB-' + sub.id + ' was withdrawn.']); go(sub.polId ? '#/policy/' + sub.polId : '#/account/' + sub.acct) } }; render(); return
      case 'add-drivers': sub.data.drivers.push({ first: '', last: '', dob: '', lic: '', licState: '', yrs: '', accidents: '0', violations: '0' }); sub.sel.drivers = sub.data.drivers.length - 1; touch(sub); render(); return
      case 'add-holder': var ah = curAcct; sub.data.drivers.push({ first: ah.first, last: ah.last, dob: ah.dob, lic: '', licState: ah.state, yrs: '', accidents: '0', violations: '0' }); sub.sel.drivers = sub.data.drivers.length - 1; touch(sub); render(); return
      case 'add-vehicles': sub.data.vehicles.push({ vin: '', year: '', make: '', model: '', cost: '', usage: '', mileage: '', zip: curAcct.zip }); sub.sel.vehicles = sub.data.vehicles.length - 1; touch(sub); render(); return
      case 'rm-drivers': case 'rm-vehicles':
        var k = act.slice(3); if (sub.data[k].length) { sub.data[k].splice(sub.sel[k], 1); sub.sel[k] = 0; touch(sub) } render(); return
      case 'sel-drivers': case 'sel-vehicles': sub.sel[act.slice(4)] = +el.getAttribute('data-idx'); render(); return
      case 'lob-add': case 'lob-rm': case 'lob-sel': {
        var lsec = IC.lobOf(sub).sections.filter(function (x) { return x.key === el.getAttribute('data-sec') })[0], llist = sub.data.risk[lsec.key]
        if (act === 'lob-sel') sub.sel[lsec.key] = +el.getAttribute('data-idx')
        else if (act === 'lob-add') {
          if (lsec.repeating.max && llist.length >= lsec.repeating.max) { say('err', [lsec.title + ': at most ' + lsec.repeating.max + ' allowed.']); render(); return }
          llist.push(IC.blankItem(lsec)); sub.sel[lsec.key] = llist.length - 1; touch(sub)
        } else if (llist.length) { llist.splice(sub.sel[lsec.key] || 0, 1); sub.sel[lsec.key] = 0; touch(sub) }
        render(); return
      }
      case 'uw-request': sub.requests[el.getAttribute('data-key')] = user.username; IC.save(); say('info', ['Approval was requested from an Underwriter. Log in as uw1 to approve.']); render(); return
      case 'uw-approve': sub.approvals[el.getAttribute('data-key')] = user.username; IC.save(); say('info', ['The issue was approved.']); render(); return
      case 'menu-bind': openMenu = openMenu === 'bind' ? '' : 'bind'; render(); return
      case 'menu-actions': openMenu = openMenu === 'actions' ? '' : 'actions'; render(); return
      case 'menu-close': openMenu = openMenu === 'close' ? '' : 'close'; render(); return
      case 'menu-side': openMenu = openMenu === 'side' ? '' : 'side'; render(); return
      case 'scroll-to': var stg = document.getElementById(el.getAttribute('data-target')); if (stg) { stg.scrollIntoView({ block: 'start' }); stg.classList.add('flash-card'); setTimeout(function () { stg.classList.remove('flash-card') }, 1200) } return
      case 'bind-only': openMenu = ''; doBind(false); return
      case 'bind-issue': openMenu = ''; modal = { title: curSub.kind === 'Change' ? 'Issue Change' : curSub.kind === 'Renewal' ? 'Issue Renewal' : 'Issue Policy', body: curSub.kind === 'Change' ? 'Issue this policy change now? The premium change is billed immediately.' : 'Bind and issue this policy now? The policy goes In Force immediately.', okLabel: 'Issue', onOk: function () { doBind(true) } }; render(); return
      case 'issue-pol':
        openMenu = ''; var ip = find(db.policies, location.hash.split('/')[2])
        if (IC.issueCheck(ip).length) { say('err', IC.issueCheck(ip)); render(); return }
        ip.status = 'In Force'; ip.history.push({ t: new Date().toISOString(), what: 'Policy issued', by: user.name }); IC.save(); say('info', ['Policy ' + ip.number + ' is now In Force.']); render(); return
      case 'menu-bill': openMenu = openMenu === 'bill' ? '' : 'bill'; render(); return
      case 'bill-cancel': go('#/billing/' + location.hash.split('/')[2]); return
      case 'bill-pay-submit':
        var bp = find(db.policies, location.hash.split('/')[2]), be = IC.validateBillingPayment(bp, bpay, user.role, IC.billingDate())
        if (be.length) { markErrors('bpay', be); say('err', be.map(function (x) { return x.msg })); render(); return }
        var bpay1 = IC.addBillingPayment(bp, bpay, user.name, IC.billingDate()), bv = IC.billingView(bp, IC.billingDate())
        say('info', ['Payment #' + bpay1.id + ' of ' + IC.money(bpay1.amount) + ' was received.' + (bv.credit > 0 ? ' Credit balance: ' + IC.money(bv.credit) + '.' : '')]); go('#/billing/' + bp.id); return
      case 'bill-refund-submit':
        var rp = find(db.policies, location.hash.split('/')[2]), re = IC.validateRefund(rp, bref, user.role, IC.billingDate())
        if (re.length) { markErrors('bref', re); say('err', re.map(function (x) { return x.msg })); render(); return }
        var rr = IC.issueRefund(rp, bref, user.name, IC.billingDate()); say('info', ['A refund of ' + IC.money(rr.amount) + ' was issued by ' + rr.method + '.']); go('#/billing/' + rp.id); return
      case 'bill-reverse':
        var vp = find(db.policies, location.hash.split('/')[2]), vid = +el.getAttribute('data-id')
        modal = { title: 'Reverse Payment', body: 'Reverse payment #' + vid + '? The invoices it paid become open again.<br><br><label>Reason <select id="ReversePayment-Reason"><option>Insufficient funds (NSF)</option><option>Stopped payment</option><option>Entered in error</option></select></label>', okLabel: 'Reverse', onOk: function () {
          IC.reversePayment(vp, vid, document.getElementById('ReversePayment-Reason') ? document.getElementById('ReversePayment-Reason').value : 'Reversed', user.name, IC.billingDate()); say('info', ['Payment #' + vid + ' was reversed.']) } }
        render(); return
      case 'bill-reinstate':
        openMenu = ''
        var rip = find(db.policies, location.hash.split('/')[2]), rie = IC.reinstateCheck(rip, IC.billingDate())
        if (rie.length) { say('err', ['The policy cannot be reinstated:'].concat(rie)); render(); return }
        modal = { title: 'Reinstate Policy', body: 'Reinstate policy ' + rip.number + '? Coverage lapses from ' + IC.fmtDate(rip.canceled.date) + ' to ' + IC.fmtDate(IC.billingDate()) + '.', okLabel: 'Reinstate', onOk: function () { IC.reinstate(rip, user.name, IC.billingDate()); say('info', ['Policy ' + rip.number + ' was reinstated. It is In Force again.']) } }
        render(); return
      case 'lv-sort': {
        var lvs = lv[el.getAttribute('data-lv')], lcol = +el.getAttribute('data-col')
        lvs.sort = lvs.sort && lvs.sort.c === lcol ? (lvs.sort.d === 1 ? { c: lcol, d: -1 } : null) : { c: lcol, d: 1 }; render(); return
      }
      case 'lv-page': { var lp = lv[el.getAttribute('data-lv')]; lp.page = Math.max(0, lp.page + (+el.getAttribute('data-d'))); render(); return }
      case 'lv-check': lv[el.getAttribute('data-lv')].sel[el.getAttribute('data-key')] = el.checked; render(); return
      case 'lv-all': { var la = lv[el.getAttribute('data-lv')]; la.keys.forEach(function (k) { la.sel[k] = el.checked }); render(); return }
      case 'ws-toggle': ws.open = !ws.open; render(); return
      case 'acct-sub-sel': {
        var sa = lvSelected('AccountResultsLV')
        if (sa.length !== 1) { say('err', [sa.length ? 'Select only one account to start a submission.' : 'Select an account first.']); render(); return }
        startSubmission(+sa[0]); return
      }
      case 'sub-withdraw-sel': {
        var ws2 = lvSelected('DesktopSubmissions')
        if (!ws2.length) { say('err', ['Select at least one submission to withdraw.']); render(); return }
        modal = { title: 'Withdraw Transaction', body: 'Withdraw ' + ws2.length + ' selected submission(s)? They can no longer be edited.', okLabel: 'Withdraw', onOk: function () {
          ws2.forEach(function (k) { var x = find(db.submissions, k); if (x) x.status = 'Withdrawn' }); IC.save(); say('info', [ws2.length + ' submission(s) were withdrawn.']) } }
        render(); return
      }
      case 'inv-pay-sel': {
        var ks = lvSelected('BillingAccount-InvoicesLV')
        if (!ks.length) { say('err', ['Select at least one open invoice to pay.']); render(); return }
        var bpol = find(db.policies, location.hash.split('/')[2]), bvw = IC.billingView(bpol, IC.billingDate()), sum = 0
        bvw.invoices.forEach(function (i) { if (ks.indexOf(String(i.n)) !== -1) sum += i.remaining })
        bpayPrefill = (Math.round(sum * 100) / 100).toFixed(2); go('#/billing/' + bpol.id + '/pay'); return
      }
      case 'doc-view':
        var dp = find(db.policies, el.getAttribute('data-pol')), dd = policyDocs(dp)[parseInt(el.getAttribute('data-i'), 10)]
        modal = { title: dd.name, body: '<p>' + esc(dd.text) + '</p><p class="muted">Generated ' + new Date(dd.t).toLocaleString() + '</p>', okLabel: 'Close', noCancel: true }; render(); return
      case 'note-add':
        var nk = el.getAttribute('data-ent').split(':'), ne = nk[0] === 'policy' ? find(db.policies, nk[1]) : nk[0] === 'claim' ? find(db.claims, nk[1]) : find(db.accounts, nk[1])
        var nerr = []
        if (!(noteForm.subject || '').trim()) nerr.push({ path: 'subject', msg: 'Subject is required.' })
        if (!(noteForm.body || '').trim()) nerr.push({ path: 'body', msg: 'Note text is required.' })
        if (nerr.length) { markErrors('note', nerr); say('err', nerr.map(function (x) { return x.msg })); render(); return }
        IC.addNote(ne, noteForm.topic || 'General', noteForm.subject.trim(), noteForm.body.trim(), user.name); noteForm = null; say('info', ['The note was added.']); render(); return
      case 'chg-cancel': go('#/policy/' + location.hash.split('/')[2]); return
      case 'chg-start':
        var cpol = find(db.policies, location.hash.split('/')[2]), cc2 = IC.changeCheck(cpol, chgForm.date, chgForm.reason)
        if (cc2.errs.length) { markErrors('chg', cc2.errs); say('err', cc2.errs.map(function (x) { return x.msg })); render(); return }
        var cj = IC.newJob('Change', cpol, { eff: cpol.eff, changeDate: cc2.date, reason: chgForm.reason.trim() })
        say('info', ['Policy change SUB-' + cj.id + ' was started, effective ' + chgForm.date + '.']); go('#/submission/' + cj.id + '/2'); return
      case 'renew-pol':
        openMenu = ''
        var rpol = find(db.policies, location.hash.split('/')[2]), rerr = IC.renewCheck(rpol)
        if (rerr.length) { say('err', ['The policy cannot be renewed:'].concat(rerr)); render(); return }
        var rj = IC.newJob('Renewal', rpol, { eff: rpol.exp })
        say('info', ['Renewal SUB-' + rj.id + ' was started for the term beginning ' + IC.fmtDate(rpol.exp) + '.']); go('#/submission/' + rj.id + '/2'); return
      case 'search-claims': runClaimSearch(); render(); return
      case 'fnol-find':
        var fn = (fnol.policyNo || '').trim().toUpperCase(), fp = db.policies.filter(function (x) { return x.number === fn })[0]
        if (!fn) { say('err', ['Policy Number is required.']); fnol.pol = null } else if (!fp) { say('err', ['No policy was found with number ' + fn + '.']); fnol.pol = null } else { flash = null; fnol.pol = fp.id }
        render(); return
      case 'fnol-next': fnolNext(); return
      case 'fnol-back': fnol.step--; flash = null; render(); return
      case 'fnol-finish': fnolFinish(); return
      case 'fnol-cancel': fnol = null; go('#/desktop'); return
      case 'menu-claim': openMenu = openMenu === 'claim' ? '' : 'claim'; render(); return
      case 'claim-close':
        openMenu = ''
        var cc = find(db.claims, location.hash.split('/')[2]), cerr = IC.closeClaimCheck(cc)
        if (cerr.length) { say('err', ['The claim cannot be closed:'].concat(cerr)); render(); return }
        modal = { title: 'Close Claim', body: 'Close claim ' + cc.number + '? Open reserves are released.', okLabel: 'Close Claim', onOk: function () {
          cc.exposures.forEach(function (x) { if (x.status === 'Open') { x.status = 'Closed'; x.reserve = x.paid } })
          cc.status = 'Closed'; cc.history.push({ t: new Date().toISOString(), what: 'Claim closed', by: user.name }); IC.save(); say('info', ['Claim ' + cc.number + ' was closed.']) } }
        render(); return
      case 'claim-reopen':
        openMenu = ''; var rc = find(db.claims, location.hash.split('/')[2]); rc.status = 'Open'; rc.history.push({ t: new Date().toISOString(), what: 'Claim reopened', by: user.name }); IC.save(); say('info', ['Claim ' + rc.number + ' was reopened.']); render(); return
      case 'exp-close':
        var xc = find(db.claims, location.hash.split('/')[2]), xe = expOf(xc, el.getAttribute('data-n'))
        if (IC.exposureTotals(xc, xe).pending > 0) { say('err', ['Exposure ' + xe.n + ' has a payment waiting for approval and cannot be closed.']); render(); return }
        xe.status = 'Closed'; xe.reserve = xe.paid; xc.history.push({ t: new Date().toISOString(), what: 'Exposure ' + xe.n + ' closed', by: user.name }); IC.save(); say('info', ['Exposure ' + xe.n + ' was closed.']); render(); return
      case 'pay-approve': case 'pay-reject':
        var ac = find(db.claims, location.hash.split('/')[2]), ap = ac.payments.filter(function (x) { return String(x.id) === el.getAttribute('data-id') })[0]
        IC.decidePayment(ac, ap, act === 'pay-approve', user.name); say('info', ['Payment #' + ap.id + (act === 'pay-approve' ? ' was approved and paid.' : ' was rejected.')]); render(); return
      case 'res-cancel': case 'pay-cancel': go('#/claim/' + location.hash.split('/')[2]); return
      case 'res-submit':
        var rcl = find(db.claims, location.hash.split('/')[2]), rex = expOf(rcl, location.hash.split('/')[4]), rer = IC.validateReserve(rcl, rex, resForm, user.role)
        if (rer.length) { markErrors('res', rer); say('err', rer.map(function (x) { return x.msg })); render(); return }
        var old = rex.reserve; rex.reserve = Math.round(Number(resForm.amount) * 100) / 100
        rcl.history.push({ t: new Date().toISOString(), what: 'Reserve on exposure ' + rex.n + ' changed from ' + IC.money(old) + ' to ' + IC.money(rex.reserve) + ' (' + resForm.reason + ')', by: user.name }); IC.save()
        say('info', ['The reserve was updated to ' + IC.money(rex.reserve) + '.']); go('#/claim/' + rcl.id); return
      case 'pay-preview': case 'pay-submit':
        var pcl = find(db.claims, location.hash.split('/')[2]), pex = expOf(pcl, location.hash.split('/')[4]), per = IC.validatePayment(pcl, pex, payForm, user.role)
        if (per.length) { markErrors('pay', per); say('err', per.map(function (x) { return x.msg })); payPreview = null; render(); return }
        var gr = Math.round(Number(payForm.gross) * 100) / 100, pc = IC.paymentCalc(pex, gr)
        if (act === 'pay-preview') { payPreview = { gross: gr, ded: pc.ded, net: pc.net, route: IC.paymentRoute(user.role, pc.net) }; flash = null; errPaths = {}; render(); return }
        var pp = IC.addPayment(pcl, pex, payForm, user.role, user.name)
        say('info', ['Payment #' + pp.id + ' of ' + IC.money(pp.net) + ' net is ' + (pp.status === 'Paid' ? 'paid.' : 'waiting for Claims Supervisor approval.')]); go('#/claim/' + pcl.id); return
      case 'cancel-back': go('#/policy/' + cancelForm.pid); return
      case 'cancel-preview': case 'cancel-start':
        var pol = find(db.policies, cancelForm.pid), ce = cancelValidate(pol)
        if (ce.length) { markErrors('cancel', ce); say('err', ce.map(function (x) { return x.msg })); cancelPreview = null; render(); return }
        cancelPreview = IC.cancelQuote(pol, IC.parseDate(cancelForm.date), cancelForm.source)
        if (act === 'cancel-preview') { flash = null; errPaths = {}; render(); return }
        modal = { title: 'Cancel Policy', body: 'Cancel policy ' + pol.number + ' effective ' + cancelForm.date + '? Refund due: <b>' + IC.money(cancelPreview.refund) + '</b>. This cannot be undone.', okLabel: 'Cancel Policy', onOk: function () {
          pol.status = 'Canceled'; pol.canceled = { date: IC.parseDate(cancelForm.date), reason: cancelForm.reason, source: cancelForm.source, refund: cancelPreview.refund }
          pol.history.push({ t: new Date().toISOString(), what: 'Canceled (' + cancelForm.reason + '), refund ' + IC.money(cancelPreview.refund), by: user.name }); IC.save()
          say('info', ['Policy ' + pol.number + ' was canceled. Refund due: ' + IC.money(cancelPreview.refund) + '.']); go('#/policy/' + pol.id)
        } }
        render(); return
      default:
        if (X) X.click(act, el) // actions of the policy administration and reinsurance extension (ic-xui-policy.js)
    }
  })

  // bridge to the claims and billing extension (ic-ext-claims-ui.js)
  if (XC) {
    XC.init({
      user: user, db: function () { return db }, esc: esc, panel: panel, btn: btn, fld: fld, find: find, page: page, sideLinks: sideLinks, notFound: notFound, claimSide: claimSide, billSide: billSide,
      say: say, go: go, render: render, markErrors: markErrors, closeMenu: function () { openMenu = '' }, form: function (name) { return rootObj(name) },
    })
  }

  // bridge to the policy administration and reinsurance extension: helpers of this file, passed once
  if (window.ICPolicyUI) {
    X = window.ICPolicyUI({
      user: function () { return user }, db: function () { return db }, esc: esc, panel: panel, btn: btn, fld: fld, find: find, page: page, sideLinks: sideLinks, statusPill: statusPill, notFound: notFound,
      say: say, go: go, render: render, markErrors: markErrors, closeMenu: function () { openMenu = '' }, modal: function (m) { modal = m },
    })
  }

  render()
})()
