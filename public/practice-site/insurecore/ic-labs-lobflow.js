// The full set of scenarios per line of business, like Personal Auto has: Commercial Auto (INS-21xx), Commercial Property (22xx),
// General Liability (23xx), Workers' Compensation (24xx), Personal Umbrella (25xx) and Commercial Umbrella (26xx).
// One template per scenario (underwriting referral, renewal, non-renewal, cancellation, rescission, rewrite, policy change, returned payment,
// non-payment and reinstatement, claim from first notice to close and reopen), made from the labs that already run on Personal Auto and on
// the other lines (INS-204, 1701, 1706, 1707, 1708, 1801, 1803, 1805, 1901). The data and the numbers come from ic-lobflow-data.js and
// every flow is run against the REST API by npm run check:lobflow. Labs that exist already for a line are not repeated (see SKIP).
;(function () {
  var K = window.ICLabKit, IC = window.IC, F = window.ICLobFlow
  if (!K || !IC || !F) return
  function user(is) { return function (db, u) { return !!u && u.username === is } }
  function has(list, fn) { return (list || []).some(fn) }
  function near(a, b) { return typeof a === 'number' && Math.abs(a - b) < 0.005 }
  function m(n) { return IC.money(n) }
  function clock0() { return IC.clockOffset() === 0 }
  var TODAY = K.mmdd(0)
  var ACME = 'Account <b>1004</b> (Acme Logistics LLC, Miami FL) &gt; <b>New Submission</b>. On <b>Offerings</b> choose <b>'
  var INFO = 'Policy Info: effective <b>today</b> (<code>' + TODAY + '</code>), term 12 Months, Payment Plan Monthly. '
  var LOGIN_P = 'Log in with <code>agent1</code> and <code>Test@123</code> (the Producer).'
  var AS_P = 'Log out and log in as <code>agent1</code> (the Producer).'
  var AS_UW = 'Log out and log in as <code>uw1</code> (the Underwriter).'
  var AS_B = 'Log out and log in as <code>bill1</code> (the Billing Clerk).'
  var AS_ADJ = 'Log out and log in as <code>adj1</code> (the Adjuster).'
  var AS_SUP = 'Log out and log in as <code>sup1</code> (the Claims Supervisor).'

  // ---------- the data the checks look at ----------
  function polsOf(db, L) { return db.policies.filter(function (p) { return p.acct === L.acct && p.data.product === L.product && !p.renewalOf && !p.rewriteOf }) }
  function polOf(db, L) { var l = polsOf(db, L); return l[l.length - 1] || null }
  function inForce(db, L) { var p = polOf(db, L); return !!p && p.status === 'In Force' && near(p.premium, L.total) }
  function jobs(db, kind, p) { return p ? db.submissions.filter(function (s) { return s.kind === kind && s.polId === p.id }) : [] }
  function lastJob(db, kind, p) { var l = jobs(db, kind, p); return l[l.length - 1] || null }
  function renewalOf(db, p) { return p ? db.policies.filter(function (x) { return x.renewalOf === p.id })[0] || null : null }
  function rewriteOf(db, p) { return p ? db.policies.filter(function (x) { return x.rewriteOf === p.id && x.rewriteType === 'Full Term' })[0] || null : null }
  function hist(p, re) { return !!p && has(p.history, function (h) { return re.test(h.what) }) }
  function uwSub(db, L) { var l = db.submissions.filter(function (s) { return s.acct === L.acct && !s.kind && s.data.product === L.product && s.data.qual && s.data.qual[L.uwKey] === 'Yes' }); return l[l.length - 1] || null }
  function claimOf(db, L) { var l = db.claims.filter(function (c) { return c.product === L.product && c.lossType === L.claim.lossType }); return l[l.length - 1] || null }
  function view(p) { return IC.billingView(p, IC.billingDate()) }
  function nm(L) { return L.numberCode || L.code }

  // ---------- shared steps ----------
  function start(L) { return (L.start || ACME + L.product + '</b>. ') }
  function issueStep(L) {
    return { title: 'Issue a ' + L.product + ' policy', how: start(L) + L.qual + INFO + (L.state || '') + L.data + 'Quote it (Total Cost ' + m(L.total) + ') and <b>Issue Policy</b>, as in lab ' + L.lab + '. The number starts with <code>' + nm(L) + '</code>.', check: function (db) { return inForce(db, L) } }
  }
  function login() { return { title: 'Log in as the Producer', how: LOGIN_P, check: user('agent1') } }

  // ---------- 01 underwriting referral ----------
  function tUw(L) {
    return {
      n: '01', title: L.product + ': an underwriting referral before bind',
      scenario: L.who + ' answers one qualification question with Yes: ' + L.uwText.toLowerCase() + '. The quote is allowed, but the policy of ' + L.what + ' cannot be bound until an Underwriter approves it. You start as the Producer, switch to the Underwriter to decide and switch back to issue.',
      why: 'Underwriting rules have three outcomes: no issue, Block Quote and Block Bind (UWR-1 to UWR-8). This answer is a Block Bind issue: the quote works and the price does not change, the bind is refused, only an Underwriter can approve, and the bind works afterwards. The same rule holds on every line.',
      steps: [
        login(),
        { title: 'Start the submission with the risky answer', how: start(L) + L.qualUw + INFO + (L.state || '') + L.data + 'Go on to the Quote.', check: function (db) { return !!uwSub(db, L) } },
        { ask: 'On Risk Analysis you see the issue "' + L.uwText + '. ' + L.uwReq + '" Which kind is it?', title: 'Predict: the kind of issue', options: ['Block Quote: no quote is possible', 'Block Bind: quoting is fine, binding needs approval', 'Information only'], right: 1, reason: 'UWR-3: a Block Bind issue lets the quote run and stops the bind until it is approved. A Block Quote issue stops the quote itself (UWR-4).' },
        { title: 'Quote it, then try to bind', how: 'Quote the submission (Total Cost ' + m(L.total) + '). Then Policy Review &gt; <b>Bind Options &gt; Issue Policy</b>: the message says that underwriter approval is required.', check: function (db) { var s = uwSub(db, L); return !!s && !!s.quote && near(s.quote.total, L.total) } },
        { ask: 'Does the Yes answer change the price of the quote?', title: 'Verify: the price', options: ['Yes: a surcharge for the risk', 'No: ' + m(L.total) + ', the same as with No; the answer only blocks the bind', 'The quote shows no price until approval'], right: 1, reason: 'A qualification answer is an eligibility rule, not a rating factor: the Total Cost is the same as in lab ' + L.lab + '.' },
        { title: 'Request approval', how: 'Risk Analysis &gt; <b>Request Approval</b> on the issue. The status becomes "Approval requested". The Producer has no Approve button.', check: function (db) { var s = uwSub(db, L); return !!s && Object.keys(s.requests || {}).length > 0 } },
        { title: 'Approve it as the Underwriter', how: AS_UW + ' Desktop &gt; Approval Requests (or My Activities), open the submission and <b>Approve</b> the issue.', check: function (db) { var s = uwSub(db, L); return !!s && Object.keys(s.approvals || {}).length > 0 } },
        { title: 'Issue it as the Producer', how: AS_P + ' Open the submission (Desktop &gt; My Open Submissions) and Policy Review &gt; <b>Bind Options &gt; Issue Policy</b>.', check: function (db) { return db.policies.some(function (p) { return p.acct === L.acct && p.data.product === L.product && p.status === 'In Force' && p.data.qual && p.data.qual[L.uwKey] === 'Yes' }) } },
      ],
    }
  }

  // ---------- 02 renewal ----------
  function tRenew(L) {
    var N = L.numbers, R = N.renewal
    return {
      n: '02', title: L.product + ': renew the policy (+3%) into a new term', clock: N.days - 58,
      scenario: 'The policy of ' + L.what + ' of ' + L.who + ' is about to run for a year. The billing date has been moved forward ' + (N.days - 58) + ' days for you, so the policy expires in 58 days. Issue the policy, renew it, check the 3% renewal adjustment and follow the new term into billing.',
      why: 'A renewal has three rules to test on every line: the window (no earlier than 60 days before expiration, counted from the billing date, REN-1), the price (the normal rating plus 3%, REN-2) and the new term (number -02, both policies linked, a new billing account, REN-3).',
      steps: [
        { title: 'Log in as the Producer', how: LOGIN_P + ' The top bar shows the billing date ' + (N.days - 58) + ' days ahead.', check: user('agent1') },
        issueStep(L),
        { ask: 'How early may a policy be renewed?', title: 'Predict: the window', options: ['Any time in the term', 'No earlier than 60 days before expiration, counted from the billing date', 'Only on the expiration date'], right: 1, reason: 'REN-1: 60 days before expiration at the earliest, and not after expiration. Here 58 days are left, so it is allowed.' },
        { title: 'Start the renewal', how: 'Open the policy &gt; Actions &gt; <b>Renew Policy</b>. The wizard opens at Policy Info; Effective Date, Term and Base State are read only.', check: function (db) { return jobs(db, 'Renewal', polOf(db, L)).length > 0 } },
        { ask: 'The premium before fees of the expiring policy is ' + m(L.premium) + ' and the data stay the same. What is the premium of the renewal quote before fee and surcharge?', title: 'Predict: the renewal premium', options: [m(L.premium), m(R.premium), m(R.total)], right: 1, reason: 'REN-2: ' + m(L.premium) + ' x 1.03 = ' + m(R.premium) + ' (adjustment ' + m(R.adjustment) + '). With the fee $25.00 and the surcharge ' + m(R.surcharge) + ' the Total Cost is ' + m(R.total) + '.' },
        { title: 'Quote the renewal', how: 'Go through the wizard to the Quote. The line <b>Renewal rate adjustment (3%)</b> shows ' + m(R.adjustment) + ' and the Total Cost is ' + m(R.total) + '.', check: function (db) { var j = lastJob(db, 'Renewal', polOf(db, L)); return !!j && !!j.quote && near(j.quote.premium, R.premium) && near(j.quote.total, R.total) } },
        { title: 'Issue the renewal', how: 'Policy Review &gt; <b>Bind Options &gt; Issue Renewal</b>. The new policy number is the old one with <code>-02</code>.', check: function (db) { var n = renewalOf(db, polOf(db, L)); return !!n && /-02$/.test(n.number) && n.status === 'In Force' && near(n.premium, R.total) } },
        { ask: 'The renewal is on the Monthly plan. How much is its first invoice?', title: 'Predict: the first invoice of the renewal', options: [m(F.r2(R.total / 12)), m(F.r2(R.total * 0.2)) + ' (20% down payment)', m(R.total)], right: 1, reason: 'BIL-3: the first invoice of a Monthly plan is 20% of the total, without an installment fee. The renewal has its own billing account (REN-3).' },
        { title: 'Put the billing date back to today', how: 'Test Lab &gt; Billing date &gt; <b>Reset</b>. Before you do, try Renew Policy on the old policy once more: it is refused, it was already renewed (REN-1).', check: clock0 },
      ],
    }
  }

  // ---------- 03 non-renewal ----------
  function tNonRenew(L) {
    return {
      n: '03', title: L.product + ': flag the policy for non-renewal and take it back',
      scenario: 'The carrier does not want to renew the ' + L.product + ' policy of ' + L.who + ' because of the loss experience. Flag it with the latest allowed Notice Date, see what the policy shows and what Renew Policy says, then withdraw the flag because the underwriter changed the decision.',
      why: 'The notice of non-renewal must be sent at least 60 days before expiration (NRN-2). The policy stays In Force with Renewal Status Non-renewing (NRN-3), Renew Policy is refused (NRN-4) and the flag can be withdrawn before the Notice Date (NRN-5). The rule is the same for every line.',
      steps: [
        login(),
        issueStep(L),
        { ask: 'At the latest, how many days before expiration must the notice of non-renewal be sent?', title: 'Predict: the notice period', options: ['30 days', '60 days', '90 days'], right: 1, reason: 'NRN-2: at least 60 days. The Flag Non-Renewal page shows the latest Notice Date of the policy.' },
        { title: 'Flag the policy with the latest Notice Date', how: 'Open the policy &gt; Actions &gt; <b>Flag Non-Renewal</b>. Read the <i>Latest notice date</i>. Try the day <b>after</b> it first: the message names the 60 days. Then the latest date itself, reason <b>Loss experience</b>, comment <code>Loss ratio too high</code>. Flag Non-Renewal.', check: function (db) { var p = polOf(db, L); return !!p && !!p.nonRenew && IC.daysBetween(p.nonRenew.notice, p.exp) === 60 && p.nonRenew.reason === 'Loss experience' } },
        { ask: 'What do the Status and the Renewal Status of the policy show now?', title: 'Verify: the status', options: ['Status In Force, Renewal Status Non-renewing', 'Status Non-renewing, no coverage', 'Status Canceled'], right: 0, reason: 'NRN-3: coverage continues to expiration, so the policy stays In Force; the Renewal Status carries the flag and a banner shows the Notice Date.' },
        { ask: 'Actions &gt; Renew Policy. Which refusal names the flag?', title: 'Verify: Renew Policy', options: ['The policy is non-renewing ... Withdraw the non-renewal first.', 'The policy has expired.', 'Access denied'], right: 0, reason: 'NRN-4: a non-renewing policy cannot be renewed (the 60 day window is listed as well).' },
        { title: 'Withdraw the non-renewal', how: 'Actions &gt; <b>Withdraw Non-Renewal</b> and confirm. The Documents panel shows the notice and the withdrawal letter.', check: function (db) { var p = polOf(db, L); return !!p && !p.nonRenew && hist(p, /^Non-renewal withdrawn/) } },
      ],
    }
  }

  // ---------- 04 cancellation and the credit ----------
  function tCancel(L) {
    var N = L.numbers, C = N.cancel, credit = C.credit > 0
    var steps = [
      login(),
      issueStep(L),
      { ask: 'The insured asks to cancel today, the effective date, so no day is earned. The premium before fees is ' + m(L.premium) + '. What refund is due?', title: 'Predict: the insured refund', options: [m(L.premium), m(L.total), m(C.insured) + ' (pro-rata less the 10% penalty ' + m(C.penalty) + ')'], right: 2, reason: 'CAN-3: refund = premium before fees x unearned days / term days = ' + m(L.premium) + '; an insured request pays a 10% short-rate penalty (' + m(C.penalty) + '); fees are never refunded.' },
      { ask: 'The carrier cancels the same policy with the earliest date it may use. Which statement is true?', title: 'Predict: a carrier cancellation', options: ['At least 10 days notice; no penalty, so with ' + (N.days - 10) + ' of ' + N.days + ' days unearned the refund is ' + m(C.carrier10), 'It can be dated today with a 10% penalty', 'At least 30 days notice with a 10% penalty'], right: 0, reason: 'CAN-2: a carrier cancellation needs at least 10 days notice. CAN-3: only an insured request pays the penalty. ' + m(L.premium) + ' x ' + (N.days - 10) + ' / ' + N.days + ' = ' + m(C.carrier10) + '.' },
      { title: 'Record the down payment as the Billing Clerk', how: AS_B + ' Search the policy &gt; Billing &gt; <b>Make Payment</b>: amount <code>' + N.down.toFixed(2) + '</code>, method Check, check number <code>100234</code>, date received today.', check: function (db) { var p = polOf(db, L); return !!p && has(p.billing.payments, function (x) { return x.status === 'Applied' && near(x.amount, N.down) }) } },
      { title: 'Cancel the policy as an insured request', how: AS_P + ' Policy &gt; Actions &gt; <b>Cancel Policy</b>: source <b>Insured</b>, reason <code>Insured request</code>, date today. Preview the refund (' + m(C.insured) + '), then cancel and confirm.', check: function (db) { var p = polOf(db, L); return !!p && p.status === 'Canceled' && !!p.canceled && p.canceled.source === 'Insured' && near(p.canceled.refund, C.insured) } },
      { ask: 'The customer paid ' + m(N.down) + '. The Total Cost is ' + m(L.total) + ' and the refund ' + m(C.insured) + '. What does the billing account show?', title: 'Predict: what is left', options: credit ? ['A balance owed of ' + m(C.earned), 'A credit balance of ' + m(C.credit), 'A credit balance of ' + m(N.down)] : ['A credit balance of ' + m(N.down), 'A balance owed of ' + m(C.owed), 'Nothing: the account is settled'], right: 1, reason: 'DEL-4 and CAN-3: the earned premium is ' + m(L.total) + ' - ' + m(C.insured) + ' = ' + m(C.earned) + ' (the penalty and the fees are kept). Paid ' + m(N.down) + (credit ? ' leaves a credit of ' + m(C.credit) + '.' : ' leaves ' + m(C.owed) + ' to pay.') + ' The unpaid installments after the cancellation date are Void (BIL-6).' },
    ]
    if (credit) {
      steps.push({ title: 'Refund the credit as the Billing Clerk', how: AS_B + ' Open the billing of the policy &gt; <b>Issue Refund</b>: amount <code>' + C.credit.toFixed(2) + '</code>, method Check. Try one cent more first: it is refused.', check: function (db) { var p = polOf(db, L); return !!p && has(p.billing.refunds, function (r) { return near(r.amount, C.credit) }) } })
      steps.push({ ask: 'Why was one cent more than the credit refused?', title: 'Verify: the refund limit', options: ['A refund cannot exceed the credit balance', 'Refunds must be whole dollars', 'Only an Administrator can refund'], right: 0, reason: 'PMT-6: a refund cannot exceed the credit balance; the credit drops by each refund.' })
    } else {
      steps.push({ title: 'Collect the balance as the Billing Clerk', how: AS_B + ' Open the billing of the policy: the balance owed is ' + m(C.owed) + '. <b>Make Payment</b> of that amount, method Check, check number <code>100235</code>.', check: function (db) { var p = polOf(db, L); return !!p && p.status === 'Canceled' && view(p).cancelOwed < 0.005 && p.billing.payments.length >= 2 } })
    }
    steps.push({ ask: 'Open the Actions menu of the canceled policy. Which actions are left?', title: 'Verify: a canceled policy', options: ['Change, Renew and Cancel are greyed out; Rewrite and (before the date) Rescind are the ways back', 'Change Policy and Renew Policy', 'Everything, as before'], right: 0, reason: 'CAN-1: only an In Force or Bound policy can be canceled, changed or renewed. CAN-4: the policy shows status Canceled with the date, reason and refund.' })
    return {
      n: '04', title: L.product + ': the insured cancels, the refund and the ' + (credit ? 'credit' : 'balance'),
      scenario: L.who + ' asks to cancel the ' + L.product + ' policy of ' + L.what + ' on the day it starts. The down payment has been paid. You calculate the insured refund with the short-rate penalty and the carrier refund, cancel the policy and settle the billing account as the Billing Clerk.',
      why: 'The pro-rata refund is premium before fees x unearned days / term days; an insured request pays a 10% short-rate penalty and fees are never refunded (CAN-3). The billing account then settles the earned premium: what was paid less what is earned is a credit that can be refunded (never more than the credit), or a balance to collect (DEL-4, PMT-6).',
      steps: steps,
    }
  }

  // ---------- 05 rescind a future-dated cancellation ----------
  function tRescind(L) {
    return {
      n: '05', title: L.product + ': rescind a future-dated cancellation',
      scenario: L.who + ' asked to cancel the ' + L.product + ' policy 15 days from now, then called back: they want to keep it. You take the cancellation back before it takes effect.',
      why: 'A cancellation can be rescinded until the day before its cancellation date; from that date it has taken effect (RSC-1, RSC-2). The result is an In Force policy, a Transactions line and a Rescission notice in the Documents (RSC-4, DOC-2). An insured cancellation can be rescinded by the Producer; a carrier one only by an Underwriter (RSC-3).',
      steps: [
        login(),
        issueStep(L),
        { ask: 'The cancellation is dated 15 days from today. What is the last day to rescind it?', title: 'Predict: the last day', options: ['Today only', 'The day before the cancellation date', 'The cancellation date itself'], right: 1, reason: 'RSC-2: the day before the cancellation date. On the date it has taken effect.' },
        { title: 'Cancel the policy 15 days ahead', how: 'Policy &gt; Actions &gt; Cancel Policy: source <b>Insured</b>, reason <code>Insured request</code>, Cancellation Date <code>' + K.mmdd(15) + '</code>. Cancel Policy and confirm. The policy file shows "Pending cancellation".', check: function (db) { var p = polOf(db, L); return !!p && !!p.canceled && p.canceled.date === IC.addDays(IC.today(), 15) && p.canceled.source === 'Insured' } },
        { title: 'Rescind the cancellation', how: 'Actions &gt; <b>Rescind Cancellation</b>. Submit without a reason first: the message says what is missing. Then reason <b>Insured changed their mind</b>, Rescind Cancellation and confirm.', check: function (db) { var p = polOf(db, L); return !!p && p.status === 'In Force' && !p.canceled && hist(p, /^Rescission of cancellation/) } },
        { ask: 'Which new document does the Documents panel list?', title: 'Verify: the document', options: ['A Reinstatement notice', 'A Rescission notice', 'A second Declarations page'], right: 1, reason: 'DOC-2: a rescission produces a Rescission notice. A reinstatement is another transaction, after a non-payment cancellation has taken effect.' },
      ],
    }
  }

  // ---------- 06 rewrite Full Term ----------
  function tRewrite(L) {
    return {
      n: '06', title: L.product + ': rewrite Full Term after a cancellation',
      scenario: L.who + ' canceled the ' + L.product + ' policy today and changed their mind: they want the same cover again. A canceled policy is not reactivated: it is rewritten as a new policy. Follow the whole path: the balance rule, the re-rating and the underwriting review.',
      why: 'A rewrite creates a new Bound policy with a new number, linked to the old one, re-rated like a new quote (RWR-4). The cancellation balance must be paid first (RWR-2) and an Underwriter must approve before the new policy is issued (RWR-5).',
      steps: [
        login(),
        issueStep(L),
        { title: 'Cancel the policy today', how: 'Policy &gt; Actions &gt; Cancel Policy: source <b>Insured</b>, reason <code>Insured request</code>, Cancellation Date today (<code>' + TODAY + '</code>). Cancel Policy and confirm.', check: function (db) { var p = polOf(db, L); return !!p && p.status === 'Canceled' && !!p.canceled && p.canceled.date === IC.today() } },
        { ask: 'Actions &gt; Rewrite Full Term, then Rewrite Policy right away. What happens?', title: 'Predict: the first attempt', options: ['A new policy is created', 'Refused: the cancellation balance must be paid first', 'Refused: only an Underwriter can start a rewrite'], right: 1, reason: 'RWR-2: the cancellation balance owed must be zero; the Rewrite page shows it. Nothing was paid, so the earned premium (' + m(L.numbers.cancel.earned) + ') is owed.' },
        { title: 'Pay the cancellation balance as the Billing Clerk', how: AS_B + ' Billing of the policy &gt; Make Payment. The amount is prefilled with the balance due (' + m(L.numbers.cancel.earned) + '). Method <b>Check</b>, reference <code>445566</code>.', check: function (db) { var p = polOf(db, L); return !!p && has(p.billing.payments, function (x) { return x.status === 'Applied' }) && view(p).cancelOwed < 0.005 } },
        { title: 'Rewrite Full Term as the Producer', how: AS_P + ' Open the canceled policy &gt; Actions &gt; <b>Rewrite Full Term</b>. Preview Premium, then Rewrite Policy and confirm. A new policy opens with status Bound.', check: function (db) { return !!rewriteOf(db, polOf(db, L)) } },
        { ask: 'What premium does the rewrite show, compared with a new quote of the same data?', title: 'Predict: the premium', options: ['The same Total Cost, ' + m(L.total) + ': a rewrite is re-rated like a new quote', 'Only the refund amount', 'The old premium less the penalty'], right: 0, reason: 'RWR-4: the rewrite is re-rated with today\'s rules and the same data; a Full Term rewrite keeps the dates of the old term.' },
        { title: 'Approve it as the Underwriter', how: 'On the new policy, Actions &gt; Issue Policy is refused: it waits for the underwriting review. ' + AS_UW + ' Open the new policy &gt; Actions &gt; <b>Approve Rewrite</b> and confirm.', check: function (db) { var n = rewriteOf(db, polOf(db, L)); return !!n && n.status === 'In Force' && !!n.uwReview && n.uwReview.status === 'Approved' } },
      ],
    }
  }

  // ---------- 07 policy change (the lines without one) ----------
  function tChange(L) {
    var N = L.numbers, C = N.change
    return {
      n: '07', title: L.product + ': a mid-term change, prorated, and its invoice',
      scenario: L.who + ' wants to ' + L.change.what + ' from today. Calculate the change by hand, quote it, issue it and check how the extra premium is billed.',
      why: 'A change is rated for the whole term and prorated: prorated change = difference x days left / days of the term, surcharge 2.5%, no policy fee (CHG-2). Dated today, all days are left, so the prorated change is the full difference. A positive total is billed at once as a "Policy change" invoice (CHG-4).',
      steps: [
        login(),
        issueStep(L),
        { title: 'Start the change, effective today', how: 'Policy &gt; Actions &gt; <b>Change Policy</b>. Effective Date of Change <code>' + TODAY + '</code>, description <code>' + L.change.desc + '</code>. Next.', check: function (db) { var p = polOf(db, L); return jobs(db, 'Change', p).length > 0 } },
        { title: 'Make the change and quote it', how: L.change.how + '. Go to the Quote: the change panel shows current premium, new premium, difference, days remaining, prorated change and total change.', check: function (db) { var j = lastJob(db, 'Change', polOf(db, L)); return !!j && !!j.quote && !!j.quote.change && near(j.quote.change.difference, C.diff) } },
        { ask: 'The difference between the new and the current premium is ' + m(C.diff) + ' and the change is dated today. What is the total change?', title: 'Predict: the total change', options: [m(C.total) + ' (' + m(C.diff) + ' plus the 2.5% surcharge)', m(C.diff + 25) + ' (with the policy fee)', m(C.diff)], right: 0, reason: 'CHG-2: all ' + N.days + ' days are left, so prorated = ' + m(C.diff) + '; surcharge 2.5% = ' + m(F.r2(C.diff * 0.025)) + '; no policy fee on a change.' },
        { title: 'Issue the change', how: 'Policy Review &gt; <b>Bind Options &gt; Issue Change</b> and confirm.', check: function (db) { var p = polOf(db, L); return !!p && L.change.field(p) && near(p.premium, C.newTotal) } },
        { ask: 'How is the extra premium billed?', title: 'Verify: billing', options: ['A new invoice "Policy change" of ' + m(C.total) + ', billed at once', 'Added to the last installment', 'Collected at renewal'], right: 0, reason: 'CHG-4: a positive total change is a "Policy change" invoice; the policy total goes from ' + m(L.total) + ' to ' + m(C.newTotal) + '.' },
      ],
    }
  }

  // ---------- 08 returned payment ----------
  function tReturned(L) {
    var N = L.numbers
    return {
      n: '08', stage: 'billing', title: L.product + ': the down payment is returned by the bank, and the $25 fee',
      scenario: L.who + ' pays the down payment of the ' + L.product + ' policy by check; the bank returns the check. As the Billing Clerk you record the payment, reverse it and collect what is due.',
      why: 'BIL-3: the first invoice of a Monthly plan is 20% of the total. PMT-5: a returned payment is reversed, the invoice it paid opens again and a $25.00 returned payment fee invoice is added, due at once. PMT-2: each method has its own reference rule.',
      steps: [
        login(),
        issueStep(L),
        { ask: 'The Total Cost is ' + m(L.total) + ' on the Monthly plan. How much is the first invoice?', title: 'Predict: the down payment', options: [m(F.r2(L.total / 12)), m(N.down), m(L.total)], right: 1, reason: 'BIL-3: 20% of ' + m(L.total) + ' = ' + m(N.down) + ', with no installment fee; the other 11 invoices share the rest with a $3.00 fee each.' },
        { title: 'Record the down payment as the Billing Clerk', how: AS_B + ' Search the policy &gt; Billing &gt; <b>Make Payment</b>: amount <code>' + N.down.toFixed(2) + '</code>, method Check, check number <code>100234</code>, date received today.', check: function (db) { var p = polOf(db, L); return !!p && has(p.billing.payments, function (x) { return x.status === 'Applied' && near(x.amount, N.down) }) } },
        { ask: 'The bank returns the check. You reverse it with the reason <i>Insufficient funds</i>. What balance is due?', title: 'Predict: the returned payment', options: [m(N.down), m(N.returnedDue) + ' (the invoice again plus the $25.00 fee)', '$25.00'], right: 1, reason: 'PMT-5: the invoice opens again (' + m(N.down) + ') and a $25.00 fee invoice is added: ' + m(N.returnedDue) + '.' },
        { title: 'Reverse the payment', how: 'Billing &gt; the payment list &gt; <b>Reverse</b> on the payment, reason <code>Insufficient funds</code>. A "Returned payment fee" invoice of $25.00 appears.', check: function (db) { var p = polOf(db, L); return !!p && has(p.billing.payments, function (x) { return x.status === 'Reversed' }) && has(p.billing.invoices, function (i) { return i.type === 'Fee' && near(i.amount, 25) }) } },
        { title: 'Collect it again by ACH', how: '<b>Make Payment</b>: amount <code>' + N.returnedDue.toFixed(2) + '</code>, method ACH, confirmation <code>ACH123456</code>, date received today. The balance due is $0.00.', check: function (db) { var p = polOf(db, L); return !!p && view(p).due < 0.005 && has(p.billing.payments, function (x) { return x.status === 'Applied' && near(x.amount, N.returnedDue) }) } },
        { ask: 'You try a Check payment without a check number. What happens?', title: 'Predict: the check number', options: ['It is refused: a check number of 3 to 10 digits is required', 'It is accepted', 'It is refused: a check needs the last 4 digits'], right: 0, reason: 'PMT-2: Check needs a number of 3 to 10 digits; Credit Card the last 4 digits; ACH 6 to 12 letters or digits; Cash at most $1,000.00.' },
      ],
    }
  }

  // ---------- 09 non-payment, cancellation and reinstatement ----------
  function tNonPay(L) {
    var N = L.numbers, NP = N.nonpay
    return {
      n: '09', stage: 'billing', title: L.product + ': nobody pays, non-payment cancellation and reinstatement',
      scenario: L.who + ' never pays the down payment of the ' + L.product + ' policy. Move the billing date, run the billing batch at each stage, watch the notices and the cancellation, then collect the balance and reinstate the policy.',
      why: 'From day 6 past due the batch sends a past due notice (DEL-1), from day 11 a notice of cancellation (DEL-2), and the next batch on or after the cancellation date cancels for non-payment (DEL-3). The account owes the earned premium without a penalty (DEL-4); paying it within 30 days allows a reinstatement with a lapse (DEL-5).',
      steps: [
        login(),
        issueStep(L),
        { ask: 'The first invoice is due today and stays unpaid. From which day past due does the batch send the past due notice?', title: 'Predict: the grace period', options: ['Day 1', 'Day 6: there is a 5 day grace period', 'Day 11'], right: 1, reason: 'DEL-1: a 5 day grace period; only a batch run sends the notice.' },
        { title: 'Day 7: run the batch', how: 'Test Lab (purple button) &gt; Billing date <b>+7 days</b>, then <b>Run billing batch now</b>.', check: function (db) { var p = polOf(db, L); return !!p && !!p.billing.flags && p.billing.flags.notice === true && IC.clockOffset() >= 7 } },
        { title: 'Day 14: run the batch again', how: 'Billing date <b>+7 days</b> (day 14), then <b>Run billing batch now</b>. The policy stays In Force with a Pending Cancellation banner.', check: function (db) { var p = polOf(db, L); return !!p && p.status === 'In Force' && !!p.pendingCancel && IC.clockOffset() >= 14 } },
        { ask: 'Due on day 0, notice of cancellation on day 14. On which day does the policy cancel?', title: 'Predict: the cancellation date', options: ['Day 14', 'Day 21', 'Day 24: the later of due date + 21 and batch date + 10'], right: 2, reason: 'DEL-2: the later of day 21 (due + 21) and day 24 (batch + 10).' },
        { title: 'Run the batch after the cancellation date', how: 'Billing date <b>+30 days</b> (day 44), then <b>Run billing batch now</b>. The policy is canceled for non-payment, effective day 24.', check: function (db) { var p = polOf(db, L); return !!p && p.status === 'Canceled' && !!p.canceled && p.canceled.reason === 'Non-payment' && IC.daysBetween(p.eff, p.canceled.date) === 24 } },
        { ask: 'Premium before fees ' + m(L.premium) + ', Total Cost ' + m(L.total) + ', canceled on day 24 (' + (N.days - 24) + ' of ' + N.days + ' days unearned). What is the refund and what does the account owe?', title: 'Predict: the earned premium', options: ['Refund ' + m(NP.refund) + ', owed ' + m(NP.owed) + ' (no penalty: the carrier cancels)', 'Refund ' + m(F.r2(NP.refund * 0.9)) + ', owed ' + m(F.r2(L.total - NP.refund * 0.9)) + ' (10% penalty)', 'Refund ' + m(NP.refund) + ', owed $0.00'], right: 0, reason: 'CAN-3 and DEL-4: ' + m(L.premium) + ' x ' + (N.days - 24) + ' / ' + N.days + ' = ' + m(NP.refund) + '; a non-payment cancellation has no penalty. Owed = ' + m(L.total) + ' - ' + m(NP.refund) + ' = ' + m(NP.owed) + '.' },
        { title: 'Collect the balance as the Billing Clerk', how: AS_B + ' Billing of the policy: the balance owed is ' + m(NP.owed) + '. <b>Make Payment</b> of <code>' + NP.owed.toFixed(2) + '</code>, method Check, check number <code>100235</code>.', check: function (db) { var p = polOf(db, L); return !!p && has(p.billing.payments, function (x) { return x.status === 'Applied' && near(x.amount, NP.owed) }) } },
        { title: 'Reinstate the policy', how: 'Billing &gt; <b>Reinstate Policy</b> and confirm. The policy is In Force again, with a lapse from day 24 to today.', check: function (db) { var p = polOf(db, L); return !!p && p.status === 'In Force' && !!p.lapse && !p.canceled } },
        { title: 'Put the billing date back to today', how: 'Test Lab &gt; Billing date &gt; <b>Reset</b>. A loss dated in the lapse would not be covered (DEL-6).', check: clock0 },
      ],
    }
  }

  // ---------- 10 claim: first notice, reserve, Final payment, close and reopen ----------
  function tClaim(L) {
    var CL = L.claim, gross = CL.ded + 3000
    return {
      n: '10', stage: 'claims', title: L.product + ': a ' + CL.lossType.toLowerCase() + ' claim from first notice to close and reopen',
      scenario: 'A ' + CL.lossType.toLowerCase() + ' loss on the ' + L.product + ' policy of ' + L.who + '. As the Adjuster you file the claim, set the reserve within your authority, pay it with a Final payment and close it. New information arrives and the Claims Supervisor reopens it.',
      why: 'A claim moves through states with role rules: the Adjuster reserves up to $10,000.00 and pays up to $5,000.00 net (RES-2, PAY-4); the deductible' + (CL.ded ? ' (' + m(CL.ded) + ' here)' : ' (none on this line)') + ' is taken from the first payment; a Final payment closes the exposure (PAY-6); a claim closes when nothing is open (CLS-1); only a Claims Supervisor reopens, with a reason, and the reserve restarts from what was paid (REO-1 to REO-3).',
      steps: [
        login(),
        issueStep(L),
        { title: 'Log in as the Adjuster', how: AS_ADJ, check: user('adj1') },
        { title: 'File the claim', how: 'Claim &gt; New Claim on the ' + nm(L) + ' policy. ' + CL.how + ', loss date <b>today</b> (<code>' + TODAY + '</code>), a description of 10+ characters, reported by Insured and a reporter name. Finish. One exposure is created: ' + CL.exposure + '.', check: function (db) { var c = claimOf(db, L); return !!c && c.exposures.length === 1 && c.exposures[0].type === CL.exposure && c.exposures[0].ded === CL.ded } },
        { ask: 'You set a reserve of $12,000 as the Adjuster. What happens?', title: 'Predict: the reserve authority', options: ['Accepted', 'Refused: above the Adjuster authority of $10,000.00', 'Accepted, pending approval'], right: 1, reason: 'RES-2: Adjuster up to $10,000.00 per exposure, Claims Supervisor up to $100,000.00.' },
        { title: 'Set the reserve to $5,000', how: 'Exposure 1 &gt; Set Reserve <code>5000</code>, reason Initial estimate. Try <code>12000</code> first to see the message.', check: function (db) { var c = claimOf(db, L); return !!c && c.exposures[0].reserve === 5000 } },
        { ask: 'You make a Final payment of gross ' + m(gross) + '. What is the net, and what is its status?', title: 'Predict: the Final payment', options: ['Net ' + m(3000) + ', Paid at once (within $5,000.00); the exposure closes', 'Net ' + m(gross) + ', Pending Approval', 'Net ' + m(3000) + ', Pending Approval'], right: 0, reason: (CL.ded ? 'The deductible ' + m(CL.ded) + ' is taken from the first payment: ' + m(gross) + ' - ' + m(CL.ded) + ' = $3,000.00. ' : 'No deductible on this line: net = gross. ') + 'PAY-4: up to $5,000.00 net an Adjuster pays at once; a Final payment closes the exposure.' },
        { title: 'Make the Final payment', how: 'Exposure 1 &gt; New Payment: payee <code>' + CL.payee + '</code>, type <b>Final</b>, gross <code>' + gross + '</code>.', check: function (db) { var c = claimOf(db, L); return !!c && has(c.payments, function (p) { return p.net === 3000 && p.status === 'Paid' }) && c.exposures[0].status === 'Closed' } },
        { title: 'Close the claim', how: 'Actions &gt; <b>Close Claim</b> and confirm.', check: function (db) { var c = claimOf(db, L); return !!c && c.status === 'Closed' } },
        { title: 'Reopen it as the Claims Supervisor', how: AS_SUP + ' Open the claim &gt; Actions &gt; <b>Reopen Claim</b>: reason <code>New information received</code>, an explanation of 10+ characters, exposure <code>1</code>, additional reserve <code>1000</code>. Submit.', check: function (db) { var c = claimOf(db, L); return !!c && c.status === 'Open' && (c.reopened || []).length >= 1 } },
        { ask: 'Exposure 1 had $3,000.00 paid. What is its reserve after the reopen with an additional $1,000.00?', title: 'Verify: the new reserve', options: ['$1,000.00', '$4,000.00', '$5,000.00'], right: 1, reason: 'REO-3: the reserve starts at paid + additional = 3,000 + 1,000 = 4,000; the Remaining Reserve is 1,000. A claim can be reopened at most twice (REO-2).' },
      ],
    }
  }

  // ---------- the sets ----------
  var BASE = { CA: 2100, CP: 2200, GL: 2300, WC: 2400, PUP: 2500, CU: 2600 }
  // scenarios a line already has as its own lab: Commercial Auto cancellation INS-1706, Commercial Property renewal INS-1701,
  // General Liability returned payment INS-1708; the policy change of CA, CP and WC is INS-1716, 1703 and 1704
  var SKIP = { CA: ['04'], CP: ['02'], GL: ['08'] }
  var TEMPLATES = [tUw, tRenew, tNonRenew, tCancel, tRescind, tRewrite, tChange, tReturned, tNonPay, tClaim]
  var out = []
  F.lines.forEach(function (L) {
    TEMPLATES.forEach(function (t) {
      if (t === tChange && !L.change) return
      var lab = t(L)
      if ((SKIP[L.code] || []).indexOf(lab.n) >= 0) return
      var key = 'INS-' + (BASE[L.code] + +lab.n)
      lab.id = key.toLowerCase(); lab.key = key; lab.group = 'Lines of business'; lab.lob = L.code; lab.user = lab.user || 'agent1'
      if (!lab.stage) lab.stage = 'policy'
      delete lab.n
      out.push(lab)
    })
  })
  window.ICLabs = (window.ICLabs || []).concat(out)
})()
