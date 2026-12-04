// Insurance Labs of the policy life cycle: change, renewal, cancellation, underwriting approval, notes and work lists.
;(function () {
  var K = window.ICLabKit, IC = window.IC
  if (!K || !IC) return
  var lower = K.lower, polOf = K.polOf

  function jobs(db, kind) { return db.submissions.filter(function (s) { return s.kind === kind }) }
  function dui(db) { return db.submissions.filter(function (s) { return s.acct === 1001 && !s.kind && s.data.qual.dui === 'Yes' })[0] || null }
  function hist(p, re) { return !!p && p.history.some(function (h) { return re.test(h.what) }) }

  window.ICLabs = (window.ICLabs || []).concat([
    {
      id: 'ins-201', group: 'Policy life cycle', key: 'INS-201', user: 'agent1', title: 'Add a second car in the middle of the term',
      scenario: 'John Smith bought a second car, a 2022 Toyota Corolla. His policy PA0005001 is in force and has about eleven months left. You are the producer: change the policy from today and check what the change costs and where it is billed.',
      why: 'A mid-term change is a small policy of its own: the wizard locks the fields that cannot change, the premium difference is prorated for the days left, and the money goes to billing as a new invoice (CHG-1 to CHG-4). Testing the rule instead of copying today\'s amount keeps the test valid tomorrow.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: function (db, u) { return !!u && u.role === 'Producer' } },
        { title: 'Start the change', how: 'Open policy <code>PA0005001</code> &gt; Actions &gt; <b>Change Policy</b>. Effective Date of Change = today, description <code>Add a second car</code>. Click Next.', check: function (db) { return jobs(db, 'Change').some(function (s) { return s.polId === 5001 }) } },
        { ask: 'The wizard opened at Policy Info. Which of these fields can you edit during a change?', title: 'Predict: what is locked', options: ['Effective Date', 'Payment Plan', 'None of them: all four policy info fields are read only'], right: 2, reason: 'During a change, Effective Date, Term, Base State and Payment Plan are read only (CHG-1). Check that the fields really are read only on the screen.' },
        { title: 'Add the second vehicle', how: 'Vehicles &gt; <b>Add Vehicle</b>: VIN <code>2T1BR32E64C123456</code>, a Toyota Corolla 4 years old, Cost New <code>23000</code>, Commute, <code>12000</code> miles, ZIP <code>78701</code>. Next through Coverages and Risk Analysis.', check: function (db) { return jobs(db, 'Change').some(function (s) { return s.polId === 5001 && s.data.vehicles.length === 2 }) } },
        { ask: 'The second car adds premium for the whole term, and the policy has about 335 of 365 days left. What do you expect the change to charge?', title: 'Predict: the prorated charge', options: ['The whole premium difference', 'Less than the difference, because only the days left are charged, plus the 2.5% surcharge', 'More than the difference, because of a change fee'], right: 1, reason: 'Prorated change = difference x days remaining / term days, then 2.5% surcharge on that amount (CHG-2). There is no change fee.' },
        { title: 'Quote the change', how: 'Go to the Quote step. The change panel shows current premium, new premium, difference, days remaining, the prorated change and the total change. Check them with a calculator.', check: function (db) { return jobs(db, 'Change').some(function (s) { return s.polId === 5001 && !!s.quote && !!s.quote.change }) } },
        { title: 'Issue the change', how: 'Policy Review &gt; <b>Bind Options &gt; Issue Change</b> and confirm. There is no payment schedule on a change.', check: function (db) { return hist(polOf(db, 'PA0005001'), /^Policy change/) } },
        { ask: 'Open Billing for PA0005001. How is the extra premium of the change billed?', title: 'Verify: billing', options: ['It is added to the last installment', 'A new invoice for the change, billed at once', 'Nothing: it is collected at renewal'], right: 1, reason: 'A new invoice "Policy change" for the total change is created and billed immediately (CHG-4). The policy total premium also went up by the same amount.' },
      ],
    },
    {
      id: 'ins-202', group: 'Policy life cycle', key: 'INS-202', user: 'agent1', clock: 277, title: 'Renew a policy that is about to expire',
      scenario: 'It is 58 days before PA0005001 expires (the billing date has been moved forward for you). John Smith wants to renew. Open the renewal, check the price against the expiring term, and issue it. The billing date must be put back when you are done.',
      why: 'You tested a time-window rule (60 days), a rule on price (3% renewal adjustment) and the link between two policy terms (REN-1 to REN-3). Controlling the billing date is how a tester reaches states that would otherwise take months.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>. Look at the top bar: the billing date is moved forward.', check: function (db, u) { return !!u && u.role === 'Producer' } },
        { ask: 'How many days before the expiration date can a policy first be renewed?', title: 'Know the rule', options: ['30 days', '60 days', '90 days'], right: 1, reason: 'A policy can be renewed at most 60 days before it expires (REN-1). Earlier gives "Renewal opens on ...". The Desktop of the producer also lists the renewal as an activity once it is open.' },
        { title: 'Open the renewal', how: 'Desktop &gt; My Activities shows "Renew policy PA0005001". Open the policy &gt; Actions &gt; <b>Renew Policy</b>.', check: function (db) { return jobs(db, 'Renewal').length > 0 } },
        { ask: 'Which Policy Info fields can you change in the renewal wizard?', title: 'Predict: what is locked', options: ['Payment Plan only', 'Effective Date and Term', 'Nothing at all'], right: 0, reason: 'The renewal starts on the old expiration date; term and base state are fixed. The payment plan may change for the new term (REN-2).' },
        { title: 'Quote the renewal', how: 'Next through the steps to the Quote. Look for the line <b>Renewal rate adjustment (3%)</b> and compare the total with the expiring policy.', check: function (db) { return jobs(db, 'Renewal').some(function (s) { return !!s.quote }) } },
        { title: 'Issue the renewal', how: 'Policy Review &gt; <b>Bind Options &gt; Issue Renewal</b>. The new policy number ends in <code>-02</code>.', check: function (db) { return !!polOf(db, 'PA0005001-02') && polOf(db, 'PA0005001-02').status === 'In Force' } },
        { ask: 'You click Renew Policy on PA0005001 again. What happens?', title: 'Verify: renewing twice', options: ['A second renewal is created', 'It is refused: the policy was already renewed', 'The first renewal is replaced'], right: 1, reason: 'A policy can be renewed once; the old policy shows "Renewed as ..." (REN-1, REN-3). Try it to confirm.' },
        { title: 'Put the billing date back to today', how: 'Test Lab &gt; Billing date &gt; <b>Reset</b>.', check: function () { return IC.clockOffset() === 0 } },
      ],
    },
    {
      id: 'ins-203', group: 'Policy life cycle', key: 'INS-203', user: 'agent1', title: 'The customer sold the car: cancel and check the refund',
      scenario: 'John Smith sold his Honda and calls to cancel PA0005001 today. You are the producer. Preview the refund, notice what the insurer keeps, cancel, and check what the policy can no longer do.',
      why: 'Cancellation mixes a date rule, a pro-rata refund and a penalty that depends on who asked for it (CAN-1 to CAN-4). Always compare an insured-requested cancellation with a carrier cancellation of the same date.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: function (db, u) { return !!u && u.role === 'Producer' } },
        { ask: 'Insured-requested cancellation, effective today, against a carrier cancellation on the same date: which refund do you expect to be larger?', title: 'Predict: the short-rate penalty', options: ['The same', 'The carrier cancellation, because the insured pays a short-rate penalty of 10%', 'The insured cancellation'], right: 1, reason: 'Only an insured-requested cancellation carries the 10% short-rate penalty on the pro-rata refund (CAN-3).' },
        { title: 'Preview the refund', how: 'Policy &gt; Actions &gt; <b>Cancel Policy</b>. Source <b>Insured</b>, reason <code>Sold vehicle</code>, date today. Click Preview Refund and note: term days, unearned days, pro-rata refund, penalty, refund due. Do not cancel yet.', check: function () { return true } },
        { title: 'Cancel the policy', how: 'Click Cancel Policy and confirm the dialog.', check: function (db) { var p = polOf(db, 'PA0005001'); return !!p && p.status === 'Canceled' && !!p.canceled && p.canceled.reason !== 'Non-payment' } },
        { ask: 'Open the Actions menu of the canceled policy. What can you still do?', title: 'Verify: the allowed actions', options: ['Change Policy and Renew Policy', 'Nothing: Cancel, Change and Renew are unavailable', 'Only Renew Policy'], right: 1, reason: 'Only an In Force or Bound policy can be canceled, changed or renewed (CAN-1). A greyed-out menu is the correct result.' },
      ],
    },
    {
      id: 'ins-204', group: 'Policy life cycle', key: 'INS-204', user: 'agent1', title: 'A risky driver: underwriting approval before bind',
      scenario: 'Maria Gonzalez (account 1002) has a DUI on her record. The quote is allowed, but the policy cannot be bound until an underwriter approves it. You start as the producer, the underwriter decides, and then you bind.',
      why: 'Underwriting rules have three outcomes: no issue, Block Quote, Block Bind (UWR-1 to UWR-8). A tester checks each: the quote works, the bind is refused, only the right role can approve, and the bind works afterwards.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: function (db, u) { return !!u && u.role === 'Producer' } },
        { title: 'Start a submission for Maria with DUI = Yes', how: 'Account 1002 &gt; New Submission. Qualification: prior cancellation No, commercial use No, <b>DUI Yes</b>. Policy Info: state CA, effective tomorrow. Add Maria as the driver (license <code>G7654321</code>, 12 years, 0 accidents) and a 2020 Honda Civic, cost <code>24000</code>, Commute, 10000 miles, ZIP <code>92101</code>.', check: function (db) { var s = db.submissions.filter(function (x) { return x.acct === 1002 && !x.kind && x.data.qual.dui === 'Yes' })[0]; return !!s && s.data.drivers.length > 0 && s.data.vehicles.length > 0 } },
        { ask: 'On the Risk Analysis step you see one underwriting issue for the DUI. Which kind is it?', title: 'Predict: the kind of issue', options: ['Block Quote: no quote is possible', 'Block Bind: quoting is fine, binding needs approval', 'Information only'], right: 1, reason: 'A DUI is a Block Bind issue (UWR-3). Block Quote issues, like commercial use, stop the quote itself (UWR-4).' },
        { title: 'Quote, then try to bind', how: 'Quote the submission. Then Policy Review &gt; <b>Bind Options &gt; Bind Only</b>. You must get the message that underwriter approval is required.', check: function (db) { var s = db.submissions.filter(function (x) { return x.acct === 1002 && !x.kind && x.data.qual.dui === 'Yes' })[0]; return !!s && !!s.quote } },
        { title: 'Request approval', how: 'Risk Analysis &gt; <b>Request Approval</b> on the DUI issue. The status becomes "Approval requested". You, the producer, have no Approve button.', check: function (db) { var s = db.submissions.filter(function (x) { return x.acct === 1002 && !x.kind && x.data.qual.dui === 'Yes' })[0]; return !!s && Object.keys(s.requests || {}).length > 0 } },
        { title: 'Approve it as the Underwriter', how: 'Log out and log in as <code>uw1</code>. Desktop &gt; Approval Requests (or My Activities), open the submission and <b>Approve</b> the issue.', check: function (db) { var s = db.submissions.filter(function (x) { return x.acct === 1002 && !x.kind && x.data.qual.dui === 'Yes' })[0]; return !!s && Object.keys(s.approvals || {}).length > 0 } },
        { title: 'Bind and issue as the Producer', how: 'Log in as <code>agent1</code> again, open the submission and issue the policy.', check: function (db) { return db.policies.some(function (p) { return p.acct === 1002 && p.id > 5001 && (p.status === 'In Force' || p.status === 'Bound') }) } },
      ],
    },
    {
      id: 'ins-205', group: 'Accounts and work lists', key: 'INS-205', user: 'agent1', title: 'Notes, withdrawn work and finding accounts',
      scenario: 'A busy day at the agency. You document a customer call as notes, clean up an abandoned quote, and answer questions by searching. These small tasks are where list and search defects show up.',
      why: 'Search criteria combine with AND, lists have selection and a confirmation before destructive actions, and notes are the audit trail (ACC-4, NOT-1, LV-5). Small CRUD flows deserve as many test cases as the big ones.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: function (db, u) { return !!u && u.role === 'Producer' } },
        { title: 'Add a note to John Smith\'s account', how: 'Account 1001 &gt; Notes. Topic <b>Customer contact</b>, subject <code>Sold vehicle</code>, text <code>Customer called to say the Honda was sold.</code>. Try adding with the subject empty first: you must get a validation message.', check: function (db) { var a = db.accounts[0]; return !!a && (a.notes || []).some(function (n) { return n.topic === 'Customer contact' && lower(n.subject) === 'sold vehicle' }) } },
        { title: 'Add a note to the policy', how: 'Open policy PA0005001 and add a note with topic <b>Coverage</b>. Notes are kept per account, policy and claim.', check: function (db) { var p = polOf(db, 'PA0005001'); return !!p && (p.notes || []).some(function (n) { return n.topic === 'Coverage' }) } },
        { ask: 'Search accounts with State = CA. How many accounts do you get?', title: 'Verify: search', options: ['0', '1', '4'], right: 1, reason: 'Only Maria Gonzalez (San Diego) is in California (ACC-4). Add Last Name "gonz" (any case) to the search and check that criteria combine with AND.' },
        { title: 'Start a submission for Maria and leave it', how: 'Account 1002 &gt; New Submission, Next through Offerings and stop on Qualification. This is the abandoned quote.', check: function (db) { return db.submissions.some(function (x) { return x.acct === 1002 && !x.kind && x.status === 'Draft' }) } },
        { title: 'Withdraw the abandoned quote', how: 'Desktop &gt; My Open Submissions: tick the submission of Maria Gonzalez and click <b>Withdraw Selected</b>. A confirmation dialog must appear first.', check: function (db) { return db.submissions.some(function (x) { return x.acct === 1002 && !x.kind && x.status === 'Withdrawn' }) } },
        { ask: 'Click Withdraw Selected with nothing ticked. What do you expect?', title: 'Predict: the empty selection', options: ['All submissions are withdrawn', 'A message asks you to select at least one submission', 'Nothing happens and no message'], right: 1, reason: 'The toolbar needs a selection and says so (LV-5). "Nothing happens" would also be a defect: the user gets no feedback.' },
      ],
    },
  ])
})()
