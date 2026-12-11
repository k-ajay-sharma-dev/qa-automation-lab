package com.insurecore.pages;

import com.insurecore.support.Config;
import org.openqa.selenium.By;
import org.openqa.selenium.ElementClickInterceptedException;
import org.openqa.selenium.ElementNotInteractableException;
import org.openqa.selenium.JavascriptExecutor;
import org.openqa.selenium.Keys;
import org.openqa.selenium.NoSuchElementException;
import org.openqa.selenium.StaleElementReferenceException;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.support.ui.ExpectedConditions;
import org.openqa.selenium.support.ui.Select;
import org.openqa.selenium.support.ui.WebDriverWait;

import java.util.List;
import java.util.stream.Collectors;

/**
 * Wait helpers shared by every page object.
 *
 * Rules of this framework (see README):
 *  - locators are {@link By} constants; WebElements are looked up fresh for every action and never kept,
 *    because the application rebuilds the screen with innerHTML after each click or change (stale elements);
 *  - only explicit waits, no implicit wait and no Thread.sleep;
 *  - form fields are bound on the DOM "change" event, so {@link #type(By, String)} ends with TAB to fire it.
 */
public abstract class BasePage {

    /** Page title of every application screen, e.g. "Desktop", "Policy Info (Step 3 of 9)". */
    protected static final By PAGE_TITLE = By.id("PageTitle");
    /** Validation Results / Information / Warnings box at the top of the screen area. */
    protected static final By MESSAGE_BOX = By.id("WebMessageWorksheet");
    protected static final By MESSAGE_ITEMS = By.cssSelector("#WebMessageWorksheet li");
    /** "Validation Results" (errors), "Information" or "Warnings" */
    protected static final By MESSAGE_TITLE = By.cssSelector("#WebMessageWorksheet .hd span");
    /** The "Access denied" box (no id in the application): the first red validation box in the screen area. */
    protected static final By ACCESS_DENIED = By.xpath("//div[contains(@class,'gw-main')]//div[contains(@class,'gw-valres')][div[@class='hd' and normalize-space()='Access denied']]//li");
    /** Confirmation dialog used by Issue Policy, Cancel Policy, Close Claim, Reverse Payment ... */
    protected static final By DIALOG_OK = By.id("ConfirmDialog-OK");
    protected static final By DIALOG_CANCEL = By.id("ConfirmDialog-Cancel");
    /** The Insurance Lab guide that docks on the right. It is not part of the application under test. */
    private static final By LAB_GUIDE_HIDE = By.id("LabGuide-close");
    private static final By APP_TAB_BAR = By.id("TabBar-UserInfo");

    protected final WebDriver driver;
    protected final WebDriverWait wait;

    protected BasePage(WebDriver driver) {
        this.driver = driver;
        this.wait = new WebDriverWait(driver, Config.explicitWait());
        // NoSuchElementException is ignored by WebDriverWait already; a redraw between "find" and "use" is normal here
        this.wait.ignoring(StaleElementReferenceException.class);
    }

    // ------------------------------------------------------------------ finding

    protected WebElement visible(By locator) {
        return wait.until(ExpectedConditions.visibilityOfElementLocated(locator));
    }

    protected boolean isPresent(By locator) {
        return !driver.findElements(locator).isEmpty();
    }

    protected boolean isDisplayed(By locator) {
        try {
            return driver.findElement(locator).isDisplayed();
        } catch (NoSuchElementException | StaleElementReferenceException e) {
            return false;
        }
    }

    // ------------------------------------------------------------------ actions

    /** Clicks when the element is clickable; retries if the screen re-rendered under the click. */
    protected void click(By locator) {
        wait.until(ExpectedConditions.elementToBeClickable(locator));
        wait.until(d -> {
            try {
                d.findElement(locator).click();
                return true;
            } catch (ElementClickInterceptedException e) {
                // the fixed "Test Lab" button (bottom right) can cover an element that was scrolled to the bottom
                // edge of the window: bring the element to the middle of the window and try again
                scrollToCenter(locator);
                return false;
            } catch (StaleElementReferenceException | ElementNotInteractableException e) {
                return false;
            }
        });
    }

    private void scrollToCenter(By locator) {
        try {
            js("arguments[0].scrollIntoView({block: 'center'});", driver.findElement(locator));
        } catch (StaleElementReferenceException | NoSuchElementException e) {
            // the screen re-rendered: the next attempt finds the element again
        }
    }

    /**
     * Clicks a button that makes the application redraw the screen (Next, Submit, Update ...) and waits until
     * the redraw happened: the old page title element becomes stale. Use it whenever the next step reads the screen.
     */
    protected void clickAndWaitForRender(By locator) {
        WebElement marker = visible(PAGE_TITLE);
        click(locator);
        wait.until(ExpectedConditions.stalenessOf(marker));
        visible(PAGE_TITLE);
    }

    /** Types into a text field and presses TAB, which fires the "change" event the application listens to. */
    protected void type(By locator, String text) {
        wait.until(d -> {
            try {
                WebElement field = d.findElement(locator);
                if (!field.isDisplayed() || !field.isEnabled()) {
                    return false;
                }
                field.clear();
                field.sendKeys(text, Keys.TAB);
                return true;
            } catch (StaleElementReferenceException | ElementNotInteractableException | NoSuchElementException e) {
                return false;
            }
        });
    }

    /** Chooses an option of a select by its visible text (fires "change"; some selects redraw the form). */
    protected void selectByText(By locator, String visibleText) {
        wait.until(d -> {
            try {
                new Select(d.findElement(locator)).selectByVisibleText(visibleText);
                return true;
            } catch (StaleElementReferenceException | NoSuchElementException e) {
                return false;
            }
        });
    }

    protected void selectByValue(By locator, String value) {
        wait.until(d -> {
            try {
                new Select(d.findElement(locator)).selectByValue(value);
                return true;
            } catch (StaleElementReferenceException | NoSuchElementException e) {
                return false;
            }
        });
    }

    protected String selectedText(By locator) {
        return wait.until(d -> {
            try {
                return new Select(d.findElement(locator)).getFirstSelectedOption().getText().trim();
            } catch (StaleElementReferenceException | NoSuchElementException e) {
                return null;
            }
        });
    }

    // ------------------------------------------------------------------ reading

    /** Visible text of an element, re-read if the screen re-rendered in between. */
    protected String textOf(By locator) {
        return wait.until(d -> {
            try {
                WebElement e = d.findElement(locator);
                return e.isDisplayed() ? e.getText().trim() : null;
            } catch (StaleElementReferenceException | NoSuchElementException e) {
                return null;
            }
        });
    }

    protected String valueOf(By locator) {
        return wait.until(d -> {
            try {
                String v = d.findElement(locator).getDomProperty("value");
                return v == null ? "" : v;
            } catch (StaleElementReferenceException | NoSuchElementException e) {
                return null;
            }
        });
    }

    protected List<String> textsOf(By locator) {
        return wait.until(d -> {
            try {
                return d.findElements(locator).stream().map(e -> e.getText().trim()).collect(Collectors.toList());
            } catch (StaleElementReferenceException e) {
                return null;
            }
        });
    }

    protected void waitForText(By locator, String expected) {
        wait.until(ExpectedConditions.textToBePresentInElementLocated(locator, expected));
    }

    /** Waits until the hash route of the single page application matches, e.g. "#/policy/\\d+". */
    protected void waitForHash(String regex) {
        wait.until(d -> {
            String url = d.getCurrentUrl();
            int i = url == null ? -1 : url.indexOf('#');
            return i >= 0 && url.substring(i).matches(regex);
        });
    }

    protected String currentHash() {
        String url = driver.getCurrentUrl();
        int i = url == null ? -1 : url.indexOf('#');
        return i >= 0 ? url.substring(i) : "";
    }

    protected Object js(String script, Object... args) {
        return ((JavascriptExecutor) driver).executeScript(script, args);
    }

    // ------------------------------------------------------------------ common screen parts

    public String pageTitle() {
        return textOf(PAGE_TITLE);
    }

    public void waitForPageTitle(String startsWith) {
        wait.until(d -> {
            try {
                return d.findElement(PAGE_TITLE).getText().trim().startsWith(startsWith);
            } catch (StaleElementReferenceException | NoSuchElementException e) {
                return false;
            }
        });
    }

    /** Lines of the Validation Results / Information box; empty when there is none. */
    public List<String> messages() {
        if (!isPresent(MESSAGE_BOX)) {
            return List.of();
        }
        return textsOf(MESSAGE_ITEMS);
    }

    /** Title of the message box: "Validation Results" for errors, "Information" or "Warnings". */
    public String messageBoxTitle() {
        return textOf(MESSAGE_TITLE);
    }

    public String accessDeniedMessage() {
        return textOf(ACCESS_DENIED);
    }

    public void confirmDialog() {
        clickAndWaitForRender(DIALOG_OK);
    }

    public void cancelDialog() {
        clickAndWaitForRender(DIALOG_CANCEL);
    }

    /**
     * Waits for the application shell (Tab Bar) after a full page load and hides the Insurance Lab guide,
     * which opens again on every load and takes 350px of the window.
     */
    public void waitForAppShell() {
        visible(APP_TAB_BAR);
        if (isDisplayed(LAB_GUIDE_HIDE)) {
            click(LAB_GUIDE_HIDE);
            wait.until(d -> d.findElements(LAB_GUIDE_HIDE).isEmpty());
        }
    }
}
