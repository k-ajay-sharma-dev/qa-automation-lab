export default {
  id: 'ins-007',
  category: 'insurance',
  kind: 'gherkin',
  title: 'Claim payment authority: boundary values in a Scenario Outline',
  level: 'ADVANCED',
  tags: ['gherkin', 'boundary-value', 'background', 'tags', 'claims', 'insurecore'],
  estMinutes: 20,
  scenario: `In the last release a defect slipped through: an Adjuster payment of exactly $5,000.00 was sent to a supervisor for approval, although the rule says an
Adjuster pays "up to and including" $5,000.00. The test that should have caught it was never written, because nobody tested the value **on** the boundary. You are asked to write
the regression feature for the payment authority limits, with the boundary values, in a form the claims manager can read.`,
  description: `Write a feature file for requirement **PAY-4** (payment authority on the **net** amount).

Situation for every row: one claim with one exposure, the reserve is large enough and no deductible is left, so the net amount equals what is paid.

| Role | Net payment | Expected result |
|---|---|---|
| Adjuster | 5000.00 | Paid |
| Adjuster | 5000.01 | Pending Approval |
| Claims Supervisor | 25000.00 | Paid |
| Claims Supervisor | 25000.01 | refused with a message about authority |

**Rules**
- Use a \`Background:\` for the claim set-up (an open claim with one exposure and enough reserve).
- Put a tag such as \`@claims\` or \`@boundary\` on the Scenario Outline (or on the Feature).
- Use \`Scenario Outline:\` and \`Examples:\` with the four rows, with placeholders for role, amount and result.
- The refused row must check a message that mentions **authority**.`,
  hints: [
    'Background runs before every row: put "Given an open claim ... with a reserve of ..." there.',
    'A tag goes on its own line above Feature or Scenario Outline: @boundary',
    'Use one outcome column for the status, and a separate column for the message (empty for the first three rows).',
  ],
  language: 'gherkin',
  starterCode: `Feature: Claim payment authority

  # TODO: add a Background with an open claim, one exposure and enough reserve

  Scenario: Adjuster pays within authority
    When the Adjuster pays a net amount of "5000.00"
    Then the payment status is "Paid"

  # TODO: tag it, turn it into a Scenario Outline and add the 4 boundary rows
`,
  solution: `@claims
Feature: Claim payment authority (PAY-4)
  The authority limit applies to the net amount, up to and including the limit.

  Background:
    Given an open claim with one exposure that has a reserve of "100000.00" and no deductible left

  @boundary
  Scenario Outline: Payment authority boundaries
    Given I am logged in as the <role>
    When I pay a net amount of "<net>" on the exposure
    Then the payment status is "<status>"
    And the message mentions "<message>"

    Examples:
      | role              | net      | status           | message   |
      | Adjuster          | 5000.00  | Paid             |           |
      | Adjuster          | 5000.01  | Pending Approval |           |
      | Claims Supervisor | 25000.00 | Paid             |           |
      | Claims Supervisor | 25000.01 | Refused          | authority |
`,
  checks: [
    { label: 'Has a Background', pattern: '^\\s*Background:', hint: 'Add "Background:" with the claim set-up' },
    { label: 'Has a tag', pattern: '^\\s*@\\w+', hint: 'Put a tag such as @boundary on its own line above Feature or Scenario Outline' },
    { label: 'Uses a Scenario Outline with Examples', pattern: '^\\s*Scenario Outline:[\\s\\S]*^\\s*Examples:', hint: 'Scenario Outline: then Examples: with a table' },
    { label: 'Covers both sides of both boundaries', pattern: '^(?=[\\s\\S]*\\b5000\\.00\\b)(?=[\\s\\S]*\\b5000\\.01\\b)(?=[\\s\\S]*\\b25000\\.00\\b)(?=[\\s\\S]*\\b25000\\.01\\b)', hint: 'Use 5000.00, 5000.01, 25000.00 and 25000.01' },
    { label: 'Covers Paid and Pending Approval', pattern: '^(?=[\\s\\S]*\\|[^\\n]*\\bPaid\\b)(?=[\\s\\S]*\\|[^\\n]*Pending Approval)', hint: 'Examples need the statuses Paid and Pending Approval' },
    { label: 'Covers both roles', pattern: '^(?=[\\s\\S]*\\|[^\\n]*\\bAdjuster\\b)(?=[\\s\\S]*\\|[^\\n]*Claims Supervisor)', hint: 'Rows for Adjuster and for Claims Supervisor' },
    { label: 'Refused row mentions authority', pattern: '\\|[^\\n]*authority', hint: 'Add the word authority in the Examples row of 25000.01' },
  ],
  explanation: `This is **boundary value analysis** written as Gherkin. The rule is "up to and including 5,000.00", so the two values that matter are the one **on** the limit
(5000.00, must pass) and the first value **over** it (5000.01, must go to approval). The same pair is repeated for the supervisor limit of 25,000.00. Values like 100 or 40000
would not fail even when the code uses "<" instead of "<=", which is exactly the defect that was shipped.

**Background** holds the set-up that is common to all rows, so each row of the outline shows only what varies. **Tags** such as \`@boundary\` let you run only these scenarios in a pipeline
(\`-Dcucumber.filter.tags="@boundary"\`).

Notice the example data keeps money as text with two decimals ("5000.00"), the same way it is typed in the application, so the step definition does not lose a cent through rounding.
A reviewer looks for both sides of every boundary, a Background that is short, tags with a meaning, and the failure message being checked and not only the absence of a payment.`,
  mistakes: [
    'Testing only the middle of the range (2,000 and 40,000). Boundary defects hide on the limit itself.',
    'Testing 5000.00 and 5000.01 for the supervisor too. Her limit is 25,000.00; the adjuster limit does not apply to her.',
    'Putting the reserve and claim set-up in every row instead of in a Background.',
    'Checking only "payment not paid" for the refused row. Check the message about authority, so the test fails for the right reason.',
  ],
  interview: [
    { q: 'Why test exactly 5000.00 and 5000.01 rather than 4999.99?', a: 'The boundary defect is "less than" versus "less than or equal". 5000.00 and 5000.01 are the two values on either side of that decision. 4999.99 passes in both versions and proves nothing new.' },
    { q: 'What is a Background and when would you avoid it?', a: 'It is a set of steps that runs before every scenario in the feature. I use it for short, common set-up. If it grows long, or only some scenarios need it, I move it to a Given step so the reader can see it.' },
  ],
}
