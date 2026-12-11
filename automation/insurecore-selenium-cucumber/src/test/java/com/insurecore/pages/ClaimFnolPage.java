package com.insurecore.pages;

import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;

import java.util.List;
import java.util.Map;

/**
 * app.html#/fnol - Claim > New Claim... (First Notice of Loss). Three steps: Find Policy, Basic Information,
 * Review and Finish. Only an Adjuster or a Claims Supervisor can create a claim (ROL-5).
 */
public class ClaimFnolPage extends BasePage {

    private static final By POLICY_NUMBER = By.id("FNOLWizard-FindPolicyScreen-policyNo");
    private static final By SEARCH = By.id("FNOLWizard-FindPolicyScreen-Search");
    private static final By SELECTED_POLICY = By.id("Card-SelectedPolicy");
    private static final By NEXT = By.id("FNOLWizard-Next");
    private static final By FINISH = By.id("FNOLWizard-Finish");

    private static final String DV = "FNOLWizard-BasicInfoScreen-BasicInfoDV-";
    private static final By LOSS_DATE = By.id(DV + "lossDate");
    private static final By LOSS_TYPE = By.id(DV + "lossType");
    private static final By CAUSE = By.id(DV + "cause");
    private static final By LOSS_LOCATION = By.id(DV + "location");
    private static final By POLICE_REPORT = By.id(DV + "police");
    private static final By DRIVER = By.id(DV + "driver");
    private static final By VEHICLE = By.id(DV + "vehicle");
    private static final By THIRD_PARTY = By.id(DV + "thirdParty");
    private static final By DESCRIPTION = By.id(DV + "desc");
    private static final By REPORTED_BY = By.id(DV + "reportedBy");
    private static final By REPORTER_NAME = By.id(DV + "reporter");

    private static final By POLICY_CHECK = By.id("FNOLReview-PolicyCheck");
    private static final By COVERAGE_CHECK = By.id("FNOLReview-CoverageCheck");
    private static final By EXPOSURES_TO_CREATE = By.cssSelector("#Card-Exposuresthatwillbecreated li");

    public ClaimFnolPage(WebDriver driver) {
        super(driver);
    }

    public ClaimFnolPage waitUntilLoaded() {
        waitForHash("#/fnol");
        waitForPageTitle("New Claim");
        return this;
    }

    /** Find Policy step: type the number and Search. The Selected Policy panel appears when it is found. */
    public ClaimFnolPage findPolicy(String policyNumber) {
        type(POLICY_NUMBER, policyNumber);
        clickAndWaitForRender(SEARCH);
        return this;
    }

    public String selectedPolicySummary() {
        return textOf(SELECTED_POLICY);
    }

    public ClaimFnolPage next() {
        clickAndWaitForRender(NEXT);
        return this;
    }

    /** At fault: Yes | No | Unknown. Injuries: Yes | No (Yes adds the Police Report # field). */
    private By radio(String field, String option) {
        String[] options = "atFault".equals(field) ? new String[] {"Yes", "No", "Unknown"} : new String[] {"Yes", "No"};
        for (int i = 0; i < options.length; i++) {
            if (options[i].equalsIgnoreCase(option)) {
                return By.id(DV + field + "_" + i);
            }
        }
        throw new IllegalArgumentException("Unknown option '" + option + "' for " + field);
    }

    /**
     * Basic Information of a Personal Auto loss. Keys: Loss Date (already resolved to MM/DD/YYYY), Loss Type,
     * Cause, Loss Location, At fault, Injuries, Police Report #, Driver, Vehicle, Third Party Name, Description,
     * Reported By, Reporter Name. Loss Type and Injuries redraw the form, so they are set first.
     */
    public ClaimFnolPage fillBasicInformation(Map<String, String> data) {
        if (data.containsKey("Loss Type")) {
            selectByText(LOSS_TYPE, data.get("Loss Type"));
        }
        if (data.containsKey("Injuries")) {
            click(radio("injuries", data.get("Injuries")));
        }
        data.forEach((label, value) -> {
            switch (label) {
                case "Loss Type", "Injuries" -> { /* set above */ }
                case "Loss Date" -> type(LOSS_DATE, value);
                case "Cause" -> type(CAUSE, value);
                case "Loss Location" -> type(LOSS_LOCATION, value);
                case "At fault" -> click(radio("atFault", value));
                case "Police Report #" -> type(POLICE_REPORT, value);
                case "Driver" -> selectByText(DRIVER, value);
                case "Vehicle" -> selectByText(VEHICLE, value);
                case "Third Party Name" -> type(THIRD_PARTY, value);
                case "Description" -> type(DESCRIPTION, value);
                case "Reported By" -> selectByText(REPORTED_BY, value);
                case "Reporter Name" -> type(REPORTER_NAME, value);
                default -> throw new IllegalArgumentException("Unknown loss field: " + label);
            }
        });
        return this;
    }

    /** Review step: "Verified" or "Not verified ..." */
    public String policyCheck() {
        return textOf(POLICY_CHECK);
    }

    /** Review step: the coverage that applies, e.g. "Collision". */
    public String coverageCheck() {
        return textOf(COVERAGE_CHECK);
    }

    public List<String> exposuresToCreate() {
        return textsOf(EXPOSURES_TO_CREATE);
    }

    /** Finish: creates the claim and opens the claim file. */
    public ClaimPage finish() {
        clickAndWaitForRender(FINISH);
        ClaimPage claim = new ClaimPage(driver);
        claim.waitUntilLoaded();
        return claim;
    }
}
