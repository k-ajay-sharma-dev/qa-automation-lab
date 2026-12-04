// Insurance Labs of testing technique: roles and access, boundary values, payment plans.
;(function () {
  var K = window.ICLabKit, IC = window.IC
  if (!K || !IC) return
  var mmdd = K.mmdd
  function user(is) { return function (db, u) { return !!u && u.username === is } }
  function subOf(db, acct) { var l = db.submissions.filter(function (s) { return s.acct === acct && !s.kind && s.status !== 'Withdrawn' }); return l[l.length - 1] || null }
  function birthTurning25(offset) { var d = new Date(); d.setDate(d.getDate() + 1 + offset); return ('0' + (d.getMonth() + 1)).slice(-2) + '/' + ('0' + d.getDate()).slice(-2) + '/' + (d.getFullYear() - 25) }
  var START = 'Account 1003 (Priya Patel, NY) &gt; New Submission. Qualification: No, No, No. Policy Info: state NY, '

  window.ICLabs = (window.ICLabs || []).concat([
    {
      id: 'ins-301', group: 'Testing technique', key: 'INS-301', user: 'agent1', title: 'Who may do what: roles and access',
      scenario: 'Security review before go-live: every role must see exactly what it needs. Walk through the users and check each page that should be refused. A tester checks the negative side of permissions, not only the happy path.',
      why: 'Role rules (ROL-1 to ROL-7) are cheap to test and expensive to get wrong. Check that refused pages give a clear message, that buttons are disabled and not only hidden, and that the same rule holds when you type the address by hand.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: user('agent1') },
        { ask: 'As the Producer, open the Administration tab. What do you see?', title: 'Predict: Administration for a Producer', options: ['The user list', 'Access denied: the page needs the Administrator role', 'A blank page'], right: 1, reason: 'Administration is for the Administrator only (ROL-3). A blank page or an error would be a defect: the user needs a clear message.' },
        { title: 'Log in as the Claims Adjuster', how: 'Log out and log in as <code>adj1</code>.', check: user('adj1') },
        { ask: 'As the Adjuster, open a claim with a payment waiting for approval. Is there an Approve button?', title: 'Predict: approving payments', options: ['Yes, an Adjuster approves own payments', 'No: only a Claims Supervisor approves', 'Yes, but only below $5,000'], right: 1, reason: 'Approval is a Claims Supervisor action (ROL-6). An Adjuster only creates payments within the $5,000 net limit. The sample claim CL0007001 has a payment waiting.' },
        { title: 'Log in as the Billing Clerk', how: 'Log out and log in as <code>bill1</code>.', check: user('bill1') },
        { ask: 'As the Billing Clerk, try Claim &gt; New Claim. What happens?', title: 'Predict: a clerk filing a claim', options: ['The claim form opens', 'Access denied: only an Adjuster or a Claims Supervisor', 'The form opens but cannot be submitted'], right: 1, reason: 'Only an Adjuster or Supervisor registers claims (ROL-5). The Billing Clerk is the only role that records payments and refunds (ROL-7).' },
        { title: 'Try the locked user, then log in as the Administrator', how: 'Log out and try <code>locked1</code> with <code>Test@123</code>: you must stay on the login page with a message that the account is locked. Then log in as <code>admin1</code>. The step ticks for the Administrator.', check: user('admin1') },
        { ask: 'You typed a wrong password for agent1, then a user name that does not exist. Should the two messages differ?', title: 'Judge: the login message', options: ['Yes: say which one was wrong', 'No: the same message, so nobody can find out which user names exist', 'Only the first one needs a message'], right: 1, reason: 'A login must not reveal whether a user name exists (ROL-4). Two different messages is a security defect.' },
      ],
    },
    {
      id: 'ins-302', group: 'Testing technique', key: 'INS-302', user: 'agent1', title: 'Boundary values: the effective date',
      scenario: 'The rule says the effective date may be from today to 60 days ahead. Boundaries are where programmers make off-by-one errors, so you test the day before, the day, and the day after each edge.',
      why: 'For a range you test each edge and its neighbours: yesterday, today, today+60, today+61 (SUB-2). Four inputs find most real date defects; the wizard shows the message next to the field, which you compare with the requirement word for word.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: user('agent1') },
        { title: 'Start a submission for Priya Patel', how: START + 'then stay on the Policy Info step.', check: function (db) { var s = subOf(db, 1003); return !!s && s.maxStep >= 2 } },
        { ask: 'You enter an effective date of yesterday. What do you expect?', title: 'Predict: the day before the range', options: ['Accepted', 'An error: the date cannot be in the past', 'A warning only'], right: 1, reason: 'The effective date cannot be in the past (SUB-2). Try it and read the message.' },
        { ask: 'You enter today plus 61 days. What do you expect?', title: 'Predict: the day after the range', options: ['Accepted', 'An error: more than 60 days in the future', 'Today plus 60 is also refused'], right: 1, reason: 'The limit is 60 days: day 60 is accepted and day 61 is refused (SUB-2).' },
        { title: 'Use the last allowed day', how: 'Enter <b>today + 60 days</b> (<code>' + mmdd(60) + '</code> if you start today) and click Next. You must reach the Drivers step.', check: function (db) { var s = subOf(db, 1003); return !!s && s.data.info.eff === mmdd(60) && s.maxStep >= 3 } },
        { title: 'Use today', how: 'Go back to Policy Info, enter <code>' + mmdd(0) + '</code> (today) and click Next. Today is the first allowed day.', check: function (db) { var s = subOf(db, 1003); return !!s && s.data.info.eff === mmdd(0) && s.maxStep >= 3 } },
        { ask: 'You type the date as 2026-12-31, or leave it empty. Which messages do you expect?', title: 'Predict: format and required', options: ['The same message for both', 'A format message (MM/DD/YYYY) for the first and "is required" for the second', 'Both are accepted'], right: 1, reason: 'Format and required are different rules with different messages (SUB-2). Check that each message names the field.' },
      ],
    },
    {
      id: 'ins-303', group: 'Testing technique', key: 'INS-303', user: 'agent1', title: 'Boundary values: the driver age factor',
      scenario: 'A driver under 25 pays a higher factor. The age is counted on the effective date, not today. You test a driver who turns 25 exactly on the effective date and one who turns 25 the day after.',
      why: 'The age is calculated on the effective date (RAT-4). A system that uses the birth year only, or today instead of the effective date, passes the easy cases and fails these two. A pair of inputs one day apart is the classic boundary test.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: user('agent1') },
        { title: 'Start a submission for Priya Patel', how: START + 'and keep tomorrow as the effective date (the default).', check: function (db) { var s = subOf(db, 1003); return !!s && s.data.info.state === 'NY' && s.maxStep >= 2 } },
        { title: 'Driver who turns 25 ON the effective date', how: 'Add a driver Priya (license <code>P1234567</code>, 4 years licensed, 0 accidents, 0 violations) with date of birth <code>' + birthTurning25(0) + '</code>. Add a vehicle: <code>1HGCM82633A004352</code>, 5 years old, cost 24000, Commute, 12000 miles, ZIP 10001. Quote it.', check: function (db) { var s = subOf(db, 1003), d = s && s.data.drivers[0]; return !!d && d.dob === birthTurning25(0) && !!s.quote } },
        { ask: 'She is exactly 25 on the effective date. Which driver factor do you expect on the quote?', title: 'Predict: the factor on the birthday', options: ['1.45 (under 25)', '1.00 (25 or older)', '1.15'], right: 1, reason: 'A driver of 25 on the effective date pays the base factor (RAT-4). Compare with the "Driver factor" line on the quote.' },
        { title: 'Driver who turns 25 the DAY AFTER', how: 'Go back to Drivers and change the date of birth to <code>' + birthTurning25(1) + '</code>, one day later. Quote again.', check: function (db) { var s = subOf(db, 1003), d = s && s.data.drivers[0]; return !!d && d.dob === birthTurning25(1) && !!s.quote } },
        { ask: 'She is now still 24 on the effective date. Which driver factor do you expect?', title: 'Predict: the factor the day before', options: ['1.45', '1.00', '1.15'], right: 0, reason: 'One day short of 25 means 24 years old: the young-driver factor 1.45 applies (RAT-4). If the quote still says 1.00, the age is wrongly counted by birth year, the classic defect.' },
      ],
    },
    {
      id: 'ins-304', group: 'Testing technique', key: 'INS-304', user: 'agent1', title: 'Payment plans: compare the three schedules',
      scenario: 'The customer cannot decide between paying in full, quarterly and monthly. You show all three on the Policy Review of one quote and check each schedule against the rules before the customer sees it.',
      why: 'The same premium produces three different schedules, each with its own discount, fee and rounding rule (BIL-1 to BIL-5). Checking that the invoices add up to the total is the quickest way to find a rounding defect.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: user('agent1') },
        { title: 'Quote a policy for Priya Patel on Pay in Full', how: START + 'effective tomorrow, Payment Plan <b>Pay in Full</b>. Driver Priya (born <code>11/23/1958</code>, license <code>P7654321</code>, 30 years, 0 accidents, 0 violations), vehicle <code>1HGCM82633A004352</code>, 5 years old, cost 24000, Commute, 12000 miles, ZIP 10001. Quote, then open Policy Review.', check: function (db) { var s = subOf(db, 1003); return !!s && s.data.info.plan === 'Pay in Full' && !!s.quote && s.maxStep >= 8 } },
        { ask: 'On Policy Review, how many invoices do you expect, and what is the discount?', title: 'Predict: Pay in Full', options: ['1 invoice, 3% discount on the premium before fees', '1 invoice, no discount', '2 invoices'], right: 0, reason: 'Pay in Full is one invoice with a 3% discount on the premium before fees and taxes (BIL-2).' },
        { title: 'Switch the plan to Quarterly and quote again', how: 'Policy Info &gt; Payment Plan <b>Quarterly</b>, then go forward to the quote and the review again.', check: function (db) { var s = subOf(db, 1003); return !!s && s.data.info.plan === 'Quarterly' && !!s.quote } },
        { ask: 'Quarterly: which invoices carry the $5.00 installment fee, and do the parts add up to the total?', title: 'Verify: Quarterly', options: ['All 4 invoices carry the fee', 'Invoices 2 to 4 carry it; the premium parts add up exactly to the total', 'No invoice carries a fee'], right: 1, reason: 'The first invoice has no fee; each later installment adds $5.00 (BIL-4). The last invoice absorbs the rounding cent so the parts equal the total (BIL-5).' },
        { title: 'Switch the plan to Monthly and quote again', how: 'Payment Plan <b>Monthly</b>, quote and open the review.', check: function (db) { var s = subOf(db, 1003); return !!s && s.data.info.plan === 'Monthly' && !!s.quote } },
        { ask: 'Monthly: how big is the first invoice, and how many invoices follow?', title: 'Verify: Monthly', options: ['20% down payment, then 11 invoices with a $3.00 fee each', 'Equal 12 parts, no fee', '10% down payment, then 11 invoices'], right: 0, reason: 'Monthly: a 20% down payment, then 11 equal installments of the rest, each with a $3.00 fee (BIL-3, BIL-4).' },
      ],
    },
  ])
})()
