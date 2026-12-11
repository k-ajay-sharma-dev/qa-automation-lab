package com.insurecore.steps;

import com.insurecore.pages.AccountFilePage;
import com.insurecore.pages.NewAccountPage;
import com.insurecore.pages.PolicySummaryPage;
import com.insurecore.pages.SubmissionWizard;
import com.insurecore.pages.TabBar;
import com.insurecore.support.ScenarioKey;
import com.insurecore.support.TestContext;
import com.insurecore.support.TestData;
import io.cucumber.datatable.DataTable;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import org.assertj.core.api.SoftAssertions;

import java.util.LinkedHashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Accounts, the submission wizard (Personal Auto) and the policy file. */
public class PolicySteps {

    private final TestContext context;

    public PolicySteps(TestContext context) {
        this.context = context;
    }

    private SubmissionWizard wizard() {
        return new SubmissionWizard(context.driver());
    }

    private PolicySummaryPage policy() {
        return new PolicySummaryPage(context.driver());
    }

    // ------------------------------------------------------------------ accounts

    @Given("the user creates a new account with:")
    public void theUserCreatesANewAccountWith(DataTable table) {
        new TabBar(context.driver()).openMenuItem("Account", "New Account...");
        AccountFilePage file = new NewAccountPage(context.driver())
            .waitUntilLoaded()
            .fill(table.asMap(String.class, String.class))
            .createAccount();
        context.put(ScenarioKey.ACCOUNT_NUMBER, file.accountNumber());
    }

    @Then("the account file of account {string} is displayed")
    public void theAccountFileOfAccountIsDisplayed(String accountNumber) {
        AccountFilePage file = new AccountFilePage(context.driver()).waitUntilLoaded();
        assertThat(file.accountNumber()).isEqualTo(accountNumber);
        assertThat(file.pageTitle()).isEqualTo("Account File Summary");
    }

    // ------------------------------------------------------------------ submission wizard

    @Given("the user starts a new submission for the account")
    public void theUserStartsANewSubmissionForTheAccount() {
        SubmissionWizard wizard = new AccountFilePage(context.driver()).waitUntilLoaded().startNewSubmission();
        // "Submission SUB-3002" -> "3002"
        context.put(ScenarioKey.SUBMISSION_ID, wizard.jobTitle().replaceAll("\\D", ""));
    }

    @Then("the wizard shows the step {string}")
    public void theWizardShowsTheStep(String step) {
        wizard().waitForStep(step);
        assertThat(wizard().pageTitle()).startsWith(step);
    }

    @Then("the product {string} is selected")
    public void theProductIsSelected(String product) {
        SubmissionWizard wizard = wizard();
        assertThat(wizard.isProductSelected(product)).as("product '%s' selected", product).isTrue();
        assertThat(wizard.producer()).isEqualTo("Northwind Insurance Agency (NW-001)");
    }

    /**
     * Moves from Offerings to Qualification if needed, answers every question of the table
     * (key = cancelled | commercial | dui) and clicks Next.
     */
    @When("the user answers the qualification questions:")
    public void theUserAnswersTheQualificationQuestions(DataTable table) {
        SubmissionWizard wizard = wizard();
        if (wizard.pageTitle().startsWith("Offerings")) {
            wizard.next().waitForStep("Qualification");
        }
        table.asMap(String.class, String.class).forEach(wizard::answerQualification);
        wizard.next();
    }

    @Then("the policy info defaults are:")
    public void thePolicyInfoDefaultsAre(DataTable table) {
        Map<String, String> expected = table.asMap(String.class, String.class);
        SubmissionWizard wizard = wizard().waitForStep("Policy Info");
        SoftAssertions softly = new SoftAssertions();
        expected.forEach((field, value) -> {
            switch (field) {
                case "Effective Date" -> softly.assertThat(wizard.effectiveDate()).as(field).isEqualTo(TestData.resolveDate(value));
                case "Term" -> softly.assertThat(wizard.term()).as(field).isEqualTo(value);
                case "Base State" -> softly.assertThat(wizard.baseState()).as(field).isEqualTo(value);
                case "Payment Plan" -> softly.assertThat(wizard.paymentPlan()).as(field).isEqualTo(value);
                default -> throw new IllegalArgumentException("Unknown Policy Info field: " + field);
            }
        });
        softly.assertAll();
    }

    @When("the user continues to the next step")
    public void theUserContinuesToTheNextStep() {
        wizard().next();
    }

    @When("the user adds the account holder as a driver with:")
    public void theUserAddsTheAccountHolderAsADriverWith(DataTable table) {
        SubmissionWizard wizard = wizard().waitForStep("Drivers");
        wizard.addAccountHolderAsDriver();
        // the new driver is the last row; name, date of birth and license state are prefilled from the account
        wizard.fillDriver(wizard.driverCount() - 1, table.asMap(String.class, String.class));
    }

    @When("the user adds a vehicle that is {int} years old with:")
    public void theUserAddsAVehicleThatIsYearsOldWith(int age, DataTable table) {
        SubmissionWizard wizard = wizard().waitForStep("Vehicles");
        wizard.addVehicle();
        Map<String, String> data = new LinkedHashMap<>();
        data.put("Model Year", TestData.modelYearForAge(age));
        data.putAll(table.asMap(String.class, String.class));
        // the vehicle that Add Vehicle just created is the last row of the Vehicles list
        wizard.fillVehicle(wizard.vehicleCount() - 1, data);
    }

    @Then("the coverages are {string} liability, {string} collision and {string} comprehensive")
    public void theCoveragesAre(String liability, String collision, String comprehensive) {
        SubmissionWizard wizard = wizard().waitForStep("Coverages");
        SoftAssertions softly = new SoftAssertions();
        softly.assertThat(wizard.coverage("liab")).as("liability").isEqualTo(liability);
        softly.assertThat(wizard.coverage("coll")).as("collision deductible").isEqualTo(collision);
        softly.assertThat(wizard.coverage("comp")).as("comprehensive deductible").isEqualTo(comprehensive);
        softly.assertAll();
    }

    @Then("the risk analysis says {string}")
    public void theRiskAnalysisSays(String expected) {
        SubmissionWizard wizard = wizard().waitForStep("Risk Analysis");
        assertThat(wizard.hasNoUnderwritingIssues()).as("no underwriting issues").isTrue();
        assertThat(wizard.noUnderwritingIssuesText()).isEqualTo(expected);
    }

    @Then("the quote shows:")
    public void theQuoteShows(DataTable table) {
        SubmissionWizard wizard = wizard().waitForStep("Quote");
        SoftAssertions softly = new SoftAssertions();
        table.asMap(String.class, String.class).forEach((line, value) -> {
            String actual = switch (line) {
                case "Premium" -> wizard.quotePremium();
                case "Policy fee" -> wizard.quotePolicyFee();
                case "Surcharge" -> wizard.quoteSurcharge();
                case "Total Cost" -> wizard.quoteTotalCost();
                case "Driver factor" -> wizard.driverFactor();
                default -> throw new IllegalArgumentException("Unknown quote line: " + line);
            };
            softly.assertThat(actual).as(line).isEqualTo(value);
        });
        softly.assertAll();
    }

    @Then("the worksheet shows {string}")
    public void theWorksheetShows(String expected) {
        assertThat(wizard().worksheetSummary()).contains(expected);
    }

    @Then("the policy review total cost is {string} with a payment schedule of {int} invoices")
    public void thePolicyReviewTotalCostIs(String total, int invoices) {
        SubmissionWizard wizard = wizard().waitForStep("Policy Review");
        assertThat(wizard.reviewTotalCost()).isEqualTo(total);
        assertThat(wizard.paymentScheduleInvoiceCount()).isEqualTo(invoices);
    }

    @When("the user issues the policy")
    public void theUserIssuesThePolicy() {
        PolicySummaryPage policy = wizard().bindAndIssue();
        context.put(ScenarioKey.POLICY_NUMBER, policy.policyNumber());
    }

    // ------------------------------------------------------------------ policy file

    @Then("a policy is created with a number in the format {string} followed by {int} digits")
    public void aPolicyIsCreatedWithANumberInTheFormat(String prefix, int digits) {
        String number = policy().waitUntilLoaded().policyNumber();
        assertThat(number).matches(prefix + "\\d{" + digits + "}");
    }

    @Then("the policy number is {string}")
    public void thePolicyNumberIs(String expected) {
        assertThat(policy().waitUntilLoaded().policyNumber()).isEqualTo(expected);
    }

    @Then("the policy status is {string}")
    public void thePolicyStatusIs(String expected) {
        PolicySummaryPage policy = policy().waitUntilLoaded();
        assertThat(policy.status()).isEqualTo(expected);
        assertThat(policy.infoBarStatus()).startsWith(expected);
    }

    @Then("the policy total premium is {string}")
    public void thePolicyTotalPremiumIs(String expected) {
        assertThat(policy().waitUntilLoaded().totalPremium()).isEqualTo(expected);
    }
}
