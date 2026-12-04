// Defect hunts II: six more hunts with other seeded defects switched on. A hunt never names a defect:
// you predict the right result, do the scenario, say what the application showed, and name the rule that was broken.
;(function () {
  var K = window.ICLabKit, IC = window.IC
  if (!K || !IC) return
  var polOf = K.polOf, lower = K.lower
  function user(is) { return function (db, u) { return !!u && u.username === is } }
  function subOf(db, acct) { var l = db.submissions.filter(function (s) { return s.acct === acct && !s.kind && s.status !== 'Withdrawn' }); return l[l.length - 1] || null }
  function has(list, fn) { return (list || []).some(fn) }
  var YEAR = new Date().getFullYear()
  var QUAL = 'Qualification: No, No, No. Policy Info: effective tomorrow (default), Payment Plan Monthly, no prior insurer. '
  function dayDiff(a, b) { return Math.round((b - a) / 86400000) }
  function iso(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]) }
  // days from today to the expiration date of the seeded policy, for the cancellation hunt
  var unearned = (function () { try { var p = polOf(IC.load(), 'PA0005001'); var t = new Date(); t.setHours(0, 0, 0, 0); return dayDiff(t, iso(p.exp)) } catch (e) { return 335 } })()
  function localToday() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2) }
  function claimOn(db, pred) { var l = db.claims.filter(function (c) { return c.number !== 'CL0007001' && c.pol === 5001 && pred(c) }); return l[l.length - 1] || null }

  window.ICLabs = (window.ICLabs || []).concat([
    {
      id: 'ins-1201', group: 'Defect hunts II', key: 'INS-1201', user: 'agent1', defects: ['D03', 'D07'], title: 'Defect hunt: two cars and the policy review',
      scenario: 'A new build changed the quote and the review pages. Two checks are suspect: the multi-car discount and the total on the review. Build the quote, compare it with the rules, then compare the Quote screen with the Policy Review screen. Not every check has to fail.',
      why: 'The discount for two vehicles is 5% (RAT-7), and the total must be the same on the Quote and on the Policy Review (RAT-9). Cross-screen comparison is the cheapest way to find consistency defects.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: user('agent1') },
        { title: 'Build a two-car quote and open Policy Review', how: 'Account 1001 &gt; New Submission. ' + QUAL + 'State TX. Driver John (license <code>S7654321</code>, 15 years, 0 accidents, 0 violations). Two ' + (YEAR - 5) + ' Honda Civics, cost <code>24000</code>, Commute, <code>12000</code> miles, ZIP <code>78701</code>, VINs <code>1HGCM82633A004352</code> and <code>1HGCM82633A004353</code>. Quote, then Next to Policy Review.', check: function (db) { var s = subOf(db, 1001); return !!s && s.data.vehicles.length === 2 && !!s.quote && s.maxStep >= 8 } },
        { ask: 'What multi-car discount do you expect for two vehicles?', title: 'Predict: the discount', options: ['5%', '10%', '15%'], right: 0, reason: 'Two vehicles get 5%; three or more get 10% (RAT-7).' },
        { ask: 'Look at the discount line of the Quote. What does it show?', title: 'Observe: the discount', options: ['5% of the vehicle premium', '15% of the vehicle premium', 'No discount line'], right: 1, reason: 'The build applies 15% for two vehicles. The rule says 5% (RAT-7): defect.' },
        { ask: 'Compare the Total Cost of the Quote with the total of the Policy Review. What do you see?', title: 'Observe: the two totals', options: ['The same amount', 'The review is $25.00 lower: the policy fee is missing', 'The review is higher by the surcharge'], right: 1, reason: 'The totals must be identical (RAT-9). A $25.00 difference is exactly the policy fee: the review leaves it out.' },
        { ask: 'Which two requirements were violated?', title: 'Name: the requirements', options: ['RAT-7 (multi-car discount) and RAT-9 (same total on both screens)', 'RAT-4 and RAT-6', 'SUB-2 and SUB-5'], right: 0, reason: 'RAT-7 for the discount and RAT-9 for the consistency of the total.' },
      ],
    },
    {
      id: 'ins-1202', group: 'Defect hunts II', key: 'INS-1202', user: 'agent1', defects: ['D04', 'D05'], title: 'Defect hunt: vehicle data and the Back button',
      scenario: 'The Vehicles step and the Back button were reworked. Test a VIN of 16 characters, then check that the coverages you chose are kept when you go back and forth between steps.',
      why: 'A VIN has 17 characters (SUB-6) and the wizard must not lose data when the user moves back and forth (SUB-8). Navigation defects are found by repeating one path the way a real user does: forward, back, forward.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: user('agent1') },
        { ask: 'You enter the VIN 1HGCM82633A00435 (16 characters). What do you expect?', title: 'Predict: the VIN', options: ['An error: the VIN must be 17 letters and digits', 'Accepted', 'The VIN is padded to 17'], right: 0, reason: 'A VIN is exactly 17 characters (SUB-6).' },
        { title: 'Try the 16 character VIN and go on', how: 'Account 1002 &gt; New Submission. ' + QUAL + 'State CA. Driver Maria (license <code>G7654321</code>, 15 years, 0, 0). Vehicle VIN <code>1HGCM82633A00435</code>, ' + (YEAR - 5) + ' Honda Civic, cost <code>24000</code>, Commute, <code>12000</code> miles, ZIP <code>92101</code>. Click Next and note what happens.', check: function (db) { var s = subOf(db, 1002), v = s && s.data.vehicles[0]; return !!v && String(v.vin).length === 16 && s.maxStep >= 5 } },
        { ask: 'What did the application do with the 16 character VIN?', title: 'Observe: the VIN', options: ['It showed the VIN error', 'It accepted it and moved to Coverages', 'It crashed'], right: 1, reason: 'It moved on. The rule says it must be refused (SUB-6): defect. Note the exact value you typed in the report.' },
        { title: 'Choose coverages, go Back and forward again', how: 'On Coverages tick <b>Uninsured Motorist</b> and <b>Roadside Assistance</b>, set collision to <code>1000</code>. Click <b>Back</b> to Vehicles and then <b>Next</b> to Coverages again.', check: function (db) { var s = subOf(db, 1002); return !!s && s.maxStep >= 5 } },
        { ask: 'What does the Coverages step show now?', title: 'Observe: the coverages', options: ['Your choices: both options ticked, collision 1000', 'Back to the defaults: nothing ticked, collision 500', 'An empty page'], right: 1, reason: 'Back then Next reset the coverages to the defaults. Nothing may be lost when moving between steps (SUB-8): defect.' },
        { ask: 'Which severity fits the lost coverages best?', title: 'Judge: the severity', options: ['Low: cosmetic', 'Medium or high: the customer may be quoted and bound with different coverage than asked for', 'Not a defect'], right: 1, reason: 'Silent data loss can bind the wrong coverage: money and protection are affected.' },
      ],
    },
    {
      id: 'ins-1203', group: 'Defect hunts II', key: 'INS-1203', user: 'agent1', defects: ['D06', 'D12'], title: 'Defect hunt: the DUI question and negative accidents',
      scenario: 'Two changes in the Qualification and Drivers steps need checking: the DUI answer must trigger underwriting, and the accident field must refuse nonsense. Follow the data exactly.',
      why: 'A DUI is a Block Bind issue (UWR-3) and accidents are whole numbers of 0 or more (SUB-5). A missing underwriting issue is a business-risk defect: the insurer binds a risk it wanted to review.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: user('agent1') },
        { ask: 'You answer the DUI question with Yes. What do you expect on the Risk Analysis step?', title: 'Predict: the DUI issue', options: ['No issue', 'One Block Bind issue: underwriter approval is required', 'A Block Quote issue'], right: 1, reason: 'A DUI is a Block Bind issue (UWR-3).' },
        { title: 'Build the submission with a DUI and -1 accidents', how: 'Account 1003 &gt; New Submission. Qualification: No, No, DUI <b>Yes</b>. Policy Info state NY, effective tomorrow. Driver Priya (license <code>P1234567</code>, 30 years, accidents <code>-1</code>, violations 0). Vehicle ' + (YEAR - 5) + ' Honda Civic, cost <code>24000</code>, Commute, <code>12000</code> miles, ZIP <code>10001</code>. Open Risk Analysis and quote.', check: function (db) { var s = subOf(db, 1003), d = s && s.data.drivers[0]; return !!d && s.data.qual.dui === 'Yes' && String(d.accidents) === '-1' && !!s.quote } },
        { ask: 'What did the Drivers step do with -1 accidents?', title: 'Observe: the accidents field', options: ['It showed an error: whole number of 0 or more', 'It accepted -1 and moved on', 'It changed -1 to 0'], right: 1, reason: 'A negative number of accidents must be refused (SUB-5): defect. It also lowers the driver factor, so the price is wrong.' },
        { ask: 'What did Risk Analysis show for the DUI answer?', title: 'Observe: the underwriting issue', options: ['One Block Bind issue with Request Approval', 'No issue at all', 'A Block Quote issue'], right: 1, reason: 'No issue was raised, so the DUI risk could be bound without review (UWR-3): high severity.' },
        { ask: 'Which of the two defects has the higher business risk?', title: 'Judge: the priority', options: ['The negative accidents field', 'The missing DUI issue: a risk that must be reviewed is bound unchecked', 'Both are cosmetic'], right: 1, reason: 'Missing underwriting control is a compliance and loss risk; the negative number is a validation defect with a smaller impact.' },
      ],
    },
    {
      id: 'ins-1204', group: 'Defect hunts II', key: 'INS-1204', user: 'agent1', defects: ['D08', 'D10'], title: 'Defect hunt: duplicate accounts and the cancellation refund',
      scenario: 'Two areas changed: the duplicate account check and the refund of a cancellation. Create the same customer twice, then preview the cancellation of PA0005001 and recompute the refund days by hand.',
      why: 'Duplicate customers are refused (ACC-3) and the refund is the premium times the unearned days over the term days (CAN-3). Counting one day too many is the classic off-by-one: always count the days yourself.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: user('agent1') },
        { title: 'Create Nora Quinn twice', how: 'Account &gt; New Account: Person <b>Nora Quinn</b>, born <code>05/17/1988</code>, <code>12 Elm Street</code>, Austin, TX, <code>78701</code>. Create it. Then create the <b>same</b> person again, typing the name as <code>NORA</code> and <code>quinn</code>.', check: function (db) { return db.accounts.filter(function (a) { return a.id > 1004 && lower(a.first) === 'nora' && lower(a.last) === 'quinn' }).length >= 2 } },
        { ask: 'What did the second creation do?', title: 'Observe: the duplicate', options: ['It was refused: a matching account exists', 'It created a second account without a warning', 'It overwrote the first'], right: 1, reason: 'Two accounts exist for one person: the duplicate check is broken (ACC-3). The search for the last name shows both.' },
        { title: 'Preview the cancellation of PA0005001', how: 'Policy PA0005001 &gt; Actions &gt; <b>Cancel Policy</b>: source Insured, reason <code>Sold vehicle</code>, date <b>today</b>. Click Preview Refund. Do not cancel. Write down the unearned days.', check: function (db) { return /\/cancel$/.test(location.hash) } },
        { ask: 'The policy expires on its expiration date. How many unearned days do you calculate from today to the expiration date?', title: 'Predict: the unearned days', options: [String(unearned - 1) + ' days', String(unearned) + ' days', String(unearned + 1) + ' days'], right: 1, reason: 'Unearned days are counted from the cancellation date to the expiration date (CAN-3). Count them with a calendar, not with the screen.' },
        { ask: 'What does the preview show for the unearned days?', title: 'Observe: the preview', options: [String(unearned) + ' days', String(unearned + 1) + ' days', String(unearned - 1) + ' days'], right: 1, reason: 'The build counts one extra day, so every refund is too high (CAN-3): defect.' },
        { ask: 'Which severity fits the refund defect?', title: 'Judge: the severity', options: ['Low: it is one day', 'High: the insurer pays too much on every cancellation, and the amount is money', 'Not a defect'], right: 1, reason: 'It is small per case but it affects every cancellation, and it is a money calculation.' },
      ],
    },
    {
      id: 'ins-1205', group: 'Defect hunts II', key: 'INS-1205', user: 'adj1', defects: ['D13', 'D14'], title: 'Defect hunt: claim dates',
      scenario: 'The new claim form changed. You check the loss date rules with a date in the future and a date before the policy started. Policy PA0005001 starts on its effective date (see the Policy Summary).',
      why: 'The loss date cannot be in the future (CLM-3) and must be inside the policy period (CLM-4). A claim for a loss before the policy started is a claim the insurer must refuse.',
      steps: [
        { title: 'Log in as the Adjuster', how: 'Log in with <code>adj1</code> and <code>Test@123</code>.', check: user('adj1') },
        { ask: 'You file a claim with a loss date of tomorrow. What do you expect?', title: 'Predict: a future loss date', options: ['Accepted', 'An error: the loss date cannot be in the future', 'A warning only'], right: 1, reason: 'A loss cannot have happened in the future (CLM-3).' },
        { title: 'File the claim with a loss date of tomorrow', how: 'Claim &gt; New Claim on <code>PA0005001</code>, loss type Collision, loss date <b>tomorrow</b>, at fault No, injuries No, driver and vehicle 1, a location, a description, reported by Insured. Go to the Review step and Finish.', check: function (db) { return !!claimOn(db, function (c) { return c.lossDate > localToday() }) } },
        { ask: 'What did the application do?', title: 'Observe: the future date', options: ['It showed the error', 'It created the claim', 'It changed the date to today'], right: 1, reason: 'The claim exists with a future loss date: defect against CLM-3.' },
        { title: 'File a claim with a loss date before the policy started', how: 'New Claim again on <code>PA0005001</code>, loss date <b>the day before its effective date</b> (see the Policy Summary), the other data as before. Finish on the Review step.', check: function (db) { var p = polOf(db, 'PA0005001'); return !!claimOn(db, function (c) { return c.lossDate < p.eff }) } },
        { ask: 'What does coverage verification say for a loss the day before the policy started?', title: 'Observe: the coverage check', options: ['Not verified: the loss date is before the policy effective date', 'Verified: the claim was created', 'The policy is not found'], right: 1, reason: 'The claim was created although the loss is before the effective date (CLM-4): high severity, because the insurer may pay a loss it never covered.' },
        { ask: 'Which two requirements were violated?', title: 'Name: the requirements', options: ['CLM-3 and CLM-4', 'CLM-1 and CLM-2', 'PAY-3 and PAY-4'], right: 0, reason: 'CLM-3 for the future date, CLM-4 for the loss date outside the policy period.' },
      ],
    },
    {
      id: 'ins-1206', group: 'Defect hunts II', key: 'INS-1206', user: 'bill1', defects: ['D28', 'D29'], clock: 0, title: 'Defect hunt: reinstatement and the check number',
      scenario: 'Two billing rules were changed: the check number on payments and the conditions of a reinstatement. Take PA0005001 to cancellation for non-payment, then try to reinstate it without paying, and record a check payment without a number.',
      why: 'A check needs a number of 3 to 10 digits (PMT-2) and a policy canceled for non-payment can be reinstated only after the balance owed is paid (DEL-5). Both rules protect the insurer\'s money.',
      steps: [
        { title: 'Log in as the Billing Clerk', how: 'Log in with <code>bill1</code> and <code>Test@123</code>.', check: user('bill1') },
        { title: 'Make the policy cancel for non-payment', how: 'Test Lab &gt; <b>+7 days</b> twice (14 days), <b>Run billing batch now</b>, then <b>+7 days</b> again and <b>+3 days</b> (24 days in total) and run the batch again. The policy is canceled for non-payment.', check: function (db) { var p = polOf(db, 'PA0005001'); return !!p && p.status === 'Canceled' && !!p.canceled && p.canceled.reason === 'Non-payment' } },
        { ask: 'The policy is canceled and money is owed. Can you reinstate it before paying the balance?', title: 'Predict: the reinstatement', options: ['Yes', 'No: the cancellation balance must be paid first', 'Yes, with a manager'], right: 1, reason: 'Reinstatement needs the balance owed to be paid (DEL-5).' },
        { title: 'Try to reinstate without paying', how: 'Billing &gt; PA0005001 &gt; Actions &gt; <b>Reinstate Policy</b> and confirm. Note the message or the result.', check: function (db) { var p = polOf(db, 'PA0005001'); return !!p && p.status === 'In Force' && !!p.lapse && p.billing.payments.filter(function (x) { return x.status === 'Applied' }).length === 1 } },
        { ask: 'What happened?', title: 'Observe: the reinstatement', options: ['It was refused with the balance message', 'The policy is In Force again although nothing was paid', 'It asked for the payment'], right: 1, reason: 'The policy was reinstated with the balance unpaid (DEL-5): high severity.' },
        { title: 'Record a check without a number', how: 'Make Payment of <code>10.00</code>, method <b>Check</b>, leave the check number empty. Submit.', check: function (db) { var p = polOf(db, 'PA0005001'); return !!p && has(p.billing.payments, function (x) { return x.method === 'Check' && !x.ref && x.status === 'Applied' }) } },
        { ask: 'What did the screen do with the empty check number?', title: 'Observe: the check number', options: ['It asked for a check number of 3 to 10 digits', 'It recorded the payment', 'It refused the amount'], right: 1, reason: 'A check without a number is accepted: defect against PMT-2. The number is the only way to trace the payment.' },
        { title: 'Put the billing date back to today', how: 'Test Lab &gt; Billing date &gt; <b>Reset</b>.', check: function () { return IC.clockOffset() === 0 } },
      ],
    },
  ])
})()
