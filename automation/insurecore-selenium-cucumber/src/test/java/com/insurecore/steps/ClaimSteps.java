package com.insurecore.steps;

import com.insurecore.pages.ClaimFnolPage;
import com.insurecore.pages.ClaimPage;
import com.insurecore.support.ScenarioKey;
import com.insurecore.support.TestContext;
import com.insurecore.support.TestData;
import io.cucumber.datatable.DataTable;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import org.assertj.core.api.SoftAssertions;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** New Claim (FNOL), the claim file and Set Reserve. */
public class ClaimSteps {

    private final TestContext context;

    public ClaimSteps(TestContext context) {
        this.context = context;
    }

    private ClaimFnolPage fnol() {
        return new ClaimFnolPage(context.driver());
    }

    private ClaimPage claim() {
        return new ClaimPage(context.driver());
    }

    // ------------------------------------------------------------------ FNOL wizard

    @When("the user searches the policy {string} for the claim")
    public void theUserSearchesThePolicyForTheClaim(String policyNumber) {
        fnol().waitUntilLoaded().findPolicy(policyNumber);
    }

    @Then("the selected policy shows {string}")
    public void theSelectedPolicyShows(String policyNumber) {
        assertThat(fnol().selectedPolicySummary()).contains(policyNumber).contains("In Force");
    }

    @When("the user continues to the claim details")
    public void theUserContinuesToTheClaimDetails() {
        fnol().next().waitForPageTitle("New Claim - Basic Information");
    }

    /** Loss Date accepts "today", "5 days ago" ... (see TestData.resolveDate). */
    @When("the user enters the loss details:")
    public void theUserEntersTheLossDetails(DataTable table) {
        Map<String, String> data = new LinkedHashMap<>(table.asMap(String.class, String.class));
        data.computeIfPresent("Loss Date", (k, v) -> TestData.resolveDate(v));
        fnol().fillBasicInformation(data);
    }

    @When("the user continues to the claim review")
    public void theUserContinuesToTheClaimReview() {
        ClaimFnolPage fnol = fnol().next();
        assertThat(fnol.messages()).as("validation messages on Basic Information").isEmpty();
        fnol.waitForPageTitle("New Claim - Review and Finish");
    }

    @Then("the policy check is {string} and the coverage is {string}")
    public void thePolicyCheckIs(String policyCheck, String coverage) {
        ClaimFnolPage fnol = fnol();
        assertThat(fnol.policyCheck()).isEqualTo(policyCheck);
        assertThat(fnol.coverageCheck()).isEqualTo(coverage);
    }

    @Then("the exposures to be created are:")
    public void theExposuresToBeCreatedAre(List<String> exposures) {
        assertThat(fnol().exposuresToCreate()).containsExactlyElementsOf(exposures);
    }

    @When("the user finishes the claim")
    public void theUserFinishesTheClaim() {
        ClaimPage claim = fnol().finish();
        context.put(ScenarioKey.CLAIM_NUMBER, claim.claimNumber());
    }

    // ------------------------------------------------------------------ claim file

    @Then("the claim number is {string} with status {string}")
    public void theClaimNumberIsWithStatus(String number, String status) {
        ClaimPage claim = claim().waitUntilLoaded();
        assertThat(claim.claimNumber()).isEqualTo(number);
        assertThat(claim.status()).isEqualTo(status);
    }

    @Then("the claim financials are:")
    public void theClaimFinancialsAre(DataTable table) {
        ClaimPage claim = claim().waitUntilLoaded();
        SoftAssertions softly = new SoftAssertions();
        table.asMap(String.class, String.class).forEach((field, expected) -> {
            String actual = switch (field) {
                case "Total Reserve" -> claim.totalReserve();
                case "Total Paid" -> claim.totalPaid();
                case "Pending approval" -> claim.pendingApproval();
                case "Remaining Reserve" -> claim.remainingReserve();
                default -> throw new IllegalArgumentException("Unknown financials field: " + field);
            };
            softly.assertThat(actual).as(field).isEqualTo(expected);
        });
        softly.assertAll();
    }

    @Then("exposure {int} is {string} for {string} with deductible left {string}")
    public void exposureIs(int n, String type, String coverage, String deductibleLeft) {
        // cells: #, Type, Claimant, Coverage, Deductible left, Reserve, Paid, Remaining, Status, (actions)
        List<String> row = claim().waitUntilLoaded().exposureRow(n);
        SoftAssertions softly = new SoftAssertions();
        softly.assertThat(row.get(1)).as("type").isEqualTo(type);
        softly.assertThat(row.get(3)).as("coverage").isEqualTo(coverage);
        softly.assertThat(row.get(4)).as("deductible left").isEqualTo(deductibleLeft);
        softly.assertThat(row.get(8)).as("status").isEqualTo("Open");
        softly.assertAll();
    }

    @Given("the user sets the reserve of exposure {int} to {string} with reason {string}")
    public void theUserSetsTheReserve(int exposure, String amount, String reason) {
        claim().waitUntilLoaded().openSetReserve(exposure).setReserve(amount, reason);
    }
}
