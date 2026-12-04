export default {
  id: 'ins-014',
  category: 'insurance',
  kind: 'quiz',
  title: 'Insurance concepts a tester must know (answered with the app\'s own rules)',
  level: 'INTERMEDIATE',
  tags: ['domain', 'policy', 'claims', 'cancellation', 'underwriting', 'insurecore'],
  estMinutes: 12,
  scenario: `A new colleague from banking joins your insurance project. She asks you, in the first stand-up, "what is the difference between a quote, a bind and an issue?" and later
"why is the deductible taken from the first payment?" You realise that testing without the vocabulary means misreading the requirements. These questions use the InsureCore rules as the
reference, so you can verify every answer in the application.`,
  description: `Answer using the rules in the InsureCore requirements. Where the document and your general insurance knowledge differ, the document wins for this app.`,
  questions: [
    {
      q: 'A policy has a 12 month term starting on its **effective date**. A collision happens **exactly on the expiration date**. According to requirement CLM-4, is the loss covered?',
      options: [
        'Yes, the expiration date is the last covered day',
        'No, the loss date must be on or after the effective date and **before** the expiration date',
        'Only if the premium was paid',
        'Yes, but only if the policy is Bound and not In Force',
      ],
      answer: 1,
      why: 'Coverage starts **on** the effective date (included) and ends **at** the expiration date (excluded). A loss on the expiration date is a boundary case worth testing. Payment is a billing question and does not change the date window, and a Bound policy that was never issued is not in force at all.',
    },
    {
      q: 'A customer on a **365 day term** with a premium before fees of **$520.00** asks to cancel with **73 unearned days**. Fees are 25.00 and the surcharge is separate. What is the refund if the **insured** requests it, and if the **carrier** cancels (CAN-3)?',
      options: [
        'Insured 104.00, carrier 93.60',
        'Insured 93.60, carrier 104.00',
        'Both 104.00 plus the 25.00 fee',
        'Both 93.60',
      ],
      answer: 1,
      why: 'Pro-rata refund = 520.00 x 73 / 365 = **104.00**. When the **insured** asks to cancel, a **short-rate penalty** of 10% of that refund applies: 104.00 - 10.40 = **93.60**. A carrier cancellation is pure pro-rata. Fees are never refunded. A short-rate penalty exists because the carrier had costs for writing a policy that the insured left early.',
    },
    {
      q: 'Collision claim, **deductible $500.00**. The Adjuster enters a payment of **$400.00 gross**. What are the deductible applied, the net payment and the deductible left (PAY-2)?',
      options: [
        'Applied 500.00, net -100.00, left 0.00',
        'Applied 400.00, net 0.00, left 100.00',
        'Applied 0.00, net 400.00, left 500.00',
        'Applied 400.00, net 400.00, left 100.00',
      ],
      answer: 1,
      why: 'Deductible applied = the **smaller** of the gross amount (400) and the deductible left (500) = 400. Net = gross - applied = **0.00**. The deductible left is 500 - 400 = **100.00**, taken from the next payment. A negative payment is never possible, and the insured pays the deductible, not the insurer, so it comes off the first payments.',
    },
    {
      q: 'Worked example in the requirements: reserve $7,500, gross payment $6,000 with a $500 deductible, made by an Adjuster. What do Total Paid, Pending and Remaining Reserve show right after the payment?',
      options: [
        'Paid 5,500.00, Pending 0.00, Remaining 2,000.00',
        'Paid 0.00, Pending 5,500.00, Remaining 2,000.00',
        'Paid 0.00, Pending 6,000.00, Remaining 1,500.00',
        'Paid 6,000.00, Pending 0.00, Remaining 1,500.00',
      ],
      answer: 1,
      why: 'Net = 6,000 - 500 = 5,500, which is above the Adjuster limit of 5,000.00, so the payment is **Pending Approval**. A **reserve** is the money set aside for the claim; **paid** counts only payments with status Paid (PAY-5), so Paid stays 0.00. Remaining Reserve = 7,500 - 0 - 5,500 = **2,000.00**. After the Supervisor approves, the 5,500.00 moves to Paid.',
    },
    {
      q: 'A Producer enters **DUI = Yes** on a submission. Another submission has **commercial or ride-share use = Yes**. What happens in each case?',
      options: [
        'DUI: the quote is blocked. Commercial: the bind is blocked',
        'Both can be quoted, both are blocked at bind until an Underwriter approves',
        'DUI: can be quoted, but **Block Bind** until an Underwriter approves. Commercial: **Block Quote**, no quote is possible',
        'Both are blocked at quote and nothing can be done',
      ],
      answer: 2,
      why: 'UWR-3 (DUI) is **Block Bind**: the Producer can quote, request approval, and only an Underwriter can approve before the bind. UWR-4 (commercial use) is **Block Quote**: the risk is not eligible, no price exists until the data is fixed. In order: **quote** (a price), **bind** (the policy is created as Bound), **issue** (it becomes In Force). A Bound policy is not covered until it is issued.',
    },
  ],
  hints: ['Windows start on the effective date and end before the expiration date. Fees are not refunded. The deductible comes from the first payments.'],
  explanation: `Insurance vocabulary maps directly to testable rules:

- **Effective / expiration date**: the coverage window, start included, end excluded.
- **Premium, fee, surcharge**: the premium is the price of the coverage, the policy fee is a flat charge (25.00), the surcharge is a tax-like percentage. Total Cost is the sum. Only the premium part is refunded on cancellation.
- **Pro-rata and short-rate**: pro-rata gives back the unearned days; short-rate (insured-requested) subtracts a penalty.
- **Deductible, reserve, paid, pending**: the deductible is the insured's share, the reserve is the insurer's estimate of what the claim will cost, paid is money actually sent, pending waits for approval.
- **Quote, bind, issue**: price, create the policy (Bound), put it In Force.
- **Block Quote / Block Bind**: the underwriting issue stops the price, or stops the policy.
- **Lapse**: a gap in coverage between a cancellation and a reinstatement; a loss in that gap is not covered (DEL-5, DEL-6).`,
  mistakes: [
    'Assuming a Bound policy is in force. Only an issued policy is In Force and can have a claim (CLM-4).',
    'Refunding the policy fee on cancellation. Fees are never refunded (CAN-3).',
    'Treating Pending as Paid. Total Paid counts only Paid payments.',
    'Confusing Block Quote with Block Bind. One removes the price, the other only the policy.',
  ],
  interview: [
    { q: 'Explain quote, bind and issue in one sentence each.', a: 'Quote: a price for the risk, nothing is committed. Bind: the carrier agrees to cover and the policy is created. Issue: the policy documents and the in-force status are produced. In InsureCore, Bound is created first and Issue sets In Force.' },
    { q: 'What is a reserve and why do testers care?', a: 'The reserve is the insurer\'s estimate of the claim cost. Rules around it (payments cannot exceed it, authority limits apply, a final payment releases the unused part) are rich in boundaries and money calculations.' },
  ],
}
