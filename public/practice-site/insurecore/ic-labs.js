// InsureCore guided labs. Like the Platform Lab of the integration course: a lab is a work ticket, its steps are the
// sub-tasks, and a step ticks by itself when the data of the application shows it was done. No timer: this is real work.
// The guide docks on the right of the application and is not part of the application under test.
;(function () {
  var KEY = 'insurecore.lab', SOLVED = 'insurecore.lab.solved'
  var IC = window.IC
  if (!IC) return

  // ---------- small helpers ----------
  function jget(k, d) { try { return JSON.parse(localStorage.getItem(k) || 'null') || d } catch (e) { return d } }
  function jset(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) { /* storage full or blocked */ } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] }) }
  function mmdd(offsetDays) {
    var d = new Date(); d.setDate(d.getDate() + offsetDays)
    return ('0' + (d.getMonth() + 1)).slice(-2) + '/' + ('0' + d.getDate()).slice(-2) + '/' + d.getFullYear()
  }
  function lower(s) { return String(s || '').trim().toLowerCase() }
  function acctOf(db, first, last) { return db.accounts.filter(function (a) { return a.id > 1004 && lower(a.first) === first && lower(a.last) === last })[0] }
  function polOf(db, number) { return db.policies.filter(function (p) { return p.number === number })[0] }

  // Other files add labs with window.ICLabs = (window.ICLabs || []).concat([...]) before this file loads, and use ICLabKit.
  window.ICLabKit = { mmdd: mmdd, lower: lower, acctOf: acctOf, polOf: polOf, esc: esc }
  // ---------- the labs ----------
  // step: { title, how (HTML), check(db) } or { title, ask, options, right, reason }
  var LABS = [
    {
      id: 'ins-101', group: 'Policy', key: 'INS-101', user: 'agent1', title: 'Quote and issue a policy for a new customer',
      scenario: 'Dana Whitfield called the agency: she just bought a car and wants full coverage, paid quarterly. You are the producer. Open her as a customer, quote the car, check the price before you promise it, and issue the policy.',
      why: 'You walked the whole new business path: account, submission, wizard validation, rating, bind and issue, billing. A tester predicts a result before the system shows it (the two questions), then compares. That habit finds more defects than clicking.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>. The Producer role creates accounts and submissions.', check: function (db, u) { return !!u && u.role === 'Producer' } },
        { title: 'Create the account', how: 'Account &gt; New Account. Person <b>Dana Whitfield</b>, date of birth <code>06/15/1990</code>, <code>88 Lamar Blvd</code>, Austin, TX, ZIP <code>78704</code>, phone <code>512-555-0188</code>, email <code>dana.whitfield@example.com</code>.', check: function (db) { var a = acctOf(db, 'dana', 'whitfield'); return !!a && a.state === 'TX' && a.dob === '06/15/1990' } },
        { title: 'Start a Personal Auto submission', how: 'On Dana\'s account file click <b>New Submission</b>. Leave Personal Auto selected and click Next.', check: function (db) { var a = acctOf(db, 'dana', 'whitfield'); return !!a && db.submissions.some(function (s) { return s.acct === a.id && !s.kind }) } },
        { title: 'Answer the qualification questions', how: 'Dana has no prior cancellation, the car is not for commercial use and she has no DUI. Answer <b>No</b> to all three and click Next.', check: function (db) { var s = lastSub(db); return !!s && s.data.qual.cancelled === 'No' && s.data.qual.commercial === 'No' && s.data.qual.dui === 'No' } },
        { title: 'Policy Info: effective in 10 days, paid quarterly', how: 'Effective Date = <b>10 days from today</b> (<code>' + mmdd(10) + '</code> if you start today). Term 12 Months, base state TX, Payment Plan <b>Quarterly</b>. Prior insurer: None.', check: function (db) { var s = lastSub(db); return !!s && s.data.info.eff === mmdd(10) && s.data.info.plan === 'Quarterly' && s.data.info.state === 'TX' } },
        { title: 'Add Dana as the driver', how: 'Drivers &gt; <b>Add Account Holder</b>. License number <code>D1234567</code>, state TX, 6 years licensed, 0 at-fault accidents, 0 violations.', check: function (db) { var s = lastSub(db); var d = s && s.data.drivers[0]; return !!d && d.lic === 'D1234567' && String(d.accidents) === '0' && String(d.violations) === '0' } },
        { ask: 'Dana is 36 on the effective date. Before you quote: which driver factor do you expect?', title: 'Predict: the driver factor', options: ['0.90', '1.00', '1.45'], right: 1, reason: 'Drivers aged 25 to 64 pay the base factor 1.00 (RAT-4). Under 25 is 1.45, 65 and over is 1.15.' },
        { title: 'Add the vehicle', how: 'Vehicles &gt; <b>Add Vehicle</b>. VIN <code>4T1BF1FK5CU123456</code>, 2021 Toyota Camry, Cost New <code>30000</code>, usage Commute, annual mileage <code>9000</code>, garaging ZIP <code>78704</code>.', check: function (db) { var s = lastSub(db); var v = s && s.data.vehicles[0]; return !!v && lower(v.make) === 'toyota' && String(v.year) === '2021' && String(v.cost) === '30000' && String(v.mileage) === '9000' } },
        { ask: 'The car does 9,000 miles a year. Which mileage factor do you expect?', title: 'Predict: the mileage factor', options: ['0.90', '1.00', '1.15'], right: 1, reason: 'Up to 7,500 miles is 0.90, 7,501 to 15,000 is 1.00 and above 15,000 is 1.15 (RAT-3).' },
        { title: 'Quote it', how: 'Keep the default coverages, go to Risk Analysis (no issues expected) and click Next to reach the <b>Quote</b>. Check that the price is the same on the worksheet at the bottom.', check: function (db) { var s = lastSub(db); return !!s && !!s.quote && s.status === 'Quoted' } },
        { ask: 'Dana pays quarterly. How many invoices will the billing account get?', title: 'Predict: the payment schedule', options: ['1', '4', '12'], right: 1, reason: 'Quarterly on a 12 month term is 4 invoices (BIL-1). Monthly would be 12; Pay in Full is 1.' },
        { title: 'Issue the policy', how: 'Policy Review &gt; <b>Bind Options &gt; Issue Policy</b> and confirm. The policy must be <b>In Force</b>, not just Bound.', check: function (db) { var a = acctOf(db, 'dana', 'whitfield'); return !!a && db.policies.some(function (p) { return p.acct === a.id && p.status === 'In Force' }) } },
        { ask: 'Open the billing account of the new policy. Which invoice carries the first $5.00 installment fee?', title: 'Verify: the installment fee', options: ['Invoice 1, the down payment', 'Invoice 2', 'No invoice, Quarterly has no fee'], right: 1, reason: 'The first invoice (down payment) has no fee; every later installment carries it (BIL-4). A fee on invoice 1 would be a defect.' },
      ],
    },
    {
      id: 'ins-102', group: 'Claims', key: 'INS-102', user: 'adj1', title: 'Windshield claim above your payment authority',
      scenario: 'John Smith\'s windshield was cracked by a stone on the highway. The glass shop quotes $6,200 with the sensors recalibrated. You are the adjuster: register the claim, set the reserve, pay the shop, and see what happens to a payment above your limit.',
      why: 'You saw the deductible taken from the payment, the authority limit that sends a large payment to a supervisor, and that money only counts as paid after approval (PAY-2 to PAY-5). Reserves, payments and approvals are the part of claims where most real defects hide.',
      steps: [
        { title: 'Log in as the Adjuster', how: 'Log in with <code>adj1</code> and <code>Test@123</code>. The Adjuster pays up to $5,000 net and sets reserves up to $10,000.', check: function (db, u) { return !!u && u.role === 'Adjuster' } },
        { title: 'Register the claim (FNOL)', how: 'Claim &gt; New Claim. Policy <code>PA0005001</code>. Loss type <b>Glass</b>, loss date 3 days ago, at fault No, injuries No, driver and vehicle 1, a cause and a location, description of 10+ characters, reported by Insured. Finish on the Review step.', check: function (db) { return db.claims.some(function (c) { return c.lossType === 'Glass' && c.number !== 'CL0007001' }) } },
        { ask: 'A Glass loss is paid under which coverage, and what is the deductible on this policy?', title: 'Predict: the deductible', options: ['Collision, $500', 'Comprehensive, $250', 'Liability, $0'], right: 1, reason: 'Glass is handled under Comprehensive (CLM-6), and this policy has a $250 comprehensive deductible. Check that the exposure shows the same.' },
        { title: 'Set the reserve to $6,500', how: 'Open the claim, then the exposure &gt; <b>Set Reserve</b>. New Reserve <code>6500</code>, reason Initial estimate.', check: function (db) { var c = glassClaim(db); return !!c && c.exposures[0] && c.exposures[0].reserve === 6500 } },
        { ask: 'You pay the shop a gross $6,200. What net amount is paid out after the deductible?', title: 'Predict: the net payment', options: ['$5,950.00', '$6,200.00', '$5,700.00'], right: 0, reason: 'Net = gross minus the remaining deductible: 6,200 - 250 = 5,950 (PAY-2).' },
        { title: 'Create the payment', how: 'On the exposure click <b>New Payment</b>: payee <code>Clear View Glass</code>, Partial, gross <code>6200</code>. Preview, then Submit.', check: function (db) { var c = glassClaim(db); return !!c && c.payments.some(function (p) { return p.gross === 6200 }) } },
        { ask: 'The payment is not Paid but Pending Approval. Why?', title: 'Explain: the approval route', options: ['The payee is not known to the system', 'The net amount is above the Adjuster limit of $5,000', 'The reserve is too low'], right: 1, reason: 'Net $5,950 is above the Adjuster limit of $5,000, so a Claims Supervisor must approve (PAY-4). Check on the claim that Total Paid is still $0.00.' },
        { title: 'Approve it as the Claims Supervisor', how: 'Log out, log in as <code>sup1</code>, open the claim (or Desktop &gt; Payments Awaiting Approval) and <b>Approve</b> the payment.', check: function (db) { var c = glassClaim(db); return !!c && c.payments.some(function (p) { return p.gross === 6200 && p.status === 'Paid' }) } },
        { ask: 'The payment is paid. What is the remaining reserve on the exposure?', title: 'Verify: the financials', options: ['$0.00', '$550.00', '$6,200.00'], right: 1, reason: 'Reserve 6,500 minus paid 5,950 = 550 (PAY-5). If the screen shows another figure, you found a defect.' },
      ],
    },
    {
      id: 'ins-103', group: 'Billing', key: 'INS-103', user: 'bill1', title: 'A late payer: notices, pending cancellation and recovery',
      scenario: 'John Smith did not pay his second monthly invoice. You are the billing clerk. Move the billing date forward, run the nightly batch, and watch the account go from past due to a notice of cancellation. Then he pays, and the cancellation must be withdrawn.',
      why: 'You tested time-dependent rules without waiting: grace period, past due notice on day 6, notice of cancellation on day 11, and the withdrawal when the money arrives (DEL-1 to DEL-3). Controlling the clock is how a tester checks anything that depends on dates.',
      steps: [
        { title: 'Log in as the Billing Clerk', how: 'Log in with <code>bill1</code> and <code>Test@123</code>. Only a Billing Clerk can record payments.', check: function (db, u) { return !!u && u.role === 'Billing Clerk' } },
        { ask: 'Policy PA0005001 is on the Monthly plan. How many invoices does its billing account have?', title: 'Verify: the schedule', options: ['4', '12', '13'], right: 1, reason: 'Monthly on a 12 month term is 12 invoices; the first is the 20% down payment (BIL-3). Open Billing &gt; PA0005001 to check.' },
        { title: 'Move the billing date +7 days', how: 'Open the purple <b>Test Lab</b> button and click <b>+7 days</b>. The top bar shows the simulated billing date. Invoice 2 is now past due.', check: function () { return IC.clockOffset() >= 7 } },
        { title: 'Run the billing batch', how: 'Test Lab &gt; <b>Run billing batch now</b>. Read the message: a past due notice must be sent (day 6), and no notice of cancellation yet.', check: function (db) { var p = polOf(db, 'PA0005001'); return !!p && p.billing.events.some(function (e) { return /^Past due notice/.test(e.what) }) } },
        { ask: 'After this batch run, what is the state of the policy?', title: 'Verify: nothing is canceled yet', options: ['Canceled for non-payment', 'In Force, with a pending cancellation', 'In Force, account Past Due, no pending cancellation'], right: 2, reason: 'A notice of cancellation goes out only from day 11 past the due date (DEL-2). Day 6 only sends the past due notice.' },
        { title: 'Move the billing date +5 days more and run the batch again', how: 'Test Lab &gt; <b>+1 day</b> five times (or +7 once), so the invoice is 11 or more days past due, then <b>Run billing batch now</b>.', check: function (db) { var p = polOf(db, 'PA0005001'); return !!p && !!p.pendingCancel } },
        { ask: 'The policy page says it cancels on a date. How is that date chosen?', title: 'Explain: the cancellation date', options: ['Due date + 21 days, or notice date + 10 days, whichever is later', 'The notice date, immediately', 'Always 30 days after the due date'], right: 0, reason: 'The insured always gets at least 10 days after the notice, and never less than 21 days after the due date (DEL-2).' },
        { title: 'Record the past-due payment', how: 'Billing &gt; PA0005001 &gt; Actions &gt; <b>Make Payment</b>. The amount is prefilled with the balance due; method Check, number <code>1002</code>. Then run the batch once more.', check: function (db) { var p = polOf(db, 'PA0005001'); return !!p && !p.pendingCancel && p.status === 'In Force' && p.billing.payments.some(function (x) { return x.id > 1 && x.status === 'Applied' }) } },
        { title: 'Put the billing date back to today', how: 'Test Lab &gt; <b>Reset</b> in the billing date section. Always clean up the clock: it stays set until you reset it.', check: function () { return IC.clockOffset() === 0 } },
      ],
    },
  ]

  function lastSub(db) {
    var a = acctOf(db, 'dana', 'whitfield')
    if (!a) return null
    var list = db.submissions.filter(function (s) { return s.acct === a.id && !s.kind && s.status !== 'Withdrawn' })
    return list[list.length - 1] || null
  }
  function glassClaim(db) { return db.claims.filter(function (c) { return c.lossType === 'Glass' && c.number !== 'CL0007001' })[0] || null }

  // ---------- the order of the list: the policy life cycle ----------
  // 1 policy (every line of business: create, underwrite, change, renew, cancel), 2 billing, 3 claims, 4 automation, 5 API.
  // A lab says its stage with `stage: 'billing'`; otherwise the lists below decide, and the rest are policy labs.
  var STAGES = [
    ['policy', '1. Policy: all lines of business', 'Accounts, quotes and issue for every line of business, underwriting, rating rules, change, renewal, cancellation and policy administration.'],
    ['billing', '2. Billing', 'Payment plans, invoices, payments, returned payments, refunds, delinquency, reinstatement, write-off and commission.'],
    ['claims', '3. Claims', 'First notice of loss, exposures, reserves, payments and authority, approvals, closing, reopening, recovery and SIU.'],
    ['automation', '4. Automation', 'A real Selenium + Java + Cucumber framework (folder automation/insurecore-selenium-cucumber): run it, then automate real-time scenarios of each line. Then locators, waits, test data and what to automate.'],
    ['api', '5. API', 'The InsureCore REST API: tokens and roles, accounts, submissions, claims, billing and policy jobs.'],
  ]
  var STAGE_OF = {
    billing: ['INS-103', 'INS-105', 'INS-106', 'INS-109', 'INS-304', 'INS-504', 'INS-405', 'INS-406', 'INS-604', 'INS-1206', 'INS-1707', 'INS-1708',
      'INS-1908', 'INS-1909', 'INS-1910', 'INS-1911', 'INS-1912'],
    claims: ['INS-102', 'INS-104', 'INS-108', 'INS-502', 'INS-503', 'INS-506', 'INS-403', 'INS-404', 'INS-601', 'INS-602', 'INS-603', 'INS-901', 'INS-902', 'INS-903',
      'INS-1102', 'INS-1205', 'INS-1404', 'INS-1405', 'INS-1502', 'INS-1504', 'INS-1512', 'INS-1602', 'INS-1604', 'INS-1606', 'INS-1610',
      'INS-1709', 'INS-1710', 'INS-1711', 'INS-1712', 'INS-1713', 'INS-1714', 'INS-1715', 'INS-1811',
      'INS-1901', 'INS-1902', 'INS-1903', 'INS-1904', 'INS-1905', 'INS-1906', 'INS-1907'],
    automation: ['INS-806', 'INS-1103', 'INS-1104', 'INS-1301', 'INS-1302', 'INS-1303'],
  }
  function stageOf(l) {
    if (l.stage) return l.stage
    if (l.group === 'API testing') return 'api'
    if (l.group === 'Automation tasks') return 'automation'
    for (var s in STAGE_OF) if (STAGE_OF[s].indexOf(l.key) >= 0) return s
    return 'policy'
  }
  // ---------- inside Policy, Billing and Claims: one group per line of business ----------
  // Guidewire codes; personal lines first, then commercial. "Cyber: quote ..." belongs to Cyber by its title;
  // a lab without a line in its title works on the Personal Auto sample policy PA0005001, except the ones listed here.
  var LOBS = [
    ['PA', 'Personal Auto'], ['HO', 'Homeowners'], ['DF', 'Dwelling Fire'], ['PUP', 'Personal Umbrella'],
    ['CA', 'Commercial Auto'], ['CP', 'Commercial Property'], ['GL', 'General Liability'], ['WC', "Workers' Compensation"],
    ['BOP', 'Businessowners'], ['CU', 'Commercial Umbrella'], ['IM', 'Inland Marine'], ['PL', 'Professional Liability'], ['CY', 'Cyber'],
    ['ALL', 'All lines (cross-line)'],
  ]
  var LOB_OF = { 'INS-1807': 'WC', 'INS-1808': 'WC', 'INS-301': 'ALL', 'INS-801': 'ALL', 'INS-804': 'ALL', 'INS-805': 'ALL', 'INS-1715': 'ALL' }
  function lobOf(l) {
    if (l.lob) return l.lob
    if (LOB_OF[l.key]) return LOB_OF[l.key]
    if (l.group === 'Homeowners') return 'HO'
    var m = /^([A-Z][A-Za-z' ]+):/.exec(l.title)
    if (m) for (var i = 0; i < LOBS.length; i++) if (LOBS[i][1] === m[1]) return LOBS[i][0]
    return 'PA'
  }
  function lobName(code) { for (var i = 0; i < LOBS.length; i++) if (LOBS[i][0] === code) return code === 'ALL' ? LOBS[i][1] : code + ' - ' + LOBS[i][1]; return code }
  function byLob(stage) { return stage === 'policy' || stage === 'billing' || stage === 'claims' }
  function groupOf(l) { return byLob(stageOf(l)) ? lobName(lobOf(l)) : l.group }
  function rank(g) { for (var i = 0; i < LOBS.length; i++) if (lobName(LOBS[i][0]) === g) return i; return g === 'Selenium + Java + Cucumber framework' ? 49 : g === 'Automation tasks' ? 50 : 60 }

  // ---------- inside a line: the steps of the life of a policy (quote and issue first, then change, renewal, cancel) ----------
  var PHASES = {
    policy: [
      ['practice', 'Defect hunts and support incidents', /defect hunt|support incident/i],
      ['uw', 'Underwriting', /underwrit|risky|DUI/i],
      ['change', 'Policy change', /mid-term|middle of the term|second car|payroll grows|add and drop|third vehicle|producer code/i],
      ['nonrenew', 'Non-renewal', /non-renewal/i],
      ['renew', 'Renewal', /renew/i],
      ['cancel', 'Cancellation, rescind and rewrite', /cancel|rescind|rewrite|withdraw/i],
      ['audit', 'Premium audit', /audit/i],
      ['reins', 'Reinsurance', /reinsurance|cession/i],
      ['quote', 'Quote and issue', /./],
    ],
    billing: [
      ['practice', 'Defect hunts and support incidents', /defect hunt|support incident/i],
      ['other', 'Producer commission', /commission/i],
      ['plan', 'Payment plans', /plan|schedule/i],
      ['delinq', 'Delinquency, cancellation and reinstatement', /late payer|non-payment|nobody pays|collection|write-off|reinstat/i],
      ['pay', 'Payments, returned payments and refunds', /./],
    ],
    claims: [
      ['practice', 'Defect hunts and support incidents', /defect hunt|support incident/i],
      ['recover', 'Recovery: subrogation, salvage, reinsurance', /subrogation|salvage|reinsurance|recover/i],
      ['special', 'SIU, litigation, vendors and activities', /SIU|litigation|vendor|activities|work queues|supervisor's morning/i],
      ['close', 'Closing and reopening', /clos|reopen/i],
      ['fnol', 'New claim, reserves and payments', /./],
    ],
  }
  var PHASE_KEY = { 'INS-205': 'quote', 'INS-606': 'quote', 'INS-1704': 'change' } // where the title words point the wrong way
  function phaseOf(l) {
    var list = PHASES[stageOf(l)]
    if (!list) return null
    var k = l.phase || PHASE_KEY[l.key]
    if (k) for (var j = 0; j < list.length; j++) if (list[j][0] === k) return list[j]
    for (var i = 0; i < list.length; i++) if (list[i][2].test(l.title)) return list[i]
    return list[list.length - 1]
  }
  // the order of the phases inside a line, as the work happens
  var PHASE_ORDER = ['quote', 'uw', 'change', 'renew', 'nonrenew', 'cancel', 'audit', 'reins', 'plan', 'pay', 'delinq', 'other', 'fnol', 'close', 'special', 'recover', 'automate', 'practice']
  function phaseRank(l) { var p = phaseOf(l); return p ? PHASE_ORDER.indexOf(p[0]) : 0 }

  // ---------- progress ----------
  // { id, started, done: {i: true}, answers: {i: n}, resolved }
  var prog = jget(KEY, null)
  var ui = { collapsed: false, open: {}, list: !prog, groups: {} }
  function save() { jset(KEY, prog) }
  function allLabs() { return LABS.concat(window.ICLabs || []) }
  function labOf(id) { return allLabs().filter(function (l) { return l.id === id })[0] }
  function solved() { return jget(SOLVED, {}) }

  function evaluate() {
    if (!prog || !prog.started || !labOf(prog.id)) return
    var lab = labOf(prog.id), db = IC.load(), u = IC.currentUser(), changed = false
    for (var i = 0; i < lab.steps.length; i++) {
      if (prog.done[i]) continue
      var st = lab.steps[i], ok = false
      if (st.ask) ok = prog.answers[i] === st.right
      else { try { ok = !!st.check(db, u) } catch (e) { ok = false } }
      if (!ok) break
      prog.done[i] = true; changed = true
    }
    var all = lab.steps.every(function (s, i) { return prog.done[i] })
    if (all && prog.resolved) { var sv = solved(); if (!sv[lab.id]) { sv[lab.id] = true; jset(SOLVED, sv) } }
    if (changed) save()
  }

  // ---------- view ----------
  var $g = document.createElement('aside')
  $g.id = 'lab-guide'; $g.setAttribute('aria-label', 'Insurance Lab guide')
  document.body.appendChild($g)

  var lastHtml = ''
  function render() {
    var scroll = ($g.querySelector('.lg-body') || {}).scrollTop || 0
    // the lab may live in a file that loads after this one: until it is known show the list, without remembering that choice
    var known = !!(prog && labOf(prog.id))
    var showList = !prog || ui.list || !known
    document.body.classList.toggle('lab-on', !ui.collapsed)
    if (ui.collapsed) {
      var n = known ? labOf(prog.id).steps.filter(function (s, i) { return prog.done[i] }).length : 0
      $g.className = 'min'
      lastHtml = ''
      $g.innerHTML = '<button type="button" class="lg-tab" data-lab="toggle" id="LabGuide-open">' + (known ? esc(labOf(prog.id).key) + ' &nbsp;' + n + '/' + labOf(prog.id).steps.length : 'Insurance Labs') + '</button>'
      return
    }
    $g.className = ''
    var html = '<div class="lg-head"><b>Insurance Lab</b><span class="sp"></span>' + (!showList ? '<a data-lab="list">All labs</a>' : '') + '<a data-lab="toggle" id="LabGuide-close">Hide</a></div><div class="lg-body">'
    html += showList ? listHtml() : labHtml(labOf(prog.id))
    html += '</div>'
    // the application refreshes the guide after each of its own renders: rebuild the panel only when it changed
    if (html === lastHtml && $g.className === '') return
    lastHtml = html
    $g.innerHTML = html
    var b = $g.querySelector('.lg-body'); if (b) b.scrollTop = scroll
  }

  function listHtml() {
    var sv = solved(), labs = allLabs()
    var h = '<p class="lg-dim">Each lab is a work ticket. The steps are its sub-tasks: do them in the application and they tick by themselves. There is no timer. Starting a lab restores the sample data and turns the seeded defects off. ' +
      'The labs follow the policy life cycle: policy, billing, claims, then automation and API. When a step says to log in as another user, use <b>Switch User</b> at the top right or the switch button in the step.</p>'
    STAGES.forEach(function (st) {
      var inStage = labs.filter(function (l) { return stageOf(l) === st[0] })
      if (!inStage.length) return
      var groups = []
      inStage.forEach(function (l) { if (groups.indexOf(groupOf(l)) < 0) groups.push(groupOf(l)) })
      groups.sort(function (a, b) { return rank(a) - rank(b) })
      var sDone = inStage.filter(function (l) { return sv[l.id] }).length
      h += '<h3 class="lg-stage" id="LabGuide-stage-' + st[0] + '">' + esc(st[1]) + ' <span class="lg-dim">' + sDone + '/' + inStage.length + '</span></h3><p class="lg-dim lg-stage-what">' + esc(st[2]) + '</p>'
      groups.forEach(function (g) {
        var gk = st[0] + '|' + g
        var inGroup = inStage.filter(function (l) { return groupOf(l) === g }), nDone = inGroup.filter(function (l) { return sv[l.id] }).length
        var isOpen = ui.groups[gk] != null ? ui.groups[gk] : !!(prog && inGroup.some(function (l) { return l.id === prog.id }))
        h += '<h4 class="lg-group"><button type="button" data-lab="group" data-g="' + esc(gk) + '">' + (isOpen ? '&#9662; ' : '&#9656; ') + esc(g) + ' <span class="lg-dim">' + nDone + '/' + inGroup.length + '</span></button></h4>'
        if (!isOpen) return
        // within a line: by phase of the policy life (stable: the same phase keeps the order of the files)
        inGroup = inGroup.map(function (l, i) { return [l, i] }).sort(function (a, b) { return phaseRank(a[0]) - phaseRank(b[0]) || a[1] - b[1] }).map(function (x) { return x[0] })
        var lastPhase = ''
        inGroup.forEach(function (l) {
        var cur = prog && prog.id === l.id, ph = byLob(st[0]) ? phaseOf(l) : null
        if (ph && ph[0] !== lastPhase) { lastPhase = ph[0]; h += '<h5 class="lg-phase">' + esc(ph[1]) + '</h5>' }
        h += '<div class="lg-card"><div><span class="lg-key">' + l.key + '</span> ' + (sv[l.id] ? '<span class="lg-pill ok">Done</span>' : cur ? '<span class="lg-pill wip">In progress</span>' : '') + (ph ? ' <span class="lg-tag">' + esc(l.group) + '</span>' : '') + '</div><b>' + esc(l.title) + '</b><div class="lg-dim">' + l.steps.length + ' sub-tasks, user <code>' + l.user + '</code></div>' +
          '<button type="button" class="gw-btn sm" data-lab="' + (cur ? 'resume' : 'start') + '" data-id="' + l.id + '" id="LabGuide-' + l.id + '">' + (cur ? 'Continue' : sv[l.id] ? 'Do it again' : 'Start') + '</button></div>'
        })
      })
    })
    return h
  }

  function labHtml(lab) {
    var n = lab.steps.filter(function (s, i) { return prog.done[i] }).length, total = lab.steps.length
    var cur = -1; for (var i = 0; i < total; i++) if (!prog.done[i]) { cur = i; break }
    var allDone = cur < 0
    var status = prog.resolved ? 'Done' : prog.started ? (allDone ? 'In Review' : 'In Progress') : 'To Do'
    var h = '<div class="lg-ticket"><span class="lg-key">' + lab.key + '</span> <span class="lg-pill ' + (prog.resolved ? 'ok' : prog.started ? 'wip' : '') + '" id="LabGuide-status">' + status + '</span><h3>' + esc(lab.title) + '</h3><p>' + esc(lab.scenario) + '</p>' +
      '<div class="lg-bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + total + '" aria-valuenow="' + n + '"><i style="width:' + (n / total * 100) + '%"></i></div><div class="lg-dim" id="LabGuide-count">' + n + ' of ' + total + ' sub-tasks done</div>'
    if (!prog.started) h += '<p class="lg-note">Move the ticket to In Progress first: no sub-task counts before that.</p><button type="button" class="gw-btn primary sm" data-lab="begin" id="LabGuide-begin">Start work</button>'
    else if (allDone && !prog.resolved) h += '<p class="lg-note">All sub-tasks are done. Close the ticket.</p><button type="button" class="gw-btn primary sm" data-lab="resolve" id="LabGuide-resolve">Move to Done</button>'
    h += ' <button type="button" class="gw-btn sm" data-lab="restart" id="LabGuide-restart">Restart lab</button>' + whoHtml() + '</div>'
    if (prog.resolved) h += '<div class="lg-solved" role="status"><b>Lab solved</b><p>' + esc(lab.why) + '</p></div>'
    h += '<ol class="lg-steps">'
    lab.steps.forEach(function (st, i) {
      var done = !!prog.done[i], on = i === cur && prog.started, open = ui.open[i] != null ? ui.open[i] : on
      h += '<li class="' + (done ? 'done' : on ? 'on' : 'later') + '"' + (on ? ' aria-current="step"' : '') + '><button type="button" data-lab="step" data-i="' + i + '"><i>' + (done ? '&#10003;' : i + 1) + '</i>' + esc(st.title) + '</button>'
      if (open && prog.started) {
        if (st.ask) {
          h += '<div class="lg-step"><p>' + esc(st.ask) + '</p>'
          st.options.forEach(function (o, k) {
            var a = prog.answers[i], cls = a === k ? (k === st.right ? ' right' : ' wrong') : ''
            h += '<label class="lg-opt' + cls + '"><input type="radio" name="q' + i + '" data-lab="answer" data-i="' + i + '" data-k="' + k + '"' + (a === k ? ' checked' : '') + (done ? ' disabled' : '') + '> ' + esc(o) + '</label>'
          })
          var a2 = prog.answers[i]
          if (a2 !== undefined) h += '<p class="' + (a2 === st.right ? 'lg-good' : 'lg-bad') + '">' + (a2 === st.right ? esc(st.reason) : 'Not this one. Think again and choose another.') + '</p>'
          h += '</div>'
        } else h += '<div class="lg-step"><p>' + st.how + '</p>' + (done ? '' : stepSwitchHtml(st, lab)) + '</div>'
      }
      h += '</li>'
    })
    return h + '</ol>'
  }

  // ---------- switching user while doing a lab ----------
  // the signed-in user, and one button per training user: a click is Log Out + Log In as that user
  function whoHtml() {
    var u = IC.currentUser()
    var h = '<div class="lg-who" id="LabGuide-who"><span>Signed in as ' + (u ? '<b>' + esc(u.username) + '</b> (' + esc(u.role) + ')' : '<b>nobody</b>') + '. Switch to:</span><span class="lg-who-btns">'
    IC.workUsers().forEach(function (k) {
      var me = u && u.username === k
      h += '<button type="button" class="gw-btn sm' + (me ? ' on' : '') + '" data-lab="as" data-u="' + k + '" id="LabGuide-as-' + k + '" title="' + esc(IC.USERS[k].role) + '"' + (me ? ' disabled' : '') + '>' + k + '</button>'
    })
    return h + '</span></div>'
  }
  // a step that names another training user (Log in as <code>uw1</code>) gets a button that does the switch
  function stepSwitchHtml(st, lab) {
    var u = IC.currentUser(), seen = {}, h = ''
    if (stageOf(lab) === 'api' || !/log (in|out|on)/i.test(st.how || '')) return '' // API logins are requests, not screens
    String(st.how || '').replace(/<code>([a-z]+\d)<\/code>/g, function (m, k) {
      if (IC.USERS[k] && !IC.USERS[k].locked && !seen[k] && !(u && u.username === k)) { seen[k] = 1; h += '<button type="button" class="gw-btn primary sm" data-lab="as" data-u="' + k + '" id="LabGuide-step-as-' + k + '">Log out and log in as ' + k + '</button> ' }
      return m
    })
    return h ? '<div class="lg-step-as">' + h + '</div>' : ''
  }

  // ---------- actions ----------
  function startLab(id) {
    prog = { id: id, started: false, done: {}, answers: {}, resolved: false }
    save(); ui.list = false; ui.open = {}
    var lb = labOf(id)
    IC.reset(); IC.setClock(lb.clock || 0); IC.setDefects(lb.defects ? { mode: 'custom', ids: lb.defects } : { mode: 'off', ids: [] })
    try { localStorage.removeItem('insurecore.user') } catch (e) { /* ignore */ }
    location.href = 'index.html'
  }

  $g.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target.closest('[data-lab]') : null
    if (!el) return
    var act = el.getAttribute('data-lab')
    if (act === 'answer') {
      var i = parseInt(el.getAttribute('data-i'), 10)
      if (!prog.done[i]) { prog.answers[i] = parseInt(el.getAttribute('data-k'), 10); save(); evaluate() }
      render(); return
    }
    e.preventDefault()
    if (act === 'toggle') ui.collapsed = !ui.collapsed
    else if (act === 'list') ui.list = true
    else if (act === 'group') { var gn = el.getAttribute('data-g'), cur0 = ui.groups[gn]; if (cur0 == null) { var inG = allLabs().filter(function (l) { return stageOf(l) + '|' + groupOf(l) === gn }); cur0 = !!(prog && inG.some(function (l) { return l.id === prog.id })) }; ui.groups[gn] = !cur0 }
    else if (act === 'as') { IC.goAs(el.getAttribute('data-u')); return }
    else if (act === 'resume') ui.list = false
    else if (act === 'start') { startLab(el.getAttribute('data-id')); return }
    else if (act === 'restart') { startLab(prog.id); return }
    else if (act === 'begin') { prog.started = true; save(); evaluate() }
    else if (act === 'resolve') { prog.resolved = true; save(); evaluate() }
    else if (act === 'step') { var k = parseInt(el.getAttribute('data-i'), 10), lb = labOf(prog.id), ci = -1; for (var j = 0; j < lb.steps.length; j++) if (!prog.done[j]) { ci = j; break } var cur = ui.open[k] != null ? ui.open[k] : k === ci; ui.open[k] = !cur }
    render()
  })

  window.ICLab = { refresh: function () { evaluate(); render() }, labs: allLabs, stageOf: stageOf, groupOf: groupOf, lobOf: lobOf, phaseOf: function (l) { var p = phaseOf(l); return p ? p[1] : '' } }
  evaluate(); render()
  // the other lab files load after this one: show the ticket again once they are all there
  window.addEventListener('DOMContentLoaded', function () { evaluate(); render() })
})()
