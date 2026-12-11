package com.insurecore.pages;

import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;

import java.util.List;
import java.util.stream.Collectors;

/**
 * Billing: the Billing Accounts list (#/billing), a billing account (#/billing/{id}) and the Make Payment
 * screen (#/billing/{id}/pay). Only a Billing Clerk can record payments (ROL-7).
 */
public class BillingPage extends BasePage {

    // billing account summary
    private static final By TOTAL_CHARGES = By.id("BillingAccount-Total");
    private static final By TOTAL_PAID = By.id("BillingAccount-Paid");
    private static final By BALANCE_DUE = By.id("BillingAccount-Due");
    private static final By PAST_DUE = By.id("BillingAccount-PastDue");
    private static final By CREDIT = By.id("BillingAccount-Credit");
    private static final By ACCOUNT_STATE = By.id("BillingAccount-State");
    private static final By PAYMENT_PLAN = By.id("BillingAccount-Plan");
    private static final By PAYMENT_ROWS = By.cssSelector("#BillingAccount-PaymentsLV tbody tr");
    private static final By INVOICE_ROWS = By.cssSelector("#BillingAccount-InvoicesLV tbody tr");

    // Actions menu
    private static final By ACTIONS = By.id("BillingAccount-Actions");
    private static final By ACTION_MAKE_PAYMENT = By.id("BillingAccount-Actions-Pay");

    // Make Payment screen
    private static final String PAY = "MakePayment-MakePaymentScreen-MakePaymentDV-";
    private static final By PAY_AMOUNT = By.id(PAY + "amount");
    private static final By PAY_METHOD = By.id(PAY + "method");
    private static final By PAY_REFERENCE = By.id(PAY + "ref");
    private static final By PAY_DATE = By.id(PAY + "date");
    private static final By PAY_BALANCE_DUE = By.id("MakePayment-Due");
    private static final By PAY_SUBMIT = By.id("MakePayment-Submit");

    public BillingPage(WebDriver driver) {
        super(driver);
    }

    /** From the Billing Accounts list, opens the billing account of a policy, e.g. "PA0005001". */
    public BillingPage openAccount(String policyNumber) {
        waitForPageTitle("Billing Accounts");
        clickAndWaitForRender(By.xpath("//table[@id='BillingAccountsLV']//a[normalize-space()='" + policyNumber + "']"));
        waitForPageTitle("Billing - " + policyNumber);
        return this;
    }

    public String totalCharges() {
        return textOf(TOTAL_CHARGES);
    }

    public String totalPaid() {
        return textOf(TOTAL_PAID);
    }

    public String balanceDue() {
        return textOf(BALANCE_DUE);
    }

    public String pastDue() {
        return textOf(PAST_DUE);
    }

    public String creditBalance() {
        return textOf(CREDIT);
    }

    public String accountState() {
        return textOf(ACCOUNT_STATE);
    }

    public String paymentPlan() {
        return textOf(PAYMENT_PLAN);
    }

    public int paymentCount() {
        return driver.findElements(PAYMENT_ROWS).size();
    }

    /** Cells of the last row of the Payments list: #, Received, Method, Reference, Amount, Status, By, (action). */
    public List<String> lastPaymentRow() {
        List<WebElement> rows = driver.findElements(PAYMENT_ROWS);
        if (rows.isEmpty()) {
            throw new IllegalStateException("The Payments list is empty");
        }
        return rows.get(rows.size() - 1).findElements(By.tagName("td")).stream()
            .map(td -> td.getText().trim())
            .collect(Collectors.toList());
    }

    /**
     * Cells of the invoice whose # column is {@code n}: #, Description, Bill date, Due, Amount, Applied, Remaining, Status.
     * Note: the row ids BillingAccount-InvoicesLV-{k} follow the display order (by due date), not the invoice
     * number - a fee invoice added later sits between the installments - so the row is found by its # cell.
     */
    public List<String> invoiceRow(int n) {
        return invoiceRows().stream()
            .filter(cells -> cells.get(0).equals(String.valueOf(n)))
            .findFirst()
            .orElseThrow(() -> new IllegalStateException("No invoice #" + n + " in the Invoices list"));
    }

    /** Cells of the first invoice whose Description starts with {@code description}, e.g. "Returned payment fee". */
    public List<String> invoiceRowByDescription(String description) {
        return invoiceRows().stream()
            .filter(cells -> cells.get(1).startsWith(description))
            .findFirst()
            .orElseThrow(() -> new IllegalStateException("No invoice '" + description + "' in the Invoices list"));
    }

    private List<List<String>> invoiceRows() {
        visible(INVOICE_ROWS);
        return driver.findElements(INVOICE_ROWS).stream()
            .map(tr -> {
                List<String> cells = tr.findElements(By.tagName("td")).stream()
                    .map(td -> td.getText().trim())
                    .collect(Collectors.toList());
                // a Billing Clerk sees a selection checkbox in the first column: drop it so indexes are the same for every role
                return cells.size() > 8 ? cells.subList(cells.size() - 8, cells.size()) : cells;
            })
            .collect(Collectors.toList());
    }

    /** Actions > Make Payment. */
    public BillingPage openMakePayment() {
        clickAndWaitForRender(ACTIONS);
        clickAndWaitForRender(ACTION_MAKE_PAYMENT);
        waitForPageTitle("Make Payment");
        return this;
    }

    public String prefilledAmount() {
        return valueOf(PAY_AMOUNT);
    }

    public String makePaymentBalanceDue() {
        return textOf(PAY_BALANCE_DUE);
    }

    public String dateReceived() {
        return valueOf(PAY_DATE);
    }

    /** Fills Amount, Payment Method and Reference; Date Received keeps its default (the billing date). */
    public BillingPage enterPayment(String amount, String method, String reference) {
        type(PAY_AMOUNT, amount);
        selectByText(PAY_METHOD, method);
        if (reference != null && !reference.isEmpty()) {
            type(PAY_REFERENCE, reference);
        }
        return this;
    }

    /** Submit: on success the billing account opens with "Payment #n of $x was received." */
    public BillingPage submitPayment() {
        clickAndWaitForRender(PAY_SUBMIT);
        return this;
    }
}
