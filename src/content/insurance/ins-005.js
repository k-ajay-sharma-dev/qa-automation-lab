export default {
  id: 'ins-005',
  category: 'insurance',
  kind: 'gherkin',
  title: 'Quote a Personal Auto policy: write it in business language',
  level: 'BEGINNER',
  tags: ['gherkin', 'declarative', 'business-language', 'insurecore'],
  estMinutes: 15,
  scenario: `The business analyst for the Personal Auto product wants living documentation: one feature file that the underwriters can read and
sign off. Your first draft, copied from your manual test case, said "click the Next button, type 1985 in the Date field, click Next". The analyst
returned it with a note: "I do not care which buttons exist. I care that a Producer can quote a policy." You have to rewrite it as a business
scenario.`,
  description: `Write the feature file **Quote a Personal Auto policy** for the happy path: a Producer logs in, opens an account, starts a submission,
answers the qualification questions, adds a driver and a vehicle, quotes and sees the **Total Cost**.

**Rules**
- One \`Feature:\` and one \`Scenario:\` with Given / When / Then.
- The first step logs in as the **Producer**.
- Steps describe **what** happens in business words (declarative). Do **not** mention buttons, clicks, fields, CSS or XPath.
- The last step checks the **Total Cost** with an amount (use the worked example from the requirements: CA, one 36 year old driver, one 2020 vehicle: 558.00).
- Put values in quotes so one step definition can serve many scenarios.`,
  hints: [
    'Think of the sentence you would say to the analyst: "A producer quotes a policy for a 36 year old in California".',
    'Group the setup in Given steps, the action in When ("I quote the submission"), the result in Then.',
    'Then the Total Cost is "558.00"',
  ],
  language: 'gherkin',
  starterCode: `Feature: Quote a Personal Auto policy

  Scenario: Producer quotes a one driver, one vehicle policy
    # TODO Given: log in as the Producer
    # TODO Given: an account and a Personal Auto submission with the qualification questions answered
    # TODO And: a driver and a vehicle added
    # TODO When: the submission is quoted
    # TODO Then: the Total Cost is shown with an amount
`,
  solution: `Feature: Quote a Personal Auto policy
  As a Producer
  I want to quote a Personal Auto policy
  So that I can tell the customer what it will cost

  Scenario: Producer quotes a one driver, one vehicle policy
    Given I am logged in as the Producer "agent1"
    And I have opened the account of an existing customer in "CA"
    And I have started a Personal Auto submission with all qualification answers "No"
    And I have added a driver aged 36 who has been licensed for 8 years with no accidents
    And I have added a 2020 vehicle used for "Commute" with "12000" annual miles
    When I quote the submission
    Then the quote is produced
    And the Total Cost is "558.00"
`,
  checks: [
    { label: 'Has a Feature and a Scenario', pattern: '^\\s*Feature:\\s*\\S[\\s\\S]*^\\s*Scenario:\\s*\\S', hint: 'Start with "Feature: ..." and add "Scenario: ..."' },
    { label: 'Has Given, When and Then steps', pattern: '^\\s*Given\\s+\\S[\\s\\S]*^\\s*When\\s+\\S[\\s\\S]*^\\s*Then\\s+\\S', hint: 'Use all three keywords, in this order' },
    { label: 'Logs in as the Producer', pattern: '^\\s*Given\\s+.*Producer', hint: 'First Given: "Given I am logged in as the Producer ..."' },
    { label: 'Quotes the submission in a When step', pattern: '^\\s*When\\s+.*quote', hint: 'When I quote the submission' },
    { label: 'Checks the Total Cost with an amount', pattern: '^\\s*(Then|And)\\s+.*[Tt]otal [Cc]ost.*\\d+\\.\\d{2}', hint: 'Then the Total Cost is "558.00"' },
    { label: 'Uses quoted parameters in steps', pattern: '^\\s*(Given|And|When|Then)\\s+.*"[^"]+"', hint: 'Put changing values in double quotes so the step can be reused' },
    { label: 'No click-by-click steps', pattern: '\\b(clicks?|clicked|buttons?|xpath|css|selector|dropdown|textbox|presses|types in)\\b', flags: 'mi', mustNot: true, hint: 'Describe what the business does, not how the screen is operated' },
  ],
  explanation: `A **declarative** scenario says *what* the user achieves; an **imperative** scenario says *how* the screen is operated. For a Personal Auto
quote, "I add a driver aged 36 licensed for 8 years" is declarative. "I click Add Driver, type 36 in Age, press Next" is imperative: when the product
team removes a button or moves a step, every scenario must be edited, while the business rule has not changed at all.

Why it matters for you: the step definitions (Java) are where the clicks and typing live. The feature file stays readable by underwriters, and
changing the UI means changing **one** step definition, not fifty scenarios.

The numbers come from the requirements (RAT-1 to RAT-8): CA base rate 520, factors all 1.00, premium 520.00, fee 25.00, surcharge 13.00, total 558.00. A good scenario
states an expected value you can calculate by hand. A reviewer also looks for the Given/When/Then order: setup, action, outcome, with one action in the When.`,
  mistakes: [
    'Copying the manual test case line by line ("click ..., enter ...") into Gherkin. That is a script, not a scenario.',
    'Hiding the expected value: "Then the quote is correct". Nobody can tell what correct means. State 558.00.',
    'Putting several actions in When (log in, quote, bind). One scenario, one behaviour.',
    'Leaving values like "CA" or 36 inside the step text with no parameters, so each variation needs a new step definition.',
  ],
  interview: [
    { q: 'Declarative or imperative Gherkin, and why?', a: 'Declarative. It documents behaviour in business language and survives UI changes. The detailed clicks belong in step definitions and page objects, where one change fixes every scenario.' },
    { q: 'Who is the feature file written for?', a: 'For the people who decide what the product does: analysts, underwriters, testers and developers together. If an underwriter cannot read it, it is written at the wrong level.' },
  ],
}
