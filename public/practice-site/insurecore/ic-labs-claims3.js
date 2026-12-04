// Insurance Labs "Claims and billing": reopen, SIU, subrogation, salvage, litigation, vendors, activities and search, write-off,
// producer commission, disbursement, collections and payment plan change (requirements sections 30 to 33).
// The labs start from the sample data (Test Lab > Reset data): claim CL0007001 and policy PA0005001 (Monthly, premium 517.00).
// Every step ticks by itself when the data shows it was done; the numbers in the questions were checked by a simulation.
;(function () {
  var K = window.ICLabKit, IC = window.IC
  if (!K || !IC) return
  function user(is) { return function (db, u) { return !!u && u.username === is } }
  function has(list, fn) { return (list || []).some(fn) }
  function seed(db) { return db.claims.filter(function (c) { return c.number === 'CL0007001' })[0] || null }
  function pol(db) { return K.polOf(db, 'PA0005001') }
  function sumOf(list, fn) { var t = 0; (list || []).forEach(function (x) { t += fn(x) }); return Math.round(t * 100) / 100 }
  var T = K.mmdd(0), TOMORROW = K.mmdd(1)

  window.ICLabs = (window.ICLabs || []).concat([
    {
      id: 'ins-1901', group: 'Claims and billing', key: 'INS-1901', user: 'sup1', title: 'Reopen a closed claim: who, why and the new reserve',
      scenario: 'The body shop found hidden damage after claim CL0007001 was closed. You are the Claims Supervisor: pay out and close the sample claim first, then reopen it and check what happens to the reserve.',
      why: 'Reopening is a controlled state change (REO-1 to REO-4): a role rule, a reason, a limit of two reopens, and a reserve that starts from what was already paid. A tester checks the new money, not only the new status.',
      steps: [
        { title: 'Log in as the Claims Supervisor', how: 'Log in with <code>sup1</code> and <code>Test@123</code>. Only a Claims Supervisor can approve a large payment and reopen a claim.', check: user('sup1') },
        { title: 'Approve the waiting payment', how: 'Open claim <code>CL0007001</code> and <b>Approve</b> the $5,500.00 payment that waits for approval.', check: function (db) { var c = seed(db); return !!c && has(c.payments, function (p) { return p.id === 1 && p.status === 'Paid' }) } },
        { title: 'Pay the rest with a Final payment', how: 'Exposure 1 &gt; <b>New Payment</b>: payee <code>Capital City Auto Body</code>, type <b>Final</b>, gross <code>2000</code> (the remaining reserve). A Final payment closes the exposure.', check: function (db) { var c = seed(db); return !!c && c.exposures[0].status === 'Closed' } },
        { title: 'Close the claim', how: 'Actions &gt; <b>Close Claim</b>. The claim must be Closed before it can be reopened.', check: function (db) { var c = seed(db); return !!c && c.status === 'Closed' } },
        { ask: 'Who can reopen a closed claim in InsureCore?', title: 'Predict: the role rule', options: ['Any Adjuster', 'Only a Claims Supervisor', 'The Producer within 30 days'], right: 1, reason: 'Only a Claims Supervisor reopens a claim (REO-1). Log in as adj1 later and check that the menu entry is not there.' },
        { title: 'Reopen the claim', how: 'Actions &gt; <b>Reopen Claim</b>. Reason <code>Supplemental damage found</code>, explanation of 10+ characters, exposure <code>1</code>, additional reserve <code>1500</code>. Submit.', check: function (db) { var c = seed(db); return !!c && c.status === 'Open' && (c.reopened || []).length >= 1 } },
        { ask: 'Exposure 1 had $7,500.00 paid. What is its reserve after the reopen with an additional reserve of $1,500.00?', title: 'Verify: the new reserve', options: ['$1,500.00', '$9,000.00', '$7,500.00'], right: 1, reason: 'The reserve starts as paid + additional reserve = 7,500 + 1,500 = 9,000 (REO-3). The Remaining Reserve is 1,500.' },
        { ask: 'How many times can one claim be reopened?', title: 'Know: the limit', options: ['Once', 'Twice', 'Without limit'], right: 1, reason: 'A claim can be reopened at most twice (REO-2); the third attempt is refused. A claim closed more than 365 days ago cannot be reopened at all.' },
      ],
    },
    {
      id: 'ins-1902', group: 'Claims and billing', key: 'INS-1902', user: 'adj1', title: 'SIU: a fraud referral freezes the money',
      scenario: 'The loss on CL0007001 looks suspicious. You are the adjuster: refer it to SIU and see that nothing moves. Then a supervisor decides and the payment waiting for approval is released.',
      why: 'A hold must block every way money leaves: new payments and approvals of waiting ones (SIU-2, SIU-3). The decision needs another person than the one who referred (SIU-4). Test each blocked action, also through the API.',
      steps: [
        { title: 'Log in as the Adjuster', how: 'Log in with <code>adj1</code> and <code>Test@123</code>.', check: user('adj1') },
        { title: 'Refer the claim to SIU', how: 'Open claim <code>CL0007001</code>, Actions &gt; <b>Refer to SIU</b>. Reason <code>Loss soon after policy start</code>, a description of 10+ characters. Read the red flags on the screen.', check: function (db) { var c = seed(db); return !!c && !!c.siu && c.siu.status === 'Open' } },
        { ask: 'You now try New Payment on exposure 1. What do you expect?', title: 'Predict: the hold', options: ['The payment is created as usual', 'The payment is refused: the claim has an open SIU referral', 'The payment is created but waits for approval'], right: 1, reason: 'An open referral blocks new payments (SIU-2). Try it; the message names the referral.' },
        { title: 'Log in as the Claims Supervisor', how: 'Log out and log in with <code>sup1</code>. The Desktop shows an activity <i>Decide SIU referral</i>.', check: user('sup1') },
        { ask: 'You try to approve the $5,500.00 payment while the referral is open. What do you expect?', title: 'Predict: the approval', options: ['It is approved', 'It is refused: the claim has an open SIU referral', 'It is rejected automatically'], right: 1, reason: 'Approval is also blocked (SIU-3), so money cannot leave through the approval queue. Try it, then continue.' },
        { title: 'Clear the referral', how: 'Actions &gt; <b>SIU Decision</b>. Decision <b>Cleared</b>, a note of 10+ characters. The person who made the referral cannot decide it; here adj1 referred and sup1 decides.', check: function (db) { var c = seed(db); return !!c && !!c.siu && c.siu.status === 'Cleared' } },
        { title: 'Approve the payment now', how: 'Approve the $5,500.00 payment. The hold is gone.', check: function (db) { var c = seed(db); return !!c && has(c.payments, function (p) { return p.id === 1 && p.status === 'Paid' }) } },
        { ask: 'Instead of Cleared, the decision is Confirmed. What happens?', title: 'Know: the other decision', options: ['Same as Cleared', 'Waiting payments are rejected and payments stay blocked for good', 'The claim is deleted'], right: 1, reason: 'Confirmed fraud rejects the payments that wait for approval and blocks payments permanently (SIU-5). It is checked through the API in the claims check script.' },
      ],
    },
    {
      id: 'ins-1903', group: 'Claims and billing', key: 'INS-1903', user: 'adj1', title: 'Subrogation: recover money from the party at fault',
      scenario: 'The other driver caused the loss on CL0007001. The insurer pays $1,000.00 and then claims it back. You open a subrogation file, send the demand, record two recoveries and close it.',
      why: 'Recoveries change the real cost: net paid = paid - recoveries (SUB-5). Check the target limit, the status after each recovery and the arithmetic of the financials every time (SUB-1 to SUB-4).',
      steps: [
        { title: 'Log in as the Adjuster', how: 'Log in with <code>adj1</code> and <code>Test@123</code>.', check: user('adj1') },
        { title: 'Pay $1,000.00 on exposure 1', how: 'Claim <code>CL0007001</code>, exposure 1 &gt; <b>New Payment</b>: payee <code>Capital City Auto Body</code>, Partial, gross <code>1000</code>. It is under your $5,000 limit, so it is Paid at once.', check: function (db) { var c = seed(db); return !!c && has(c.payments, function (p) { return p.gross === 1000 && p.status === 'Paid' }) } },
        { ask: 'What is the highest Target Amount you can enter for the subrogation file?', title: 'Predict: the target limit', options: ['$1,000.00, the gross amount paid', '$7,500.00, the reserve', '$6,000.00, the first payment'], right: 0, reason: 'The target cannot exceed what was paid (SUB-1). The waiting $5,500.00 payment does not count: it is not paid.' },
        { title: 'Open the subrogation file', how: 'Actions &gt; <b>Subrogation</b>. Responsible Party <code>Maria Lopez</code>, Basis <code>Other driver at fault</code>, Target Amount <code>800</code>.', check: function (db) { var c = seed(db); return !!c && !!c.subro && c.subro.target === 800 } },
        { title: 'Send the demand', how: 'On the subrogation file click <b>Send Demand</b>. The status moves from Open to In Recovery.', check: function (db) { var c = seed(db); return !!c && !!c.subro && c.subro.status !== 'Open' } },
        { title: 'Record a recovery of $300.00', how: 'Actions &gt; <b>Record Recovery</b>: amount <code>300</code>, method Check, date <code>' + T + '</code>.', check: function (db) { var c = seed(db); return !!c && !!c.subro && c.subro.recovered === 300 } },
        { ask: 'After the $300.00 recovery: what is Net Paid on the claim?', title: 'Verify: net paid', options: ['$1,000.00', '$700.00', '$500.00'], right: 1, reason: 'Net paid = paid - salvage - recoveries = 1,000 - 300 = 700 (SUB-5). Gross paid stays 1,000.' },
        { ask: 'A recovery of $600.00 is entered now. What do you expect?', title: 'Predict: too much', options: ['Accepted, the status is Recovered', 'Refused: it exceeds the outstanding target of $500.00', 'Accepted, the extra goes to salvage'], right: 1, reason: 'The recovery cannot exceed target - recovered = 800 - 300 = 500 (SUB-3).' },
        { title: 'Record the last $500.00', how: 'Record Recovery again: amount <code>500</code>, Check, today. The status becomes <b>Recovered</b>.', check: function (db) { var c = seed(db); return !!c && !!c.subro && c.subro.recovered === 800 && c.subro.status === 'Recovered' } },
        { title: 'Close the subrogation file', how: 'On the file click <b>Close</b>, reason <b>Recovered in full</b>.', check: function (db) { var c = seed(db); return !!c && !!c.subro && c.subro.status === 'Closed' } },
      ],
    },
    {
      id: 'ins-1904', group: 'Claims and billing', key: 'INS-1904', user: 'adj1', title: 'Salvage: sell the wreck and watch the net cost',
      scenario: 'The car of CL0007001 is a total loss. After paying $2,000.00 you record the wreck as salvage and sell it. The net cost of the claim must go down by the sale price.',
      why: 'Salvage reduces the net incurred, not the payments (SAL-3). Test the exposure type, the limit of the sale against what was paid, and the numbers of the Financials panel after each step (SAL-1, SAL-2).',
      steps: [
        { title: 'Log in as the Adjuster', how: 'Log in with <code>adj1</code> and <code>Test@123</code>.', check: user('adj1') },
        { title: 'Pay $2,000.00 on exposure 1', how: 'Claim <code>CL0007001</code>, exposure 1 &gt; <b>New Payment</b>: payee <code>Capital City Auto Body</code>, Partial, gross <code>2000</code> (the remaining reserve is $2,000.00). Paid at once.', check: function (db) { var c = seed(db); return !!c && has(c.payments, function (p) { return p.gross === 2000 && p.status === 'Paid' }) } },
        { ask: 'On which exposures can salvage be recorded?', title: 'Predict: the exposure type', options: ['Property damage exposures only', 'Any exposure', 'Bodily injury only'], right: 0, reason: 'Salvage is the sale of a damaged thing, so it applies to property damage exposures (SAL-1). Injury exposures are refused.' },
        { title: 'Record the salvage', how: 'Actions &gt; <b>Salvage</b>: exposure <code>1</code>, description <code>Totaled sedan</code>, estimated value <code>1500</code>.', check: function (db) { var c = seed(db); return !!c && (c.salvage || []).length >= 1 } },
        { ask: 'A buyer offers $2,500.00 but only $2,000.00 was paid on the exposure. What do you expect?', title: 'Predict: the limit of a sale', options: ['Accepted', 'Refused: salvage cannot exceed the amount paid on the exposure', 'Accepted with a warning'], right: 1, reason: 'Salvage received cannot exceed what was paid on the exposure (SAL-2). Try $2,000.01 and $2,000.00 as well.' },
        { title: 'Record the sale of $1,200.00', how: 'Open the salvage item &gt; <b>Record Sale</b>: amount <code>1200</code>, buyer <code>Copart Auto Auctions</code>, date <code>' + T + '</code>.', check: function (db) { var c = seed(db); return !!c && has(c.salvage, function (s) { return s.status === 'Sold' && s.received === 1200 }) } },
        { ask: 'What is Net Paid now?', title: 'Verify: net paid', options: ['$2,000.00', '$800.00', '$1,200.00'], right: 1, reason: 'Net paid = paid - salvage = 2,000 - 1,200 = 800 (SAL-3).' },
        { ask: 'Reserve 7,500, paid 2,000, salvage 1,200. What is Net Incurred (net paid + outstanding reserve)?', title: 'Verify: net incurred', options: ['$6,300.00', '$7,500.00', '$5,500.00'], right: 0, reason: 'Outstanding reserve = 7,500 - 2,000 = 5,500; net incurred = 800 + 5,500 = 6,300. Gross incurred stays 7,500.' },
      ],
    },
    {
      id: 'ins-1905', group: 'Claims and billing', key: 'INS-1905', user: 'adj1', title: 'Litigation: the legal reserve and a settlement that needs approval',
      scenario: 'The other side sued the insured on CL0007001. You flag litigation, request a settlement of $12,000.00, and a supervisor decides. The claim cannot be closed while the suit is active.',
      why: 'Litigation has its own reserve (limited by your authority), blocks closing, and a settlement above $10,000.00 needs a Supervisor when an Adjuster asks (LIT-1 to LIT-4). The boundary is exact: $10,000.00 is approved at once.',
      steps: [
        { title: 'Log in as the Adjuster', how: 'Log in with <code>adj1</code> and <code>Test@123</code>.', check: user('adj1') },
        { ask: 'You set a legal reserve of $15,000.00 as an Adjuster. What do you expect?', title: 'Predict: the legal reserve', options: ['Accepted', 'Refused: it exceeds your authority of $10,000.00', 'Accepted but needs approval'], right: 1, reason: 'The legal reserve follows the reserve authority of the role: $10,000.00 for an Adjuster, $100,000.00 for a Supervisor (LIT-2).' },
        { title: 'Flag litigation', how: 'Actions &gt; <b>Litigation</b> on claim <code>CL0007001</code>: defense attorney <code>Redwood Defense Group</code>, case number <code>TX-2026-0451</code>, legal reserve <code>8000</code>.', check: function (db) { var c = seed(db); return !!c && !!c.lit && c.lit.legalReserve === 8000 } },
        { ask: 'Can the claim be closed while the litigation is Active?', title: 'Predict: closing', options: ['Yes, if all exposures are closed', 'No: Close Claim lists the active litigation as a blocker', 'Yes, but only by a Supervisor'], right: 1, reason: 'An active litigation blocks closing (LIT-3), exactly like an open exposure or a pending payment.' },
        { title: 'Request a settlement of $12,000.00', how: 'On the litigation file click <b>Request Settlement</b>: amount <code>12000</code>, a basis of 10+ characters.', check: function (db) { var c = seed(db); return !!c && !!c.lit && has(c.lit.settlements, function (s) { return s.amount === 12000 && s.status === 'Pending Approval' }) } },
        { ask: 'Why is the settlement Pending Approval and not Approved?', title: 'Explain: the threshold', options: ['A settlement always needs approval', 'It is above $10,000.00 and an Adjuster asked', 'The legal reserve is too low'], right: 1, reason: 'An Adjuster can settle up to $10,000.00; above it a Claims Supervisor decides (LIT-4). A Supervisor requesting $12,000.00 would be approved at once.' },
        { title: 'Log in as the Claims Supervisor', how: 'Log in with <code>sup1</code>. The Desktop shows <i>Approve litigation settlement</i>.', check: user('sup1') },
        { title: 'Approve the settlement', how: 'Open the litigation file &gt; <b>Settlement Decision</b>: Approve. The litigation status becomes <b>Settled</b>.', check: function (db) { var c = seed(db); return !!c && !!c.lit && c.lit.status === 'Settled' } },
        { ask: 'An Adjuster requests exactly $10,000.00. What do you expect?', title: 'Predict: the boundary', options: ['Pending Approval', 'Approved at once: the rule is "above $10,000.00"', 'Refused'], right: 1, reason: 'The threshold is a strict "above" (LIT-4): 10,000.00 is approved, 10,000.01 waits. Always test both sides.' },
      ],
    },
    {
      id: 'ins-1906', group: 'Claims and billing', key: 'INS-1906', user: 'adj1', title: 'Vendors: pay the repair shop, not just anybody',
      scenario: 'The car of CL0007001 goes to a repair shop. You assign two shops, find out which one can be paid, pay the right one as the vendor, and release the other.',
      why: 'A vendor is a payee with rules: approved status, a W-9 tax form, the right type for the exposure (VEN-1 to VEN-4). The payee name on the payment comes from the vendor, which stops typing mistakes.',
      steps: [
        { title: 'Log in as the Adjuster', how: 'Log in with <code>adj1</code> and <code>Test@123</code>.', check: user('adj1') },
        { title: 'Assign Capital City Auto Body', how: 'Claim <code>CL0007001</code> &gt; Actions &gt; <b>Assign Vendor</b>: vendor <code>V-101 Capital City Auto Body</code>, exposure 1.', check: function (db) { var c = seed(db); return !!c && has(c.vendors, function (a) { return a.vendorId === 'V-101' && a.status === 'Active' }) } },
        { ask: 'You assign V-104 Quick Fix Glass (status Suspended). What do you expect?', title: 'Predict: a suspended vendor', options: ['Assigned', 'Refused: the vendor is Suspended', 'Assigned but not payable'], right: 1, reason: 'Only Approved vendors can be assigned (VEN-1).' },
        { title: 'Assign Budget Body Works', how: 'Assign vendor <code>V-103 Budget Body Works</code> to exposure 1. It is Approved, but it has no W-9 on file.', check: function (db) { var c = seed(db); return !!c && has(c.vendors, function (a) { return a.vendorId === 'V-103' }) } },
        { ask: 'You create a payment with Budget Body Works as the vendor payee. What do you expect?', title: 'Predict: no W-9', options: ['The payment is created', 'Refused: the vendor has no W-9 on file', 'Created but pending approval'], right: 1, reason: 'A vendor without a W-9 cannot be paid (VEN-2), also through the API. Try it before you go on.' },
        { title: 'Pay Capital City Auto Body as the vendor', how: 'Exposure 1 &gt; New Payment: in <b>Vendor</b> choose Capital City Auto Body, Partial, gross <code>500</code>. Do not type a payee: it comes from the vendor.', check: function (db) { var c = seed(db); return !!c && has(c.payments, function (p) { return p.vendorId === 'V-101' && p.status === 'Paid' }) } },
        { ask: 'What does the Payee of this payment show?', title: 'Verify: the payee', options: ['Empty', 'Capital City Auto Body, copied from the vendor', 'Adam Adjuster'], right: 1, reason: 'The vendor name becomes the payee (VEN-3). The vendor row shows the total paid to it.' },
        { ask: 'You assign V-401 Austin Family Clinic (a Medical Provider) to exposure 1, a Vehicle Damage exposure. What do you expect?', title: 'Predict: the type rule', options: ['Assigned', 'Refused: a Medical Provider needs an injury exposure', 'Assigned to the claim instead'], right: 1, reason: 'Vendor type and exposure type must fit (VEN-4): no Repair Shop on an injury and no Medical Provider on property damage.' },
        { title: 'Release Budget Body Works', how: 'On the vendor list click <b>Release</b> for V-103. The status becomes Released and the history says so.', check: function (db) { var c = seed(db); return !!c && has(c.vendors, function (a) { return a.vendorId === 'V-103' && a.status === 'Released' }) } },
      ],
    },
    {
      id: 'ins-1907', group: 'Claims and billing', key: 'INS-1907', user: 'adj1', title: 'Activities and claim search: find the claims that need work',
      scenario: 'You create a to-do for the supervisor, the supervisor completes it, and you flag litigation and an SIU referral so that the Claim Search can find the claim by these flags.',
      why: 'Activities are the work list (ACT-1 to ACT-3): the due date rule and the assignee rule are testable. The search filters (SRC-1) must combine: every filter narrows the result.',
      steps: [
        { title: 'Log in as the Adjuster', how: 'Log in with <code>adj1</code> and <code>Test@123</code>.', check: user('adj1') },
        { ask: 'You create an activity with a due date of yesterday. What do you expect?', title: 'Predict: the due date', options: ['Accepted', 'Refused: the due date cannot be in the past', 'Accepted as overdue'], right: 1, reason: 'Due Date must be today or later and at most 365 days away (ACT-1).' },
        { title: 'Create an activity for the Supervisor', how: 'Claim <code>CL0007001</code> &gt; Actions &gt; <b>New Activity</b>: subject <code>Call the body shop</code>, due <code>' + TOMORROW + '</code>, Assigned To <b>Claims Supervisor</b>, priority High.', check: function (db) { var c = seed(db); return !!c && has(c.activities, function (a) { return a.owner === 'Claims Supervisor' && a.status === 'Open' }) } },
        { title: 'Log in as the Claims Supervisor', how: 'Log in with <code>sup1</code>. The Desktop shows the activity (High) for your role.', check: user('sup1') },
        { title: 'Complete the activity', how: 'On the claim (or the Desktop) open the activity and click <b>Complete</b>.', check: function (db) { var c = seed(db); return !!c && has(c.activities, function (a) { return a.status === 'Completed' }) } },
        { title: 'Flag litigation', how: 'Actions &gt; <b>Litigation</b>: attorney <code>Redwood Defense Group</code>, case <code>TX-2026-0452</code>, legal reserve <code>5000</code>.', check: function (db) { var c = seed(db); return !!c && !!c.lit && c.lit.status === 'Active' } },
        { title: 'Refer the claim to SIU', how: 'Actions &gt; <b>Refer to SIU</b>: reason <code>Other</code>, a description of 10+ characters.', check: function (db) { var c = seed(db); return !!c && !!c.siu && c.siu.status === 'Open' } },
        { ask: 'You search claims with Litigation = Yes and SIU = Open. What do you find?', title: 'Verify: the search', options: ['Every claim', 'Only CL0007001', 'Nothing'], right: 1, reason: 'Both filters match the sample claim and only it (SRC-1). Then set SIU = Cleared and check that the result is empty: filters narrow.' },
        { ask: 'Where does a supervisor see the automatic activity "Decide SIU referral"?', title: 'Know: automatic activities', options: ['Desktop, activities of the role', 'Only in an e-mail', 'Nowhere, it is not created'], right: 0, reason: 'The system derives activities from the state of the claim (ACT-3): SIU decision, settlement approval, subrogation demand, salvage to sell. They disappear when the work is done.' },
      ],
    },
    {
      id: 'ins-1908', group: 'Claims and billing', key: 'INS-1908', user: 'bill1', title: 'Write-off: forgive a small balance within your authority',
      scenario: 'John Smith never paid invoices 2 and 3 of PA0005001. After 40 days $81.20 is past due. The billing clerk may forgive $50.00, the administrator more. Nobody pays: the balance disappears by decision.',
      why: 'A write-off is money forgiven, so it has a limit by role and a reason (WOF-1 to WOF-4). It reduces the past-due balance but is not a payment: Total Paid must not change.',
      steps: [
        { title: 'Log in as the Billing Clerk', how: 'Log in with <code>bill1</code> and <code>Test@123</code>.', check: user('bill1') },
        { title: 'Move the billing date +40 days', how: 'Test Lab &gt; <b>+7 days</b> five times, then <b>+1 day</b> five times (or the +30 and +10 buttons if you have them). Do not run the batch.', check: function () { return IC.clockOffset() >= 40 } },
        { ask: 'Invoices 2 and 3 are $40.60 each. What is the past-due balance of PA0005001?', title: 'Verify: the balance', options: ['$40.60', '$81.20', '$121.80'], right: 1, reason: 'Invoice 2 (due 12/04) and invoice 3 are past due: 40.60 + 40.60 = 81.20. Invoice 4 is not billed yet.' },
        { ask: 'As the clerk you write off $50.01. What do you expect?', title: 'Predict: the clerk limit', options: ['Accepted', 'Refused: it exceeds your authority of $50.00', 'Refused: it exceeds the past-due balance'], right: 1, reason: 'The clerk limit is $50.00 (WOF-1) and 50.01 is below the balance of 81.20, so only the authority message appears. Try 50.00 next.' },
        { title: 'Write off $50.00', how: 'Billing &gt; PA0005001 &gt; Actions &gt; <b>Write Off</b>: amount <code>50.00</code>, reason <code>Small balance</code>.', check: function (db) { var p = pol(db); return !!p && sumOf(p.billing.writeoffs, function (w) { return w.amount }) === 50 } },
        { ask: 'Total Paid before the write-off was $103.40. What is it now?', title: 'Verify: it is not a payment', options: ['$153.40', '$103.40', '$50.00'], right: 1, reason: 'A write-off reduces what is owed, it does not count as money received (WOF-3). Total Paid stays 103.40.' },
        { title: 'Log in as the Administrator', how: 'Log in with <code>admin1</code>. The Administrator can write off up to $500.00.', check: user('admin1') },
        { title: 'Write off the remaining $31.20', how: 'Write Off: amount <code>31.20</code>, reason <code>Uncollectible</code>.', check: function (db) { var p = pol(db); return !!p && sumOf(p.billing.writeoffs, function (w) { return w.amount }) === 81.2 } },
        { ask: 'What is the account state now?', title: 'Verify: the state', options: ['Past Due', 'Current: nothing is past due any more', 'Canceled'], right: 1, reason: 'The past-due balance is 0.00, so the account is Current. A write-off above the past-due balance is refused (WOF-2).' },
        { title: 'Put the billing date back to today', how: 'Test Lab &gt; <b>Reset</b> in the billing date section.', check: function () { return IC.clockOffset() === 0 } },
      ],
    },
    {
      id: 'ins-1909', group: 'Claims and billing', key: 'INS-1909', user: 'bill1', title: 'Producer commission: earned with every dollar, taken back on cancellation',
      scenario: 'The agent sold PA0005001 (Personal Auto, 10 percent, premium $517.00 with $33.00 of fees). Follow the commission statement from the first payment to a cancellation and recompute every number by hand.',
      why: 'Commission is earned on premium as it is paid, never on fees, and reversed on the unearned premium after a cancellation (COM-1 to COM-4). The statement panel must show the same numbers as your calculator.',
      steps: [
        { title: 'Log in as the Billing Clerk', how: 'Log in with <code>bill1</code> and <code>Test@123</code>. Open Billing &gt; PA0005001 and find the <b>Commission Statement</b> panel.', check: user('bill1') },
        { ask: 'Only the down payment ($103.40, all premium) is paid. What is the commission earned at 10 percent?', title: 'Verify: the first payment', options: ['$51.70', '$10.34', '$0.00'], right: 1, reason: 'Earned = rate x premium of the invoice x share paid = 10% x 103.40 x 100% = 10.34 (COM-2).' },
        { title: 'Pay everything', how: 'Make Payment: amount <code>1000</code>, method Check, number <code>5001</code>. The rest is paid and the surplus is a credit.', check: function (db) { var p = pol(db); return !!p && has(p.billing.payments, function (x) { return Number(x.amount) >= 1000 && x.status === 'Applied' }) } },
        { ask: 'Everything is paid. What is the commission earned?', title: 'Verify: the whole premium', options: ['$55.00', '$51.70', '$10.34'], right: 1, reason: '10% x 517.00 of premium = 51.70. The $3 installment fees do not earn commission (COM-2).' },
        { title: 'Cancel the policy', how: 'Log in as <code>agent1</code>, open PA0005001 &gt; Actions &gt; <b>Cancel Policy</b>: source Insured, effective today, reason <code>Insured request</code>.', check: function (db) { var p = pol(db); return !!p && p.status === 'Canceled' } },
        { ask: 'The unearned premium after the cancellation (read it on the cancellation quote) is $440.55. What is the chargeback?', title: 'Verify: the chargeback', options: ['$51.70', '$44.06', '$10.34'], right: 1, reason: 'Chargeback = rate x unearned premium = 10% x 440.55 = 44.06 (rounded), never more than the 51.70 earned (COM-3, COM-4).' },
        { ask: 'What is the net commission of the producer?', title: 'Verify: the net', options: ['$7.64', '$44.06', '$51.70'], right: 0, reason: 'Net = earned - chargeback = 51.70 - 44.06 = 7.64. A policy of the Direct Sales producer (DS-000) earns 0.00 and has no chargeback.' },
      ],
    },
    {
      id: 'ins-1910', group: 'Claims and billing', key: 'INS-1910', user: 'bill1', title: 'Disbursement: pay the credit back, with an approval above $500',
      scenario: 'John Smith overpaid PA0005001. The credit balance is $553.40. You send him a refund check: a small one is issued at once, a large one waits for the administrator, and an issued check can be voided on the same day.',
      why: 'A refund check is money leaving: minimum, maximum without approval, reserved credit while it waits, and a void that gives the credit back (DSB-1 to DSB-4). Check the credit after every step.',
      steps: [
        { title: 'Log in as the Billing Clerk', how: 'Log in with <code>bill1</code> and <code>Test@123</code>.', check: user('bill1') },
        { title: 'Overpay the account', how: 'Billing &gt; PA0005001 &gt; <b>Make Payment</b>: amount <code>1000</code>, Check, number <code>5002</code>.', check: function (db) { var p = pol(db); return !!p && has(p.billing.payments, function (x) { return Number(x.amount) >= 1000 && x.status === 'Applied' }) } },
        { ask: 'Paid 103.40 + 1,000.00. All invoices of the term add up to $550.00. What is the credit balance?', title: 'Verify: the credit', options: ['$553.40', '$1,103.40', '$450.00'], right: 0, reason: 'Credit = all payments - all charges = 1,103.40 - 550.00 = 553.40.' },
        { ask: 'You disburse $4.99 by check. What do you expect?', title: 'Predict: the minimum', options: ['Issued', 'Refused: a disbursement must be at least $5.00', 'Pending approval'], right: 1, reason: 'The minimum is $5.00 (DSB-1): smaller credits stay on the account. Try 5.00 as well, it is accepted.' },
        { title: 'Disburse $500.01', how: 'Actions &gt; <b>New Disbursement</b>: amount <code>500.01</code>, payee <code>John Smith</code>, method Check, reason <code>Overpayment</code>.', check: function (db) { var p = pol(db); return !!p && has(p.billing.disb, function (d) { return d.amount === 500.01 && d.status === 'Pending Approval' }) } },
        { ask: 'The $500.01 waits for approval. How much credit can still be disbursed?', title: 'Verify: reserved credit', options: ['$553.40', '$53.39', '$0.00'], right: 1, reason: 'The waiting amount is reserved (DSB-3): 553.40 - 500.01 = 53.39 available, so it cannot be sent twice.' },
        { title: 'Log in as the Administrator and approve', how: 'Log in with <code>admin1</code>, open the account and <b>Approve</b> the disbursement. Only the Administrator approves above $500.00.', check: function (db) { var p = pol(db); return !!p && has(p.billing.disb, function (d) { return d.amount === 500.01 && d.status === 'Issued' && !!d.ref }) } },
        { title: 'Void it the same day', how: 'Log in as <code>bill1</code> again. On the disbursement click <b>Void</b> with a reason of 5+ characters (the clerk can void only on the day of issue).', check: function (db) { var p = pol(db); return !!p && has(p.billing.disb, function (d) { return d.amount === 500.01 && d.status === 'Voided' }) } },
        { ask: 'After the void, what is the credit balance?', title: 'Verify: the credit is back', options: ['$53.39', '$553.40', '$0.00'], right: 1, reason: 'A void returns the amount to the credit (DSB-4): 553.40 again, and the refund line disappears from the account.' },
      ],
    },
    {
      id: 'ins-1911', group: 'Claims and billing', key: 'INS-1911', user: 'bill1', title: 'Collections: day 29, day 30, a flagged payment and a recall',
      scenario: 'Invoice 2 of PA0005001 was never paid. The account may go to a collection agency after 30 days. You test the day before, the day itself, a payment that arrives afterwards, and the recall.',
      why: 'Collections have a day rule and a minimum balance (COL-1), flag payments received afterwards (COL-3) and end with a recall that has its own rule (COL-4). The boundary day is the test: 29 and 30.',
      steps: [
        { title: 'Log in as the Billing Clerk', how: 'Log in with <code>bill1</code> and <code>Test@123</code>.', check: user('bill1') },
        { title: 'Move the billing date +29 days', how: 'Test Lab &gt; <b>+7 days</b> four times and <b>+1 day</b> once. Invoice 2 is 29 days past due.', check: function () { return IC.clockOffset() >= 29 } },
        { ask: 'You send the account to collections now (29 days past due, balance $40.60). What do you expect?', title: 'Predict: day 29', options: ['Accepted', 'Refused: collections need at least 30 days', 'Refused: the balance is too low'], right: 1, reason: 'The minimum is 30 days (COL-1); the balance of 40.60 is above the $25.00 minimum, so only the day rule fails.' },
        { title: 'Move the billing date one day more', how: 'Test Lab &gt; <b>+1 day</b>. Now it is day 30.', check: function () { return IC.clockOffset() >= 30 } },
        { title: 'Send the account to collections', how: 'Actions &gt; <b>Send to Collections</b>: agency <code>Northstar Recovery</code>.', check: function (db) { var p = pol(db); return !!p && !!p.billing.collections && p.billing.collections.status === 'In Collections' } },
        { title: 'Record a payment of $40.60', how: 'Make Payment: amount <code>40.60</code>, Check, number <code>5003</code>. The payment list marks it as received in collections.', check: function (db) { var p = pol(db); return !!p && has(p.billing.payments, function (x) { return x.collections === true }) } },
        { ask: 'Why is this payment flagged?', title: 'Explain: the flag', options: ['It was a duplicate', 'The agency must be told, otherwise it keeps chasing', 'It was above the limit'], right: 1, reason: 'A payment after the referral is flagged with the agency name (COL-3), as a note for the clerk. The event history says so.' },
        { title: 'Recall the account', how: 'Actions &gt; <b>Recall from Collections</b>: reason <b>Paid in full</b>. The past-due balance is 0.00, so it is accepted.', check: function (db) { var p = pol(db); return !!p && !!p.billing.collections && p.billing.collections.status === 'Recalled' } },
        { title: 'Put the billing date back to today', how: 'Test Lab &gt; <b>Reset</b> in the billing date section.', check: function () { return IC.clockOffset() === 0 } },
      ],
    },
    {
      id: 'ins-1912', group: 'Claims and billing', key: 'INS-1912', user: 'bill1', title: 'Payment plan change: the same premium on a new schedule',
      scenario: 'John Smith wants to pay quarterly instead of monthly. You preview the new schedule, change the plan, and change it back to see the fee of the second change. The total premium must stay $517.00 to the cent.',
      why: 'A schedule change must not change the money: the billed invoices stay, the unbilled premium is spread again, the fee follows the plan (PLN-1 to PLN-3). Always compare the sum of the invoices before and after.',
      steps: [
        { title: 'Log in as the Billing Clerk', how: 'Log in with <code>bill1</code> and <code>Test@123</code>. Open Billing &gt; PA0005001 &gt; Actions &gt; <b>Change Payment Plan</b>.', check: user('bill1') },
        { ask: 'Invoices 1 and 2 are billed (premium 103.40 + 37.60). The other 10 invoices carry $376.00 of premium. The preview for Quarterly shows three invoices. What premium does each of the first two carry?', title: 'Predict: the preview', options: ['$125.33', '$125.34', '$37.60'], right: 0, reason: '376.00 / 3 = 125.333...: 125.33, 125.33 and the last one 125.34, so the parts add up exactly (PLN-1).' },
        { title: 'Change the plan to Quarterly', how: 'Choose <b>Quarterly</b>, check the preview, and submit.', check: function (db) { var p = pol(db); return !!p && p.billing.plan === 'Quarterly' && (p.billing.planChanges || []).length === 1 } },
        { ask: 'What is the fee of this first change?', title: 'Verify: the fee', options: ['$10.00', '$0.00', '$5.00'], right: 1, reason: 'The first change of a term is free (PLN-2). The $5.00 is the Quarterly installment fee carried by each new invoice, not a change fee.' },
        { ask: 'What is the sum of the premium of all invoices after the change?', title: 'Verify: the total', options: ['$517.00', '$522.00', '$480.00'], right: 0, reason: 'The total premium never changes (PLN-1): 103.40 + 37.60 + 125.33 + 125.33 + 125.34 = 517.00 (fees are extra).' },
        { title: 'Change the plan back to Monthly', how: 'Change Payment Plan again, now to <b>Monthly</b>. Read the fee in the preview before you submit.', check: function (db) { var p = pol(db); return !!p && p.billing.plan === 'Monthly' && (p.billing.planChanges || []).length === 2 && has(p.billing.invoices, function (i) { return i.label === 'Payment plan change fee' }) } },
        { ask: 'Where does the $10.00 fee of the second change appear?', title: 'Verify: the fee invoice', options: ['As a new Fee invoice due today', 'Inside the premium of invoice 3', 'Deducted from the credit'], right: 0, reason: 'The second and later changes cost $10.00 (PLN-2), billed as its own Fee invoice. The Monthly schedule is again 10 invoices of 37.60 premium.' },
      ],
    },
  ])
})()
