package com.insurecore.pages;

import org.openqa.selenium.By;
import org.openqa.selenium.Keys;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.interactions.Actions;
import org.openqa.selenium.support.ui.ExpectedConditions;

/**
 * The Tab Bar at the top of every application screen: tabs with drop-down menus (shown on mouse hover),
 * QuickJump, Switch User and Log Out.
 */
public class TabBar extends BasePage {

    private static final By SWITCH_USER = By.id("TabBar-SwitchUser");
    /** First option of the Switch User list: "Alex Producer (Producer)". */
    private static final By SIGNED_IN_USER = By.id("TabBar-UserName");
    private static final By LOG_OUT = By.id("TabBar-Logout");
    private static final By QUICK_JUMP = By.id("TabBar-PolicyNumberSearchItem");

    public TabBar(WebDriver driver) {
        super(driver);
    }

    /** "Desktop", "Account", "Policy", "Claim", "Billing", "Search", "Administration" */
    private static By tab(String tabName) {
        return By.id("TabBar-" + tabName.replace(" ", "") + "Tab");
    }

    private static By tabLink(String tabName) {
        return By.cssSelector("#TabBar-" + tabName.replace(" ", "") + "Tab > a.tl");
    }

    private static By menuItem(String tabName, String item) {
        return By.xpath("//div[@id='TabBar-" + tabName.replace(" ", "") + "Tab']//div[contains(@class,'menu')]/a[normalize-space()='" + item + "']");
    }

    /** Clicks the tab itself (opens its default screen). */
    public void openTab(String tabName) {
        WebElement marker = visible(PAGE_TITLE);
        click(tabLink(tabName));
        wait.until(ExpectedConditions.stalenessOf(marker));
        visible(PAGE_TITLE);
    }

    /** Hovers the tab so its drop-down menu shows, then clicks the menu item, e.g. ("Account", "New Account..."). */
    public void openMenuItem(String tabName, String item) {
        WebElement marker = visible(PAGE_TITLE);
        new Actions(driver).moveToElement(visible(tab(tabName))).perform();
        // the menu is a child of the tab, so moving the pointer straight onto the item keeps the :hover alive
        WebElement link = wait.until(ExpectedConditions.visibilityOfElementLocated(menuItem(tabName, item)));
        new Actions(driver).moveToElement(link).click().perform();
        wait.until(ExpectedConditions.stalenessOf(marker));
        visible(PAGE_TITLE);
    }

    /** QuickJump box: a policy number, claim number, account number or a command such as NewAccount. */
    public void quickJump(String target) {
        WebElement marker = visible(PAGE_TITLE);
        WebElement box = visible(QUICK_JUMP);
        box.clear();
        box.sendKeys(target, Keys.ENTER);
        wait.until(ExpectedConditions.stalenessOf(marker));
        visible(PAGE_TITLE);
    }

    /** Text of the signed-in user, e.g. "Una Underwriter (Underwriter)". */
    public String signedInUser() {
        return wait.until(d -> {
            String text = d.findElement(SIGNED_IN_USER).getDomProperty("textContent");
            return text == null || text.isBlank() ? null : text.trim();
        });
    }

    /**
     * Switch User list: picking a user logs out and logs in as that user, then reloads app.html#/desktop.
     * Waits for the reload (the old list goes stale) and the new Desktop.
     */
    public DesktopPage switchUserTo(String username) {
        WebElement oldList = visible(SWITCH_USER);
        selectByValue(SWITCH_USER, username);
        wait.until(ExpectedConditions.stalenessOf(oldList));
        DesktopPage desktop = new DesktopPage(driver);
        desktop.waitUntilLoaded();
        return desktop;
    }

    public LoginPage logOut() {
        click(LOG_OUT);
        LoginPage login = new LoginPage(driver);
        wait.until(d -> d.getCurrentUrl().contains("index.html"));
        return login;
    }
}
