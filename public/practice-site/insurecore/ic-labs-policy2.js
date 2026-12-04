// Insurance Labs of policy rating edge cases: fleets, several drivers, accidents, new drivers, options, short terms.
;(function () {
  var K = window.ICLabKit, IC = window.IC
  if (!K || !IC) return
  function user(is) { return function (db, u) { return !!u && u.username === is } }
  function subOf(db, acct) { var l = db.submissions.filter(function (s) { return s.acct === acct && !s.kind && s.status !== 'Withdrawn' }); return l[l.length - 1] || null }
  // a date of birth that makes the driver exactly this many years old tomorrow, minus 30 days of margin
  function dob(years) { var d = new Date(); d.setDate(d.getDate() - 30); return ('0' + (d.getMonth() + 1)).slice(-2) + '/' + ('0' + d.getDate()).slice(-2) + '/' + (d.getFullYear() - years) }
  var YEAR = new Date().getFullYear()
  var QUAL = 'Qualification: No, No, No. Policy Info: effective tomorrow (default), Payment Plan Monthly, no prior insurer. '
  function veh(n, usage, miles) { return 'a ' + (YEAR - 5) + ' Honda Civic, cost <code>24000</code>, usage ' + usage + ', <code>' + miles + '</code> miles'.replace('miles', 'miles') + (n ? '' : '') }

  window.ICLabs = (window.ICLabs || []).concat([
    {
      id: 'ins-701', group: 'Policy edge cases', key: 'INS-701', user: 'agent1', title: 'A delivery company: three vans on one policy',
      scenario: 'Acme Logistics LLC (account 1004, Florida) wants three delivery vans on one policy. You are the producer. A company account has no date of birth and the vans are used for business, so check what changes in the screens and in the price.',
      why: 'Three or more vehicles earn a bigger multi-car discount, and business use costs more than commuting. A tester checks that the account type changes the screens, and that each rate factor is applied once and only once (RAT-2 to RAT-7).',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: user('agent1') },
        { ask: 'Open account 1004. Which fields are shown for a Company account that a Person account has?', title: 'Predict: company versus person', options: ['First name, last name and date of birth', 'Company Name instead of first name, last name and date of birth', 'No name at all'], right: 1, reason: 'A Company account shows Company Name; person-only fields are hidden (ACC-1).' },
        { title: 'Start the submission for Acme', how: 'Account 1004 &gt; New Submission. ' + QUAL + 'State FL.', check: function (db) { var s = subOf(db, 1004); return !!s && s.data.info.state === 'FL' && s.maxStep >= 2 } },
        { title: 'Add a driver and three vans', how: 'Add Account Holder is not possible for a company, so add a driver by hand: Carlos Ruiz, born <code>' + dob(40) + '</code>, license <code>R1234567</code>, FL, 12 years, 0 accidents, 0 violations. Add <b>three</b> vehicles with usage <b>Business</b>: ' + (YEAR - 5) + ' Ford Transit, cost <code>35000</code>, <code>20000</code> miles, ZIP <code>33101</code>, VINs <code>1FTBW2CM5GKA00001</code>, <code>1FTBW2CM5GKA00002</code>, <code>1FTBW2CM5GKA00003</code>.', check: function (db) { var s = subOf(db, 1004); return !!s && s.data.vehicles.length === 3 && s.data.drivers.length >= 1 && s.data.vehicles.every(function (v) { return v.usage === 'Business' }) } },
        { ask: 'With three vehicles, which multi-car discount do you expect?', title: 'Predict: the discount', options: ['5%', '10%', '15%'], right: 1, reason: 'Two vehicles get 5%; three or more get 10% (RAT-7).' },
        { ask: 'The vans are driven 20,000 miles a year for business. Which usage factor and mileage factor apply?', title: 'Predict: usage and mileage', options: ['Business 1.2 and mileage 1.15', 'Business 1.0 and mileage 1.0', 'Business 1.2 and mileage 1.0'], right: 0, reason: 'Business use is 1.2; above 15,000 miles the mileage factor is 1.15 (RAT-3).' },
        { title: 'Quote it', how: 'Go to the Quote. Check the discount line and each van\'s total.', check: function (db) { var s = subOf(db, 1004); return !!s && !!s.quote && s.quote.discPct === 0.1 } },
      ],
    },
    {
      id: 'ins-702', group: 'Policy edge cases', key: 'INS-702', user: 'agent1', title: 'Two drivers: which one sets the price?',
      scenario: 'Priya Patel (account 1003, New York) wants to add her 22-year-old son to the policy. You are the producer. The quote uses one driver factor for the whole policy: find out which one.',
      why: 'The policy is rated on its highest-risk driver (RAT-4), not on the first one and not on an average. Adding a driver in a different order is the quickest check for that defect.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: user('agent1') },
        { title: 'Start the submission with Priya as the first driver', how: 'Account 1003 &gt; New Submission. ' + QUAL + 'State NY. Add Account Holder (Priya, born 1958 - leave the prefilled data), license <code>P1234567</code>, 30 years, 0 accidents, 0 violations. Vehicle: ' + (YEAR - 5) + ' Honda Civic, cost <code>24000</code>, Commute, <code>12000</code> miles, ZIP <code>10001</code>.', check: function (db) { var s = subOf(db, 1003); return !!s && s.data.drivers.length >= 1 && s.data.vehicles.length >= 1 } },
        { ask: 'Priya is 68. With only her on the policy, which driver factor do you expect?', title: 'Predict: one driver', options: ['1.00', '1.15', '1.45'], right: 1, reason: 'Drivers aged 65 and over have the factor 1.15 (RAT-4).' },
        { title: 'Add the son as a second driver', how: 'Drivers &gt; Add Driver: Leo Patel, born <code>' + dob(22) + '</code>, license <code>L7654321</code>, NY, 4 years licensed, 0 accidents, 0 violations.', check: function (db) { var s = subOf(db, 1003); return !!s && s.data.drivers.length === 2 && s.data.drivers.some(function (d) { return d.dob === dob(22) }) } },
        { ask: 'Priya (68) and Leo (22) are both on the policy. Which factor does the quote use?', title: 'Predict: two drivers', options: ['1.15, the first driver', '1.45, the highest-risk driver', 'About 1.30, the average'], right: 1, reason: 'The highest factor of all drivers is used (RAT-4): the under-25 factor 1.45.' },
        { title: 'Quote it', how: 'Go to the Quote and read the lines <b>Driver factor</b> and <b>Highest-risk driver</b>.', check: function (db) { var s = subOf(db, 1003); return !!s && !!s.quote && s.quote.factor === 1.45 } },
        { ask: 'The quote names the rated driver. Who should it be?', title: 'Verify: the rated driver', options: ['Priya Patel', 'Leo Patel', 'Both'], right: 1, reason: 'The rated driver is the one with the highest factor: Leo (RAT-4). If the quote names Priya while using 1.45, the display is wrong.' },
      ],
    },
    {
      id: 'ins-703', group: 'Policy edge cases', key: 'INS-703', user: 'agent1', title: 'Accidents and violations on the driving record',
      scenario: 'Maria Gonzalez (account 1002, California) has two at-fault accidents and one violation in the last three years. You are the producer. Add them one by one, see how the factor grows and where the system stops quoting.',
      why: 'Each accident adds 0.20 and each violation 0.10 to the driver factor, and a third accident makes the risk ineligible (RAT-4, UWR-2). The boundary from two to three accidents is where Block Quote starts.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: user('agent1') },
        { title: 'Start the submission with the record', how: 'Account 1002 &gt; New Submission. ' + QUAL + 'State CA. Add Account Holder (Maria), license <code>G7654321</code>, 15 years licensed, <b>2</b> accidents, <b>1</b> violation. Vehicle: ' + (YEAR - 5) + ' Honda Civic, cost <code>24000</code>, Commute, <code>12000</code> miles, ZIP <code>92101</code>.', check: function (db) { var s = subOf(db, 1002), d = s && s.data.drivers[0]; return !!d && String(d.accidents) === '2' && String(d.violations) === '1' && s.data.vehicles.length >= 1 } },
        { ask: 'Maria is 36 with 15 years licensed, 2 accidents and 1 violation. Which driver factor do you expect?', title: 'Predict: the factor', options: ['1.30', '1.50', '1.70'], right: 1, reason: '1.00 + 2 x 0.20 + 1 x 0.10 = 1.50 (RAT-4).' },
        { title: 'Quote it and read the factor', how: 'Quote the submission and compare the <b>Driver factor</b> line.', check: function (db) { var s = subOf(db, 1002); return !!s && !!s.quote && s.quote.factor === 1.5 } },
        { ask: 'You change the accidents to 3. What do you expect on the Risk Analysis step?', title: 'Predict: three accidents', options: ['The factor becomes 1.70 and the quote works', 'A Block Quote issue: the risk is not eligible', 'An approval request'], right: 1, reason: 'A driver with 3 or more at-fault accidents is not eligible: Block Quote (UWR-2).' },
        { title: 'Set the accidents to 3', how: 'Go back to Drivers, set accidents to <code>3</code>, and open Risk Analysis. The quote must be refused.', check: function (db) { var s = subOf(db, 1002), d = s && s.data.drivers[0]; return !!d && String(d.accidents) === '3' && !s.quote } },
      ],
    },
    {
      id: 'ins-704', group: 'Policy edge cases', key: 'INS-704', user: 'agent1', title: 'A new driver: the three-year licence boundary',
      scenario: 'Maria\'s cousin Elena (account 1002 again, as an extra driver) got her licence 2 years ago. The rule charges 10% more for drivers licensed less than 3 years. You test the boundary with 2 years and 3 years.',
      why: 'A "less than 3 years" rule has its edge between 2 and 3 years, and a classic defect is an off-by-one (less than or equal). Two quotes that differ only by one field prove which side of the line each value is on (RAT-4).',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: user('agent1') },
        { title: 'Start the submission with 2 years licensed', how: 'Account 1002 &gt; New Submission. ' + QUAL + 'State CA. Add Account Holder (Maria), license <code>G7654321</code>, <b>2</b> years licensed, 0 accidents, 0 violations. Vehicle: ' + (YEAR - 5) + ' Honda Civic, cost <code>24000</code>, Commute, <code>12000</code> miles, ZIP <code>92101</code>. Quote.', check: function (db) { var s = subOf(db, 1002), d = s && s.data.drivers[0]; return !!d && String(d.yrs) === '2' && !!s.quote } },
        { ask: 'With 2 years licensed and no accidents, which driver factor do you expect?', title: 'Predict: 2 years', options: ['1.00', '1.10', '1.45'], right: 1, reason: 'Less than 3 years licensed multiplies the factor by 1.10 (RAT-4).' },
        { title: 'Change to 3 years licensed and quote again', how: 'Go back to Drivers, set years licensed to <code>3</code>, and quote again.', check: function (db) { var s = subOf(db, 1002), d = s && s.data.drivers[0]; return !!d && String(d.yrs) === '3' && !!s.quote } },
        { ask: 'With exactly 3 years licensed, which factor do you expect?', title: 'Predict: 3 years', options: ['1.00: three years is not less than three', '1.10 still', '1.45'], right: 0, reason: 'The surcharge applies only below 3 years (RAT-4). If 3 years still shows 1.10, the boundary is wrong.' },
        { ask: 'You found 3 years still shows 1.10. What is the best title for your defect report?', title: 'Write: the defect title', options: ['Rating is wrong', 'Driver factor surcharge for new drivers is applied at exactly 3 years licensed; it should apply only below 3 years', 'Quote page is broken'], right: 1, reason: 'A good title says where, what happens and what should happen, with the exact boundary value.' },
      ],
    },
    {
      id: 'ins-705', group: 'Policy edge cases', key: 'INS-705', user: 'agent1', title: 'Optional coverages: are they priced per car?',
      scenario: 'Priya wants uninsured motorist, rental reimbursement and roadside assistance on both of her cars. You are the producer. The add-ons have fixed prices, but are they charged once per policy or once per vehicle?',
      why: 'Fixed-price options are charged per vehicle: 45.00 + 30.00 + 18.00 = 93.00 each, so two cars pay 186.00 before the multi-car discount (RAT-6, RAT-7). A tester checks both the quantity and the order in which the discount, the fee and the surcharge are applied.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: user('agent1') },
        { title: 'Start the submission with two cars', how: 'Account 1003 &gt; New Submission. ' + QUAL + 'State NY. Add Account Holder (Priya), license <code>P1234567</code>, 30 years, 0 accidents, 0 violations. Two ' + (YEAR - 5) + ' Honda Civics, cost <code>24000</code>, Commute, <code>12000</code> miles, ZIP <code>10001</code>, VINs <code>1HGCM82633A004352</code> and <code>1HGCM82633A004353</code>.', check: function (db) { var s = subOf(db, 1003); return !!s && s.data.vehicles.length === 2 } },
        { ask: 'You tick all three options on a 12 month policy. How much do the add-ons cost in total for the two cars, before any discount?', title: 'Predict: the add-ons', options: ['$93.00 once for the policy', '$186.00: $93.00 for each car', '$279.00'], right: 1, reason: 'Each option is charged per vehicle: 45 + 30 + 18 = 93.00 per car (RAT-6).' },
        { title: 'Tick the three options and quote', how: 'Coverages: tick <b>Uninsured Motorist</b>, <b>Rental Reimbursement</b> and <b>Roadside Assistance</b>. Quote.', check: function (db) { var s = subOf(db, 1003); return !!s && s.data.cov.um === true && s.data.cov.rental === true && s.data.cov.roadside === true && !!s.quote } },
        { ask: 'Does the 5% multi-car discount apply to the add-ons too?', title: 'Predict: the discount base', options: ['No, only to liability, collision and comprehensive', 'Yes, to the whole vehicle premium including the add-ons', 'Only to uninsured motorist'], right: 1, reason: 'The multi-car discount is taken from the whole vehicle premium, add-ons included, before the fee and the surcharge (RAT-7). Check the discount line against your calculation.' },
      ],
    },
    {
      id: 'ins-706', group: 'Policy edge cases', key: 'INS-706', user: 'agent1', title: 'A six-month term',
      scenario: 'John Smith (account 1001, Texas) wants a six-month policy for a car he will sell in the summer. You are the producer. Compare what changes: the premium, the add-ons and the end date.',
      why: 'A six-month term halves the vehicle premium and the fixed-price options, but the policy fee stays at $25.00, and the expiration moves to six months (RAT-1, RAT-6, RAT-8, SUB-2). Rules that scale and rules that do not are classic places for rounding defects.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: user('agent1') },
        { title: 'Start the submission with a 6 month term', how: 'Account 1001 &gt; New Submission. Qualification No, No, No. Policy Info: effective tomorrow, term <b>6 Months</b>, state TX. Driver John (license <code>S7654321</code>, 15 years, 0 accidents, 0 violations). Vehicle: ' + (YEAR - 5) + ' Honda Civic, cost <code>24000</code>, Commute, <code>12000</code> miles, ZIP <code>78701</code>. Tick Roadside Assistance.', check: function (db) { var s = subOf(db, 1001); return !!s && s.data.info.term === '6 Months' && s.data.cov.roadside === true && s.data.vehicles.length >= 1 } },
        { ask: 'On a 6 month term, what does Roadside Assistance cost for the one car (the price is $18.00 for 12 months)?', title: 'Predict: the add-on', options: ['$18.00', '$9.00', '$36.00'], right: 1, reason: 'Fixed-price options are scaled by the term factor 0.5 (RAT-1, RAT-6).' },
        { ask: 'And the policy fee, $25.00 on a 12 month policy?', title: 'Predict: the fee', options: ['$12.50', '$25.00: the fee does not depend on the term', '$50.00'], right: 1, reason: 'The policy fee is a flat $25.00 (RAT-8).' },
        { title: 'Quote and check', how: 'Quote the submission. Compare the add-on line, the fee and the surcharge (2.5% of the premium).', check: function (db) { var s = subOf(db, 1001); return !!s && !!s.quote } },
        { ask: 'Open Policy Review. The effective date is tomorrow. When does the policy expire?', title: 'Verify: the end date', options: ['Twelve months after tomorrow', 'Six months after tomorrow', 'Tomorrow'], right: 1, reason: 'The expiration date is the effective date plus the term (SUB-2).' },
      ],
    },
  ])
})()
