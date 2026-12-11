package com.insurecore.hooks;

import com.insurecore.support.Config;
import com.insurecore.support.DriverFactory;
import com.insurecore.support.TestContext;
import io.cucumber.java.After;
import io.cucumber.java.Before;
import io.cucumber.java.Scenario;
import org.openqa.selenium.JavascriptExecutor;
import org.openqa.selenium.OutputType;
import org.openqa.selenium.TakesScreenshot;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebDriverException;
import org.openqa.selenium.support.ui.WebDriverWait;

/**
 * One fresh browser per scenario and the seed data of the application restored before every scenario, so
 * scenarios never depend on each other (the app keeps all its data in the browser's localStorage).
 */
public class Hooks {

    /**
     * Runs on the login page, where ic-core.js defines the IC object:
     * log out, restore the seed data (IC.reset), turn the training defects off, reset the simulated billing
     * date and forget the Insurance Lab progress.
     */
    private static final String RESET_APP_STATE =
        "IC.logout();" +
        "IC.reset();" +
        "IC.setDefects({ mode: 'off', ids: [] });" +
        "localStorage.removeItem('insurecore.clock');" +
        "localStorage.removeItem('insurecore.lab');" +
        "return IC.load().policies.length;";

    private final TestContext context;

    public Hooks(TestContext context) {
        this.context = context;
    }

    @Before(order = 0)
    public void startBrowserAndResetData() {
        WebDriver driver = DriverFactory.create();
        context.setDriver(driver);
        driver.get(Config.baseUrl() + "index.html");
        new WebDriverWait(driver, Config.explicitWait())
            .until(d -> (Boolean) ((JavascriptExecutor) d).executeScript("return typeof window.IC === 'object'"));
        ((JavascriptExecutor) driver).executeScript(RESET_APP_STATE);
        driver.navigate().refresh();
    }

    @After(order = 0)
    public void screenshotOnFailureAndQuit(Scenario scenario) {
        if (!context.hasDriver()) {
            return;
        }
        WebDriver driver = context.driver();
        try {
            if (scenario.isFailed()) {
                byte[] png = ((TakesScreenshot) driver).getScreenshotAs(OutputType.BYTES);
                scenario.attach(png, "image/png", scenario.getName());
                scenario.log("URL at failure: " + driver.getCurrentUrl());
            }
        } catch (WebDriverException e) {
            scenario.log("Could not take a screenshot: " + e.getMessage());
        } finally {
            driver.quit();
            context.setDriver(null);
        }
    }
}
