export default {
  id: 'ins-001',
  category: 'insurance',
  kind: 'locator',
  title: 'InsureCore login: the User Name field by its long id',
  level: 'BEGINNER',
  tags: ['by-id', 'login', 'enterprise-ui', 'insurecore'],
  estMinutes: 5,
  scenario: `Your team has just been given InsureCore PolicyHub, the policy administration system the company bought. You have tested it by hand for a
month. Now the lead wants a smoke test: "log in as the Producer and open an account". The first thing you notice in DevTools is that the ids are
long, like a Guidewire or Duck Creek screen: the screen name, the section name and the field name are all glued together. A junior colleague
says "those ids look generated, let us use XPath with the label text instead". Before you agree, open the page and look.`,
  description: `Open the **InsureCore login page** (\`insurecore/index.html\`), inspect the **User Name** input and write a locator that matches only that input.

**Rules**
- Use the element's \`id\`.
- Your locator must match exactly 1 element.
- Copy the id from DevTools, do not retype it from memory. It is long and one wrong dash fails the test.`,
  hints: [
    'Right-click the User Name box, Inspect, and read the id attribute.',
    'The id starts with Login-LoginScreen-LoginDV- and ends with the field name.',
    'CSS: #Login-LoginScreen-LoginDV-username  (or By.id("Login-LoginScreen-LoginDV-username") in Java)',
  ],
  page: 'insurecore/index.html',
  strategy: 'either',
  expected: '#Login-LoginScreen-LoginDV-username',
  expectedCount: 1,
  solution: `CSS:    #Login-LoginScreen-LoginDV-username
XPath:  //input[@id='Login-LoginScreen-LoginDV-username']

Java (By.id takes the raw id, no #):
WebElement user = driver.findElement(By.id("Login-LoginScreen-LoginDV-username"));
user.sendKeys("agent1");`,
  explanation: `The id is long, but length is not the problem. The question to ask about any id is **"will it change?"** Here the id is built from the
screen (\`Login\`), the container (\`LoginScreen\`), the detail view (\`LoginDV\`) and the field (\`username\`). That pattern is written in the product's
UI framework, so it is the same on every build and in every environment. That makes it **stable**, which is what a locator needs.

Compare with ids such as \`input-8f3a2\` or \`ember123\` that a framework generates at run time: those are the ones to avoid.

A reviewer wants to see: the id copied from DevTools, \`By.id\` (or \`#id\` in CSS) and no XPath that depends on label wording, because the label can be
translated or reworded by a business analyst while the id stays.`,
  mistakes: [
    'Rejecting an id only because it is long. Long and stable is better than short and fragile.',
    'Typing the id by hand and getting a dash or capital letter wrong. Copy it from DevTools.',
    'Writing By.id("#Login-LoginScreen-LoginDV-username"). The # belongs to CSS only.',
  ],
  interview: [
    { q: 'Long enterprise ids: do you trust them?', a: 'I trust them if they follow a readable pattern the product team owns (screen, container, field). I check with the developers or compare two builds. If the pattern changes with every release, I ask for a data-testid instead.' },
    { q: 'How do you decide between By.id and an XPath on the label text?', a: 'By.id when a stable id exists: it is faster and does not break when wording changes. XPath on label text only when nothing stable exists, and then I keep it short and relative.' },
  ],
}
