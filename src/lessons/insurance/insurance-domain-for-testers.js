export default {
  slug: 'insurance-domain-for-testers',
  category: 'insurance',
  order: 1,
  title: 'Insurance domain for testers: the words behind the rules',
  minutes: 9,
  summary: 'Read an insurance requirements document, name the money and date rules in it, and turn them into test ideas and a business-language scenario.',
  manualAnalogy: `When you test a banking or shopping app by hand, you already know the vocabulary: balance, cart, order. In insurance the words are different, but the way you work is the same. You read the requirement, find the **numbers, dates and roles** in it, and ask "what is the smallest change that should flip the result?". This lesson gives you the vocabulary so the requirements read like a normal specification.`,
  body: `## The life of a policy in six words

InsureCore PolicyHub is a training policy system for **Personal Auto**. Follow one customer:

| Word | Meaning | Where to see it |
|---|---|---|
| **Account** | The customer (a person or a company) | Account tab, rules ACC-1 to ACC-4 |
| **Submission** | A request for insurance being filled in step by step | The wizard: Offerings to Policy Review |
| **Quote** | A price calculated from the data | Quote step, rules RAT-1 to RAT-9 |
| **Bind** | The carrier agrees to cover: a policy is created as *Bound* | Bind Options |
| **Issue** | The policy becomes *In Force* | Issue Policy (with a confirmation) |
| **Claim** | A customer asks the carrier to pay for a loss | Claim tab, rules CLM, RES, PAY |

A **Bound** policy is not yet in force. If you test a claim on a Bound policy you get "coverage not verified": that is a rule (CLM-4), not a defect.

## Dates define cover

The **effective date** is the first day of cover; the **expiration date** is the end (12 or 6 months later). A loss on the effective date is covered; a loss on the expiration date is not, because the rule says "before the expiration date". These two dates are the most productive place for boundary tests. The requirement SUB-2 adds a limit on the effective date itself: not in the past, not more than 60 days ahead.

## Money words

- **Premium**: the price of the cover, calculated per vehicle (base rate x factors).
- **Fee**: a flat charge, 25.00 policy fee. **Surcharge**: a percentage (2.5%). **Total Cost** = premium + fee + surcharge.
- **Deductible**: the part of a claim the customer pays. It comes off the first payments.
- **Reserve**: the amount the insurer sets aside for a claim. **Paid** is what has been sent. **Pending** is waiting for approval.
- **Pro-rata refund** on cancellation: only the days not used. **Short-rate**: a 10% penalty when the customer cancels. Fees are not refunded.

## Rules that stop things

Underwriting issues come in two kinds: **Block Quote** (no price is produced) and **Block Bind** (a price exists, but the policy cannot be created until an Underwriter approves). Roles matter: a Producer sells, an Underwriter approves, an Adjuster pays small claims, a Claims Supervisor pays larger ones.

## From requirement to test idea

Take PAY-4: "An Adjuster pays up to and including $5,000.00 at once; above that the payment is Pending Approval."

1. **Who?** The role (Adjuster; the Supervisor has another limit).
2. **What number?** The net amount, after the deductible.
3. **Boundary?** 5000.00 and 5000.01.
4. **Result?** Paid versus Pending Approval.

Writing that as a scenario in business language is what the *BDD for business rules* lesson teaches. A first version for a quote might read:

\`\`\`gherkin
Scenario: Producer quotes a young driver in Texas
  Given I am logged in as the Producer "agent1"
  And I have a submission for a "TX" customer with a driver aged 22
  When I quote the submission
  Then the Total Cost is "..."
\`\`\`

It says **who, what and what is expected** and nothing about buttons. If you can read a requirement and fill in those lines, you understand the domain well enough to automate it.`,
  keyPoints: [
    'Quote, bind and issue are three different steps: price, create (Bound), put In Force.',
    'Coverage dates: effective date included, expiration date excluded. Both are boundary test material.',
    'Total Cost = premium + policy fee + surcharge; fees are never refunded on cancellation.',
    'Block Quote removes the price; Block Bind keeps the price but needs an Underwriter.',
    'Every requirement ID (SUB-2, PAY-4 ...) is a test idea waiting for a number and a role.',
  ],
  mistakes: [
    'Testing claims on a Bound policy and logging "claim refused" as a defect. A policy must be In Force (CLM-4).',
    'Mixing up premium and Total Cost when you compute the expected value. Add the fee and surcharge.',
    'Writing a scenario that names screens and buttons. Say what the business does.',
    'Forgetting the role. The same action is allowed or refused depending on who does it.',
  ],
  tryIt: `Open the requirements page at http://localhost:5180/practice-site/insurecore/requirements.html. Pick **three** requirement IDs (try SUB-2, CLM-4 and PAY-4). For each, write: the role, the numbers or dates, the boundary values, the expected result. Then open the application (http://localhost:5180/practice-site/insurecore/index.html, log in as \`agent1\`, password \`Test@123\`) and check one of them by hand.`,
  problems: ['ins-005', 'ins-013', 'ins-014'],
}
