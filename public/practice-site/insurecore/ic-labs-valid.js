// Insurance Labs of validation, underwriting triggers, list views, search and automation locators.
;(function () {
  var K = window.ICLabKit, IC = window.IC
  if (!K || !IC) return
  var lower = K.lower
  function user(is) { return function (db, u) { return !!u && u.username === is } }
  function subOf(db, acct) { var l = db.submissions.filter(function (s) { return s.acct === acct && !s.kind && s.status !== 'Withdrawn' }); return l[l.length - 1] || null }
  function dob(years) { var d = new Date(); d.setDate(d.getDate() - 30); return ('0' + (d.getMonth() + 1)).slice(-2) + '/' + ('0' + d.getDate()).slice(-2) + '/' + (d.getFullYear() - years) }
  function issue(s, key) { return !!s && IC.uwIssues(s).some(function (i) { return i.key === key }) }
  var YEAR = new Date().getFullYear()
  var QUAL = 'Qualification: No, No, No. Policy Info: effective tomorrow (default), Payment Plan Monthly, no prior insurer. '
  var NEWACCT = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo']

  window.ICLabs = (window.ICLabs || []).concat([
    {
      id: 'ins-801', group: 'Validation and rules', key: 'INS-801', user: 'agent1', title: 'The account form: every field rule',
      scenario: 'A new account form goes live next week. You are the producer and the tester. For each field with a rule, predict the message, try the bad value, read the real message, and finish with one valid account.',
      why: 'A field rule is tested with one value on each side of the line, and the message has to name the field and the rule (ACC-1 to ACC-3). Messages that say only "invalid" waste the user\'s time and are defects.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>, then Account &gt; New Account.', check: user('agent1') },
        { ask: 'You enter the ZIP code 7870 (four digits). What do you expect?', title: 'Predict: ZIP code', options: ['Accepted', 'An error: the ZIP code must be 5 digits', 'It is padded with a zero'], right: 1, reason: 'A ZIP code is exactly 5 digits (ACC-1). Try 7870, 78701 and 787011.' },
        { ask: 'The phone number 5125550100 has no dashes. What do you expect?', title: 'Predict: phone format', options: ['Accepted', 'An error: the format is 555-555-5555', 'It is formatted automatically'], right: 1, reason: 'Phone is optional, but if given it must be 555-555-5555 (ACC-2).' },
        { ask: 'You leave phone and email empty. What do you expect?', title: 'Predict: optional fields', options: ['Both are required errors', 'No error: both are optional', 'Only email is required'], right: 1, reason: 'Phone and email are optional; only a bad value is rejected (ACC-2). Optional does not mean unvalidated.' },
        { ask: 'You enter the date of birth 05/17/2999. Which message do you expect?', title: 'Predict: a future date of birth', options: ['must be in the format MM/DD/YYYY', 'cannot be in the future', 'Date of Birth is required'], right: 1, reason: 'A well-formed date in the future is refused as "cannot be in the future" (ACC-1). A different message for a different rule is correct.' },
        { title: 'Create a valid account', how: 'Person <b>Nora Quinn</b>, date of birth <code>05/17/1988</code>, <code>12 Elm Street</code>, Austin, TX, ZIP <code>78701</code>, phone <code>512-555-0100</code>, email <code>nora.quinn@example.com</code>.', check: function (db) { return db.accounts.some(function (a) { return a.id > 1004 && lower(a.first) === 'nora' && lower(a.last) === 'quinn' }) } },
        { ask: 'You create Nora Quinn again, typing the name as NORA / quinn with the same date of birth. What do you expect?', title: 'Predict: the duplicate', options: ['A second account is created', 'It is refused: a matching account already exists, and the message names it', 'The existing account is overwritten'], right: 1, reason: 'A second Person account with the same first name, last name and date of birth, in any letter case, is refused (ACC-3).' },
      ],
    },
    {
      id: 'ins-802', group: 'Validation and rules', key: 'INS-802', user: 'agent1', title: 'Underwriting triggers, one by one',
      scenario: 'The underwriting manager wants proof that every trigger fires and that each one is the right kind: stops the quote, or only stops the bind. You use one submission and change it step by step, reading the Risk Analysis step each time.',
      why: 'Seven triggers, two kinds (UWR-1 to UWR-7). A table of trigger against kind is the test design; the boundary values ($75,000, model year 1981, age 18) are the data. One submission reused saves an hour.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: user('agent1') },
        { title: 'Build a clean submission for John Smith', how: 'Account 1001 &gt; New Submission. ' + QUAL + 'State TX. Driver John (license <code>S7654321</code>, 15 years, 0 accidents, 0 violations). Vehicle ' + (YEAR - 5) + ' Honda Civic, cost <code>24000</code>, Commute, <code>12000</code> miles, ZIP <code>78701</code>. Open Risk Analysis: it must say that no issues were found.', check: function (db) { var s = subOf(db, 1001); return !!s && s.data.drivers.length === 1 && s.data.vehicles.length === 1 && IC.uwIssues(s).length === 0 && s.maxStep >= 6 } },
        { ask: 'You answer "prior insurance cancelled" with Yes. Which kind of issue appears?', title: 'Predict: prior cancellation', options: ['Block Quote', 'Block Bind', 'No issue'], right: 1, reason: 'A prior cancellation needs underwriter approval before binding, but the quote is allowed (UWR-5).' },
        { title: 'Set the prior cancellation to Yes', how: 'Qualification &gt; first question <b>Yes</b>. Open Risk Analysis.', check: function (db) { return issue(subOf(db, 1001), 'U7') } },
        { ask: 'A car with cost new of exactly $75,000, then $75,001: which one raises an issue?', title: 'Predict: the cost boundary', options: ['Both', 'Only $75,001', 'Only $75,000'], right: 1, reason: 'The rule is "above $75,000" (UWR-7), so $75,000 is clean and $75,001 is a Block Bind issue.' },
        { title: 'Set the vehicle cost to 75001', how: 'Vehicles &gt; Cost New <code>75001</code>. Open Risk Analysis: there are now two issues.', check: function (db) { var s = subOf(db, 1001); return issue(s, 'U6-v0') && issue(s, 'U7') } },
        { ask: 'You change the model year to 1975. Which kind of issue is added, and can you still quote?', title: 'Predict: the old car', options: ['Block Bind: the quote still works', 'Block Quote: no quote is possible', 'Only a warning'], right: 1, reason: 'A model year before 1981 is not eligible (UWR-6): Block Quote.' },
        { title: 'Set the model year to 1975', how: 'Vehicles &gt; Year <code>1975</code>. Open Risk Analysis and try to continue to the quote.', check: function (db) { return issue(subOf(db, 1001), 'U5-v0') } },
        { ask: 'Which date of birth makes a driver ineligible for binding without approval: 18 years and 1 day old, or 17 years and 364 days old, on the effective date?', title: 'Judge: the age boundary', options: ['18 years and 1 day', '17 years and 364 days', 'Both'], right: 1, reason: 'A driver under 18 on the effective date is a Block Bind issue (UWR-1); 18 is fine. The age is counted on the effective date.' },
      ],
    },
    {
      id: 'ins-803', group: 'Validation and rules', key: 'INS-803', user: 'agent1', title: 'Drivers and vehicles: validation of the wizard',
      scenario: 'The Drivers and Vehicles steps hold the most fields of the wizard, so they hold the most defects. You test each rule with a bad value and a good value, then build a clean submission up to the Coverages step.',
      why: 'Licence number, years licensed, accidents, VIN, year, cost, mileage and ZIP all have a rule (SUB-5, SUB-6). The VIN letters I, O and Q are never valid, and a 16-character VIN is as wrong as a 18-character one.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: user('agent1') },
        { title: 'Start a submission for Maria Gonzalez', how: 'Account 1002 &gt; New Submission. ' + QUAL + 'State CA. Stay on the Drivers step.', check: function (db) { var s = subOf(db, 1002); return !!s && s.maxStep >= 3 } },
        { ask: 'You enter the license number AB123456. What do you expect?', title: 'Predict: the license format', options: ['Accepted', 'An error: one letter followed by 7 digits', 'It is converted'], right: 1, reason: 'A license number is one letter followed by 7 digits (SUB-5): A1234567.' },
        { ask: 'A driver born 15 years ago, then born 16 years and 1 day ago, on the effective date. What do you expect?', title: 'Predict: the minimum age', options: ['Both accepted', 'The first refused (at least 16), the second accepted', 'Both refused'], right: 1, reason: 'A driver must be at least 16 years old on the effective date (SUB-5).' },
        { ask: 'You enter -1 accidents and then 1.5 violations. What do you expect?', title: 'Predict: whole numbers', options: ['Both accepted', 'Both refused: they must be whole numbers of 0 or more', 'Only -1 is refused'], right: 1, reason: 'Accidents and violations are whole numbers of 0 or more (SUB-5). Test negative, decimal and text values.' },
        { title: 'Add the driver', how: 'Add Account Holder (Maria): license <code>G7654321</code>, CA, 15 years licensed, 0 accidents, 0 violations.', check: function (db) { var s = subOf(db, 1002), d = s && s.data.drivers[0]; return !!d && d.lic === 'G7654321' } },
        { ask: 'Which of these VINs is valid? A: 1HGCM82633A0043O2 (a letter O), B: 1HGCM82633A00435 (16 characters), C: 1HGCM82633A004352.', title: 'Predict: the VIN rule', options: ['A', 'B', 'C'], right: 2, reason: 'A VIN is 17 letters and digits and never contains I, O or Q (SUB-6). A is invalid because of the O, B because it has 16 characters.' },
        { title: 'Add the vehicle and reach the Coverages step', how: 'Vehicles: VIN <code>1HGCM82633A004352</code>, ' + (YEAR - 5) + ' Honda Civic, cost <code>24000</code>, Commute, <code>12000</code> miles, ZIP <code>92101</code>. Next to Coverages.', check: function (db) { var s = subOf(db, 1002); return !!s && s.data.vehicles.length >= 1 && s.maxStep >= 5 } },
        { ask: 'You enter the vehicle year 1850 and the mileage 100001. Which messages do you expect?', title: 'Predict: year and mileage', options: ['No messages', 'The year must be between 1900 and next year; the mileage cannot exceed 100,000', 'Only the mileage is refused'], right: 1, reason: 'Year 1900 to next year and mileage up to 100,000 are the limits (SUB-6). Test just inside and just outside each limit.' },
      ],
    },
    {
      id: 'ins-804', group: 'Validation and rules', key: 'INS-804', user: 'agent1', title: 'Many accounts: sorting, paging and selection',
      scenario: 'The agency has grown to nine accounts and the search list now has two pages. You add five test accounts and check how the list behaves: sort, page, select, and the toolbar buttons.',
      why: 'A list view has four things to test: sorting (also of numbers), paging (the last page and the edges), selection (none, one, many) and the toolbar rules (LV-1 to LV-5). Defects hide in the combinations, for example sorted and on page 2.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>.', check: user('agent1') },
        { title: 'Create five accounts', how: 'Account &gt; New Account five times. Use the same address and data, only the last name changes: ' + NEWACCT.join(', ') + ' (first name <code>Test</code>, born <code>01/01/1990</code>, <code>1 Main St</code>, Austin, TX, <code>78701</code>).', check: function (db) { return NEWACCT.every(function (n) { return db.accounts.some(function (a) { return a.id > 1004 && lower(a.last) === lower(n) }) }) } },
        { ask: 'Search Accounts with no criteria. There are 9 accounts and a page holds 8. What does the pager show?', title: 'Predict: paging', options: ['Page 1 of 1', 'Page 1 of 2, with 8 rows; page 2 has 1 row', 'Page 1 of 9'], right: 1, reason: 'Nine rows at 8 per page make two pages (LV-2). Check that Previous is disabled on page 1 and Next on page 2.' },
        { ask: 'You sort by Account # and the numbers are 1001 to 1009 and 1010. Where does 1010 belong?', title: 'Predict: numeric sorting', options: ['Before 1002, as text', 'After 1009, as a number', 'It is excluded'], right: 1, reason: 'Numbers sort numerically (LV-1). A text sort puts 1010 right after 1001.' },
        { ask: 'You sort by name, then go to page 2. Which rows do you expect there?', title: 'Predict: sort and page together', options: ['The last row of the sorted list of all accounts', 'The last row entered', 'The same rows as before'], right: 0, reason: 'The sort applies to all rows before the pages are cut (LV-1, LV-2). A sort that applies only to the visible page is a classic defect.' },
        { ask: 'You tick two accounts and click New Submission. What do you expect?', title: 'Predict: the toolbar rule', options: ['Two submissions are created', 'A message: select only one account', 'The first account is used'], right: 1, reason: 'The button needs exactly one account (LV-4), with its own message for none and for several.' },
        { title: 'Start a submission for one of the new accounts', how: 'Tick exactly one of the new accounts and click <b>New Submission</b>.', check: function (db) { return db.submissions.some(function (s) { return !s.kind && s.acct > 1004 }) } },
      ],
    },
    {
      id: 'ins-805', group: 'Validation and rules', key: 'INS-805', user: 'agent1', title: 'Search skills: find it fast, find it right',
      scenario: 'Users search all day, so the search must be reliable. Use the sample data and check the results of each search: partial, upper and lower case, several criteria, and the quick search box in the top bar.',
      why: 'Search criteria combine with AND, text criteria are "contains" and case-insensitive, and numbers are exact (ACC-4). A tester varies one thing per search and knows the expected count before pressing the button.',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>, then Search &gt; Search Accounts.', check: user('agent1') },
        { ask: 'Search with Last Name <code>mit</code>. What do you expect?', title: 'Predict: contains', options: ['No result: it is not a full name', 'John Smith: last name is a contains search', 'All accounts'], right: 1, reason: 'Last name is a contains search (ACC-4).' },
        { ask: 'Search with Last Name <code>SMITH</code> in capitals. What do you expect?', title: 'Predict: letter case', options: ['No result', 'John Smith: the search ignores letter case', 'An error'], right: 1, reason: 'The search is not case sensitive (ACC-4).' },
        { ask: 'Search with State = CA and Last Name = <code>smith</code> together. What do you expect?', title: 'Predict: two criteria', options: ['John Smith and Maria Gonzalez', 'No result: the criteria combine with AND and nobody is both', 'John Smith'], right: 1, reason: 'All criteria must match (ACC-4). John Smith is in TX and Maria Gonzalez is not a Smith.' },
        { ask: 'Search with Account Number <code>100</code>. What do you expect?', title: 'Predict: the number is exact', options: ['All four accounts: it contains 100', 'No result: the account number is an exact match', 'Account 1001'], right: 1, reason: 'The account number is an exact search (ACC-4), unlike the name.' },
        { title: 'Use the quick search of the top bar', how: 'Type <code>pa0005001</code> (lower case) in the Policy # / Claim # box at the top and press Go or Enter. The policy file opens. Then try <code>CL0007001</code>.', check: function () { return /^#\/(policy|claim)\//.test(location.hash) } },
        { ask: 'You type PA0099999 (no such policy) in the quick search. What do you expect?', title: 'Predict: not found', options: ['A blank page', 'A clear message that no policy or claim was found', 'The first policy opens'], right: 1, reason: 'A search that finds nothing needs a message, never a blank page or a wrong record.' },
      ],
    },
    {
      id: 'ins-806', group: 'Automation tasks', key: 'INS-806', user: 'agent1', title: 'Write stable locators for the screens',
      scenario: 'You are the automation engineer. The team wants the quick search, the policy Actions menu and the confirmation dialog automated. Open the page, look at the real elements in DevTools (F12), and choose the locators that survive a redesign.',
      why: 'A good locator uses an id the developers keep, not a position or a style. The screens of an enterprise system re-render whole sections, so a stored element goes stale: find it again after each action (see the lesson on testing enterprise screens).',
      steps: [
        { title: 'Log in as the Producer', how: 'Log in with <code>agent1</code> and <code>Test@123</code>. Open DevTools with F12.', check: user('agent1') },
        { ask: 'Inspect the quick search box at the top. Which locator is the most stable?', title: 'Choose: the quick search locator', options: ['//div[2]/span/input', '#TabBar-PolicyNumberSearchItem', 'input.input-1'], right: 1, reason: 'The element has a fixed id. A position-based XPath breaks with every layout change, and a generated class is not stable. Check that the id is in the page.' },
        { title: 'Open the policy file', how: 'Open policy <code>PA0005001</code>. In DevTools find the <b>Actions</b> button.', check: function () { return /^#\/policy\/5001/.test(location.hash) } },
        { ask: 'The Actions menu opens on click and shows Change Policy, Renew Policy and Cancel Policy. Which sequence is the right one in Selenium?', title: 'Choose: the menu sequence', options: ['Click #PolicyFile-Actions, wait until #PolicyFile-Actions-Cancel is visible, click it', 'Click #PolicyFile-Actions-Cancel at once: it is in the page', 'Hover over the menu and press Enter'], right: 0, reason: 'The items exist only when the menu is open: click the button, then wait for the item to be visible, then click it. Clicking an item that is not shown fails with an exception.' },
        { ask: 'You click Cancel Policy, fill the form, click Preview Refund and the form redraws. You still hold the WebElement of the Reason field from before. What happens when you use it?', title: 'Explain: the stale element', options: ['It works: the element is the same', 'StaleElementReferenceException: the page part was replaced, so find the element again', 'The text is typed in the new field'], right: 1, reason: 'The application replaces whole sections of the page after an action, so every stored element goes stale. Store the locator, not the element.' },
        { title: 'Open the Cancel Policy confirmation', how: 'On the Cancel Policy page choose source Insured, reason <code>Sold vehicle</code>, today, Preview Refund, then Cancel Policy: a dialog appears. Do <b>not</b> confirm, click Cancel on the dialog.', check: function () { return /^#\/policy\/5001\/cancel/.test(location.hash) } },
        { ask: 'The dialog is a plain element in the page (not a browser alert). Which handling is right?', title: 'Choose: the dialog', options: ['driver.switchTo().alert().accept()', 'Click the dialog button by its id, for example #ConfirmDialog-OK, after waiting for it to be visible', 'Send the Enter key to the body'], right: 1, reason: 'This dialog is HTML, so switchTo().alert() fails with NoAlertPresentException. The native alert of the practice site (alerts.html) is a different thing.' },
        { ask: 'The Validation Results box has the id WebMessageWorksheet. How do you assert that no error is shown?', title: 'Choose: the assertion', options: ['Assert that findElement(#WebMessageWorksheet) does not throw', 'Assert that findElements(#WebMessageWorksheet) is empty (or not displayed)', 'Assert the page title'], right: 1, reason: 'findElement throws when nothing is found; findElements returns an empty list, which is what you assert for "no message".' },
      ],
    },
  ])
})()
