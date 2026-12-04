export default {
  id: 'ins-002',
  category: 'insurance',
  kind: 'locator',
  title: 'InsureCore login: the Password field without using the id',
  level: 'BEGINNER',
  tags: ['css', 'attributes', 'login', 'insurecore'],
  estMinutes: 5,
  scenario: `In the code review of your login page object, the senior engineer asks: "What if the framework team renames the screen prefix next
quarter? Can you find the password box in a way that does not depend on the long id?" You do not need a smart trick. The browser gives the
password field two attributes that describe what it **is**, not where it lives.`,
  description: `On the InsureCore login page write a locator for the **Password** input that does **not** use the \`id\` attribute.

**Rules**
- Use another attribute, \`name\` or \`type\`.
- It must match exactly 1 element, the password input.`,
  hints: [
    'Inspect the Password box: besides id it has type and name attributes.',
    "CSS attribute selector: input[name='password'] or input[type='password']",
  ],
  page: 'insurecore/index.html',
  strategy: 'either',
  expected: '#Login-LoginScreen-LoginDV-password',
  expectedCount: 1,
  solution: `CSS:    input[name='password']        (or input[type='password'])
XPath:  //input[@name='password']

Java:
WebElement pwd = driver.findElement(By.cssSelector("input[type='password']"));`,
  explanation: `\`type="password"\` is what makes the browser mask the characters, so it cannot disappear without breaking the product. \`name="password"\` is
what the form posts. Both are meaning-based locators: they survive a change of screen prefix, a layout redesign and a CSS change.

On this page both are unique. On a bigger page (for example an account form with a second password-like field) you would
combine them with the container: \`#LoginScreen-LoginDV input[type='password']\`.

A reviewer looks for a locator that says what the element is, without a position index and without a copied full XPath.`,
  mistakes: [
    "Using input[type='text'] by habit. The password box is type password, so you would find the User Name field.",
    'Using //input[2] or :nth-child. If a field is added, it silently points to the wrong element.',
    'Trusting a locator that matches 2 elements and reading only the first. Always check the count.',
  ],
  interview: [
    { q: 'Why can type="password" be a good locator?', a: 'It describes the element role. Without it the browser would show the text, so developers never remove it. It is stable and readable.' },
    { q: 'How do you check a CSS selector before putting it in code?', a: 'In DevTools Console run document.querySelectorAll("selector").length. I want exactly 1 for a single element.' },
  ],
}
