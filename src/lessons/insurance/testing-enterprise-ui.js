export default {
  slug: 'testing-enterprise-ui',
  category: 'insurance',
  order: 2,
  title: 'Testing an enterprise UI: long ids, hidden boxes and screens that redraw',
  minutes: 10,
  summary: 'Choose stable locators on a big business screen, wait for hidden or refreshed elements, and keep it all in a page object.',
  manualAnalogy: `By hand you never "find" the User Name box, you look at the screen and type. You also quietly handle three things: you wait for a message to appear, you notice when a form redraws after you pick a state, and you click a menu before you can pick an item. Automation has to be told about each of those, because it does not look at the screen like you do.`,
  body: `## Long ids are fine if they are stable

InsureCore ids look like \`Login-LoginScreen-LoginDV-username\`. They follow one pattern: **screen, section, field**, and on the application screens the field part comes from the data path (\`...-info-eff\`). A generated id such as \`ember123\` changes between builds. A pattern written by the product team does not. Copy the id from DevTools, use \`By.id\`.

When you know a prefix may change but the end names the action, match the end:

\`\`\`java
By next = By.cssSelector("[id\$='-Next']");
\`\`\`

\`$=\` means "ends with". Check in DevTools that it still matches **one** element. When there is nothing stable but the text, use XPath on the text: \`//code[text()='locked1']\`. For a field that has no good id, attributes such as \`name\` or \`type\` describe what it **is**.

## Hidden is not missing

The login error box exists in the page from the start and has the attribute \`hidden\`. Selenium can find it, but it is not displayed. The wait you need is about **visibility**:

\`\`\`java
WebDriverWait wait = new WebDriverWait(driver, Duration.ofSeconds(10));
String text = wait.until(ExpectedConditions.visibilityOfElementLocated(box)).getText();
\`\`\`

Without the wait you read an empty string and the test fails for no visible reason. With \`Thread.sleep\` you wait too long on a good day and not long enough on a bad one.

## Screens that redraw: stale elements

Some fields on the Policy Info step (Base State, Prior Insurer) are wired to **re-render the whole form** when you change them, so a new field can appear. Every \`WebElement\` you found earlier points at a node that is now gone. Selenium reports \`StaleElementReferenceException\`.

Think of it as a photograph versus an address. A \`WebElement\` is a photograph of one element; a \`By\` is the address. When the building is rebuilt, the photograph is useless, the address still works. So:

- store \`By\` locators, not \`WebElement\` fields;
- find the element **again** at the moment you use it;
- wrap the find in an explicit wait; optionally retry a few times on the stale exception.

\`\`\`java
private void pick(By locator, String text) {
    wait.until(ExpectedConditions.elementToBeClickable(locator));
    new Select(driver.findElement(locator)).selectByVisibleText(text);
}
\`\`\`

Selecting a state also stale-ifies the other fields, so never reuse an element you found before the change.

## Menus and dialogs

The Actions and Bind Options menus open **on click**, not on hover, and their items exist only while the menu is open. The sequence is: click the menu, wait for the item to be clickable, click it, then wait for the confirmation dialog and click its OK button. Treat each of them as a new state of the page.

## One place for all of it: the page object

All of this knowledge belongs in one class per screen, so a change is edited once. Locators are \`private final By\`; the public methods are business actions such as \`loginAs(user, pass)\`; the explicit waits live inside them. Tests then read like the manual steps and know nothing about ids. The *Explicit waits* idea is the same as above; if you are new to it, the Selenium section has a full lesson.`,
  keyPoints: [
    'Judge an id by stability, not length. Screen-section-field ids are stable.',
    'A hidden element is present but not visible: wait for visibility.',
    'A WebElement can go stale after a redraw. Keep By locators and find again.',
    'Menus open on click and dialogs are new states: wait before every step.',
    'Put locators and waits in a page object so a change is edited in one place.',
  ],
  mistakes: [
    'Rejecting long ids and using absolute XPath instead. Absolute XPath breaks on any layout change.',
    'Waiting for presence of a hidden element. Wait for visibility.',
    'Using elements found before a redrawing select. Find them again after the change.',
    'Fixing flaky steps with Thread.sleep. Find what you are waiting for and wait for it.',
  ],
  tryIt: `Open http://localhost:5180/practice-site/insurecore/index.html. In DevTools (right-click, Inspect) find the id of the User Name input and run \`document.querySelectorAll("[id$='-submit']").length\` in the Console. Then log in with a wrong password and see how the red box appears: look at its \`hidden\` attribute before and after. Finally, log in as \`agent1\` (password \`Test@123\`), start a new submission, go to Policy Info and watch what changes in the Elements panel when you pick a different Base State.`,
  problems: ['ins-001', 'ins-002', 'ins-003', 'ins-004', 'ins-008', 'ins-009', 'ins-015'],
}
