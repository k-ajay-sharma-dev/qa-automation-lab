export default {
  id: 'ins-004',
  category: 'insurance',
  kind: 'locator',
  title: 'InsureCore login: the locked user in the hint box, by its text',
  level: 'INTERMEDIATE',
  tags: ['xpath', 'text', 'negative-test', 'insurecore'],
  estMinutes: 8,
  scenario: `Requirement ROL-4 says a locked user cannot log in. For your negative test you want the test to **read the user name from the page's own
hint box** instead of hard-coding it, so that the day someone renames the locked user, one place changes. The hint box lists eight <code> elements with
no ids or classes: the only thing that identifies the one you need is its **text**.`,
  description: `On the login page, in the grey hint box, find the \`<code>\` element that shows the user name **locked1**.

**Rules**
- Write an XPath that uses the element's **text**.
- It must match exactly 1 element.
- No position numbers such as \`[8]\`: if someone adds a user above it, the test must still work.`,
  hints: [
    'XPath can test text: //code[text()="..."]',
    "The element is a <code> whose text is exactly locked1: //code[text()='locked1']",
  ],
  page: 'insurecore/index.html',
  strategy: 'xpath',
  expected: '.lg-hint code:nth-of-type(8)',
  expectedCount: 1,
  solution: `XPath:  //code[text()='locked1']
        (also fine: //code[normalize-space()='locked1'])

Java:
String lockedUser = driver.findElement(By.xpath("//code[text()='locked1']")).getText();`,
  explanation: `There is nothing to anchor on except the text, so this is a legitimate case for XPath: CSS cannot select by text content. The text
\`locked1\` appears once, as a <code> element. Naming the tag (\`code\`) keeps the locator precise: on a bigger page the same text could also appear in a
table cell or a message, and \`//*[text()='locked1']\` would match all of them.

\`normalize-space()\` is a safer version when the HTML may add spaces or line breaks around the text.

A reviewer looks for text based XPath (not \`(//code)[8]\`), a tag name, and exact text rather than \`contains()\` unless the text is long.`,
  mistakes: [
    "Writing (//code)[8]. It works today and points to the wrong user the day a user is added.",
    'Using //*[text()="locked1"] without a tag: it can match several kinds of element on a bigger page.',
    'Forgetting the quotes around the text inside the XPath.',
  ],
  interview: [
    { q: 'CSS or XPath for finding an element by its text?', a: 'XPath, because standard CSS cannot match text. Where I can, I prefer a stable attribute, and I use text based XPath only when the text itself is the identity of the element.' },
    { q: 'text() versus contains(text(), ...)?', a: 'text()="x" needs an exact match, which is precise but fails on extra whitespace. contains() is more tolerant but can match more than one element, so I check the count.' },
  ],
}
