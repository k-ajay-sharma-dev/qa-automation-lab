package com.insurecore.pages;

import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;

import java.util.Map;

/**
 * app.html#/submission/{id}/{step} - the job wizard used by a new submission, a policy change and a renewal.
 * Personal Auto steps: 0 Offerings, 1 Qualification, 2 Policy Info, 3 Drivers, 4 Vehicles, 5 Coverages,
 * 6 Risk Analysis, 7 Quote, 8 Policy Review. A change or renewal starts at Policy Info.
 */
public class SubmissionWizard extends BasePage {

    // toolbar
    private static final By NEXT = By.id("SubmissionWizard-Next");
    private static final By BACK = By.id("SubmissionWizard-Back");
    private static final By QUOTE = By.id("SubmissionWizard-Quote");
    private static final By BIND_OPTIONS = By.id("SubmissionWizard-BindOptions");
    private static final By BIND_ONLY = By.id("SubmissionWizard-BindOptions-BindOnly");
    private static final By ISSUE = By.id("SubmissionWizard-BindOptions-Issue");
    private static final By JOB_TITLE = By.id("Sidebar-JobTitle");

    // Offerings
    private static final By PRODUCER = By.id("SubmissionWizard-OfferingScreen-producer");

    // Policy Info
    private static final String INFO = "SubmissionWizard-PolicyInfoScreen-PolicyInfoDV-info-";
    private static final By EFFECTIVE_DATE = By.id(INFO + "eff");
    private static final By TERM = By.id(INFO + "term");
    private static final By BASE_STATE = By.id(INFO + "state");
    private static final By PAYMENT_PLAN = By.id(INFO + "plan");
    private static final By PRIOR_INSURER = By.id(INFO + "priorInsurer");

    // Drivers and Vehicles
    private static final By ADD_ACCOUNT_HOLDER = By.id("SubmissionWizard-DriversScreen-DriversLV-AddHolder");
    private static final By ADD_DRIVER = By.id("SubmissionWizard-DriversScreen-DriversLV-Add");
    private static final By ADD_VEHICLE = By.id("SubmissionWizard-VehiclesScreen-VehiclesLV-Add");
    private static final By DRIVER_ROWS = By.cssSelector("#SubmissionWizard-DriversScreen-DriversLV tbody tr");
    private static final By VEHICLE_ROWS = By.cssSelector("#SubmissionWizard-VehiclesScreen-VehiclesLV tbody tr");

    // Coverages
    private static final String COV = "SubmissionWizard-CoverageScreen-cov-";

    // Risk Analysis
    private static final By NO_UW_ISSUES = By.id("SubmissionWizard-RiskAnalysisScreen-NoIssues");
    private static final By UW_ISSUE_ROWS = By.cssSelector("#SubmissionWizard-RiskAnalysisScreen-UWIssuesLV tbody tr");

    // Quote and Policy Review
    private static final By QUOTE_PREMIUM = By.id("QuoteScreen-Premium");
    private static final By QUOTE_FEE = By.id("QuoteScreen-Fee");
    private static final By QUOTE_SURCHARGE = By.id("QuoteScreen-Tax");
    private static final By QUOTE_TOTAL = By.id("QuoteScreen-TotalCost");
    private static final By DRIVER_FACTOR = By.id("QuoteScreen-DriverFactor");
    private static final By REVIEW_TOTAL = By.id("PolicyReview-TotalCost");
    private static final By SCHEDULE_ROWS = By.cssSelector("#PolicyReview-ScheduleLV tbody tr");
    private static final By WORKSHEET_SUMMARY = By.id("SubmissionWizard-Worksheet-summary");

    public SubmissionWizard(WebDriver driver) {
        super(driver);
    }

    // ------------------------------------------------------------------ navigation

    /** Waits for a step title such as "Policy Info" (the title also carries "(Step 3 of 9)"). */
    public SubmissionWizard waitForStep(String stepName) {
        waitForHash("#/submission/\\d+/\\d");
        waitForPageTitle(stepName);
        return this;
    }

    /** "Submission SUB-3002" */
    public String jobTitle() {
        return textOf(JOB_TITLE);
    }

    /** Next: validates the step. On success the next step opens, otherwise Validation Results are shown. */
    public SubmissionWizard next() {
        clickAndWaitForRender(NEXT);
        return this;
    }

    public SubmissionWizard back() {
        clickAndWaitForRender(BACK);
        return this;
    }

    public SubmissionWizard quote() {
        clickAndWaitForRender(QUOTE);
        return this;
    }

    /** Clicks a step in the left menu, e.g. "Policy Info". Only reachable steps are clickable. */
    public SubmissionWizard goToStep(String stepName) {
        clickAndWaitForRender(By.id("SubmissionWizard-Step-" + stepName.replace(" ", "")));
        return this;
    }

    // ------------------------------------------------------------------ Offerings and Qualification

    private static By productRadio(String product) {
        return By.xpath("//table[@id='SubmissionWizard-OfferingScreen-OfferingLV']//tr[td[normalize-space()='" + product + "']]//input[@type='radio']");
    }

    public boolean isProductSelected(String product) {
        return visible(productRadio(product)).isSelected();
    }

    public SubmissionWizard selectProduct(String product) {
        By radio = productRadio(product);
        if (!visible(radio).isSelected()) {
            click(radio); // the screen redraws for the product
            wait.until(d -> d.findElement(radio).isSelected());
        }
        return this;
    }

    public String producer() {
        return selectedText(PRODUCER);
    }

    /** Qualification answer: key cancelled | commercial | dui (Personal Auto); answer Yes or No. */
    public SubmissionWizard answerQualification(String key, String answer) {
        int index = "Yes".equalsIgnoreCase(answer) ? 0 : 1;
        click(By.id("SubmissionWizard-QualificationScreen-qual-" + key + "_" + index));
        return this;
    }

    // ------------------------------------------------------------------ Policy Info

    public String effectiveDate() {
        return valueOf(EFFECTIVE_DATE);
    }

    public SubmissionWizard setEffectiveDate(String mmddyyyy) {
        type(EFFECTIVE_DATE, mmddyyyy);
        return this;
    }

    public String term() {
        return selectedText(TERM);
    }

    public SubmissionWizard setTerm(String term) {
        selectByText(TERM, term);
        return this;
    }

    public String baseState() {
        return selectedText(BASE_STATE);
    }

    public SubmissionWizard setBaseState(String state) {
        selectByText(BASE_STATE, state); // redraws the form
        return this;
    }

    public String paymentPlan() {
        return selectedText(PAYMENT_PLAN);
    }

    public SubmissionWizard setPaymentPlan(String plan) {
        selectByText(PAYMENT_PLAN, plan);
        return this;
    }

    public SubmissionWizard setPriorInsurer(String insurer) {
        selectByText(PRIOR_INSURER, insurer); // redraws: "Years with Prior Insurer" appears for an insurer other than None
        return this;
    }

    // ------------------------------------------------------------------ Drivers

    public SubmissionWizard addAccountHolderAsDriver() {
        clickAndWaitForRender(ADD_ACCOUNT_HOLDER);
        return this;
    }

    public SubmissionWizard addDriver() {
        clickAndWaitForRender(ADD_DRIVER);
        return this;
    }

    /** Rows of the Drivers list (0 when the list is empty). */
    public int driverCount() {
        return driver.findElements(DRIVER_ROWS).size();
    }

    private static By driverField(int index, String field) {
        return By.id("SubmissionWizard-DriversScreen-DriversDV-drivers-" + index + "-" + field);
    }

    public String driverValue(int index, String field) {
        return valueOf(driverField(index, field));
    }

    /**
     * Fills the details of driver {@code index} (0 based). Keys: First Name, Last Name, Date of Birth,
     * License Number, License State, Years Licensed, Accidents, Violations.
     */
    public SubmissionWizard fillDriver(int index, Map<String, String> data) {
        data.forEach((label, value) -> {
            switch (label) {
                case "First Name" -> type(driverField(index, "first"), value);
                case "Last Name" -> type(driverField(index, "last"), value);
                case "Date of Birth" -> type(driverField(index, "dob"), value);
                case "License Number" -> type(driverField(index, "lic"), value);
                case "License State" -> selectByText(driverField(index, "licState"), value);
                case "Years Licensed" -> type(driverField(index, "yrs"), value);
                case "Accidents" -> type(driverField(index, "accidents"), value);
                case "Violations" -> type(driverField(index, "violations"), value);
                default -> throw new IllegalArgumentException("Unknown driver field: " + label);
            }
        });
        return this;
    }

    // ------------------------------------------------------------------ Vehicles

    public SubmissionWizard addVehicle() {
        clickAndWaitForRender(ADD_VEHICLE);
        return this;
    }

    /** Rows of the Vehicles list (0 when the list is empty). */
    public int vehicleCount() {
        return driver.findElements(VEHICLE_ROWS).size();
    }

    private static By vehicleField(int index, String field) {
        return By.id("SubmissionWizard-VehiclesScreen-VehiclesDV-vehicles-" + index + "-" + field);
    }

    /**
     * Fills the details of vehicle {@code index} (0 based). Keys: VIN, Model Year, Make, Model, Cost New,
     * Primary Use, Annual Mileage, Garaging ZIP.
     */
    public SubmissionWizard fillVehicle(int index, Map<String, String> data) {
        data.forEach((label, value) -> {
            switch (label) {
                case "VIN" -> type(vehicleField(index, "vin"), value);
                case "Model Year" -> type(vehicleField(index, "year"), value);
                case "Make" -> type(vehicleField(index, "make"), value);
                case "Model" -> type(vehicleField(index, "model"), value);
                case "Cost New" -> type(vehicleField(index, "cost"), value);
                case "Primary Use" -> selectByText(vehicleField(index, "usage"), value);
                case "Annual Mileage" -> type(vehicleField(index, "mileage"), value);
                case "Garaging ZIP" -> type(vehicleField(index, "zip"), value);
                default -> throw new IllegalArgumentException("Unknown vehicle field: " + label);
            }
        });
        return this;
    }

    // ------------------------------------------------------------------ Coverages

    /** key liab | coll | comp; value as in the list, e.g. "100/300", "500", "None". */
    public String coverage(String key) {
        return selectedText(By.id(COV + key));
    }

    public SubmissionWizard setCoverage(String key, String value) {
        selectByText(By.id(COV + key), value);
        return this;
    }

    // ------------------------------------------------------------------ Risk Analysis

    public boolean hasNoUnderwritingIssues() {
        return isDisplayed(NO_UW_ISSUES);
    }

    public String noUnderwritingIssuesText() {
        return textOf(NO_UW_ISSUES);
    }

    public int underwritingIssueCount() {
        return driver.findElements(UW_ISSUE_ROWS).size();
    }

    // ------------------------------------------------------------------ Quote and Policy Review

    public String quotePremium() {
        return textOf(QUOTE_PREMIUM);
    }

    public String quotePolicyFee() {
        return textOf(QUOTE_FEE);
    }

    public String quoteSurcharge() {
        return textOf(QUOTE_SURCHARGE);
    }

    public String quoteTotalCost() {
        return textOf(QUOTE_TOTAL);
    }

    public String driverFactor() {
        return textOf(DRIVER_FACTOR);
    }

    public String worksheetSummary() {
        return textOf(WORKSHEET_SUMMARY);
    }

    public String reviewTotalCost() {
        return textOf(REVIEW_TOTAL);
    }

    public int paymentScheduleInvoiceCount() {
        visible(SCHEDULE_ROWS);
        return driver.findElements(SCHEDULE_ROWS).size();
    }

    /** Policy Review: Bind Options > Issue Policy, then Issue on the confirmation dialog. Opens the policy file. */
    public PolicySummaryPage bindAndIssue() {
        clickAndWaitForRender(BIND_OPTIONS); // opens the menu (the screen redraws)
        clickAndWaitForRender(ISSUE);        // opens the confirmation dialog
        confirmDialog();
        PolicySummaryPage policy = new PolicySummaryPage(driver);
        policy.waitUntilLoaded();
        return policy;
    }

    /** Policy Review: Bind Options > Bind Only (the policy is created as Bound unless binding is blocked). */
    public void bindOnly() {
        clickAndWaitForRender(BIND_OPTIONS);
        clickAndWaitForRender(BIND_ONLY);
    }
}
