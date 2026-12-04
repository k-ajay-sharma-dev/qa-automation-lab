export default {
  slug: 'bdd-for-business-rules',
  category: 'insurance',
  order: 3,
  title: 'BDD for business rules: declarative scenarios, outlines and boundaries',
  minutes: 9,
  summary: 'Write rating and authority rules as readable Gherkin: declarative steps, Scenario Outline tables, Background and tags.',
  manualAnalogy: `Your manual test cases already look like this: a table with one row per case (state, age, expected cost) and a short sentence on top that says what is being tested. Gherkin is that table and that sentence in a format the business can read and a tool can run. The skill is the same: pick the right rows, and say what the system should do, not which buttons you pressed.`,
  body: `## Say what, not how

Compare two ways of writing the same step:

\`\`\`gherkin
# imperative: the "how"
When I click Add Driver, type "1989" in Date of Birth and click Next

# declarative: the "what"
When I add a driver aged 36 who has been licensed for 8 years
\`\`\`

The second survives a redesign. The clicking is still done, but in the **step definition** (Java), where one change fixes every scenario. The feature file stays readable for the analyst who owns the rule. Read the business rule, write the sentence an underwriter would say, and put values in quotes or numbers so one step can serve many scenarios.

## One scenario per example, or one outline

If the same steps run with different data, do not copy the scenario. Use a **Scenario Outline** with an **Examples** table. Columns become \`<placeholders>\`:

\`\`\`gherkin
Scenario Outline: Transfer fee depends on the amount
  Given a customer with a balance of "<balance>"
  When they transfer "<amount>"
  Then the fee is "<fee>"

  Examples:
    | balance | amount | fee   |
    | 1000.00 | 100.00 | 0.00  |
    | 1000.00 | 900.00 | 2.50  |
\`\`\`

Cucumber runs the outline once for each row, and the report shows each row separately. Good rows change **one factor at a time** from a baseline, exactly as you do when you recompute a rating by hand. A row that mixes two changes cannot tell you which rule failed. A short extra column (for example \`rule\`) that is not used in a step is a good way to document what the row is for.

## Boundaries belong in tables

Rules that say "up to and including" or "not more than 60 days" are boundary rules. Put the value **on** the limit and the first value **over** it in the table. A table with 5000.00 and 5000.01 documents the rule and catches the "less than" mistake; a row with 100 and one with 40000 do not.

## Background and tags

A **Background** is a short set of steps that runs before every scenario in the file, ideal for set-up that never changes ("Given an open claim with a reserve of ..."). Keep it short; if only some scenarios need it, use a Given step. A **tag** such as \`@boundary\` or \`@claims\` is a label you put on a line above a Feature or Scenario. It lets a pipeline run only a part of the suite, for example only the boundary checks after a rule change.

\`\`\`gherkin
@claims
Feature: Payment limits

  Background:
    Given an open claim with enough reserve

  @boundary
  Scenario Outline: ...
\`\`\`

## Checklist before you commit a feature

1. Could the analyst read it without knowing the screens?
2. Does each Then state an expected value you can recompute from the requirement?
3. In an outline, does each row prove one thing?
4. Are boundary values on both sides of each limit present?
5. Is the set-up short, and in a Background only if all scenarios share it?`,
  keyPoints: [
    'Declarative steps describe business behaviour; clicks belong in step definitions.',
    'Use a Scenario Outline when only the data changes; every row runs and reports separately.',
    'Change one factor per row so a failure points to one rule.',
    'Put the value on the limit and the first value over it in boundary tables.',
    'Background is for short common set-up; tags select a subset of the suite.',
  ],
  mistakes: [
    'Copying a manual test case ("click, type, click") into Gherkin. Rewrite it in business words.',
    'Writing "Scenario:" and an Examples table. It must be "Scenario Outline:".',
    'Putting the expected result in the step text instead of a column, so every row checks the same value.',
    'Testing only values in the middle of a range. Put the limit and the next value in the table.',
  ],
  tryIt: `Open the requirements page (http://localhost:5180/practice-site/insurecore/requirements.html), read section 4 (Rating) and the worked example. Log in to the application (http://localhost:5180/practice-site/insurecore/index.html, \`agent1\` / \`Test@123\`), build the worked example submission, and quote it. Then change **one** factor (the state, then the driver age) and note the new Total Cost: that is your Examples table.`,
  problems: ['ins-005', 'ins-006', 'ins-007'],
}
