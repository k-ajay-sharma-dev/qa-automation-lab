export default {
  id: 'ins-003',
  category: 'insurance',
  kind: 'locator',
  title: 'InsureCore login: the Log In button with a partial-id selector',
  level: 'INTERMEDIATE',
  tags: ['css', 'partial-match', 'attribute-ends-with', 'insurecore'],
  estMinutes: 8,
  scenario: `InsureCore is delivered by the vendor in several configurations: the same screen can be called \`Login\` in one release and \`LoginPage\` in
another. In an earlier project your tests broke on exactly this kind of prefix change. The team decides: "locators for buttons must match the
**ending** of the id, the part that names the action". On the login page the button id ends with \`-submit\`.`,
  description: `Write a CSS selector for the **Log In** button that matches the **end** of its id instead of the full id.

**Rules**
- Use an attribute selector with \`$=\` (ends with).
- It must match exactly 1 element, the Log In button.
- The selector must still work if the part before \`-submit\` changes.`,
  hints: [
    "CSS has three useful id matchers: [id^='start'], [id$='end'] and [id*='middle'].",
    "[id$='-submit']  you can add the tag: button[id$='-submit']",
  ],
  page: 'insurecore/index.html',
  strategy: 'css',
  expected: '#Login-LoginScreen-LoginDV-submit',
  expectedCount: 1,
  solution: `CSS:   button[id$='-submit']

Java:
WebElement login = driver.findElement(By.cssSelector("button[id$='-submit']"));
login.click();`,
  explanation: `\`$=\` means "the attribute value **ends with**". The id here is \`Login-LoginScreen-LoginDV-submit\`; the suffix \`-submit\` is the part that
describes the action, so it is the part we trust. The prefix describes where the button lives, which is the part that may change.

Use partial matching carefully: the suffix must be unique on the page. On the main InsureCore screens many ids end with \`-Next\` or \`-OK\`, so there you
combine the pattern with a container or a more complete suffix. Always count the matches in DevTools.

A reviewer looks for the right operator (\`$=\`, not \`^=\` or \`*=\`), a tag name to make the intent clear, and a check that exactly 1 element matches.`,
  mistakes: [
    "Using [id*='submit'] which matches anything containing submit. It works today and breaks when a second submit button appears.",
    "Writing [id$=submit] without quotes. Hyphens in the value need quotes in CSS.",
    'Mixing up ^= (starts with) and $= (ends with).',
  ],
  interview: [
    { q: 'When would you not use a partial id selector?', a: 'When the full id is stable and the page is small, the full id is more readable. Partial matching is for the part of the id that you know changes, such as a generated prefix.' },
    { q: 'What is the risk of *= ?', a: 'It matches too much. A later screen with another element that contains the text silently adds a second match and the test clicks the wrong one.' },
  ],
}
