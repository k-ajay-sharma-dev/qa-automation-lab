package com.insurecore.pages;

import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;

import java.util.Map;

/** app.html#/account/new - Account > New Account... (ACC-1, ACC-2, ACC-3). */
public class NewAccountPage extends BasePage {

    private static final String DV = "NewAccount-NewAccountScreen-NewAccountDV-";
    private static final By TYPE_PERSON = By.id(DV + "type_0");
    private static final By TYPE_COMPANY = By.id(DV + "type_1");
    private static final By FIRST_NAME = By.id(DV + "first");
    private static final By LAST_NAME = By.id(DV + "last");
    private static final By COMPANY_NAME = By.id(DV + "company");
    private static final By DATE_OF_BIRTH = By.id(DV + "dob");
    private static final By PHONE = By.id(DV + "phone");
    private static final By EMAIL = By.id(DV + "email");
    private static final By ADDRESS = By.id(DV + "addr");
    private static final By CITY = By.id(DV + "city");
    private static final By STATE = By.id(DV + "state");
    private static final By ZIP = By.id(DV + "zip");
    private static final By CREATE_ACCOUNT = By.id("NewAccount-NewAccountScreen-Update");

    public NewAccountPage(WebDriver driver) {
        super(driver);
    }

    public NewAccountPage waitUntilLoaded() {
        waitForPageTitle("New Account");
        visible(TYPE_PERSON);
        return this;
    }

    /**
     * Fills the form from a feature data table. Keys: Account Type, First Name, Last Name, Company Name,
     * Date of Birth, Address, City, State, ZIP Code, Phone, Email. Missing keys are left empty.
     */
    public NewAccountPage fill(Map<String, String> data) {
        if ("Company".equalsIgnoreCase(data.getOrDefault("Account Type", "Person"))) {
            click(TYPE_COMPANY); // the form redraws: Company Name replaces the person fields
            visible(COMPANY_NAME);
            typeIfPresent(COMPANY_NAME, data.get("Company Name"));
        } else {
            click(TYPE_PERSON);
            typeIfPresent(FIRST_NAME, data.get("First Name"));
            typeIfPresent(LAST_NAME, data.get("Last Name"));
            typeIfPresent(DATE_OF_BIRTH, data.get("Date of Birth"));
        }
        typeIfPresent(PHONE, data.get("Phone"));
        typeIfPresent(EMAIL, data.get("Email"));
        typeIfPresent(ADDRESS, data.get("Address"));
        typeIfPresent(CITY, data.get("City"));
        if (data.get("State") != null) {
            selectByText(STATE, data.get("State"));
        }
        typeIfPresent(ZIP, data.get("ZIP Code"));
        return this;
    }

    private void typeIfPresent(By field, String value) {
        if (value != null) {
            type(field, value);
        }
    }

    /** Clicks Create Account. On success the account file opens; on errors the form stays with Validation Results. */
    public void clickCreateAccount() {
        clickAndWaitForRender(CREATE_ACCOUNT);
    }

    public AccountFilePage createAccount() {
        clickCreateAccount();
        AccountFilePage file = new AccountFilePage(driver);
        file.waitUntilLoaded();
        return file;
    }
}
