package com.insurecore.steps;

import com.insurecore.pages.BillingPage;
import com.insurecore.pages.TabBar;
import com.insurecore.support.TestContext;
import io.cucumber.datatable.DataTable;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import org.assertj.core.api.SoftAssertions;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** Billing accounts and Make Payment. */
public class BillingSteps {

    private final TestContext context;

    public BillingSteps(TestContext context) {
        this.context = context;
    }

    private BillingPage billing() {
        return new BillingPage(context.driver());
    }

    @Given("the user opens the billing account of policy {string}")
    public void theUserOpensTheBillingAccountOfPolicy(String policyNumber) {
        new TabBar(context.driver()).openTab("Billing");
        billing().openAccount(policyNumber);
    }

    @Then("the billing account summary is:")
    public void theBillingAccountSummaryIs(DataTable table) {
        BillingPage billing = billing();
        SoftAssertions softly = new SoftAssertions();
        table.asMap(String.class, String.class).forEach((field, expected) -> {
            String actual = switch (field) {
                case "Total charges" -> billing.totalCharges();
                case "Total paid" -> billing.totalPaid();
                case "Balance due" -> billing.balanceDue();
                case "Past due" -> billing.pastDue();
                case "Credit balance" -> billing.creditBalance();
                case "Account state" -> billing.accountState();
                case "Payment plan" -> billing.paymentPlan();
                default -> throw new IllegalArgumentException("Unknown billing summary field: " + field);
            };
            softly.assertThat(actual).as(field).isEqualTo(expected);
        });
        softly.assertAll();
    }

    @Given("the user opens Make Payment")
    public void theUserOpensMakePayment() {
        billing().openMakePayment();
    }

    @Then("the payment amount is prefilled with {string}")
    public void thePaymentAmountIsPrefilledWith(String amount) {
        assertThat(billing().prefilledAmount()).isEqualTo(amount);
    }

    @When("the user pays {string} by {string} with reference {string}")
    public void theUserPaysBy(String amount, String method, String reference) {
        billing().enterPayment(amount, method, reference).submitPayment();
    }

    @Then("the payment list has {int} payments")
    public void thePaymentListHasPayments(int count) {
        assertThat(billing().paymentCount()).isEqualTo(count);
    }

    @Then("the last payment is {string} by {string} reference {string} with status {string}")
    public void theLastPaymentIs(String amount, String method, String reference, String status) {
        // cells: #, Received, Method, Reference, Amount, Status, By, (action)
        List<String> row = billing().lastPaymentRow();
        SoftAssertions softly = new SoftAssertions();
        softly.assertThat(row.get(2)).as("method").isEqualTo(method);
        softly.assertThat(row.get(3)).as("reference").isEqualTo(reference);
        softly.assertThat(row.get(4)).as("amount").isEqualTo(amount);
        softly.assertThat(row.get(5)).as("status").startsWith(status);
        softly.assertAll();
    }

    @Then("invoice {int} shows applied {string}, remaining {string} and status {string}")
    public void invoiceShows(int invoice, String applied, String remaining, String status) {
        // cells: #, Description, Bill date, Due, Amount, Applied, Remaining, Status
        List<String> row = billing().invoiceRow(invoice);
        SoftAssertions softly = new SoftAssertions();
        softly.assertThat(row.get(0)).as("invoice #").isEqualTo(String.valueOf(invoice));
        softly.assertThat(row.get(5)).as("applied").isEqualTo(applied);
        softly.assertThat(row.get(6)).as("remaining").isEqualTo(remaining);
        softly.assertThat(row.get(7)).as("status").isEqualTo(status);
        softly.assertAll();
    }
}
