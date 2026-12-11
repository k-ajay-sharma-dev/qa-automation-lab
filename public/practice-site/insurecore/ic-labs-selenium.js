// Real-time automation labs: the Selenium + Java + Cucumber framework in automation/insurecore-selenium-cucumber.
// One ticket per @practice feature of that framework. The work happens in the IDE and in the terminal, so the
// sub-tasks are checkpoints the tester answers; the application steps of each flow are in the policy, billing and
// claims labs of the same line.
;(function () {
  var DIR = 'automation/insurecore-selenium-cucumber'
  var G = 'Selenium + Java + Cucumber framework'
  function q(title, ask, options, right, reason) { return { title: title, ask: ask, options: options, right: right, reason: reason } }
  // the checkpoints every practice task ends with
  function finish(tag, value) {
    return [
      q('Generate the missing steps', 'You run mvn test -Dcucumber.filter.tags="@practice and ' + tag + '" before writing any code. What does Cucumber report?',
        ['The scenario passes, because the feature file is complete', 'Undefined steps, with a Java snippet for each one to paste into a step class', 'A compile error in RunCucumberTest', 'Nothing: practice scenarios can never be run'],
        1, 'An undefined step is not a failure of the application: Cucumber prints a ready snippet (annotation, expression and method) for each one. Paste them into a new step class and fill them in with page object calls.'),
      q('Where the code goes', 'Your step needs a new button of the screen. Where does its locator go?',
        ['In the step definition, as a By.id(...) next to the click', 'As a By constant in the page object, with a method the step calls', 'In the feature file', 'In config.properties'],
        1, 'Locators live only in page objects, assertions only in steps. A screen change then touches one class, and the steps read like the business flow.'),
      q('Done means', 'Your scenario passes and checks ' + value + '. What else does the framework ask before the task is done?',
        ['Nothing more: one green run is enough', 'Three green runs in a row, also headless; no Thread.sleep; @practice replaced by @regression in a pull request', 'Add Thread.sleep(2000) after each click so it never fails', 'Delete the Before hook so the run is faster'],
        1, 'A test that passes once may be flaky. Three runs in a row, also headless, catch timing problems; explicit waits replace sleeps; the per-scenario IC.reset() keeps it independent of the other scenarios.'),
    ]
  }
  function lab(n, lob, title, scenario, why, steps, tag, value) {
    return { id: 'ins-' + n, key: 'INS-' + n, group: G, stage: 'automation', lob: lob, user: 'agent1', title: title, scenario: scenario, why: why, steps: steps.concat(finish(tag, value)) }
  }

  window.ICLabs = (window.ICLabs || []).concat([
    {
      id: 'ins-2001', key: 'INS-2001', group: G, stage: 'automation', user: 'agent1', title: 'Set up the framework and run the smoke suite',
      scenario: 'You join the QA team of InsureCore. The UI regression suite is a Selenium 4 + Java 17 + Cucumber 7 framework in the folder ' + DIR + ' of this project. Open it in your IDE, start the application, run the smoke tests and read the report before you write a line of code.',
      why: 'Every real project starts like this: read the README, find the runner and the configuration, run what exists, and read the report. You now know where features, steps, page objects and hooks are, and how a tag selects what runs.',
      steps: [
        q('Find the framework', 'Where is the UI automation framework of InsureCore?',
          ['src/pages of the learning app', DIR + ' (a Maven project)', 'public/practice-site/insurecore', 'scripts/insurecore-api.mjs'],
          1, 'It is a separate Maven project: pom.xml, src/test/java/com/insurecore (support, pages, steps, hooks, runners) and src/test/resources (features, config.properties, junit-platform.properties).'),
        q('Start the application first', 'The tests open http://localhost:5180/practice-site/insurecore/. What must run before mvn test?',
          ['Nothing: Selenium starts the application itself', 'The dev server of this project: npm run dev in the project folder', 'npm run api:insurecore', 'A Selenium Grid'],
          1, 'The baseUrl in config.properties points at the dev server on port 5180. Selenium Manager finds chromedriver by itself; the REST API is only for the API labs.'),
        q('Run only the smoke tests', 'Which command runs only the scenarios tagged @smoke?',
          ['mvn test -Dcucumber.filter.tags="@smoke"', 'mvn test -Dgroups=smoke', 'mvn smoke', 'mvn test -Dtest=@smoke'],
          0, 'cucumber.filter.tags takes a tag expression: "@smoke", "@claims and not @wip", "@practice and @CHG-2".'),
        q('Why practice scenarios do not run', 'mvn test without tags does not run the @practice scenarios. Why?',
          ['They are commented out', 'The default filter in junit-platform.properties is "not @practice and not @wip"', 'Maven skips files whose name starts with practice_', 'They are in another runner that is disabled'],
          1, 'The practice scenarios have no step definitions yet; the default filter keeps the regression run green. A -Dcucumber.filter.tags on the command line replaces the default.'),
        q('A clean start for every scenario', 'How does each scenario start from the same data, whatever the scenario before it did?',
          ['Each scenario creates a new browser profile', 'The @Before hook logs out and runs IC.reset() (and turns the seeded defects off) on the login page', 'The scenarios run in alphabetical order', 'It does not: run them one by one'],
          1, 'The application keeps its data in localStorage. Resetting it in a Before hook makes every scenario independent, so they can run in any order or in parallel.'),
        q('Read the report', 'Where is the HTML report after the run, and what is attached to a failed scenario?',
          ['target/cucumber-report.html, with a screenshot of the failed step', 'report.html in the project root, with the console log', 'There is no report, only the console', 'src/test/resources/report, with a video'],
          0, 'The html and json plugins are set in junit-platform.properties; the After hook attaches a screenshot when the scenario failed.'),
      ],
    },
    lab(2002, 'PA', 'PA: automate a mid-term change that adds a second car',
      'Practice feature policy/personal_auto/practice_policy_change_add_vehicle.feature. John Smith adds a Toyota Corolla to PA0005001 today. Automate the policy change: start it from the policy, add the vehicle, check the prorated change and issue it. Do the flow once by hand first (lab INS-201).',
      'A change job is a second wizard on an existing policy with some fields read only. You automated a flow that spans the policy screen, the change wizard and billing, and asserted on money that depends on the date.',
      [
        q('Read only fields', 'The change job opens at Policy Info. Which fields must your test check are read only (CHG-1)?',
          ['None: everything can be changed', 'Effective Date, Term, Base State and Payment Plan', 'Only the account name', 'The vehicles'],
          1, 'A policy change cannot move the term or the plan; the test reads the disabled state of these fields, not only their values.'),
        q('Prorated premium', 'The change adds $912.00 of annual premium with 335 of 365 days left. What total change does the feature expect?',
          ['$912.00', '$406.40', '$396.49', '$923.40'],
          1, '$396.49 prorated plus the $9.91 surcharge is $406.40 (CHG-2); $923.40 is the new total premium of the policy after Issue Change (CHG-4).'),
      ], '@CHG-2', 'a total change of $406.40'),
    lab(2003, 'PA', 'PA: automate the renewal with a moved billing date',
      'Practice feature policy/personal_auto/practice_renewal.feature. A renewal is allowed only 60 days before expiration, so the test has to move the system date with the Test Lab clock, renew PA0005001 and check the new term. Do it by hand first (lab INS-202).',
      'Time-dependent rules are the hardest to automate. You tested the refusal first, then moved the clock in a controlled way, and the hook puts the clock back for the next scenario.',
      [
        q('The early renewal', 'Today PA0005001 has almost a year left. What does Renew Policy say?',
          ['It renews at once', 'A policy can be renewed at most 60 days before it expires.', 'Access denied', 'Nothing happens'],
          1, 'REN-1. A negative scenario first proves the rule; then the test moves the clock 277 days and renews.'),
        q('After the renewal', 'What policy number does Issue Renewal create, and what Total Cost does the feature expect?',
          ['PA0005002, $517.00', 'PA0005001-02, $531.76', 'PA0005001, $517.00', 'RN0005001, $531.76'],
          1, 'The renewal term keeps the number with -02 and includes a renewal adjustment of $14.40 (REN-2, REN-3).'),
      ], '@REN-1', 'PA0005001-02 at $531.76'),
    lab(2004, 'PA', 'PA: automate cancellation and the refund (insured and carrier)',
      'Practice feature policy/personal_auto/practice_cancellation_refund.feature. Cancel PA0005001 and check the refund for each source of cancellation with a Scenario Outline. Do it by hand first (lab INS-203 and INS-605).',
      'A Scenario Outline runs the same flow with different data: one feature tests both refund rules. You also covered the required reason (a negative case) and the final status.',
      [
        q('One flow, two results', 'Insured and Carrier cancellation on the same day give different refunds. How does the feature test both?',
          ['Two copies of the same scenario', 'A Scenario Outline with Examples: Insured $86.40, Carrier $96.00', 'A loop in the step definition', 'Two runners'],
          1, 'The short-rate penalty of 10% applies only when the insured cancels (CAN-3). The Examples table keeps the data visible to the business.'),
        q('The negative case', 'What must the test see when Cancel Policy is submitted without a reason?',
          ['The policy is canceled anyway', 'Reason is required.', 'Access denied', 'A blank page'],
          1, 'CAN-1. Check the message text exactly, from the Validation Results box.'),
      ], '@CAN-3', 'the refunds $86.40 and $96.00'),
    lab(2005, 'PA', 'PA: automate an underwriting referral with Switch User inside the scenario',
      'Practice feature policy/personal_auto/practice_underwriting_referral.feature. A DUI answer blocks the bind. The producer requests approval, the underwriter uw1 approves, the producer binds: three roles in one scenario. Do it by hand first (lab INS-204).',
      'Real flows cross roles. You kept the submission number in the scenario context (PicoContainer TestContext) to find the job again after each switch, and waited for the page reload that Switch User does.',
      [
        q('Switching role in a test', 'How does the scenario change from agent1 to uw1?',
          ['Open a second browser', 'TabBar.switchUserTo("uw1"): choose uw1 in the Switch User list; the page reloads on the Desktop', 'Clear the cookies', 'Call IC.login from the step with JavaScript'],
          1, 'Switch User logs out and in through the user interface, as a real user does. The page reloads, so the framework waits for the old list to go stale and the new Desktop to appear.'),
        q('Keep data between roles', 'After switching to uw1 the test must open the same submission. Where does it keep the submission number?',
          ['In a static variable', 'In the scenario context (TestContext, ScenarioKey.SUBMISSION_ID) shared by PicoContainer', 'In config.properties', 'It types SUB-3002 every time'],
          1, 'PicoContainer creates one TestContext per scenario and injects it into every step class: data flows between steps without statics, and parallel runs stay safe.'),
      ], '@UWR-3', 'the policy status Bound after uw1 approves'),
    lab(2006, 'CA', 'CA: automate a Commercial Auto fleet quote and the duplicate VIN rule',
      'Practice feature policy/commercial_auto/practice_quote_fleet.feature. Acme Logistics LLC insures three light trucks. Quote and issue the fleet, check the fleet discount, then prove that two vehicles with the same VIN are refused. Do it by hand first (lab INS-1507).',
      'A second line of business reuses the framework: the same BasePage waits, a new wizard page object for the commercial screens, and data tables for the vehicles.',
      [
        q('The fleet discount', 'Three vehicles get a 5% fleet discount. What does the feature expect for the discount and the total?',
          ['-$185.40 and $3,635.67', '$0.00 and $3,708.00', '-$370.80 and $3,337.20', '-$185.40 and $3,522.60 with no fees'],
          0, 'Premium $3,522.60 after the 5% discount of $185.40, plus fees: total $3,635.67 (CA-RAT-1 to CA-RAT-4).'),
        q('Policy number', 'How does the test check the policy number without knowing it in advance?',
          ['It expects CA0005002 exactly', 'It matches the pattern CA followed by 7 digits', 'It does not check it', 'It reads it from the database'],
          1, 'Generated values are checked by format (and stored in the context if a later step needs them), not by an exact value that changes between runs.'),
      ], '@CA-RAT-1', 'the fleet total $3,635.67'),
    lab(2007, 'PA', 'Billing: automate a returned (bounced) payment and its fee',
      'Practice feature billing/practice_returned_payment.feature. A check payment on PA0005001 is reversed as NSF. Automate the reversal as bill1 and check the invoice opens again and a returned payment fee is billed. Do it by hand first (lab INS-504).',
      'Billing tests assert on several numbers at once. You found invoice rows by their number cell instead of their position, because a new fee invoice moves the rows.',
      [
        q('The fee', 'After reversing payment #2 as NSF, what does the account show?',
          ['Nothing changes', 'A $25.00 Returned payment fee invoice, total charges $575.00 and balance due $65.60', 'The policy is canceled', 'A refund of $40.60'],
          1, 'PMT-5: the invoice paid by the returned check is open again ($40.60) and the fee is added: $40.60 + $25.00 = $65.60 due.'),
        q('Find the right row', 'Why does the framework find an invoice row by its # cell and not by its row index?',
          ['Row indexes are slower', 'The new fee invoice is sorted by due date between the installments, so row positions change', 'Ids are not allowed in Selenium', 'There is no table'],
          1, 'Locate by business key, not by position: a row id like BillingAccount-InvoicesLV-3 follows the due date order, not the invoice number.'),
      ], '@PMT-5', 'the balance due of $65.60'),
    lab(2008, 'PA', 'Claims: automate a payment above the adjuster authority approved by sup1',
      'Practice feature claims/practice_payment_approval.feature. adj1 pays $6,000 on a collision exposure; the net is above the $5,000 authority and waits for a supervisor. Switch to sup1 and approve. Do it by hand first (lab INS-102 and INS-603).',
      'Authority limits are boundary rules with a role in them. You checked the routing before the payment, the pending financials, the missing Approve button for the adjuster, and the approval by the supervisor.',
      [
        q('The routing', 'Gross $6,000.00 with a $500 deductible. What does the payment preview say?',
          ['Paid at once, net $6,000.00', 'Net $5,500.00, sent to a Claims Supervisor for approval', 'Refused: above the reserve', 'Net $5,500.00, paid at once'],
          1, 'PAY-4: the adjuster may pay up to $5,000 net; above it the payment is Pending approval and Total Paid stays $0.00 until sup1 approves (ROL-6).'),
        q('What the adjuster must not see', 'Which check belongs in the scenario before the switch to sup1?',
          ['The Approve button is visible to adj1', 'adj1 has no Approve button on the pending payment', 'The claim is closed', 'The reserve is $0.00'],
          1, 'Negative role checks are part of the flow: segregation of duties means the person who pays cannot approve.'),
      ], '@PAY-4', 'Total Paid $5,500.00 after the approval'),
    lab(2009, 'PA', 'Claims: automate closing and reopening a claim',
      'Practice feature claims/practice_close_and_reopen.feature. A claim with a pending payment cannot be closed. Approve, pay the rest as Final, close the claim, then reopen it with a reason. Do it by hand first (lab INS-903 and INS-1901).',
      'Closing is a state machine: each blocker must be listed, and only some roles may move the claim back. The ids of the reopen screen were left for you to find, as on a real project.',
      [
        q('The blocker', 'The claim has a payment Pending approval. What happens on Close Claim?',
          ['It closes and cancels the payment', 'It is refused and the blocker is listed', 'It closes and pays it', 'Access denied'],
          1, 'CLS-1, CLS-2: a claim with open money cannot be closed. The test reads each line of the Validation Results box.'),
        q('Who may reopen', 'Which check proves the role rule of Reopen Claim?',
          ['Anybody can reopen', 'An Adjuster sees Reopen Claim greyed out; a Claims Supervisor reopens it with a reason', 'Only the Administrator', 'Reopen is automatic'],
          1, 'REO-1 and ROL-6. Check the disabled state for adj1, then switch to sup1 and reopen through the Reopen Claim screen.'),
      ], '@REO-1', 'the claim Open again after the reopen'),
  ])
})()
