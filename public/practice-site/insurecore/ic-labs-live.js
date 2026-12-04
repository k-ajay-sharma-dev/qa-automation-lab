// Insurance Labs of real work days: tasks that cross roles and screens, the way a day at an insurer goes.
;(function () {
  var K = window.ICLabKit, IC = window.IC
  if (!K || !IC) return
  var polOf = K.polOf
  function user(is) { return function (db, u) { return !!u && u.username === is } }
  function has(list, fn) { return (list || []).some(fn) }
  function smithClaim(db) { return db.claims[0] || null }
  function newClaims(db) { return db.claims.filter(function (c) { return c.number !== 'CL0007001' }) }
  function lastNew(db, pred) { var l = newClaims(db).filter(pred); return l[l.length - 1] || null }
  function note(ent, re) { return !!ent && has(ent.notes, function (n) { return re.test(n.topic) }) }
  function jobOf(db, kind) { var l = db.submissions.filter(function (s) { return s.kind === kind }); return l[l.length - 1] || null }

  window.ICLabs = (window.ICLabs || []).concat([
    {
      id: 'ins-501', group: 'Real work days', key: 'INS-501', user: 'agent1', title: 'A family with two cars: multi-car quote and issue',
      scenario: 'John Smith wants a second policy for his wife\'s household: two identical cars on one policy, paid in full. You are the producer. Build the quote, check the multi-car discount and the pay-in-full discount, and issue.',
      why: 'Two discounts at once is where rating defects hide: the multi-car discount applies to the premium, the pay-in-full discount to the premium before fees, and the fee and surcharge come last. Always predict each line before you read it.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: user('agent1') },
        { title: 'Start a submission for John Smith with two cars', how: 'Account 1001 &gt; New Submission. Qualification No, No, No. Policy Info: state TX, effective tomorrow, Payment Plan <b>Pay in Full</b>. Driver John (license <code>S7654321</code>, 15 years licensed, 0 accidents, 0 violations). <b>Two</b> vehicles: both 5 years old Honda Civic, cost <code>24000</code>, Commute, <code>12000</code> miles, ZIP 78701, VINs <code>1HGCM82633A004352</code> and <code>1HGCM82633A004353</code>.', check: function (db) { var l = db.submissions.filter(function (s) { return s.acct === 1001 && !s.kind && s.status !== 'Withdrawn' }); var s = l[l.length - 1]; return !!s && s.data.vehicles.length === 2 && s.data.info.plan === 'Pay in Full' } },
        { ask: 'Two cars on one policy: how is the premium of the second car treated?', title: 'Predict: the multi-car discount', options: ['Both cars are charged in full', 'A 5% multi-car discount is taken from the total vehicle premium', 'The second car is free'], right: 1, reason: 'A policy with two or more vehicles gets a 5% multi-car discount on the vehicle premium, before the fee and the surcharge are added.' },
        { title: 'Quote it', how: 'Go to the Quote step. Check that the discount line, the policy fee ($25.00) and the 2.5% surcharge are all there, and that the total is the same on the worksheet.', check: function (db) { var l = db.submissions.filter(function (s) { return s.acct === 1001 && !s.kind && s.status === 'Quoted' }); var s = l[l.length - 1]; return !!s && !!s.quote && s.data.vehicles.length === 2 } },
        { ask: 'On Policy Review (Pay in Full) the schedule shows one invoice. What is discounted by 3%?', title: 'Predict: the pay-in-full discount', options: ['The total cost including fee and surcharge', 'The premium before fees and taxes', 'Only the policy fee'], right: 1, reason: 'The pay-in-full discount is 3% of the premium before fees and taxes (BIL-2). Check the invoice amount against your calculation.' },
        { title: 'Issue the policy', how: 'Bind Options &gt; <b>Issue Policy</b>. The new policy must be In Force with two vehicles.', check: function (db) { return db.policies.some(function (p) { return p.acct === 1001 && p.id > 5001 && p.status === 'In Force' && p.data.vehicles.length === 2 }) } },
        { ask: 'Open the billing account of the new policy. How many invoices does it have?', title: 'Verify: the billing account', options: ['1', '4', '12'], right: 0, reason: 'Pay in Full creates a single invoice (BIL-1).' },
      ],
    },
    {
      id: 'ins-502', group: 'Real work days', key: 'INS-502', user: 'agent1', title: 'A new car and the first claim on it',
      scenario: 'John added a Toyota Corolla to his policy this morning. This afternoon he rear-ended another car in the Corolla. You follow the whole thread: the policy change first, then the claim on the new vehicle.',
      why: 'A change must reach every other module: the new vehicle has to be selectable on the claim, and the collision deductible of the policy applies to it. Tests that cross modules find the integration defects that single-screen tests miss.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: user('agent1') },
        { title: 'Add the Corolla to PA0005001', how: 'Policy PA0005001 &gt; Actions &gt; <b>Change Policy</b>, effective today, description <code>Add the Corolla</code>. Add a vehicle: VIN <code>2T1BR32E64C123456</code>, a Toyota Corolla 4 years old, cost <code>23000</code>, Commute, 12000 miles, ZIP 78701. Next to the quote.', check: function (db) { var j = jobOf(db, 'Change'); return !!j && j.polId === 5001 && j.data.vehicles.length === 2 && !!j.quote } },
        { title: 'Issue the change', how: 'Policy Review &gt; <b>Issue Change</b> and confirm.', check: function (db) { var p = polOf(db, 'PA0005001'); return !!p && p.data.vehicles.length === 2 } },
        { title: 'Log in as the Adjuster', how: 'Log out and log in as <code>adj1</code>.', check: user('adj1') },
        { ask: 'On the new claim form, which vehicles can you choose for policy PA0005001?', title: 'Predict: the vehicle list', options: ['Only the Honda: the claim system has its own copy', 'Both the Honda and the Corolla', 'Neither: vehicles are typed in'], right: 1, reason: 'The claim reads the vehicles of the policy as they are now. If the Corolla is missing, the change did not reach the claim module.' },
        { title: 'File the collision claim on vehicle 2', how: 'Claim &gt; New Claim, policy <code>PA0005001</code>, loss type <b>Collision</b>, loss date yesterday, at fault <b>Yes</b>, injuries No, driver 1, <b>vehicle 2</b> (the Corolla), a location, a description of 10+ characters, reported by Insured.', check: function (db) { return !!lastNew(db, function (c) { return c.pol === 5001 && c.lossType === 'Collision' && /^2/.test(String(c.vehicle)) }) } },
        { ask: 'Open the exposure of the new claim. Which deductible applies to the Corolla?', title: 'Verify: the deductible', options: ['None: the vehicle is new on the policy', '$500, the collision deductible of the policy', '$250, the comprehensive deductible'], right: 1, reason: 'Collision losses use the collision deductible of the policy for every vehicle (CLM-6).' },
      ],
    },
    {
      id: 'ins-503', group: 'Real work days', key: 'INS-503', user: 'adj1', title: 'Total loss: pay it out, close the claim and cancel the policy',
      scenario: 'John\'s Honda was destroyed in a fire. The settlement is $12,000. It is more than an Adjuster may reserve or pay alone, so the work moves between the adjuster and the supervisor. At the end the claim is closed and the policy canceled because the car is gone.',
      why: 'This is the long path of a claim: file, reserve above your authority, pay, close the exposure, close the claim, and then the policy side (CLS-1 to CLS-3, PAY-4, CAN-1). Authority limits and closing rules are checked together here.',
      steps: [
        { title: 'Log in as the Adjuster', how: 'Log in with <code>adj1</code> and <code>Test@123</code>.', check: user('adj1') },
        { title: 'File the claim', how: 'Claim &gt; New Claim on <code>PA0005001</code>: loss type <b>Collision</b> (total loss in a fire is paid under collision here), loss date 2 days ago, at fault No, injuries No, driver and vehicle 1, a location, a description of 10+ characters, reported by Insured.', check: function (db) { return !!lastNew(db, function (c) { return c.pol === 5001 && c.lossType === 'Collision' }) } },
        { ask: 'The settlement is $12,000. Can you, the Adjuster, set that reserve?', title: 'Predict: the reserve authority', options: ['Yes, up to $25,000', 'No: an Adjuster may reserve up to $10,000, a Claims Supervisor up to $100,000', 'Yes, with a reason'], right: 1, reason: 'Reserve authority: Adjuster $10,000, Claims Supervisor $100,000 (RES-2). Try $12,000 and read the message.' },
        { title: 'Log in as the Claims Supervisor and set the reserve', how: 'Log out, log in as <code>sup1</code>, open the new claim, exposure 1 &gt; <b>Set Reserve</b>, <code>12000</code>, reason <code>Total loss valuation</code>.', check: function (db) { var c = lastNew(db, function (x) { return x.pol === 5001 && x.lossType === 'Collision' }); return !!c && c.exposures[0].reserve === 12000 } },
        { ask: 'You pay a Final payment of gross $12,000 with a $500 deductible. What net amount is paid?', title: 'Predict: the net payment', options: ['$12,000.00', '$11,500.00', '$11,000.00'], right: 1, reason: 'Net = gross minus the remaining deductible: 12,000 - 500 = 11,500 (PAY-2).' },
        { title: 'Pay it as a Final payment', how: 'Exposure &gt; <b>New Payment</b>: payee <code>John Smith</code>, kind <b>Final</b>, gross <code>12000</code>. A Supervisor can pay up to $25,000 net, so it should be Paid at once.', check: function (db) { var c = lastNew(db, function (x) { return x.pol === 5001 && x.lossType === 'Collision' }); return !!c && has(c.payments, function (p) { return p.kind === 'Final' && p.status === 'Paid' }) } },
        { ask: 'After a Final payment, what has happened to the exposure and to its unused reserve?', title: 'Verify: the exposure', options: ['The exposure stays open', 'The exposure is closed and the unused reserve is released', 'The exposure is deleted'], right: 1, reason: 'A Final payment closes the exposure and releases any reserve not paid (PAY-6).' },
        { title: 'Close the claim', how: 'Claim &gt; Actions &gt; <b>Close Claim</b> and confirm.', check: function (db) { var c = lastNew(db, function (x) { return x.pol === 5001 && x.lossType === 'Collision' }); return !!c && c.status === 'Closed' } },
        { title: 'Log in as the Producer and cancel the policy', how: 'Log in as <code>agent1</code>. Policy PA0005001 &gt; Actions &gt; <b>Cancel Policy</b>, source Insured, reason <code>Total loss</code>, date today. Confirm.', check: function (db) { var p = polOf(db, 'PA0005001'); return !!p && p.status === 'Canceled' } },
      ],
    },
    {
      id: 'ins-504', group: 'Real work days', key: 'INS-504', user: 'bill1', title: 'The customer\'s check bounced',
      scenario: 'John paid his second invoice by check, and the bank returned it. You are the billing clerk. Record the payment, reverse it as returned, see what the account does, document it and take the payment again by card.',
      why: 'A reversal must reopen the invoice, add the returned payment fee and leave an audit trail (PMT-5). The second payment must apply to the invoice that was reopened, not create a credit (PMT-3).',
      steps: [
        { title: 'Log in as the Billing Clerk', how: 'Log in with <code>bill1</code> and <code>Test@123</code>.', check: user('bill1') },
        { title: 'Record the check', how: 'Billing &gt; PA0005001 &gt; Actions &gt; <b>Make Payment</b>: the balance due is prefilled. Method <b>Check</b>, number <code>1002</code>.', check: function (db) { var p = polOf(db, 'PA0005001'); return !!p && p.billing.payments.some(function (x) { return x.id > 1 && x.method === 'Check' }) } },
        { ask: 'The bank returned the check. After you reverse the payment, what happens to the invoice it paid?', title: 'Predict: the reversal', options: ['It stays paid', 'It opens again and a $25.00 returned payment fee invoice is added', 'It is canceled'], right: 1, reason: 'A reversed payment reopens the invoices it paid and adds a $25.00 "Returned payment fee" invoice (PMT-5).' },
        { title: 'Reverse the payment', how: 'In the payments list click <b>Reverse</b> on the check, reason <b>Insufficient funds (NSF)</b>, confirm.', check: function (db) { var p = polOf(db, 'PA0005001'); return !!p && p.billing.payments.some(function (x) { return x.status === 'Reversed' }) } },
        { ask: 'Look at the invoice list. Which new invoice do you see?', title: 'Verify: the fee', options: ['A "Returned payment fee" invoice of $25.00', 'Nothing new', 'A refund of $25.00'], right: 0, reason: 'If nothing new appears, the returned payment fee is missing: a defect against PMT-5.' },
        { title: 'Document it on the policy', how: 'Open the policy file and add a note: topic <b>Payment</b>, subject <code>Returned check 1002</code>, a text.', check: function (db) { return note(polOf(db, 'PA0005001'), /^Payment$/) } },
        { title: 'Take the payment by card', how: 'Make Payment: the full balance due now (invoice plus fee), method <b>Credit Card</b>, last 4 digits <code>4242</code>.', check: function (db) { var p = polOf(db, 'PA0005001'); return !!p && p.billing.payments.some(function (x) { return x.method === 'Credit Card' && x.status === 'Applied' }) } },
        { ask: 'After the card payment, what should the Balance due and the Credit balance show?', title: 'Verify: the result', options: ['Balance due $0.00 and Credit $0.00', 'Balance due $0.00 and a credit of $25.00', 'Balance due $25.00'], right: 0, reason: 'The card payment covers the invoice and the fee exactly, so nothing is left over (PMT-3).' },
      ],
    },
    {
      id: 'ins-505', group: 'Real work days', key: 'INS-505', user: 'agent1', clock: 277, title: 'Renew and move the customer to quarterly payments',
      scenario: 'PA0005001 expires in 58 days (the billing date has been moved for you). John asks to renew and pay quarterly this time, instead of monthly. Renew, change the plan on the renewal, issue it, and check the new billing account.',
      why: 'A renewal is a new term with its own billing account, so the new plan must create the new schedule and leave the expiring term untouched (REN-2, REN-3, BIL-1).',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>. The billing date is moved forward.', check: user('agent1') },
        { title: 'Open the renewal', how: 'Policy PA0005001 &gt; Actions &gt; <b>Renew Policy</b>.', check: function (db) { return !!jobOf(db, 'Renewal') } },
        { title: 'Change the payment plan to Quarterly', how: 'On Policy Info set Payment Plan <b>Quarterly</b> (it is the only Policy Info field that can change). Next to the quote.', check: function (db) { var j = jobOf(db, 'Renewal'); return !!j && j.data.info.plan === 'Quarterly' && !!j.quote } },
        { title: 'Issue the renewal', how: 'Policy Review &gt; <b>Issue Renewal</b>.', check: function (db) { var n = polOf(db, 'PA0005001-02'); return !!n && n.status === 'In Force' } },
        { ask: 'The new policy has a quarterly plan. How many invoices does its billing account have?', title: 'Predict: the new schedule', options: ['4', '12', '1'], right: 0, reason: 'Quarterly on a 12 month term is 4 invoices (BIL-1).' },
        { title: 'Check both billing accounts', how: 'Open Billing for <code>PA0005001-02</code> and then for <code>PA0005001</code>. The new one has 4 invoices; the old one must still have its 12 monthly invoices.', check: function (db) { var n = polOf(db, 'PA0005001-02'), o = polOf(db, 'PA0005001'); return !!n && !!o && n.billing.plan === 'Quarterly' && n.billing.invoices.length === 4 && o.billing.invoices.length >= 12 } },
        { title: 'Put the billing date back to today', how: 'Test Lab &gt; Billing date &gt; <b>Reset</b>.', check: function () { return IC.clockOffset() === 0 } },
      ],
    },
    {
      id: 'ins-506', group: 'Real work days', key: 'INS-506', user: 'sup1', title: 'The supervisor\'s morning: approvals and reserves',
      scenario: 'You are the claims supervisor. The claim CL0007001 of John Smith has a payment of $5,500 waiting for your approval, and the adjuster says the repair estimate is higher than the reserve. Decide, document, and raise the reserve.',
      why: 'The supervisor role is the second pair of eyes: only you approve payments above the adjuster limit, and only you set large reserves (ROL-6, RES-2). You also leave a note so the next person knows why.',
      steps: [
        { title: 'Log in as the Claims Supervisor', how: 'Log in with <code>sup1</code> and <code>Test@123</code>.', check: user('sup1') },
        { ask: 'Open your Desktop. Where do you find the payment waiting for approval?', title: 'Know the queue', options: ['Only by searching the claim', 'In My Activities and in Payments Awaiting Approval', 'It is approved automatically'], right: 1, reason: 'Pending payments are listed for the supervisor on the Desktop (ACT-1). If the list is empty while a payment waits, that is a defect.' },
        { title: 'Approve the payment of $5,500', how: 'Open claim <code>CL0007001</code> (or use the Desktop link) and <b>Approve</b> the payment to Capital City Auto Body.', check: function (db) { var c = smithClaim(db); return !!c && has(c.payments, function (p) { return p.payee === 'Capital City Auto Body' && p.status === 'Paid' }) } },
        { ask: 'After the approval, what changes in the financials of the claim?', title: 'Verify: paid and remaining', options: ['Total Paid becomes $5,500.00 and the Remaining Reserve drops by the same amount', 'Nothing: the payment is only marked', 'The reserve is increased by $5,500.00'], right: 0, reason: 'Approval moves the net amount to Paid and reduces the remaining reserve (PAY-5).' },
        { title: 'Raise the reserve to $12,000', how: 'Exposure 1 &gt; <b>Set Reserve</b>: <code>12000</code>, reason <code>Repair estimate received</code>. This is above the Adjuster authority of $10,000, so only you can do it.', check: function (db) { var c = smithClaim(db); return !!c && c.exposures[0].reserve === 12000 } },
        { title: 'Leave a note for the adjuster', how: 'On the claim add a note: topic <b>Coverage</b>, subject <code>Reserve raised</code>, a text saying why.', check: function (db) { return note(smithClaim(db), /^Coverage$/) } },
        { ask: 'Could the adjuster have approved the $5,500 payment, with a net above $5,000?', title: 'Judge: who may approve', options: ['Yes, with a reason', 'No: net payments above the Adjuster limit go to a supervisor, and nobody approves own work', 'Yes, if the reserve is high enough'], right: 1, reason: 'The Adjuster pays up to $5,000 net; above that the payment waits for a Claims Supervisor (PAY-4).' },
      ],
    },
  ])
})()
