package com.insurecore.pages;

import com.insurecore.support.Config;
import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;

/** index.html - the login form and the "Quick log in" training buttons. */
public class LoginPage extends BasePage {

    private static final By USERNAME = By.id("Login-LoginScreen-LoginDV-username");
    private static final By PASSWORD = By.id("Login-LoginScreen-LoginDV-password");
    private static final By LOG_IN = By.id("Login-LoginScreen-LoginDV-submit");
    private static final By ERROR = By.id("LoginScreen-LoginDV-ErrorMsg");

    public LoginPage(WebDriver driver) {
        super(driver);
    }

    public LoginPage open() {
        driver.get(Config.baseUrl() + "index.html");
        visible(USERNAME);
        return this;
    }

    public boolean isDisplayed() {
        return isDisplayed(USERNAME) && driver.getCurrentUrl().contains("index.html");
    }

    /** Fills the form and clicks Log In. On success the browser goes to app.html#/desktop. */
    public void submit(String username, String password) {
        visible(USERNAME).clear();
        if (!username.isEmpty()) {
            driver.findElement(USERNAME).sendKeys(username);
        }
        visible(PASSWORD).clear();
        if (!password.isEmpty()) {
            driver.findElement(PASSWORD).sendKeys(password);
        }
        click(LOG_IN);
    }

    public DesktopPage loginAs(String username, String password) {
        submit(username, password);
        DesktopPage desktop = new DesktopPage(driver);
        desktop.waitUntilLoaded();
        return desktop;
    }

    public DesktopPage loginAs(String username) {
        return loginAs(username, Config.defaultPassword());
    }

    /** One click log in (training shortcut). Not available for the locked user. */
    public DesktopPage quickLogin(String username) {
        click(By.id("LoginScreen-QuickLogin-" + username));
        DesktopPage desktop = new DesktopPage(driver);
        desktop.waitUntilLoaded();
        return desktop;
    }

    public String errorMessage() {
        return textOf(ERROR);
    }
}
