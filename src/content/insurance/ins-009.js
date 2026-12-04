export default {
  id: 'ins-009',
  category: 'insurance',
  kind: 'code',
  title: 'Select from a dropdown that re-renders the whole form (stale elements)',
  level: 'ADVANCED',
  tags: ['selenium', 'stale-element', 'select', 'explicit-wait', 'insurecore'],
  estMinutes: 30,
  scenario: `Your automated submission wizard fills the Policy Info step. On Friday it passed; on Monday it fails every second run with
\`StaleElementReferenceException\`. You compare with the manual test: when the tester changes **Base State**, the whole form flickers. The same happens with **Prior Insurer**. The developers confirm:
those two dropdowns are wired to re-draw the entire form so that dependent fields (for example Years with Prior Insurer) can appear. Every WebElement you found before the change now points at an element that no longer exists in the page.`,
  description: `Write the helper class \`PolicyInfoForm\` that survives the partial refresh.

Real ids:
- Base State: \`SubmissionWizard-PolicyInfoScreen-PolicyInfoDV-info-state\`
- Prior Insurer: \`SubmissionWizard-PolicyInfoScreen-PolicyInfoDV-info-priorInsurer\`

**Rules**
- A method \`selectByVisibleText(By locator, String text)\` that **locates the element again every time it is called**, inside an explicit wait.
- Use Selenium's \`Select\` class to choose the option.
- Public methods \`selectBaseState(String)\` and \`selectPriorInsurer(String)\` call it.
- **No** \`WebElement\` fields in the class: store only \`By\` locators and the driver or wait.
- Bonus (recommended): retry once or twice when a \`StaleElementReferenceException\` is thrown.
- No \`Thread.sleep\`.`,
  hints: [
    'Keep By locators, not WebElements. A By is a recipe for finding; a WebElement is a pointer to one particular element that may be gone.',
    'wait.until(driver -> new Select(driver.findElement(locator))) lets the wait run the find again each time it is called.',
    'For the retry: loop up to 3 times and catch StaleElementReferenceException around the whole find-and-select.',
  ],
  language: 'java',
  starterCode: `package com.insurecore.pages;

import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;

public class PolicyInfoForm {

    private final WebDriver driver;

    // Bug: this element is found once and then used after the form re-renders
    private WebElement baseState;

    public PolicyInfoForm(WebDriver driver) {
        this.driver = driver;
        this.baseState = driver.findElement(By.id("SubmissionWizard-PolicyInfoScreen-PolicyInfoDV-info-state"));
    }

    // TODO: By locators for Base State and Prior Insurer
    // TODO: selectByVisibleText(By locator, String text) - find fresh, wait, use Select
    // TODO: selectBaseState(String) and selectPriorInsurer(String)
}
`,
  solution: `package com.insurecore.pages;

import org.openqa.selenium.By;
import org.openqa.selenium.StaleElementReferenceException;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.support.ui.ExpectedConditions;
import org.openqa.selenium.support.ui.Select;
import org.openqa.selenium.support.ui.WebDriverWait;

import java.time.Duration;

public class PolicyInfoForm {

    private static final By BASE_STATE = By.id("SubmissionWizard-PolicyInfoScreen-PolicyInfoDV-info-state");
    private static final By PRIOR_INSURER = By.id("SubmissionWizard-PolicyInfoScreen-PolicyInfoDV-info-priorInsurer");
    private static final int ATTEMPTS = 3;

    private final WebDriver driver;
    private final WebDriverWait wait;

    public PolicyInfoForm(WebDriver driver) {
        this.driver = driver;
        this.wait = new WebDriverWait(driver, Duration.ofSeconds(10));
    }

    public void selectBaseState(String state) {
        selectByVisibleText(BASE_STATE, state);
    }

    public void selectPriorInsurer(String insurer) {
        selectByVisibleText(PRIOR_INSURER, insurer);
    }

    /** Finds the dropdown fresh on every call, so a form re-render cannot leave us with a stale element. */
    private void selectByVisibleText(By locator, String text) {
        for (int attempt = 1; attempt <= ATTEMPTS; attempt++) {
            try {
                wait.until(ExpectedConditions.elementToBeClickable(locator));
                new Select(driver.findElement(locator)).selectByVisibleText(text);
                return;
            } catch (StaleElementReferenceException e) {
                if (attempt == ATTEMPTS) {
                    throw e;
                }
            }
        }
    }
}
`,
  checks: [
    { label: 'Has selectByVisibleText(By, String)', pattern: 'void\\s+selectByVisibleText\\s*\\(\\s*By\\s+\\w+\\s*,\\s*String\\s+\\w+\\s*\\)', hint: 'private void selectByVisibleText(By locator, String text)' },
    { label: 'Uses the Select class', pattern: 'new\\s+Select\\s*\\(', hint: 'new Select(driver.findElement(locator)).selectByVisibleText(text)' },
    { label: 'Waits explicitly', pattern: 'WebDriverWait', hint: 'Wait until the dropdown is clickable again after the refresh' },
    { label: 'Finds the element inside the method using the locator', pattern: 'findElement\\s*\\(\\s*locator\\s*\\)|elementToBeClickable\\s*\\(\\s*locator\\s*\\)|visibilityOfElementLocated\\s*\\(\\s*locator\\s*\\)', hint: 'Use the By parameter, not a stored element' },
    { label: 'No WebElement fields', pattern: '^\\s*(private|public|protected)?\\s*(final\\s+)?WebElement\\s+\\w+\\s*(;|=)', mustNot: true, hint: 'Keep By locators instead of WebElement fields' },
    { label: 'Both real ids are used', pattern: '(?=[\\s\\S]*PolicyInfoDV-info-state)(?=[\\s\\S]*PolicyInfoDV-info-priorInsurer)', hint: 'Base State and Prior Insurer ids from the description' },
    { label: 'Has selectBaseState and selectPriorInsurer', pattern: '(?=[\\s\\S]*void\\s+selectBaseState\\s*\\()(?=[\\s\\S]*void\\s+selectPriorInsurer\\s*\\()', hint: 'Two small public methods that call selectByVisibleText' },
    { label: 'No Thread.sleep', pattern: 'Thread\\.sleep', mustNot: true, hint: 'Wait for a condition instead of sleeping' },
  ],
  explanation: `A \`WebElement\` is not a description of an element, it is a **reference to one particular node** in the page. When the application re-draws the form, the old node is thrown away and a
new one with the same id is created. Your reference now points at nothing and Selenium raises \`StaleElementReferenceException\`.

The fix is to store **how to find** the element (a \`By\`) and look it up **every time you need it**, at the moment you use it. Wrapping the lookup in an explicit wait also covers the short
moment while the form is being re-drawn. The retry loop handles the rare case where the re-render happens between the wait and the click.

For this page it matters in a very practical way: choosing **Base State** re-renders the form, so everything you found before (Term, Effective Date, Payment Plan) is also stale. Re-find them after the selection.

A reviewer looks for By fields instead of WebElement fields, a fresh \`findElement\` inside the method, \`Select\` rather than clicking option tags, and no sleeps.`,
  mistakes: [
    'Keeping a WebElement in a field (or in a PageFactory @FindBy with a cached lookup) on a page that re-renders.',
    'Catching StaleElementReferenceException and ignoring it. Re-find the element and try again, otherwise the value is never selected.',
    'Using Thread.sleep(2000) after the select "to let the page settle". It hides the problem and is still flaky on a slow day.',
    'Using other elements found before the refresh, for example the Term dropdown, after selecting the state. They are stale too.',
  ],
  interview: [
    { q: 'What causes StaleElementReferenceException?', a: 'The element was found, then removed or replaced in the DOM (page navigation or a partial re-render) and you used the old reference. The element on screen may look identical, but the reference points to a deleted node.' },
    { q: 'Is a retry loop on StaleElementReferenceException a good practice?', a: 'A small, bounded retry around find-and-act is acceptable for pages that re-render. It should not be a blanket catch that hides real problems, and it never replaces re-finding the element.' },
    { q: 'How do you recognise in a test report that a stale element is the cause?', a: 'The exception is intermittent, usually follows an action that changes the page (select, refresh) and disappears when you add a pause. The fix is a fresh lookup, not the pause.' },
  ],
}
