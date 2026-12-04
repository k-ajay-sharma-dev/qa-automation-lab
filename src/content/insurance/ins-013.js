export default {
  id: 'ins-013',
  category: 'insurance',
  kind: 'quiz',
  title: 'Test design from the requirements: boundaries and equivalence classes',
  level: 'BEGINNER',
  tags: ['test-design', 'boundary-value', 'equivalence-partitioning', 'requirements', 'insurecore'],
  estMinutes: 10,
  scenario: `You receive the InsureCore requirements document on Monday and the first build on Friday. Your manager wants the list of test cases **before** you touch the application, so that
the review of the document and the review of the tests happen together. You pick four rules that look simple and ask: "which values would I really test?"`,
  description: `Use the InsureCore requirements (\`requirements.html\`) to answer. Think like a test designer: where does the rule change from allowed to refused?`,
  questions: [
    {
      q: 'Requirement **SUB-2**: the Effective Date is required, in MM/DD/YYYY, **not in the past** and **not more than 60 days in the future**. Today is day 0. Which set of dates tests **both boundaries** of the valid range?',
      options: [
        'Day -1, day 0, day 30, day 60, day 61',
        'Day 0, day 30, day 60',
        'Day 1, day 59, day 100',
        'Day -30, day 30, day 90',
      ],
      answer: 0,
      why: 'The valid range is day 0 to day 60. The boundary pairs are **-1 / 0** (not in the past) and **60 / 61** (not more than 60 days ahead). The mid value 30 represents the valid class. "Day 0, 30, 60" never tries an invalid value, "1, 59, 100" misses both boundaries, and "-30, 30, 90" tests far inside each invalid class and would miss an off by one defect.',
    },
    {
      q: 'Requirement **SUB-5**: the driver must be **16 or older on the effective date**. Which driver is the best test of the **boundary**?',
      options: [
        'A driver born 30 years before the effective date',
        'A driver who turns 16 exactly on the effective date (accepted) and one who turns 16 the day after (refused)',
        'A driver aged 10 and a driver aged 20',
        'A driver aged 18, because the Underwriter rule uses 18',
      ],
      answer: 1,
      why: 'The age is measured **on the effective date**, so the boundary is the 16th birthday: a driver whose birthday is the effective date is accepted, and one whose birthday is the next day is refused. The rule about 18 (UWR-1, Block Bind) is a different boundary and needs its own pair (17 and 18). Ages far from the boundary prove very little.',
    },
    {
      q: 'Requirement **PAY-4**: an Adjuster pays "up to and including" $5,000.00 on the **net** amount; above that the payment is Pending Approval. Developers often write the check wrongly as "less than" 5000. Which pair of net amounts **finds that defect**?',
      options: [
        '4,999.00 and 5,001.00',
        '1,000.00 and 10,000.00',
        '5,000.00 and 5,000.01',
        '5,000.01 and 5,000.02',
      ],
      answer: 2,
      why: 'With "less than 5000" the amount **5,000.00** is wrongly sent to approval. Only a test **on** the limit shows it. 5,000.01 shows the other side. 4,999.00 and 5,001.00 pass with both versions of the code, and so do the others.',
    },
    {
      q: 'Requirement **PMT-2**: Cash above **$1,000.00** is refused; PMT-1 requires an amount above 0. How many equivalence classes does the **Cash amount** have, and which values cover the boundaries?',
      options: [
        'Two classes; test 1,000.00 only',
        'Three classes (0 or less: invalid, 0.01 to 1,000.00: accepted, above 1,000.00: refused); test 0.00, 0.01, 1,000.00 and 1,000.01',
        'Three classes; test 500, 2,000 and 100,000',
        'One class, because every amount is a number',
      ],
      answer: 1,
      why: 'Equivalence classes group values that the system must treat the same way: not valid (0 or less), accepted (0.01 to 1,000.00) and refused (above 1,000.00). Each class needs a value, and each of the two boundaries needs a value on each side. 500, 2,000 and 100,000 cover the classes but not the boundaries, where defects hide.',
    },
  ],
  hints: ['Valid range first, then the pair of values on each side of every limit.'],
  explanation: `Boundary value analysis and equivalence partitioning are two halves of the same habit. **Partition** the input into groups the system must treat the same (valid, too early, too late).
Then pick **one representative** from each group and the **values on each side of every boundary**, because that is where "less than" is confused with "less than or equal".

Every one of these rules was in the requirements before the code existed. A tester who writes the boundary list during document review finds the unclear ones early: is "60 days" counted from today or from midnight? Is age 16 "completed" on the birthday? Those are questions for the analyst, and each is cheaper to ask now than after a defect.`,
  mistakes: [
    'Testing only the middle of a range ("30 days from now looks fine").',
    'Testing one side of the boundary. A defect on 5,000.00 is only found by a test **on** 5,000.00.',
    'Forgetting that one rule can have several boundaries (age 16 for the driver, age 18 for underwriting).',
  ],
  interview: [
    { q: 'What is the difference between equivalence partitioning and boundary value analysis?', a: 'Partitioning reduces the number of tests by grouping inputs that behave the same. Boundary analysis then picks the values at the edges of those groups, where off by one defects live. Used together you get few tests with high defect-finding value.' },
    { q: 'How many tests for the range 1 to 100?', a: 'Typically 0, 1, 2, 99, 100, 101 plus one value from the middle, depending on whether you apply two or three value boundary analysis. The point is both sides of each edge.' },
  ],
}
