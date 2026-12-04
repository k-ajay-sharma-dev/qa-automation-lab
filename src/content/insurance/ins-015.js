export default {
  id: 'ins-015',
  category: 'insurance',
  kind: 'quiz',
  title: 'Automation risks in enterprise UIs like InsureCore',
  level: 'INTERMEDIATE',
  tags: ['automation-risks', 'stale-element', 'test-data', 'time', 'roles', 'insurecore'],
  estMinutes: 10,
  scenario: `The first automation sprint on InsureCore ended with a green build on Thursday and a red one on Monday, with no code change. The retrospective list is long: "the ids are huge", "it fails
on the second run", "the menu did not open", "billing tests fail on Mondays". Before the second sprint you sort the risks, so that each has a technique and not just a retry.`,
  description: `Choose the answer that a senior automation engineer would give for InsureCore.`,
  questions: [
    {
      q: 'The ids look like \`SubmissionWizard-PolicyInfoScreen-PolicyInfoDV-info-eff\`. What is the right way to treat them in locators?',
      options: [
        'Avoid them and use absolute XPath, since long ids are fragile',
        'Use them: they follow a stable pattern of screen, section and field. Keep them in page objects and use partial matches only for the part that changes',
        'Use a CSS class instead, because ids are never unique',
        'Ask developers to shorten all ids first',
      ],
      answer: 1,
      why: 'Long is not unstable. Ids built from screen names and data paths are written by the framework and are the **most** stable thing on the page. Absolute XPath breaks with any layout change. Keep every locator in one page object, so a prefix change is edited once.',
    },
    {
      q: 'You pick **Base State** on the Policy Info step, then fill Term and Prior Insurer using elements you found **before** the selection. Intermittent \`StaleElementReferenceException\`. What is the cause and the fix?',
      options: [
        'The server is slow: add Thread.sleep(5000) after each selection',
        'The select re-renders the whole form, so earlier WebElements point at removed nodes. Find elements again after the change, inside an explicit wait',
        'Selenium is not compatible with dropdowns: click the option text instead',
        'The browser cache: clear cookies before every test',
      ],
      answer: 1,
      why: 'Fields wired to refresh re-draw the form, and every element found earlier is replaced. Store **By** locators, locate fresh each time, and wait for the new element. A sleep only hides the race, and the other options are unrelated.',
    },
    {
      q: 'The **Actions** menu and the **Bind Options** menu open **on click**, and each choice (for example Issue Policy) then asks for a confirmation in a dialog with an OK button. Which approach is the most robust?',
      options: [
        'Hover with the Actions class, then click the item immediately',
        'Click the menu, wait until the menu item is visible and clickable, click it, then wait for the dialog and click ConfirmDialog-OK',
        'Execute JavaScript to click the hidden item without opening the menu',
        'Press Enter blindly and hope the dialog is accepted',
      ],
      answer: 1,
      why: 'The menu opens on click, so hover does nothing. Menu items exist in the page only after the menu is open: wait for visibility, then click. The confirmation dialog is another state of the page, so wait for it and click the OK button by its id (\`ConfirmDialog-OK\`). A JavaScript click skips what a real user must do and can pass when the menu is broken.',
    },
    {
      q: 'Your billing test types fixed dates into the expected values (for example a due date of "03/01/2027") and relies on the policies that earlier runs left in the environment. It passes the week it is written and fails later. Which fix is the best?',
      options: [
        'Run the suite only in the week it was written',
        'Add a retry to the test',
        'Make the test control its own state: POST /reset before the test, create the data it needs, and move the billing date with the test clock when time matters',
        'Delete all policies by hand before the build',
      ],
      answer: 2,
      why: 'A test that depends on today\'s date, or on what a previous test left behind, is flaky by design. Reset to known data, create what you need, and use the **clock** to be at the date the rule needs. Retries and manual cleaning hide the dependency, they do not remove it.',
    },
    {
      q: 'A UI test logs in as the **Producer** and expects to find the **Pay** button on a claim file. It is missing, and the test fails. Another day the same suite fails because a "Mystery" defect mode was left active by a previous run. What is the correct conclusion?',
      options: [
        'The application is broken: raise two defects',
        'The Pay button is only for an Adjuster or Claims Supervisor (ROL-5); log in with the right role. Defects and data must be set to a known state (reset) at the start of the test',
        'Disable role checks in the test environment',
        'Ignore the failure, as they are environment problems',
      ],
      answer: 1,
      why: 'Role based visibility is a requirement: a Producer sees a claim read only, so the test used the wrong user. Seeded defects change the behaviour of the application on purpose, so a test must start from a known state (defects off, data reset) and say which defects it wants. Not doing so makes a red build that is neither a product nor a test defect.',
    },
  ],
  hints: ['For each risk ask: what is the stable thing I can rely on, and what state do I control?'],
  explanation: `Enterprise screens are not harder than a shop, they are **stricter**: many roles, many states, dates that matter, and screens that re-draw themselves. The techniques are the same ones you use manually:
know your starting data, know your user, wait for the page to be ready and do not assume the last test left things as you want.

| Risk | What causes it | Technique |
|---|---|---|
| Long ids | Framework-generated names | Use them, keep them in page objects |
| Stale elements | Partial refresh of a form | Store By, find fresh, explicit waits |
| Menus and dialogs | Open on click, confirmation steps | Click, wait for the item, wait for the dialog |
| Time | Billing date, effective date rules | Reset, create data, move the test clock |
| Roles | Buttons depend on who is logged in | Log in as the role the requirement names |
| Seeded defects / shared data | Previous runs change behaviour | Reset to a known state in setup |`,
  mistakes: [
    'Adding Thread.sleep or retries to every flaky step instead of finding the cause.',
    'Using the same user for every test. Roles are part of the behaviour you test.',
    'Relying on data left by a previous test, so the suite fails when run alone or in a different order.',
    'Clicking hidden items with JavaScript. It passes even when the real user cannot reach the menu.',
  ],
  interview: [
    { q: 'How do you make UI tests independent on a shared environment?', a: 'Each test creates the data it needs (through the API if possible), uses unique values, and a reset or cleanup restores a known state. No test depends on the order of the others.' },
    { q: 'How do you handle features that depend on the current date?', a: 'Control the clock if the system offers it; if not, generate dates relative to today in the test data. I always test the boundary days, not only "typical" ones.' },
  ],
}
