// Insurance Labs of claims rules: reserves, payments and closing, tested on the sample claim and one new claim.
;(function () {
  var K = window.ICLabKit, IC = window.IC
  if (!K || !IC) return
  function user(is) { return function (db, u) { return !!u && u.username === is } }
  function has(list, fn) { return (list || []).some(fn) }
  function seed(db) { return db.claims[0] || null }
  function mine(db) { var l = db.claims.filter(function (c) { return c.number !== 'CL0007001' && c.pol === 5001 }); return l[l.length - 1] || null }

  window.ICLabs = (window.ICLabs || []).concat([
    {
      id: 'ins-901', group: 'Claims rules', key: 'INS-901', user: 'adj1', title: 'Reserves: every rule on the Set Reserve screen',
      scenario: 'The reserve is the money the insurer sets aside for a claim, so a wrong reserve is a wrong balance sheet. You work on the sample claim CL0007001 (reserve $7,500, a $5,500 payment waiting for approval) and try each rule of the Set Reserve screen.',
      why: 'The reserve screen has four rules: a format, an authority limit by role, a floor (never below what is paid or pending), and a reason (RES-1 to RES-3). Test each with a value on both sides of its line, and read the financials afterwards (PAY-5).',
      steps: [
        { title: 'Log in as the Adjuster', how: 'Log in with <code>adj1</code> and <code>Test@123</code>. Open claim <code>CL0007001</code>, exposure 1, <b>Set Reserve</b>.', check: user('adj1') },
        { ask: 'You enter the new reserve -5, then abc. What do you expect?', title: 'Predict: the format', options: ['-5 is accepted as a reduction', 'Both are refused: a dollar amount of 0 or more with at most 2 decimals', 'Only abc is refused'], right: 1, reason: 'The amount must be 0 or more with at most 2 decimals (RES-1). Also try 100.999 and an empty field.' },
        { ask: 'You enter 12000 with a reason. You are an Adjuster. What do you expect?', title: 'Predict: the authority', options: ['Accepted', 'Refused: the reserve exceeds your authority of $10,000.00', 'Refused: reserves are for supervisors only'], right: 1, reason: 'An Adjuster may set a reserve up to $10,000; a Claims Supervisor up to $100,000 (RES-2). Exactly 10000 must be accepted.' },
        { ask: 'You enter 4000 with a reason. The paid and pending net payments are $5,500.00 in total. What do you expect?', title: 'Predict: the floor', options: ['Accepted', 'Refused: the reserve cannot be lower than the amount already paid or pending ($5,500.00)', 'Accepted, and the payment is cancelled'], right: 1, reason: 'A reserve below paid plus pending would leave the claim with negative money (RES-3).' },
        { ask: 'You enter 9000 and leave the reason empty. What do you expect?', title: 'Predict: the reason', options: ['Accepted', 'Refused: the reason is required', 'Accepted with the reason "Initial estimate"'], right: 1, reason: 'Every reserve change needs a reason (RES-1), because it is audited.' },
        { title: 'Set the reserve to 9000', how: 'Reserve <code>9000</code>, reason <code>Repair estimate received</code>. Submit.', check: function (db) { var c = seed(db); return !!c && c.exposures[0].reserve === 9000 } },
        { ask: 'Reserve 9,000, paid 0, pending approval 5,500. What is the Remaining Reserve?', title: 'Verify: the financials', options: ['$9,000.00', '$3,500.00', '$3,000.00'], right: 1, reason: 'Remaining = reserve - paid - pending = 9,000 - 0 - 5,500 = 3,500 (PAY-5).' },
      ],
    },
    {
      id: 'ins-902', group: 'Claims rules', key: 'INS-902', user: 'adj1', title: 'Payments: validation, deductible and the approval limit',
      scenario: 'You are the adjuster of the sample claim CL0007001. Its deductible is used up already, so every payment is net of nothing. Test the New Payment screen: the fields, the reserve check and the $5,000 limit that decides between Paid and Pending Approval.',
      why: 'A payment is checked against the fields, the remaining reserve (PAY-3) and the approval limit (PAY-4). The boundary is exactly $5,000.00 net for an Adjuster: at or below it the payment is Paid at once. Bank money moves on this rule, so test the cent on both sides.',
      steps: [
        { title: 'Log in as the Adjuster', how: 'Log in with <code>adj1</code> and <code>Test@123</code>. Open claim <code>CL0007001</code>, exposure 1, <b>New Payment</b>.', check: user('adj1') },
        { ask: 'You submit with an empty payee, no payment type and a gross amount of 0. What do you expect?', title: 'Predict: the fields', options: ['Accepted', 'Three messages: payee required, payment type required, gross amount above 0', 'Only the amount is refused'], right: 1, reason: 'Every rule shows its own message (PAY-1), all at once, not one by one.' },
        { ask: 'The Remaining Reserve is $2,000.00 and you pay a gross $2,500.00 (no deductible left). What do you expect?', title: 'Predict: the reserve check', options: ['Accepted: the reserve is only a guide', 'Refused: the net payment of $2,500.00 exceeds the remaining reserve of $2,000.00. Increase the reserve first', 'Paid, and the reserve is raised automatically'], right: 1, reason: 'A payment cannot go beyond the remaining reserve (PAY-3).' },
        { title: 'Raise the reserve to 9000 first', how: 'Set Reserve <code>9000</code>, reason <code>Repair estimate received</code>.', check: function (db) { var c = seed(db); return !!c && c.exposures[0].reserve === 9000 } },
        { title: 'Pay a gross $3,000 to a glass shop', how: 'New Payment: payee <code>Glass Pro</code>, kind Partial, gross <code>3000</code>. Preview first: the deductible applied should be $0.00.', check: function (db) { var c = seed(db); return !!c && has(c.payments, function (p) { return p.payee === 'Glass Pro' && p.gross === 3000 }) } },
        { ask: 'The $3,000 payment is below the Adjuster limit. What is its status, and what does Total Paid show?', title: 'Verify: Paid and Total Paid', options: ['Pending Approval, Total Paid $0.00', 'Paid at once, Total Paid $3,000.00 (the $5,500 waiting payment is not counted yet)', 'Paid, Total Paid $8,500.00'], right: 1, reason: 'A net payment up to $5,000 is paid by an Adjuster at once (PAY-4). Money waiting for approval is not paid yet (PAY-5).' },
        { ask: 'On another claim a net payment of exactly $5,000.00, and then $5,000.01. What are the two statuses?', title: 'Predict: the limit boundary', options: ['Both Paid', '$5,000.00 Paid, $5,000.01 Pending Approval', 'Both Pending Approval'], right: 1, reason: 'The limit is "up to and including" $5,000.00 net (PAY-4). If $5,000.00 is Pending Approval, the boundary is off by one cent.' },
        { title: 'Document the result', how: 'Add a note to the claim: topic <b>Payment</b>, subject <code>Payment limit checked</code>, a text.', check: function (db) { var c = seed(db); return has(c && c.notes, function (n) { return n.topic === 'Payment' }) } },
      ],
    },
    {
      id: 'ins-903', group: 'Claims rules', key: 'INS-903', user: 'adj1', title: 'Closing a claim: what blocks it and who can reopen it',
      scenario: 'A glass claim for $6,200 is ready to close, but an exposure is still open and a payment waits for approval. You try to close it, find out why it is refused, fix both, close it, and see who can reopen it.',
      why: 'A claim can be closed only when every exposure is closed and no payment waits for approval (CLS-1, CLS-2). Only a Claims Supervisor can reopen it (CLS-3). The refusal message must list every blocker, not only the first one.',
      steps: [
        { title: 'Log in as the Adjuster', how: 'Log in with <code>adj1</code> and <code>Test@123</code>.', check: user('adj1') },
        { title: 'File a glass claim on PA0005001', how: 'Claim &gt; New Claim: loss type <b>Glass</b>, loss date 2 days ago, at fault No, injuries No, driver and vehicle 1, a location, a description, reported by Insured.', check: function (db) { var c = mine(db); return !!c && c.lossType === 'Glass' } },
        { title: 'Reserve $6,500 and make a Final payment of gross $6,200', how: 'Exposure &gt; Set Reserve <code>6500</code> (reason Initial estimate). New Payment: payee <code>Clear View Glass</code>, kind <b>Final</b>, gross <code>6200</code>. The net is $5,950, above your limit.', check: function (db) { var c = mine(db); return !!c && has(c.payments, function (p) { return p.kind === 'Final' && p.status === 'Pending Approval' }) } },
        { ask: 'You click Close Claim now. What do you expect?', title: 'Predict: the refusal', options: ['The claim closes', 'Refused: the message lists the exposure that is still open and the payment waiting for approval', 'Only the first problem is shown'], right: 1, reason: 'All blockers are listed (CLS-2). Try it and read the message: it is the test of the message.' },
        { title: 'Approve the payment as the Supervisor', how: 'Log in as <code>sup1</code>, open the claim and <b>Approve</b> the payment of $5,950.', check: function (db) { var c = mine(db); return !!c && has(c.payments, function (p) { return p.kind === 'Final' && p.status === 'Paid' }) && c.exposures[0].status === 'Closed' } },
        { title: 'Close the claim', how: 'Claim &gt; Actions &gt; <b>Close Claim</b> and confirm.', check: function (db) { var c = mine(db); return !!c && c.status === 'Closed' } },
        { ask: 'Log in as adj1 and open the closed claim. Is a Reopen action available?', title: 'Predict: who can reopen', options: ['Yes, any claims user', 'No: only a Claims Supervisor can reopen a closed claim', 'Yes, but only the same adjuster'], right: 1, reason: 'Reopening is a Claims Supervisor action (CLS-3).' },
        { title: 'Reopen it as the Supervisor', how: 'Log in as <code>sup1</code>, open the closed claim and <b>Reopen</b> it.', check: function (db) { var c = mine(db); return !!c && c.status === 'Open' } },
      ],
    },
  ])
})()
