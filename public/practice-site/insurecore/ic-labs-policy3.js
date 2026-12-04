// Insurance Labs of policy administration and reinsurance (group "Policy administration", INS-1801 to INS-1812): rescission of a cancellation, rewrite,
// non-renewal, premium audit, producer transfer and the reinsurance training model (requirements sections 26 to 29).
// Every number in an ask step was verified by running the core. The sample policy PA0005001 (John Smith, account 1001) is effective 30 days ago:
// premium before fees 480.00, total 517.00 (quota share 20% = 96.00, excess of loss 1.5% = 7.20).
;(function () {
  var K = window.ICLabKit, IC = window.IC
  if (!K || !IC) return
  function user(is) { return function (db, u) { return !!u && u.username === is } }
  function has(list, fn) { return (list || []).some(fn) }
  function near(a, b) { return typeof a === 'number' && Math.abs(a - b) < 0.005 }
  function p1(db) { return db.policies[0] }
  function wcOf(db) { var l = db.policies.filter(function (p) { return p.data.product === "Workers' Compensation" }); return l[l.length - 1] || null }
  function rewriteOf(db, id, type) { return db.policies.filter(function (p) { return p.rewriteOf === id && (!type || p.rewriteType === type) })[0] || null }
  function hist(p, re) { return !!p && has(p.history, function (h) { return re.test(h.what) }) }
  function by(p, re, who) { return !!p && has(p.history, function (h) { return re.test(h.what) && h.by === who }) }
  function pay(db, p) { return !!p && p.billing.payments.some(function (x) { return x.status === 'Applied' && x.by === 'Bella Billing' }) }

  var LOGIN_P = 'Log in with <code>agent1</code> and <code>Test@123</code> (the Producer).'
  var LOGIN_UW = 'Log out and log in as <code>uw1</code> (the Underwriter).'
  var LOGIN_B = 'Log out and log in as <code>bill1</code> (the Billing Clerk).'
  var LOGIN_A = 'Log out and log in as <code>admin1</code> (the Administrator).'
  var LOGIN_S = 'Log out and log in as <code>sup1</code> (the Claims Supervisor).'
  var CANCEL_TODAY = 'Open policy <code>PA0005001</code> (Search, or the number in the quick search). Actions &gt; Cancel Policy: source <b>Insured</b>, reason <b>Insured request</b>, Cancellation Date <b>today</b> (<code>' + K.mmdd(0) + '</code>). Cancel Policy and confirm.'
  var ACME = 'Account <b>1004</b> (Acme Logistics LLC, Miami FL) &gt; <b>New Submission</b>. On <b>Offerings</b> choose <b>'
  var INFO = 'Policy Info: effective <b>today</b> (<code>' + K.mmdd(0) + '</code>), term 12 Months, Payment Plan Monthly. '
  function wcOk(p, total) { return !!p && p.status === 'In Force' && near(p.premiumBeforeFees, total) }
  function wcMake(classes, total) {
    return [
      { title: 'Log in as the Producer', how: LOGIN_P, check: user('agent1') },
      { title: "Issue a Workers' Compensation policy", how: ACME + "Workers' Compensation</b>. Qualification: <b>No</b>, <b>No</b>. " + INFO + 'Employer (legal name is prefilled): FEIN <code>12-3456789</code>, Years in Business <code>8</code>, Experience Modifier <code>1.00</code>, Written Safety Program <b>Yes</b>. Class Codes: ' + classes + ' Leave the default employers\' liability limit. Quote it, then Bind Options &gt; <b>Issue Policy</b>.', check: function (db) { return wcOk(wcOf(db), total) } },
    ]
  }

  window.ICLabs = (window.ICLabs || []).concat([
    // ------------------------------------------------------------------ rescission
    {
      id: 'ins-1801', group: 'Policy administration', key: 'INS-1801', user: 'agent1', title: 'Rescind a future-dated cancellation',
      scenario: 'John Smith (policy PA0005001) asked to cancel 15 days from now and called back: he wants to keep the policy. You are the producer. Take the cancellation back before it takes effect, and find the last day on which that is possible.',
      why: 'A cancellation can be rescinded until the day before its cancellation date; from that date on it has taken effect (RSC-1, RSC-2). The result is an In Force policy, a Transactions line and a Rescission notice in the Documents (RSC-4, DOC-2).',
      steps: [
        { title: 'Log in as the Producer', how: LOGIN_P, check: user('agent1') },
        { ask: 'A cancellation is dated 15 days from today. What is the last day on which it can be rescinded?', title: 'Predict: the last day', options: ['Today only', 'The day before the cancellation date', 'The cancellation date itself', 'Any day within 30 days after it'], right: 1, reason: 'RSC-2: the last day is the day before the cancellation date. On the date it has taken effect.' },
        { title: 'Cancel the policy 15 days ahead', how: 'Open policy <code>PA0005001</code>. Actions &gt; Cancel Policy: source <b>Insured</b>, reason <b>Insured request</b>, Cancellation Date <code>' + K.mmdd(15) + '</code> (15 days from today). Cancel Policy and confirm. The policy file shows the banner "Pending cancellation".', check: function (db) { var p = p1(db); return p.status === 'Canceled' && !!p.canceled && p.canceled.date === IC.addDays(IC.today(), 15) && p.canceled.source === 'Insured' } },
        { title: 'Rescind the cancellation', how: 'Actions &gt; <b>Rescind Cancellation</b>. Try Rescind Cancellation without a reason first: the message says what is missing. Then choose the reason <b>Insured changed their mind</b>, Rescind Cancellation and confirm.', check: function (db) { var p = p1(db); return p.status === 'In Force' && !p.canceled && hist(p, /^Rescission of cancellation/) } },
        { ask: 'Look at the Documents panel of the policy. Which new document is listed?', title: 'Verify: the document', options: ['A Reinstatement notice', 'A Rescission notice', 'A second Declarations page'], right: 1, reason: 'DOC-2: a rescission produces the document Rescission notice (type Notice). A reinstatement is a different transaction, after the cancellation has taken effect.' },
      ],
    },
    {
      id: 'ins-1802', group: 'Policy administration', key: 'INS-1802', user: 'agent1', title: 'Rescind a carrier cancellation: who may do it?',
      scenario: 'PA0005001 is canceled by the carrier (Underwriting reason) with a cancellation date 10 days ahead. The underwriting decision is reversed. Try it as the producer and then as the underwriter, and test the boundary of the date.',
      why: 'A cancellation by the carrier (or for non-payment) can only be rescinded by an Underwriter or an Administrator (RSC-3); a Producer is refused. The boundary is the cancellation date itself: rescission is possible the day before, refused on the date (RSC-2).',
      steps: [
        { title: 'Log in as the Producer', how: LOGIN_P, check: user('agent1') },
        { title: 'Cancel as the carrier, 10 days ahead', how: 'Open policy <code>PA0005001</code>. Actions &gt; Cancel Policy: source <b>Carrier</b>, reason <b>Underwriting reason</b>, Cancellation Date <code>' + K.mmdd(10) + '</code> (a carrier cancellation needs at least 10 days notice). Cancel Policy and confirm.', check: function (db) { var p = p1(db); return p.status === 'Canceled' && !!p.canceled && p.canceled.source === 'Carrier' && p.canceled.date === IC.addDays(IC.today(), 10) } },
        { ask: 'Still as the Producer you open Actions &gt; Rescind Cancellation, choose a reason and submit. What happens?', title: 'Predict: the Producer rescinds', options: ['It works: a Producer can rescind anything', 'Refused: only an Underwriter or an Administrator can rescind a carrier cancellation', 'Refused: the cancellation date has passed'], right: 1, reason: 'RSC-3: for a carrier or non-payment cancellation the roles are limited. (Try it: you see the message.)' },
        { title: 'Log in as the Underwriter', how: LOGIN_UW, check: user('uw1') },
        { title: 'Rescind the cancellation', how: 'Open <code>PA0005001</code>, Actions &gt; Rescind Cancellation, reason <b>Underwriting decision reversed</b>, confirm.', check: function (db) { var p = p1(db); return p.status === 'In Force' && by(p, /^Rescission of cancellation/, 'Una Underwriter') } },
        { ask: 'The carrier cancellation was dated 10 days ahead. On which billing date would the rescission be refused?', title: 'Predict: the boundary', options: ['9 days from today: the day before', '10 days from today: the cancellation date', '11 days from today'], right: 1, reason: 'RSC-2: on the cancellation date the cancellation has taken effect; the last day to rescind is the day before (day 9).' },
      ],
    },
    // ------------------------------------------------------------------ rewrite
    {
      id: 'ins-1803', group: 'Policy administration', key: 'INS-1803', user: 'agent1', title: 'Rewrite Full Term after a cancellation',
      scenario: 'John Smith canceled PA0005001 today and changed his mind a day later: he wants the same coverage again. A canceled policy cannot be reactivated by the producer, but it can be rewritten as a new policy. Follow the whole path: the balance rule, the re-rating and the underwriting review.',
      why: 'A rewrite creates a new Bound policy with a new number, linked to the old one, re-rated like a new quote (RWR-4). The old cancellation balance must be paid first (RWR-2) and an Underwriter must approve before the policy can be issued (RWR-5).',
      steps: [
        { title: 'Log in as the Producer', how: LOGIN_P, check: user('agent1') },
        { title: 'Cancel the policy today', how: CANCEL_TODAY, check: function (db) { var p = p1(db); return p.status === 'Canceled' && !!p.canceled && p.canceled.date === IC.today() } },
        { ask: 'Actions &gt; Rewrite Full Term, then Rewrite Policy right away. What do you expect?', title: 'Predict: the first attempt', options: ['A new policy is created: a rewrite needs no payment', 'Refused: the cancellation balance must be paid first', 'Refused: only an Underwriter can start a rewrite'], right: 1, reason: 'RWR-2: the cancellation balance owed (about $20.11 here: it is shown on the Rewrite page) must be zero before the policy can be rewritten.' },
        { title: 'Log in as the Billing Clerk', how: LOGIN_B, check: user('bill1') },
        { title: 'Pay the cancellation balance', how: 'Billing &gt; PA0005001 &gt; Actions &gt; Make Payment. The amount is prefilled with the balance due. Method <b>Check</b>, reference <code>445566</code>. Submit. The balance owed becomes $0.00.', check: function (db) { var p = p1(db); return pay(db, p) && IC.billingView(p, IC.billingDate()).cancelOwed < 0.005 } },
        { title: 'Log in as the Producer and rewrite Full Term', how: LOGIN_P + ' Open PA0005001 &gt; Actions &gt; <b>Rewrite Full Term</b>. Click Preview Premium, then Rewrite Policy and confirm. A new policy opens.', check: function (db) { var u = IC.currentUser(); return !!u && u.username === 'agent1' && !!rewriteOf(db, 5001, 'Full Term') } },
        { ask: 'The Preview Premium and the new policy show a premium. What do you expect compared with a new quote for the same data?', title: 'Predict: the premium', options: ['$517.00: the same, because the rewrite is re-rated like a new quote', '$480.00: the premium without fee and surcharge', '$502.60: the Pay in Full amount'], right: 0, reason: 'RWR-4: premium 480.00 + fee 25.00 + surcharge 12.00 = 517.00. (502.60 is what the Billing account asks, after the 3% Pay in Full discount of 14.40.)' },
        { title: 'Try to issue it, then approve as the Underwriter', how: 'On the new policy (status Bound) Actions &gt; Issue Policy is refused: it waits for the underwriting review. ' + LOGIN_UW + ' Open the new policy &gt; Actions &gt; <b>Approve Rewrite</b>, confirm. The policy is In Force.', check: function (db) { var n = rewriteOf(db, 5001, 'Full Term'); return !!n && n.status === 'In Force' && n.uwReview && n.uwReview.status === 'Approved' } },
      ],
    },
    {
      id: 'ins-1804', group: 'Policy administration', key: 'INS-1804', user: 'agent1', title: 'Rewrite New Term: the date rules and a declined rewrite',
      scenario: 'PA0005001 is canceled (balance paid). The producer rewrites it for a new 12 month term starting in 5 days. The underwriter declines the rewrite because of the loss history. Check what the system says about the date, and that the old policy can be rewritten again.',
      why: 'A New Term rewrite needs an effective date that is not in the past and at most 60 days ahead (RWR-3). A declined rewrite is Withdrawn and frees the old policy (RWR-5); the reason of the decline is required.',
      steps: [
        { title: 'Log in as the Producer', how: LOGIN_P, check: user('agent1') },
        { title: 'Cancel the policy today', how: CANCEL_TODAY, check: function (db) { var p = p1(db); return p.status === 'Canceled' && !!p.canceled && p.canceled.date === IC.today() } },
        { title: 'Log in as the Billing Clerk and pay the balance', how: LOGIN_B + ' Billing &gt; PA0005001 &gt; Make Payment of the balance due (prefilled), method Check, reference <code>778899</code>.', check: function (db) { var p = p1(db), u = IC.currentUser(); return !!u && u.username === 'bill1' && pay(db, p) && IC.billingView(p, IC.billingDate()).cancelOwed < 0.005 } },
        { ask: 'On the Rewrite New Term page which New Effective Date is refused?', title: 'Predict: the date rule', options: ['Yesterday: it is in the past', 'Today', '5 days from today'], right: 0, reason: 'RWR-3: the date cannot be in the past and cannot be more than 60 days ahead. Try yesterday and day 61 to see both messages.' },
        { title: 'Rewrite New Term, 5 days ahead', how: LOGIN_P + ' Open PA0005001 &gt; Actions &gt; <b>Rewrite New Term</b>: New Effective Date <code>' + K.mmdd(5) + '</code>. Rewrite Policy and confirm.', check: function (db) { var n = rewriteOf(db, 5001, 'New Term'); return !!n && n.eff === IC.addDays(IC.today(), 5) && n.status === 'Bound' } },
        { ask: 'What is the expiration date of the new policy?', title: 'Predict: the new term', options: ['The expiration of the old policy', '12 months after the New Effective Date', '6 months after the New Effective Date'], right: 1, reason: 'RWR-3: a New Term rewrite is a new 12 month term. (A Full Term rewrite keeps the dates of the old policy.)' },
        { title: 'Decline it as the Underwriter', how: LOGIN_UW + ' Open the new policy &gt; Actions &gt; <b>Decline Rewrite</b>. Leave the reason empty first: it is refused. Then reason <code>Loss history</code>, Decline.', check: function (db) { var n = rewriteOf(db, 5001, 'New Term'); return !!n && n.status === 'Withdrawn' && n.uwReview.status === 'Declined' && !p1(db).rewrittenAs } },
        { ask: 'After the decline, can PA0005001 be rewritten again?', title: 'Verify: the old policy', options: ['Yes: the old policy shows no Rewritten as link and Rewrite is offered again', 'No: a policy can be rewritten only once, ever'], right: 0, reason: 'RWR-5: a declined rewrite is Withdrawn and the old policy is free again. An approved rewrite blocks a second one.' },
      ],
    },
    // ------------------------------------------------------------------ non-renewal
    {
      id: 'ins-1805', group: 'Policy administration', key: 'INS-1805', user: 'agent1', title: 'Flag a policy for non-renewal and take it back',
      scenario: 'The carrier does not want to renew PA0005001 because of the loss experience. You are the producer. A non-renewal needs a notice period: flag it with the latest allowed Notice Date, see what the policy shows, try to renew it, and withdraw the flag.',
      why: 'The notice must be sent at least 60 days before expiration (NRN-2). The policy stays In Force with Renewal Status Non-renewing (NRN-3), Renew Policy is refused (NRN-4) and the flag can be withdrawn before the Notice Date (NRN-5).',
      steps: [
        { title: 'Log in as the Producer', how: LOGIN_P, check: user('agent1') },
        { ask: 'A policy expires on 12/31. How many days before expiration must the notice of non-renewal be sent, at the latest?', title: 'Predict: the notice period', options: ['30 days', '60 days', '90 days'], right: 1, reason: 'NRN-2: at least 60 days. The Flag Non-Renewal page shows the latest Notice Date of the policy.' },
        { title: 'Flag the policy with the latest Notice Date', how: 'Open PA0005001 &gt; Actions &gt; <b>Flag Non-Renewal</b>. Read the <i>Latest notice date</i>. Try the day <b>after</b> it first: the message names the 60 days. Then use the latest date itself, reason <b>Loss experience</b>, comment <code>Two losses in 12 months</code>. Flag Non-Renewal.', check: function (db) { var p = p1(db); return !!p.nonRenew && IC.daysBetween(p.nonRenew.notice, p.exp) === 60 && p.nonRenew.reason === 'Loss experience' } },
        { ask: 'Look at the policy file. What do the Status and the Renewal Status show?', title: 'Verify: the status', options: ['Status In Force, Renewal Status Non-renewing', 'Status Non-renewing, no coverage', 'Status Canceled'], right: 0, reason: 'NRN-3: coverage continues to expiration, so the policy stays In Force; the Renewal Status carries the flag and a banner shows the notice date.' },
        { ask: 'Click Actions &gt; Renew Policy. The message lists the 60 day window and a second refusal. Which text names the second one?', title: 'Verify: Renew Policy', options: ['The policy is non-renewing ... Withdraw the non-renewal first.', 'The policy has expired.', 'A job is already in progress on this policy.'], right: 0, reason: 'NRN-4: a non-renewing policy cannot be renewed (also over the REST API: RENEWAL_NOT_ALLOWED).' },
        { title: 'Withdraw the non-renewal', how: 'Actions &gt; <b>Withdraw Non-Renewal</b> and confirm.', check: function (db) { var p = p1(db); return !p.nonRenew && hist(p, /^Non-renewal withdrawn/) } },
        { ask: 'Which documents does the Documents panel now show for the non-renewal?', title: 'Verify: the documents', options: ['Notice of non-renewal and Non-renewal withdrawal letter', 'Only the Declarations page', 'A Cancellation confirmation'], right: 0, reason: 'DOC-2: the history of the flag and of the withdrawal each produce a document.' },
      ],
    },
    {
      id: 'ins-1806', group: 'Policy administration', key: 'INS-1806', user: 'uw1', title: 'Non-renewal: the notice date is a point of no return',
      scenario: 'The underwriter flags PA0005001 for non-renewal with a Notice Date 3 days ahead. Withdrawal is possible only before the Notice Date. Use the Test Lab clock to see the boundary.',
      why: 'Until the Notice Date the notice has not been sent and the flag can be withdrawn; on the Notice Date and after it the withdrawal is refused (NRN-5). Boundaries are tested on the day before, the day of and the day after.',
      steps: [
        { title: 'Log in as the Underwriter', how: 'Log in with <code>uw1</code> and <code>Test@123</code>.', check: user('uw1') },
        { title: 'Flag the policy with a Notice Date 3 days ahead', how: 'Open PA0005001 &gt; Actions &gt; Flag Non-Renewal: reason <b>Underwriting decision</b>, Notice Date <code>' + K.mmdd(3) + '</code>. Flag Non-Renewal.', check: function (db) { var p = p1(db); return !!p.nonRenew && p.nonRenew.notice === IC.addDays(IC.today(), 3) } },
        { ask: 'Today is 3 days before the Notice Date. Can you withdraw the non-renewal now?', title: 'Predict: before the notice date', options: ['Yes: the notice has not been sent', 'No: a non-renewal is final'], right: 0, reason: 'NRN-5: before the Notice Date the flag can be withdrawn.' },
        { title: 'Move the billing date 2 days ahead', how: 'Test Lab (button at the bottom right) &gt; Billing date: <b>+1 day</b> twice. The Notice Date is then tomorrow.', check: function () { return IC.clockOffset() === 2 } },
        { ask: 'The billing date is the day before the Notice Date. Withdraw Non-Renewal is...', title: 'Predict: the day before', options: ['Still possible', 'Refused'], right: 0, reason: 'NRN-5: the last day to withdraw is the day before the Notice Date.' },
        { title: 'Move the billing date to the Notice Date', how: 'Test Lab &gt; <b>+1 day</b> once more (billing date = Notice Date). Then try Actions &gt; Withdraw Non-Renewal.', check: function () { return IC.clockOffset() === 3 } },
        { ask: 'On the Notice Date, what does Withdraw Non-Renewal answer?', title: 'Verify: on the notice date', options: ['It works', 'The notice of non-renewal was sent on that date and can no longer be withdrawn'], right: 1, reason: 'NRN-5: from the Notice Date on, the notice is sent and the flag stays.' },
        { title: 'Reset the billing date', how: 'Test Lab &gt; Billing date: <b>Reset</b>.', check: function () { return IC.clockOffset() === 0 } },
      ],
    },
    // ------------------------------------------------------------------ audit and producer transfer
    {
      id: 'ins-1807', group: 'Policy administration', key: 'INS-1807', user: 'agent1', title: "Premium audit of a Workers' Compensation policy: a return premium",
      scenario: "Acme's workers' compensation policy was priced on an estimated payroll. The term is over: the audit finds the actual payroll. You issue the policy, move the billing date to the expiration and audit it as the underwriter. The final premium is lower: the difference is credited.",
      why: "A workers' compensation premium is final only after the audit (AUD-1). The final premium follows the same rating on the actual payroll (AUD-3); a lower premium is a return premium, credited on the billing account, with 2.5% surcharge on the difference (AUD-4).",
      steps: wcMake('<b>8810 - Clerical office</b>, <code>10</code> employees, payroll <code>400000</code>; then add <b>5183 - Plumbing</b>, <code>5</code> employees, payroll <code>150000</code>.', 7460).concat([
        { ask: 'Clerical 400,000 at rate 0.25 and Plumbing 150,000 at rate 4.20 per $100, modifier 1.00, expense constant $160.00. What is the premium before fee and surcharge?', title: 'Predict: the estimated premium', options: ['$7,300.00', '$7,460.00', '$7,671.50'], right: 1, reason: 'WC-RAT: 1,000.00 + 6,300.00 = 7,300.00, plus the expense constant 160.00 = 7,460.00. 7,671.50 is the Total Cost with fee and surcharge.' },
        { title: 'Log in as the Underwriter', how: LOGIN_UW, check: user('uw1') },
        { title: 'Move the billing date to the expiration', how: 'Test Lab &gt; Billing date: <b>+1 year</b> (365 days). If the policy page still says the policy has not expired (a term with 29 February has 366 days) add <b>+1 day</b>. Open the policy: the banner "Premium audit required" shows.', check: function (db) { var p = wcOf(db); return !!p && IC.billingDate() >= p.exp } },
        { title: 'Start the audit and complete it with the actual payroll', how: 'Actions &gt; <b>Start Audit</b>. Actual Payroll: class 1 <code>440000</code>, class 2 <code>120000</code>. Click Calculate, read the preview, then Complete Audit and confirm.', check: function (db) { var p = wcOf(db); return !!p && !!p.audit && p.audit.status === 'Complete' && !!p.audit.result && near(p.audit.result.final, 6300) } },
        { ask: 'Actual payroll 440,000 (clerical) and 120,000 (plumbing). What is the return premium including the 2.5% surcharge?', title: 'Verify: the return premium', options: ['$1,160.00', '$1,189.00', '$1,135.00'], right: 1, reason: 'AUD-3: final premium 1,100.00 + 5,040.00 + 160.00 = 6,300.00. Difference 6,300.00 - 7,460.00 = -1,160.00; surcharge 2.5% = -29.00; total -1,189.00.' },
        { ask: 'Where does the return premium go?', title: 'Verify: the billing account', options: ['It becomes an invoice for the customer', 'It becomes a credit on the billing account', 'It is lost'], right: 1, reason: 'AUD-4: a return premium is a credit that reduces the open balance; an additional premium would be an invoice.' },
      ]),
    },
    {
      id: 'ins-1808', group: 'Policy administration', key: 'INS-1808', user: 'agent1', title: 'Premium audit: the minimum premium stops the reduction',
      scenario: "A small employer has only a clerical class. The estimated payroll was 200,000, but the actual payroll is only 100,000. The rate says the premium falls, the minimum premium says otherwise. Audit it and see which wins.",
      why: 'The audit uses the normal rating, including the minimum premium (AUD-3): the final premium is the same as the estimate, so there is no invoice and no credit.',
      steps: wcMake('<b>8810 - Clerical office</b>, <code>2</code> employees, payroll <code>200000</code> (only this class).', 910).concat([
        { ask: 'Payroll 200,000 at rate 0.25 per $100 is 500.00: below the minimum premium of 750.00. With the expense constant 160.00, what premium before fee and surcharge?', title: 'Predict: the estimated premium', options: ['$660.00', '$910.00', '$500.00'], right: 1, reason: 'WC-RAT: the minimum premium 750.00 replaces 500.00 (adjustment 250.00); the expense constant 160.00 is added: 910.00.' },
        { title: 'Log in as the Underwriter', how: LOGIN_UW, check: user('uw1') },
        { title: 'Move the billing date to the expiration', how: 'Test Lab &gt; Billing date: <b>+1 year</b> (add <b>+1 day</b> if the policy page says it has not expired).', check: function (db) { var p = wcOf(db); return !!p && IC.billingDate() >= p.exp } },
        { title: 'Audit with an actual payroll of 100000', how: 'Actions &gt; Start Audit. Actual Payroll <code>100000</code>. Calculate, read the preview, Complete Audit, confirm.', check: function (db) { var p = wcOf(db); return !!p && !!p.audit && p.audit.status === 'Complete' } },
        { ask: 'What is the result of the audit?', title: 'Verify: the result', options: ['A return premium of 500.00', 'Final premium 910.00, difference 0.00: no invoice and no credit', 'An additional premium'], right: 1, reason: 'AUD-3: 100,000 x 0.25 / 100 = 250.00, raised to the minimum 750.00, plus 160.00 = 910.00. Nothing changes.' },
        { ask: 'Open the billing account of the policy (Billing tab). What do you find about the audit?', title: 'Verify: the billing account', options: ['A credit of $1,000.00', 'No audit invoice and no audit credit', 'An invoice of $500.00'], right: 1, reason: 'AUD-4: only a difference creates an invoice or a credit. With a difference of 0.00 the billing account is unchanged.' },
      ]),
    },
    {
      id: 'ins-1809', group: 'Policy administration', key: 'INS-1809', user: 'agent1', title: 'Transfer the producer code of an account',
      scenario: 'John Smith moves to another broker (broker of record letter). The code of the producer on his policy must change, and only some roles may do that. Find out who.',
      why: 'The producer code drives commission, so a transfer is limited to an Underwriter or an Administrator (PRD-1). It needs a reason (PRD-2); with the scope "All policies of the account" every policy and the account change, each with a Transactions line and a Producer transfer letter (PRD-3).',
      steps: [
        { title: 'Log in as the Producer', how: LOGIN_P, check: user('agent1') },
        { ask: 'Open PA0005001 &gt; Actions &gt; Transfer Producer. What do you see?', title: 'Predict: the Producer', options: ['The transfer form', 'Not allowed: only an Underwriter or an Administrator can transfer a producer code'], right: 1, reason: 'PRD-1: the menu item is visible, the page refuses the role with that message.' },
        { title: 'Log in as the Underwriter', how: LOGIN_UW, check: user('uw1') },
        { title: 'Transfer the producer of the whole account', how: 'Open PA0005001 &gt; Actions &gt; <b>Transfer Producer</b>. Submit it empty first to read the messages. Then New Producer Code <b>Lakeside Brokers (LB-114)</b>, Apply To <b>All policies of the account</b>, Reason <code>Broker of record letter</code>. Transfer.', check: function (db) { var p = p1(db); return /LB-114/.test(p.data.producer) && hist(p, /^Producer transferred/) && /LB-114/.test(db.accounts[0].producer || '') } },
        { ask: 'Transfer to the same producer code again: what happens?', title: 'Predict: the same code', options: ['It is accepted and written to the history again', 'Refused: the policy already belongs to that producer'], right: 1, reason: 'PRD-2: the new code must differ from the current one (for the scope "This policy only").' },
        { ask: 'Which document is made by the transfer?', title: 'Verify: the document', options: ['Producer transfer letter', 'Endorsement', 'Reinstatement notice'], right: 0, reason: 'DOC-2: the Transactions line "Producer transferred from ... to ..." produces the document Producer transfer letter.' },
      ],
    },
    // ------------------------------------------------------------------ reinsurance
    {
      id: 'ins-1810', group: 'Policy administration', key: 'INS-1810', user: 'uw1', title: 'Reinsurance: the ceded premium of a policy (training model)',
      scenario: 'Reinsurance passes part of the premium of a policy to reinsurers. InsureCore has a simplified training model: PA0005001 has a quota share of 20% and an excess of loss treaty at 1.5% of the premium. Calculate the ceded premium by hand, compare it with the screen, then change the treaty as the administrator.',
      why: 'Ceded premium = premium before fees x quota share % plus x XoL rate % (RE-2). Everything is derived from the current premium and treaty, so a change of the treaty changes the figures at once (RE-1). Reinsurance here is a training simplification, not actuarial practice.',
      steps: [
        { title: 'Log in as the Underwriter', how: 'Log in with <code>uw1</code> and <code>Test@123</code>.', check: user('uw1') },
        { ask: 'PA0005001: premium before fees $480.00, quota share 20%. How much premium is ceded under the quota share?', title: 'Predict: quota share premium', options: ['$96.00', '$144.00', '$103.20'], right: 0, reason: 'RE-2: 480.00 x 20% = 96.00.' },
        { ask: 'The excess of loss treaty costs 1.5% of the premium. What is the total ceded premium (quota share plus XoL), and the retained premium?', title: 'Predict: ceded and retained', options: ['Ceded $103.20, retained $376.80', 'Ceded $96.00, retained $384.00', 'Ceded $7.20, retained $472.80'], right: 0, reason: 'RE-2: XoL 480.00 x 1.5% = 7.20; 96.00 + 7.20 = 103.20; 480.00 - 103.20 = 376.80. Compare with the Reinsurance panel of the policy file.' },
        { title: 'Log in as the Administrator', how: LOGIN_A, check: user('admin1') },
        { title: 'Change the Personal Auto quota share to 25%', how: 'Administration &gt; <b>Reinsurance</b>. In Change a Treaty choose Product <b>Personal Auto</b>, set Quota Share % to <code>25</code> and Save Treaty. (A value above 80 is refused: try 90 first.)', check: function (db) { return !!db.reins && !!db.reins['Personal Auto'] && db.reins['Personal Auto'].qs === 25 } },
        { ask: 'With a quota share of 25%, what is the ceded quota share premium of PA0005001?', title: 'Verify: after the change', options: ['$96.00 (the policy keeps its old treaty)', '$120.00', '$144.00'], right: 1, reason: 'RE-1/RE-2: the figures are derived, so 480.00 x 25% = 120.00. Open the Reinsurance panel of the policy to check.' },
      ],
    },
    {
      id: 'ins-1811', group: 'Policy administration', key: 'INS-1811', user: 'sup1', title: 'Reinsurance: the recovery on a claim (training model)',
      scenario: 'The claim CL0007001 on PA0005001 has a pending payment. When the supervisor pays more, part of the loss is recovered from the reinsurers: first the excess of loss above the retention, then the quota share on what is left. Pay, calculate, change the retention and calculate again.',
      why: 'Recovery order: facultative, then excess of loss = min(limit, loss - retention), then quota share on the rest (RE-3). With the default retention of 100,000 only the quota share applies; with a lower retention the excess of loss recovers most of the loss.',
      steps: [
        { title: 'Log in as the Claims Supervisor', how: 'Log in with <code>sup1</code> and <code>Test@123</code>.', check: user('sup1') },
        { title: 'Approve the pending payment', how: 'Desktop &gt; Payments Awaiting Approval &gt; claim <code>CL0007001</code> &gt; Approve the payment of $5,500.00 net.', check: function (db) { return !!db.claims[0] && db.claims[0].exposures[0].paid === 5500 } },
        { title: 'Raise the reserve and pay 20,500.00 more', how: 'On the claim: Exposure 1 &gt; <b>Set Reserve</b> <code>30000</code> (reason Repair estimate received). Then <b>New Payment</b>: payee <code>Capital City Auto Body</code>, type Partial, gross <code>20500</code> (the deductible was already taken). Submit: net $20,500.00, status Paid.', check: function (db) { return !!db.claims[0] && near(db.claims[0].exposures[0].paid, 26000) } },
        { ask: 'Total paid is $26,000.00. The Personal Auto treaty has a 20% quota share and an excess of loss of 400,000 above a retention of 100,000. What is the recovery?', title: 'Predict: the recovery', options: ['$5,200.00 (quota share only: the loss is below the retention)', '$0.00', '$26,000.00'], right: 0, reason: 'RE-3: 26,000 is below the retention 100,000: XoL 0. Quota share 20% x 26,000 = 5,200.00. See the Reinsurance Recovery panel of the claim.' },
        { title: 'Log in as the Administrator and lower the retention', how: LOGIN_A + ' Administration &gt; Reinsurance &gt; Personal Auto: XoL Retention <code>10000</code>, XoL Limit <code>40000</code> (the minimum retention is 10,000). Save Treaty.', check: function (db) { var t = db.reins && db.reins['Personal Auto']; return !!t && t.ret === 10000 && t.lim === 40000 } },
        { ask: 'With the treaty 40,000 xs 10,000, what is the recovery on the paid loss of $26,000.00?', title: 'Verify: the new recovery', options: ['$18,000.00', '$5,200.00', '$16,000.00'], right: 0, reason: 'RE-3: XoL = min(40,000, 26,000 - 10,000) = 16,000; quota share 20% of the remaining 10,000 = 2,000; total 18,000.00, retained 8,000.00.' },
      ],
    },
    {
      id: 'ins-1812', group: 'Policy administration', key: 'INS-1812', user: 'agent1', title: 'Facultative cession for a large exposure (training model)',
      scenario: 'The treaties cover a Personal Auto risk up to 500,000 (retention plus limit). A very large exposure needs a facultative cession with a single reinsurer, and an underwriter must approve it. Request it as the producer and approve it as the underwriter.',
      why: 'Facultative cession is for an exposure above the treaty capacity (RE-4). It is only a request until an Underwriter approves it: nothing is ceded before. The facultative premium is the cession % of the premium before fees (RE-2).',
      steps: [
        { title: 'Log in as the Producer', how: LOGIN_P, check: user('agent1') },
        { ask: 'Personal Auto: quota share 20%, XoL 400,000 above 100,000. What is the facultative threshold?', title: 'Predict: the threshold', options: ['$100,000 (the retention)', '$500,000 (retention plus limit)', '$400,000 (the limit)'], right: 1, reason: 'RE-1: threshold = retention + limit = 500,000. The page Facultative Cession shows it.' },
        { title: 'Request a cession', how: 'Open PA0005001 &gt; Actions &gt; <b>Facultative Cession</b>. First try exposure <code>400000</code>: it is not above the threshold. Then Exposure <code>900000</code>, Cession % <code>40</code>, Reinsurer <b>Atlas Re</b>. Request Cession.', check: function (db) { var p = p1(db); return !!p.fac && p.fac.status === 'Requested' && p.fac.exposure === 900000 && p.fac.pct === 40 } },
        { ask: 'The cession is Requested, not yet approved. How much facultative premium is ceded now?', title: 'Predict: before the approval', options: ['$0.00: nothing is ceded before the approval', '$192.00', '$96.00'], right: 0, reason: 'RE-4: only an Approved cession counts. (Underwriters sign the risk.)' },
        { title: 'Log in as the Underwriter and approve', how: LOGIN_UW + ' Open PA0005001 &gt; Actions &gt; Facultative Cession &gt; <b>Approve</b>, confirm.', check: function (db) { var p = p1(db); return !!p.fac && p.fac.status === 'Approved' } },
        { ask: 'What is the facultative premium (40% of 480.00), and the total ceded premium with the quota share 96.00 and the XoL 7.20?', title: 'Verify: the premium', options: ['Facultative $192.00, total ceded $295.20', 'Facultative $192.00, total ceded $192.00', 'Facultative $96.00, total ceded $199.20'], right: 0, reason: 'RE-2: 480.00 x 40% = 192.00; 96.00 + 7.20 + 192.00 = 295.20; retained 184.80. Check the Reinsurance panel and the document Facultative certificate.' },
      ],
    },
  ])
})()
