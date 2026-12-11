package com.insurecore.pages;

import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;

/** app.html#/account/{id} - Account File Summary. */
public class AccountFilePage extends BasePage {

    private static final By ACCOUNT_NUMBER = By.id("AccountFile_Summary-AccountNumber");
    private static final By NEW_SUBMISSION = By.id("AccountFile-NewSubmission");

    public AccountFilePage(WebDriver driver) {
        super(driver);
    }

    public AccountFilePage waitUntilLoaded() {
        waitForHash("#/account/\\d+");
        waitForPageTitle("Account File Summary");
        return this;
    }

    public String accountNumber() {
        return textOf(ACCOUNT_NUMBER);
    }

    /** New Submission: creates a draft submission and opens the wizard on Offerings. */
    public SubmissionWizard startNewSubmission() {
        clickAndWaitForRender(NEW_SUBMISSION);
        SubmissionWizard wizard = new SubmissionWizard(driver);
        wizard.waitForStep("Offerings");
        return wizard;
    }
}
