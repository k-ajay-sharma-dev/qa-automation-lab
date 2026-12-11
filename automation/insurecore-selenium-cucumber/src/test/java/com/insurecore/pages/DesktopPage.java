package com.insurecore.pages;

import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;

import java.util.List;

/** app.html#/desktop - the landing screen. Its panels differ per role (ACT-1). */
public class DesktopPage extends BasePage {

    private static final By WELCOME = By.cssSelector(".gw-title .meta");
    private static final By ACTIVITY_SUBJECTS = By.cssSelector("#DesktopActivitiesLV tbody tr td:nth-child(2)");
    private static final By RECENT_POLICY_LINKS = By.cssSelector("#DesktopPoliciesLV tbody a");

    public DesktopPage(WebDriver driver) {
        super(driver);
    }

    public DesktopPage waitUntilLoaded() {
        wait.until(d -> d.getCurrentUrl().contains("app.html"));
        waitForAppShell();
        waitForPageTitle("Desktop");
        return this;
    }

    /** "Welcome, Alex Producer" */
    public String welcomeText() {
        return textOf(WELCOME);
    }

    public List<String> activitySubjects() {
        return textsOf(ACTIVITY_SUBJECTS);
    }

    /**
     * A panel of the Desktop by its title without the count, e.g. "Approval Requests" (Underwriter),
     * "Payments Awaiting Approval" (Claims Supervisor), "Delinquent Accounts" (Billing Clerk), "Open Claims".
     * The application gives every panel the id "Card-" + its title without spaces and without the "(n)" count.
     */
    public boolean hasPanel(String title) {
        return isPresent(panel(title));
    }

    public String panelHeader(String title) {
        return textOf(By.cssSelector("#" + panelId(title) + " > .hd"));
    }

    private static By panel(String title) {
        return By.id(panelId(title));
    }

    private static String panelId(String title) {
        return "Card-" + title.replaceAll("[^A-Za-z0-9]", "");
    }

    public List<String> recentPolicies() {
        return textsOf(RECENT_POLICY_LINKS);
    }
}
