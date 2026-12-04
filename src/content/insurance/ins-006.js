export default {
  id: 'ins-006',
  category: 'insurance',
  kind: 'gherkin',
  title: 'Rating rules as a Scenario Outline with an Examples table',
  level: 'INTERMEDIATE',
  tags: ['gherkin', 'scenario-outline', 'examples', 'rating', 'insurecore'],
  estMinutes: 20,
  scenario: `Your rating test sheet in Excel has seven rows: state, driver age, accidents, number of vehicles, term and the expected Total Cost. Every row
repeats the same steps with different data. Copying that into seven Scenarios would give you 56 near identical lines. The business analyst prefers to see the
table, because that is how she reviews rating rules: one rule per row.`,
  description: `Write **one Scenario Outline** with an **Examples** table that contains these seven rows.

Common data for every row: a Producer quotes a submission with one 2020 vehicle used for Commute, 12000 annual miles, coverages 100/300 liability,
500 collision, 250 comprehensive, no options, and a driver licensed 15 years with no accidents unless the row says otherwise.

| Rule | State | Term | Driver age | At-fault accidents | Vehicles | Expected Total Cost |
|---|---|---|---|---|---|---|
| Standard driver | CA | 12 Months | 36 | 0 | 1 | 558.00 |
| Lower base rate | TX | 12 Months | 41 | 0 | 1 | 517.00 |
| Young driver x1.45 | CA | 12 Months | 22 | 0 | 1 | 797.85 |
| Senior driver x1.15 | CA | 12 Months | 70 | 0 | 1 | 637.95 |
| One at-fault accident x1.20 | TX | 12 Months | 41 | 1 | 1 | 615.40 |
| Multi-car discount 5% | TX | 12 Months | 41 | 0 | 2 | 959.80 |
| Six month term | TX | 6 Months | 41 | 0 | 1 | 271.00 |

**Rules**
- Use \`Scenario Outline:\` with \`<placeholders>\` in the steps and an \`Examples:\` table.
- Use a header row plus the 7 data rows.
- Keep the steps in business language (declarative).`,
  hints: [
    'Each column of the table becomes a <placeholder> in the steps: <state>, <age>, <totalCost> ...',
    'Cucumber runs the whole outline once per row, so the steps are written once.',
    'Put the "Rule" column first. It does not need a placeholder, it just documents the row.',
  ],
  language: 'gherkin',
  starterCode: `Feature: Personal Auto rating

  Background:
    Given I am logged in as the Producer "agent1"

  # TODO: turn this into a Scenario Outline
  Scenario: Total Cost follows the rating rules
    Given I quote a policy in "CA"
    Then the Total Cost is "558.00"

  # TODO: add an Examples table with a header row and the 7 rows from the description
`,
  solution: `Feature: Personal Auto rating
  Total Cost = premium + 25.00 policy fee + 2.5% surcharge (RAT-1 to RAT-8)

  Background:
    Given I am logged in as the Producer "agent1"

  Scenario Outline: Total Cost follows the rating rules
    Given a submission for a customer in "<state>" with a "<term>" term
    And a driver aged <age> licensed for 15 years with <accidents> at-fault accidents
    And <vehicles> 2020 vehicles used for "Commute" with 12000 annual miles
    And coverages 100/300 liability, 500 collision and 250 comprehensive
    When I quote the submission
    Then the Total Cost is "<totalCost>"

    Examples:
      | rule                        | state | term      | age | accidents | vehicles | totalCost |
      | Standard driver             | CA    | 12 Months | 36  | 0         | 1        | 558.00    |
      | Lower base rate             | TX    | 12 Months | 41  | 0         | 1        | 517.00    |
      | Young driver x1.45          | CA    | 12 Months | 22  | 0         | 1        | 797.85    |
      | Senior driver x1.15         | CA    | 12 Months | 70  | 0         | 1        | 637.95    |
      | One at-fault accident x1.20 | TX    | 12 Months | 41  | 1         | 1        | 615.40    |
      | Multi-car discount 5%       | TX    | 12 Months | 41  | 0         | 2        | 959.80    |
      | Six month term              | TX    | 6 Months  | 41  | 0         | 1        | 271.00    |
`,
  checks: [
    { label: 'Uses a Scenario Outline', pattern: '^\\s*Scenario Outline:\\s*\\S', hint: 'Replace "Scenario:" with "Scenario Outline:"' },
    { label: 'Has an Examples table', pattern: '^\\s*Examples:', hint: 'Add "Examples:" followed by the table' },
    { label: 'Steps use at least 4 <placeholders>', pattern: '^(?=[\\s\\S]*<(\\w+)>)(?:[\\s\\S]*<\\w+>){4}', hint: 'Use <state>, <term>, <age> ... in the steps' },
    { label: 'Table has a header row and 7 data rows', pattern: '(?:^[ \\t]*\\|.*\\n){7}[ \\t]*\\|.*', hint: 'Header + 7 rows, each line starting with |' },
    { label: 'Contains all seven expected totals', pattern: '^(?=[\\s\\S]*558\\.00)(?=[\\s\\S]*517\\.00)(?=[\\s\\S]*797\\.85)(?=[\\s\\S]*637\\.95)(?=[\\s\\S]*615\\.40)(?=[\\s\\S]*959\\.80)(?=[\\s\\S]*271\\.00)', hint: 'Check every expected amount: 558.00, 517.00, 797.85, 637.95, 615.40, 959.80, 271.00' },
    { label: 'Total Cost is a placeholder, not hard coded', pattern: '^\\s*Then\\s+.*[Tt]otal [Cc]ost.*<\\w+>', hint: 'Then the Total Cost is "<totalCost>"' },
    { label: 'Logs in as the Producer', pattern: 'Producer', hint: 'Log in as the Producer in a Background or a Given step' },
  ],
  explanation: `A **Scenario Outline** is a template; every row of **Examples** produces one run of it, with each \`<column>\` replaced by the cell value. The seven rows
are seven independent tests, and the report shows each one separately, so a failing "Young driver" row does not hide the other six.

Why this is good test design: each row changes **one factor** from the baseline (state, age, accidents, vehicle count, term). When a row fails you know which rule is
broken. That is the "change one thing at a time" habit you already use in manual rating testing.

The expected values are not guesses. For example row 3: base 520 x driver factor 1.45 = 754.00 vehicle base; the coverage parts (45% + 35% + 20%) add up to 754.00, then fee 25.00 and surcharge 2.5% (18.85) give 797.85.
A reviewer looks for a clear column order, readable column names, a baseline row, and numbers that can be recomputed from the requirements.`,
  mistakes: [
    'Writing "Scenario:" with an Examples table. Cucumber then ignores the placeholders or fails; it must be "Scenario Outline:".',
    'Keeping the expected value in the step text instead of a column, so the 7 rows all check 558.00.',
    'Mixing two changes in one row (young driver in a different state). When the row fails you cannot tell why.',
    'Misaligned or missing | characters in the table. Cucumber reports a confusing parse error.',
  ],
  interview: [
    { q: 'Scenario or Scenario Outline?', a: 'Scenario for one concrete example. Scenario Outline when the same steps run with different data, for example rating rows or boundary values.' },
    { q: 'How many rows should an Examples table have?', a: 'As many as there are distinct rules or boundaries, but not every combination. I use a baseline plus one row per rule, because a hundred rows hide what each one proves.' },
  ],
}
