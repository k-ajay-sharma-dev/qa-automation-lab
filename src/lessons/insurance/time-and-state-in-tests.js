export default {
  slug: 'time-and-state-in-tests',
  category: 'insurance',
  order: 5,
  title: 'Time and state in tests: boundaries, the test clock and clean-up',
  minutes: 9,
  summary: 'Test rules that depend on dates and on earlier data: use boundary values, move a test clock, reset state before each test and clean up after.',
  manualAnalogy: `Some tests you cannot run on the day you want. You wait for month end, you ask the DBA to change the server date, or you keep a spreadsheet of "policies I created last week" to test cancellation. In every case you are managing **time** and **leftover data**. Automation needs the same discipline, written as code.`,
  body: `## Why time-based rules are hard

Billing rules in InsureCore are about days: a 5 day grace period, a past due notice from day 6, a notice of cancellation from day 11, cancellation on a date calculated from the due date. A manual tester needs three weeks or a lot of help from the environment team. A test needs two things: **a way to move time** and **a way to know exactly where it started**.

## Boundaries are in days too

The payment authority rule (up to and including 5,000.00) and a date rule have the same shape: a limit, the value **on** it and the value just **over** it. For dates write the list before you code: day 0, day 5, day 6, day 10, day 11. In a feature file this becomes an Examples table; in an API test it becomes a loop over offsets. The *BDD for business rules* lesson shows the table form.

\`\`\`gherkin
@boundary
Scenario Outline: Adjuster limit
  When the Adjuster pays a net amount of "<net>"
  Then the payment status is "<status>"
\`\`\`

## The test clock

InsureCore keeps a **billing date**. By default it is today. \`PUT /clock\` with \`{ "offsetDays": 11 }\` moves it eleven days forward, and \`POST /billing/batch-runs\` (Administrator only) applies the rules for that date: notices, pending cancellation, cancellation. Without the batch nothing happens, which is exactly why a test must call it. Move, run, assert; move again, run, assert:

\`\`\`java
as(admin).body(Map.of("offsetDays", 11)).when().put("/clock").then().statusCode(200);
as(admin).when().post("/billing/batch-runs").then().statusCode(200);
\`\`\`

Do not hard-code the date the policy cancels on. Read it from the policy (\`pendingCancellation.cancellationDate\`), calculate the number of days from today with \`ChronoUnit.DAYS.between(...)\`, and go to the day before and the day itself. That tests the formula, not your copy of it.

## State: where did the data come from?

The data in the server survives between requests. A test that creates "Lena Ortiz" works once and fails the second time with 409, and a test that leaves the clock on day 21 breaks every test after it. Two TestNG hooks solve it:

\`\`\`java
@BeforeMethod  public void start()  { post("/reset"); }
@AfterMethod(alwaysRun = true) public void stop() { /* clock back to 0 */ }
\`\`\`

\`@BeforeMethod\` gives every test the same known data. \`@AfterMethod(alwaysRun = true)\` runs even when the test fails halfway, so a failure does not poison the next test. The reset drops the old tokens, so the clean-up logs in again.

## Seeded defects and hidden state

The application can have defects switched on (Test Lab, or \`PUT /defects\`). That is hidden state too. A test that does not set it explicitly depends on what ran before. Set what you need at the start and clear it at the end.

## Rules of thumb

1. Everything a test depends on (data, role, clock, defect mode) is set **by the test**.
2. Anything a test changes outside its own data is **put back** in a hook that always runs.
3. No \`Thread.sleep\`: time is moved, never waited for.`,
  keyPoints: [
    'Move time with a test clock, then run the job that applies the rules.',
    'Boundary days (before, on, after) matter as much as boundary amounts.',
    'Calculate dates from the application data, do not copy them into the test.',
    'Reset data before each test and restore the clock after it, even on failure.',
    'Hidden state (defect mode, leftover data) is a source of flaky tests.',
  ],
  mistakes: [
    'Moving the clock and forgetting to run the batch. Nothing happens until the batch runs.',
    'Leaving the clock moved after a failure. Put the clean-up in @AfterMethod(alwaysRun = true).',
    'Hard-coding a cancellation date or offset. If the formula is wrong the test copies the mistake.',
    'Relying on policies another test created. Each test creates its own data after a reset.',
  ],
  tryIt: `Open the application (http://localhost:5180/practice-site/insurecore/index.html), log in (\`admin1\` / \`Test@123\`) and open the purple **Test Lab** button to move the billing date by +7 days. Then check the billing screen of a policy. With the API running on 5182 try \`GET /clock\`, then \`PUT /clock\` with \`{ "offsetDays": 7 }\` (any token) and \`GET /clock\` again, then \`POST /reset\`. Notice that the reset also puts the clock back to 0.`,
  problems: ['ins-007', 'ins-012'],
}
