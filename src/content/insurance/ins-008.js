export default {
  id: 'ins-008',
  category: 'insurance',
  kind: 'code',
  title: 'LoginPage page object for InsureCore (with a hidden error box)',
  level: 'INTERMEDIATE',
  tags: ['selenium', 'page-object', 'explicit-wait', 'insurecore'],
  estMinutes: 25,
  scenario: `Your framework is growing: seven tests now start with the same five lines of login code, and when the vendor changed a field id last month, you edited seven files.
The lead asks for a **page object**: one class that knows the login screen, so tests say \`loginPage.loginAs("agent1", "Test@123")\` and never see a locator.
There is one trap in this page: the red error box exists in the HTML from the start but is **hidden**. It only becomes visible after a failed login.`,
  description: `Write the \`LoginPage\` class for the InsureCore login page.

Real ids on the page:
- User Name: \`Login-LoginScreen-LoginDV-username\`
- Password: \`Login-LoginScreen-LoginDV-password\`
- Log In button: \`Login-LoginScreen-LoginDV-submit\`
- Error box (starts hidden): \`LoginScreen-LoginDV-ErrorMsg\`

**Rules**
- Locators are \`private final By\` fields, using the ids above.
- The constructor takes a \`WebDriver\`.
- Methods: \`enterUsername(String)\`, \`enterPassword(String)\`, \`clickLogin()\`, \`loginAs(String, String)\` returning \`void\`, and \`getErrorMessage()\` returning \`String\`.
- \`getErrorMessage()\` must **wait explicitly** until the error box is visible, then return its text.
- No \`Thread.sleep\`.`,
  hints: [
    'Fields: private final By usernameInput = By.id("Login-LoginScreen-LoginDV-username");',
    'A hidden element is present in the DOM but not displayed. Wait for visibility, not presence.',
    'new WebDriverWait(driver, Duration.ofSeconds(10)).until(ExpectedConditions.visibilityOfElementLocated(errorBox)).getText()',
  ],
  language: 'java',
  starterCode: `package com.insurecore.pages;

import org.openqa.selenium.WebDriver;

public class LoginPage {

    // TODO: private final By locators for username, password, submit and the error box

    // TODO: constructor that takes a WebDriver

    // TODO: enterUsername, enterPassword, clickLogin

    // TODO: loginAs(user, pass) that uses the three methods above

    // TODO: getErrorMessage() - the box starts hidden, so wait until it is visible
}
`,
  solution: `package com.insurecore.pages;

import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.support.ui.ExpectedConditions;
import org.openqa.selenium.support.ui.WebDriverWait;

import java.time.Duration;

public class LoginPage {

    private final By usernameInput = By.id("Login-LoginScreen-LoginDV-username");
    private final By passwordInput = By.id("Login-LoginScreen-LoginDV-password");
    private final By loginButton = By.id("Login-LoginScreen-LoginDV-submit");
    private final By errorBox = By.id("LoginScreen-LoginDV-ErrorMsg");

    private final WebDriver driver;
    private final WebDriverWait wait;

    public LoginPage(WebDriver driver) {
        this.driver = driver;
        this.wait = new WebDriverWait(driver, Duration.ofSeconds(10));
    }

    public void enterUsername(String username) {
        driver.findElement(usernameInput).clear();
        driver.findElement(usernameInput).sendKeys(username);
    }

    public void enterPassword(String password) {
        driver.findElement(passwordInput).clear();
        driver.findElement(passwordInput).sendKeys(password);
    }

    public void clickLogin() {
        driver.findElement(loginButton).click();
    }

    public void loginAs(String username, String password) {
        enterUsername(username);
        enterPassword(password);
        clickLogin();
    }

    public String getErrorMessage() {
        return wait.until(ExpectedConditions.visibilityOfElementLocated(errorBox)).getText();
    }
}
`,
  checks: [
    { label: 'Locators are private final By fields', pattern: 'private\\s+final\\s+By\\s+\\w+\\s*=\\s*By\\.(id|cssSelector)\\(', hint: 'private final By usernameInput = By.id("...");' },
    { label: 'Uses the real username, password and submit ids', pattern: '(?=[\\s\\S]*Login-LoginScreen-LoginDV-username)(?=[\\s\\S]*Login-LoginScreen-LoginDV-password)(?=[\\s\\S]*Login-LoginScreen-LoginDV-submit)', hint: 'Copy the ids from the description' },
    { label: 'Constructor takes a WebDriver', pattern: 'public\\s+LoginPage\\s*\\(\\s*WebDriver\\s+\\w+\\s*\\)', hint: 'public LoginPage(WebDriver driver)' },
    { label: 'Has loginAs(user, pass) returning void', pattern: 'public\\s+void\\s+loginAs\\s*\\(\\s*String\\s+\\w+\\s*,\\s*String\\s+\\w+\\s*\\)', hint: 'public void loginAs(String username, String password)' },
    { label: 'getErrorMessage returns a String', pattern: 'public\\s+String\\s+getErrorMessage\\s*\\(\\s*\\)', hint: 'public String getErrorMessage()' },
    { label: 'Waits explicitly for the error box to be visible', pattern: 'WebDriverWait[\\s\\S]*visibilityOf(ElementLocated)?\\s*\\(', hint: 'ExpectedConditions.visibilityOfElementLocated(errorBox)' },
    { label: 'Error box locator uses the real id', pattern: 'LoginScreen-LoginDV-ErrorMsg', hint: 'The error box id is LoginScreen-LoginDV-ErrorMsg (no Login- prefix)' },
    { label: 'No Thread.sleep', pattern: 'Thread\\.sleep', mustNot: true, hint: 'Wait for the condition, not for a fixed time' },
  ],
  explanation: `A page object has one job: **it is the only place that knows how the screen is built**. Tests call business-like methods (\`loginAs\`); the class holds the locators
and the Selenium calls. When the vendor changes an id, you change one line.

The error box is the lesson inside the lesson. In the HTML it carries the attribute \`hidden\`, so Selenium **can find it** (it is in the DOM) but it is **not displayed**.
\`presenceOfElementLocated\` would return immediately with an empty text. \`visibilityOfElementLocated\` waits until the application shows it after the failed login, then returns the element to read.

Reviewers also look for: \`private final\` locators, no \`public\` fields, methods that do one thing (\`loginAs\` reuses the small ones), and one shared wait instead of a new one in every method.`,
  mistakes: [
    'Waiting for presence of the error box. It is present from the start but hidden, so the text comes back empty.',
    'Making locators public so tests can use them. Then a changed id still breaks every test.',
    'Using Thread.sleep(3000) before reading the error. It is slow when the message is quick and flaky when it is slow.',
    'Returning the WebElement from getErrorMessage. The test should get text, not a handle to the page.',
  ],
  interview: [
    { q: 'Why are the locators private in a page object?', a: 'Tests should say what they want to do, not how to find it. If a locator leaks out, a changed id breaks every test that copied it, which defeats the pattern.' },
    { q: 'What is the difference between presence and visibility of an element?', a: 'Presence means it is in the DOM. Visibility means it is also displayed, with a size and not hidden. A message box that exists but is hidden is present and not visible.' },
    { q: 'Should loginAs return the next page?', a: 'In a full framework yes, return a DashboardPage so tests chain naturally. Here the lesson is the page object itself, so void keeps it simple.' },
  ],
}
