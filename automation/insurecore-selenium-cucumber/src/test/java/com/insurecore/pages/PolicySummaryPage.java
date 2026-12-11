package com.insurecore.pages;

import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;

import java.util.List;

/** app.html#/policy/{id} - Policy File Summary, its Actions menu and the Start Policy Change screen. */
public class PolicySummaryPage extends BasePage {

    private static final By POLICY_NUMBER = By.id("PolicyFile_Summary-PolicyNumber");
    private static final By STATUS = By.id("PolicyFile_Summary-Status");
    private static final By TOTAL_PREMIUM = By.id("PolicyFile_Summary-Premium");
    private static final By INFO_BAR_STATUS = By.id("InfoBar-Status");
    private static final By TRANSACTIONS = By.cssSelector("#Card-Transactions tbody tr td:nth-child(2)");
    private static final By VEHICLE_ROWS = By.cssSelector("#Card-Vehicles tbody tr");

    // Actions menu (shown in the sidebar Actions box)
    private static final By ACTIONS = By.id("PolicyFile-Actions");
    private static final By ACTION_ISSUE = By.id("PolicyFile-Actions-Issue");
    private static final By ACTION_CHANGE = By.id("PolicyFile-Actions-Change");
    private static final By ACTION_RENEW = By.id("PolicyFile-Actions-Renew");
    private static final By ACTION_CANCEL = By.id("PolicyFile-Actions-Cancel");

    // Start Policy Change screen (#/policy/{id}/change)
    private static final String CHG = "StartPolicyChange-StartPolicyChangeScreen-StartPolicyChangeDV-";
    private static final By CHANGE_DATE = By.id(CHG + "date");
    private static final By CHANGE_DESCRIPTION = By.id(CHG + "reason");
    private static final By CHANGE_NEXT = By.id("StartPolicyChange-Next");

    public PolicySummaryPage(WebDriver driver) {
        super(driver);
    }

    public PolicySummaryPage waitUntilLoaded() {
        waitForHash("#/policy/\\d+");
        visible(POLICY_NUMBER);
        return this;
    }

    /** "PA0005002" */
    public String policyNumber() {
        return textOf(POLICY_NUMBER);
    }

    /** "In Force", "Bound", "Canceled" ... */
    public String status() {
        return textOf(STATUS);
    }

    /** "$517.00" */
    public String totalPremium() {
        return textOf(TOTAL_PREMIUM);
    }

    /** Info Bar status, e.g. "In Force (Exp. 12/12/2027)" */
    public String infoBarStatus() {
        return textOf(INFO_BAR_STATUS);
    }

    public List<String> transactions() {
        return textsOf(TRANSACTIONS);
    }

    public int vehicleCount() {
        return driver.findElements(VEHICLE_ROWS).size();
    }

    private void openActions() {
        clickAndWaitForRender(ACTIONS);
    }

    /** Actions > Issue Policy (only for a Bound policy). */
    public PolicySummaryPage issuePolicy() {
        openActions();
        clickAndWaitForRender(ACTION_ISSUE);
        return this;
    }

    /** Actions > Renew Policy. Shows a message if the policy cannot be renewed yet (REN-1). */
    public void renewPolicy() {
        openActions();
        clickAndWaitForRender(ACTION_RENEW);
    }

    /** Actions > Cancel Policy: opens the Cancel Policy screen. */
    public void openCancelPolicy() {
        openActions();
        clickAndWaitForRender(ACTION_CANCEL);
    }

    /** Actions > Change Policy, fill the start screen and Next: the change job opens at Policy Info (CHG-1). */
    public SubmissionWizard startPolicyChange(String effectiveDate, String description) {
        openActions();
        clickAndWaitForRender(ACTION_CHANGE);
        waitForPageTitle("Change Policy");
        type(CHANGE_DATE, effectiveDate);
        type(CHANGE_DESCRIPTION, description);
        clickAndWaitForRender(CHANGE_NEXT);
        return new SubmissionWizard(driver).waitForStep("Policy Info");
    }
}
