// Insurance Labs of documents, work queues and the thinking around testing: regression choice and defect reports.
;(function () {
  var K = window.ICLabKit, IC = window.IC
  if (!K || !IC) return
  var polOf = K.polOf
  function user(is) { return function (db, u) { return !!u && u.username === is } }
  function hist(p, re) { return !!p && p.history.some(function (h) { return re.test(h.what) }) }

  window.ICLabs = (window.ICLabs || []).concat([
    {
      id: 'ins-1101', group: 'Documents and queues', key: 'INS-1101', user: 'agent1', title: 'Policy documents: what is produced when',
      scenario: 'Customers get paper: a declarations page when the policy starts, an endorsement for each change, a confirmation when a policy is cancelled. The Documents panel of the policy file lists them. You check that each event produces exactly one document, of the right type, and that the text matches the policy.',
      why: 'Documents are a side effect of business events. A test that checks the screen but not the generated document misses the part the customer actually receives. Check the count, the type, the date and the content (data from the policy, not a template).',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>. Open policy <code>PA0005001</code> and scroll to <b>Documents</b>.', check: user('agent1') },
        { ask: 'The policy was issued once and never changed. How many documents do you expect in the list, and of which type?', title: 'Predict: the starting list', options: ['None', 'One: the Declarations page', 'Three: declarations, endorsement and notice'], right: 1, reason: 'Issuing creates the declarations page. Nothing else has happened yet.' },
        { title: 'Open the declarations page', how: 'Click the name of the Declarations page. A dialog shows the text: policy number, the term, the term length and the total premium. Compare each value with the Policy Summary. Close the dialog.', check: function () { return true } },
        { title: 'Change the policy', how: 'Actions &gt; <b>Change Policy</b>, effective today, description <code>Mileage correction</code>. On the Vehicles step set the annual mileage to <code>16000</code>, then go to the quote and issue the change.', check: function (db) { return hist(polOf(db, 'PA0005001'), /^Policy change/) } },
        { ask: 'Back on the policy file: which documents do you expect now?', title: 'Predict: after the change', options: ['Only the declarations page', 'The declarations page and an Endorsement', 'Two endorsements'], right: 1, reason: 'Each issued change adds one Endorsement. Creating documents twice for one event is a classic defect.' },
        { title: 'Cancel the policy', how: 'Actions &gt; <b>Cancel Policy</b>: source Insured, reason <code>Documents test</code>, date today. Confirm.', check: function (db) { var p = polOf(db, 'PA0005001'); return !!p && p.status === 'Canceled' } },
        { ask: 'After the cancellation, which documents are listed, and does the Cancellation confirmation show the refund of the policy?', title: 'Verify: the cancellation notice', options: ['No new document', 'A Cancellation confirmation whose text contains the cancellation line and the refund of the Summary', 'The declarations page is replaced'], right: 1, reason: 'The confirmation carries the data of the policy history: the date, the reason and the refund. Compare its text with the Summary.' },
      ],
    },
    {
      id: 'ins-1102', group: 'Documents and queues', key: 'INS-1102', user: 'sup1', title: 'Work queues: who sees which activity',
      scenario: 'The Desktop of each role is its work queue, so an activity that is missing means work that nobody does. You log in with three roles and check what each queue shows now, and what appears after the billing date moves.',
      why: 'Queues are rules too: each role has its own list, and each activity must appear when its condition becomes true and disappear when it is done (ACT-1). Moving the clock is the way to test a queue that depends on time.',
      steps: [
        { title: 'Log in as the Claims Supervisor', how: 'Log in with <code>sup1</code> and <code>Test@123</code>. Look at My Activities and Payments Awaiting Approval.', check: user('sup1') },
        { ask: 'How many activities does the supervisor have on the sample data, and what is the activity?', title: 'Predict: the supervisor queue', options: ['0', '1: approve the $5,500 payment of claim CL0007001', '2: approve the payment and review an injury claim'], right: 1, reason: 'The sample claim has one payment of $5,500 waiting for approval and no injury. ACT-1: the queue lists the payments waiting.' },
        { title: 'Log in as the Billing Clerk', how: 'Log out and log in as <code>bill1</code>.', check: user('bill1') },
        { ask: 'On the sample data every invoice is paid or not yet due. What does the clerk queue show?', title: 'Predict: the clerk queue', options: ['One activity: collect the past due', 'No activities', 'The next invoice'], right: 1, reason: 'Collections activities exist only for past due or pending-cancellation accounts (ACT-1).' },
        { title: 'Move the billing date +12 days', how: 'Test Lab &gt; <b>+7 days</b>, then <b>+1 day</b> five times (12 in total). Look at the Desktop again.', check: function () { return IC.clockOffset() >= 12 } },
        { ask: 'Now that invoice 2 is more than 11 days past due, which activity do you expect for the clerk?', title: 'Predict: the new activity', options: ['Collect past due: PA0005001 has an amount past due', 'Nothing: the batch has not run', 'Approve payment'], right: 0, reason: 'The queue is computed from the billing date, not from the batch: the account is Past Due as soon as the invoice is overdue. After the batch it becomes Pending cancellation as well.' },
        { title: 'Put the billing date back to today', how: 'Test Lab &gt; Billing date &gt; <b>Reset</b>. Check that the queue is empty again.', check: function () { return IC.clockOffset() === 0 } },
      ],
    },
    {
      id: 'ins-1103', group: 'Test thinking', key: 'INS-1103', user: 'agent1', title: 'After a bug fix: which tests do you run again?',
      scenario: 'The developers fixed a defect: "a net payment of exactly $5,000.00 is sent for approval instead of being paid" (the comparison was changed from less-than to less-than-or-equal). The release is tomorrow. You have two hours and a regression suite of 300 tests. Choose what to run.',
      why: 'Regression testing is risk-based: the fix, the code around it, the same rule in other places, and the paths that use the result. Running everything is not possible; running only the fix test misses the neighbours.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>. This lab is about choices: no data is created.', check: user('agent1') },
        { ask: 'First, which test is certain to be run?', title: 'Choose: the fix test', options: ['The test that failed: net exactly $5,000.00 is Paid', 'Any test of the Desktop', 'A test of the login'], right: 0, reason: 'The failing test is repeated first, and it must now pass.' },
        { ask: 'The comparison was changed for the Adjuster. Which neighbouring checks do you add?', title: 'Choose: the boundary neighbours', options: ['$4,999.99 is Paid and $5,000.01 is Pending Approval', 'Only $5,000.00 again', 'A payment of $0'], right: 0, reason: 'A boundary fix is tested on both sides: the value just below and just above still behave. The change may have moved the line too far.' },
        { ask: 'The same kind of limit exists for another role. Which do you add?', title: 'Choose: the same rule elsewhere', options: ['The Claims Supervisor limit of $25,000.00 and $25,000.01', 'The refund screen', 'The cancellation preview'], right: 0, reason: 'The same rule (limit by role) is written for the Supervisor; developers copy code, so copy the test.' },
        { ask: 'Which part of the application uses the status of a payment after it is set?', title: 'Choose: the dependants', options: ['The claim financials (Total Paid and Remaining Reserve) and closing the claim', 'The account search', 'The billing invoices'], right: 0, reason: 'A payment that is now Paid at once changes Total Paid, the remaining reserve and the closing rule (PAY-5, CLS-2). Test the result, not only the status.' },
        { ask: 'You have time for ten more tests. Which choice is the best use?', title: 'Judge: the plan', options: ['Ten random tests of the whole suite', 'The fix test, the two boundary neighbours, the Supervisor boundary, the financials and closing checks, and a smoke run of the main flows', 'Repeat the fix test ten times'], right: 1, reason: 'Risk-based selection: the fix, its neighbours, the same rule elsewhere, the dependants, and a smoke test for what you did not think of.' },
      ],
    },
    {
      id: 'ins-1104', group: 'Test thinking', key: 'INS-1104', user: 'agent1', title: 'Write the defect report so the developer can act on it',
      scenario: 'You found that the quote shows a driver factor of 1.00 for a 68-year-old driver. A good report gets fixed fast; a poor one comes back with a question. Choose the best part for each section of the report.',
      why: 'A defect report has a title, the steps with exact data, the expected result with the requirement, the actual result, and the impact. The expected result must be a rule, not an opinion (RAT-4).',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: user('agent1') },
        { ask: 'Which title is the best?', title: 'Choose: the title', options: ['Quote is wrong', 'Driver factor is 1.00 instead of 1.15 for a driver aged 68 on the effective date (RAT-4)', 'Please check the senior rating'], right: 1, reason: 'The title says where, what and the expected value, so the developer knows what it is before opening the report.' },
        { ask: 'Which "steps" section is the best?', title: 'Choose: the steps', options: ['Make a quote for an old driver', 'Account 1003 &gt; New Submission, state NY, driver born 11/23/1958, vehicle 5 years old, Commute, 12,000 miles, Quote: the Driver factor line shows 1.00', 'Steps are obvious'], right: 1, reason: 'Exact data and exact screens make the defect reproducible by someone else in two minutes.' },
        { ask: 'Which "expected result" is the best?', title: 'Choose: the expected result', options: ['It should be higher', '1.15 because the driver is 65 or older on the effective date (requirement RAT-4)', 'I think it should be 1.2'], right: 1, reason: 'The expected result is a rule from the requirements, never a personal opinion.' },
        { ask: 'Which severity and priority are the best for this defect?', title: 'Judge: the impact', options: ['Low: it is only a number', 'High: every driver aged 65 or older is under-charged on every new quote, so revenue is lost; fix before the release', 'Critical: the application is down'], right: 1, reason: 'Severity follows the business damage (money lost on every senior quote), priority follows the release plan. Not every defect is critical, and a wrong rating is never low.' },
        { ask: 'Which attachment helps most?', title: 'Choose: the evidence', options: ['A screenshot of the Quote screen showing the driver, the factor line and the date, with the submission number', 'A video of the whole day', 'No attachment: the text is enough'], right: 0, reason: 'One focused screenshot with the data visible beats a long video. Add the build and the user.' },
      ],
    },
  ])
})()
