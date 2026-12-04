// Insurance Labs of the Homeowners line of business (HO-3): new business, underwriting, coverage limits and claims.
;(function () {
  var K = window.ICLabKit, IC = window.IC
  if (!K || !IC) return
  function user(is) { return function (db, u) { return !!u && u.username === is } }
  function has(list, fn) { return (list || []).some(fn) }
  function hoSub(db, acct) { var l = db.submissions.filter(function (s) { return s.acct === acct && !s.kind && s.data.product === 'Homeowners' && s.status !== 'Withdrawn' }); return l[l.length - 1] || null }
  function hoPol(db, acct) { var l = db.policies.filter(function (p) { return p.acct === acct && p.data.product === 'Homeowners' }); return l[l.length - 1] || null }
  function hoClaim(db, pred) { var l = db.claims.filter(function (c) { var p = db.policies.filter(function (x) { return x.id === c.pol })[0]; return p && p.data.product === 'Homeowners' && (!pred || pred(c)) }); return l[l.length - 1] || null }
  function issue(s, key) { return !!s && IC.uwIssues(s).some(function (i) { return i.key === key }) }
  var HOME = 'Account 1002 (Maria Gonzalez, California) &gt; New Submission. On <b>Offerings</b> choose <b>Homeowners</b>. Qualification: primary residence <b>Yes</b>, business from the home <b>No</b>, pool or trampoline <b>No</b>. Policy Info: effective tomorrow, term 12 Months, state CA, Payment Plan Monthly. '
  var DWELL = 'Dwelling: year built <code>1998</code>, Frame, <code>2400</code> sq ft, <code>2</code> stories, roof age <code>8</code>, Asphalt roof, replacement cost <code>300000</code>, claims in the last 5 years <code>0</code>. Protection: class <code>5</code>, distance to the fire station <code>3</code>, central alarm <b>Yes</b>, sprinkler <b>No</b>. Coverages: leave the defaults (Coverage A follows the replacement cost, deductible 1000, liability 100000). '

  window.ICLabs = (window.ICLabs || []).concat([
    {
      id: 'ins-1401', group: 'Homeowners', key: 'INS-1401', user: 'agent1', title: 'Quote and issue a home policy',
      scenario: 'Maria Gonzalez bought a house in California and wants homeowners insurance. You are the producer. Build the quote, calculate the premium by hand from the rating rules, and issue the policy.',
      why: 'The home is rated per $1,000 of Coverage A with a chain of factors. A tester calculates the premium by hand and compares: 300 x 3.2 x 1.15 x 0.95 x 0.95 = 996.36, then the fee and the 2.5% surcharge (HO-RAT rules in section 14 of the requirements).',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: user('agent1') },
        { title: 'Start a Homeowners submission', how: HOME + 'Stay on the Dwelling step.', check: function (db) { var s = hoSub(db, 1002); return !!s && s.data.product === 'Homeowners' && s.maxStep >= 2 } },
        { ask: 'The steps of a home submission are named differently from an auto submission. Which steps replace Drivers, Vehicles and Coverages?', title: 'Observe: the wizard steps', options: ['The same names', 'Dwelling, Protection and Coverages', 'Owner, Contents and Limits'], right: 1, reason: 'Each line of business names its own steps. The wizard shell (Offerings, Qualification, Policy Info, Risk Analysis, Quote, Review) is shared.' },
        { title: 'Enter the dwelling and the protection', how: DWELL + 'Go on to the Coverages step.', check: function (db) { var s = hoSub(db, 1002), d = s && s.data.risk && s.data.risk.dwelling; return !!d && d.replacementCost === '300000' && s.maxStep >= 5 } },
        { ask: 'Replacement cost is $300,000. Which Coverage A, and which other structures (B), do you expect?', title: 'Predict: the coverage limits', options: ['A $300,000 and B $30,000 (10% of A)', 'A $300,000 and B $300,000', 'A $240,000 and B $24,000'], right: 0, reason: 'Coverage A follows the replacement cost rounded to the nearest $1,000; B is 10% of A, C 50% and D 20% (read only).' },
        { ask: 'Frame construction (1.15), roof 8 years (0.95), protection class 5 (1.00), alarm (0.95), deductible 1000 (1.00), liability 100000 (1.00), base rate for California 3.2 per $1,000. What premium before fee and surcharge?', title: 'Predict: the premium', options: ['$996.36', '$1,046.27', '$912.00'], right: 0, reason: '300 x 3.2 x 1.15 x 0.95 x 0.95 = 996.36. The $25.00 fee and the 2.5% surcharge ($24.91) are added after: the total is $1,046.27.' },
        { title: 'Quote it', how: 'Risk Analysis must show no issues. Go to the Quote and compare the Total Cost with your hand calculation.', check: function (db) { var s = hoSub(db, 1002); return !!s && !!s.quote } },
        { title: 'Issue the policy', how: 'Policy Review &gt; <b>Bind Options &gt; Issue Policy</b>. The policy number starts with <b>HO</b>.', check: function (db) { var p = hoPol(db, 1002); return !!p && p.status === 'In Force' } },
        { ask: 'Open the policy file. What does it show instead of the Drivers and Vehicles panels of an auto policy?', title: 'Verify: the policy file', options: ['Nothing: it is empty', 'The Location, Dwelling and Protection data and the coverages of the home', 'The same drivers as the account'], right: 1, reason: 'The policy file shows the risk objects of the line: for a home the location, the dwelling and the coverages.' },
      ],
    },
    {
      id: 'ins-1402', group: 'Homeowners', key: 'INS-1402', user: 'agent1', title: 'Underwriting a home: which answer stops what',
      scenario: 'The underwriting manager wants every trigger of the home product proved. You use one submission and change it step by step, reading the Risk Analysis step each time. Some triggers stop the quote, others only stop the bind.',
      why: 'Two kinds of issue, as in auto: Block Quote (not eligible) and Block Bind (needs an underwriter). The boundary values are the data: protection class 10, three claims, ten miles from the fire station (HO-UWR rules).',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: user('agent1') },
        { title: 'Build a clean home submission up to Risk Analysis', how: HOME + DWELL + 'Open Risk Analysis: no issues.', check: function (db) { var s = hoSub(db, 1002); return !!s && s.maxStep >= 6 && IC.uwIssues(s).length === 0 } },
        { ask: 'You change "Is a business operated from the home?" to Yes. Which kind of issue appears?', title: 'Predict: business from home', options: ['Block Bind', 'Block Quote: the risk is not eligible', 'No issue'], right: 1, reason: 'A business run from the home is not eligible for Homeowners: Block Quote.' },
        { title: 'Set business from the home to Yes', how: 'Qualification: business <b>Yes</b>. Open Risk Analysis: the quote is refused.', check: function (db) { return issue(hoSub(db, 1002), 'Q-business') } },
        { ask: 'You set it back to No and answer "swimming pool or trampoline" with Yes. Which kind of issue appears?', title: 'Predict: the pool', options: ['Block Quote', 'Block Bind: the quote works, the bind needs an underwriter', 'No issue'], right: 1, reason: 'A pool or trampoline needs underwriter approval before binding, but the home can be quoted.' },
        { title: 'Set the pool to Yes and business back to No', how: 'Qualification: business <b>No</b>, pool <b>Yes</b>. Open Risk Analysis.', check: function (db) { var s = hoSub(db, 1002); return issue(s, 'Q-pool') && !issue(s, 'Q-business') } },
        { ask: 'Fire protection class 9 and then 10. Which one stops the quote?', title: 'Predict: the class boundary', options: ['Both', 'Only class 10', 'Neither'], right: 1, reason: 'Fire protection class 10 is not eligible (Block Quote); class 9 only has a higher price factor.' },
        { title: 'Set the protection class to 10', how: 'Protection step: class <b>10</b>. Open Risk Analysis.', check: function (db) { return issue(hoSub(db, 1002), 'U-HO1') } },
        { ask: 'The distance to the fire station is 10 miles and then 10.5 miles. Which one needs approval?', title: 'Predict: the distance boundary', options: ['10 miles', '10.5 miles: more than 10 miles', 'Both'], right: 1, reason: 'More than 10 miles from a fire station is a Block Bind issue; exactly 10 is clean.' },
        { title: 'Set the distance to 10.5 miles and class back to 5', how: 'Protection: distance <code>10.5</code>, class <b>5</b>. Open Risk Analysis.', check: function (db) { var s = hoSub(db, 1002); return issue(s, 'U-HO6') && !issue(s, 'U-HO1') } },
      ],
    },
    {
      id: 'ins-1403', group: 'Homeowners', key: 'INS-1403', user: 'agent1', title: 'Coverage A limits and the read-only coverages',
      scenario: 'The home is worth $400,000 to rebuild. The agent may choose a Coverage A between 80% and 125% of that figure, and coverages B, C and D follow from A. You test the boundaries.',
      why: 'Coverage A is bound to the replacement cost by a band (80% to 125%), and B, C and D are percentages of A that the user cannot edit. Check the exact edges and that a change of A changes the three others.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: user('agent1') },
        { title: 'Start a home submission with replacement cost 400000', how: HOME + 'Dwelling: year built <code>2005</code>, Masonry, <code>3000</code> sq ft, <code>2</code> stories, roof age <code>5</code>, Tile roof, replacement cost <code>400000</code>, claims <code>0</code>. Protection: class <code>4</code>, distance <code>2</code>, alarm Yes, sprinkler No. Go to Coverages.', check: function (db) { var s = hoSub(db, 1002), d = s && s.data.risk && s.data.risk.dwelling; return !!d && d.replacementCost === '400000' && s.maxStep >= 5 } },
        { ask: 'With replacement cost $400,000, which Coverage A do you see by default, and what are B, C and D?', title: 'Predict: the defaults', options: ['A 400,000, B 40,000, C 200,000, D 80,000', 'A 400,000, B 400,000, C 400,000, D 400,000', 'A 320,000, B 32,000, C 160,000, D 64,000'], right: 0, reason: 'A follows the replacement cost; B 10%, C 50%, D 20% of A.' },
        { ask: 'Which Coverage A values are accepted: 319,999 / 320,000 / 500,000 / 500,001?', title: 'Predict: the band', options: ['Only 320,000 and 500,000', 'All four', '320,000, 500,000 and 500,001'], right: 0, reason: 'The band is 80% to 125% of the replacement cost: $320,000 to $500,000, both edges included.' },
        { title: 'Set Coverage A to 500000 and quote', how: 'Coverage A <code>500000</code>: accepted, and B, C, D change to 50,000 / 250,000 / 100,000. Then quote.', check: function (db) { var s = hoSub(db, 1002); return !!s && s.data.cov.A === '500000' && !!s.quote } },
        { ask: 'You try Coverage A 510,000 on another quote. What do you expect?', title: 'Predict: above the band', options: ['Accepted', 'An error: Coverage A must be between 80% and 125% of the replacement cost', 'It is cut to 500,000'], right: 1, reason: 'Outside the band the message names the allowed range. Also check that clearing the field restores the suggested value.' },
        { ask: 'Coverage A above $1,000,000 or below $100,000 raises an underwriting issue. Which kind?', title: 'Predict: unusual limits', options: ['Block Quote', 'Block Bind: approval needed', 'No issue'], right: 1, reason: 'An unusual Coverage A needs underwriter approval before binding (HO-UWR).' },
      ],
    },
    {
      id: 'ins-1404', group: 'Homeowners', key: 'INS-1404', user: 'agent1', title: 'A kitchen fire: exposures and a deductible taken once',
      scenario: 'Maria\'s kitchen caught fire. The house is damaged, some of her furniture is lost and she cannot live there for a month. First issue her policy as in the first lab, then file the claim as the adjuster and pay the repair.',
      why: 'One loss creates up to three exposures: Dwelling, Personal Property and Loss of Use. The all-peril deductible is taken once, from the first payment on the first exposure; the other exposures have none (HO-CLM).',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: user('agent1') },
        { title: 'Issue a home policy for Maria', how: HOME + DWELL + 'Quote and <b>Issue Policy</b> (as in lab INS-1401).', check: function (db) { var p = hoPol(db, 1002); return !!p && p.status === 'In Force' } },
        { title: 'Log in as the Adjuster', how: 'Log out and log in as <code>adj1</code>.', check: user('adj1') },
        { ask: 'You file a Fire claim with "personal property also damaged" and "home not livable" both ticked. How many exposures do you expect?', title: 'Predict: the exposures', options: ['One', 'Three: Dwelling Damage (A), Personal Property (C) and Loss of Use (D)', 'Two'], right: 1, reason: 'A fire creates a Dwelling exposure; the two checkboxes add Personal Property and Loss of Use.' },
        { title: 'File the Fire claim', how: 'Claim &gt; New Claim, the new HO policy, loss type <b>Fire</b>, loss date 2 days ago, part of the home <b>Kitchen</b>, tick both boxes, a location and a description of 10+ characters. Finish.', check: function (db) { var c = hoClaim(db, function (x) { return x.lossType === 'Fire' }); return !!c && c.exposures.length === 3 } },
        { ask: 'The deductible of the policy is $1,000. On which exposure is it applied?', title: 'Predict: the deductible', options: ['On each of the three exposures', 'Only on the first exposure, the dwelling: once per loss', 'On the last exposure'], right: 1, reason: 'The all-peril deductible is applied once per loss, on the first exposure.' },
        { title: 'Reserve and pay the repair', how: 'Dwelling exposure &gt; Set Reserve <code>9000</code> (reason Initial estimate). New Payment: payee <code>Fix It Contractors</code>, Partial, gross <code>2500</code>.', check: function (db) { var c = hoClaim(db, function (x) { return x.lossType === 'Fire' }); return !!c && has(c.payments, function (p) { return p.gross === 2500 }) } },
        { ask: 'What is the net of the $2,500 gross payment, and what is a second payment of $1,000 gross?', title: 'Predict: the deductible in the payments', options: ['$2,500 and $1,000', '$1,500 and $1,000: the deductible is used up by the first payment', '$1,500 and $0'], right: 1, reason: 'Net = gross minus the deductible left: 2,500 - 1,000 = 1,500. The next payment has no deductible left.' },
      ],
    },
    {
      id: 'ins-1405', group: 'Homeowners', key: 'INS-1405', user: 'adj1', title: 'A visitor falls on the stairs: the liability claim',
      scenario: 'A guest slipped on the stairs of Maria\'s house and broke an arm. The guest\'s insurer sends a claim. This is not damage to the house but a liability claim, paid under Coverage E.',
      why: 'A liability claim creates a third-party exposure with no deductible, and an injury sends the claim to a supervisor for review (HO-CLM). The data you enter changes the exposure type: Bodily Injury or Property Damage.',
      steps: [
        { title: 'Log in as the Adjuster', how: 'Log in with <code>adj1</code> and <code>Test@123</code>. This lab needs a home policy: first have a producer issue one as in the lab INS-1401 (or use the policy of that lab).', check: user('adj1') },
        { ask: 'You file a Liability claim on a home policy with injuries Yes. Which exposure do you expect, and which deductible?', title: 'Predict: the liability exposure', options: ['Dwelling Damage with the deductible', 'Third-Party Bodily Injury under Coverage E with no deductible', 'Personal Property'], right: 1, reason: 'Liability losses are paid under Coverage E, without a deductible; injuries make it a bodily injury exposure.' },
        { title: 'File the liability claim', how: 'Claim &gt; New Claim on the home policy, loss type <b>Liability</b>, injuries <b>Yes</b>, third party <code>Tom Brown</code>, a loss date 3 days ago, a location and a description. Finish.', check: function (db) { var c = hoClaim(db, function (x) { return x.lossType === 'Liability' }); return !!c && c.exposures.length >= 1 && c.exposures[0].ded === 0 } },
        { ask: 'Which extra happens to a liability claim with injuries?', title: 'Predict: the supervisor', options: ['Nothing', 'It is flagged for Claims Supervisor review and appears in the supervisor queue', 'It is closed at once'], right: 1, reason: 'Injury claims are escalated to a supervisor, as for auto.' },
        { title: 'Set a reserve of 20000 as the Supervisor', how: 'Log in as <code>sup1</code>, open the claim, exposure 1 &gt; Set Reserve <code>20000</code>, reason <code>Medical report received</code>. An Adjuster could not set more than $10,000.', check: function (db) { var c = hoClaim(db, function (x) { return x.lossType === 'Liability' }); return !!c && c.exposures[0].reserve === 20000 } },
      ],
    },
  ])
})()
