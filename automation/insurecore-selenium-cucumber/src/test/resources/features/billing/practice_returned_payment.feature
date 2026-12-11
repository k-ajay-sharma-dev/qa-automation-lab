# PRACTICE - mirrors walkthrough Part 11 (Billing and payments, step 11.8) and the Billing labs of the app
# (returned payment). Requirement PMT-5.
#
# What you build:
#   - BillingPage: reverse a payment row (button id BillingAccount-PaymentsLV-{row}-Reverse, row is 0 based),
#     choose the reason in the dialog (select id ReversePayment-Reason) and confirm (ConfirmDialog-OK).
#   - Use BillingPage.invoiceRowByDescription() for the fee invoice. Watch out: the invoice list is ordered by
#     due date, so the new fee invoice (#13, due today) is NOT the last row and the row ids do not follow #.
#   - Payment rows: find the row by its # cell as invoiceRow() does - do not trust the row index.
#   - Steps in a new class steps/ReturnedPaymentSteps.java (or extend BillingSteps).
# Think about it: which value proves the fee was charged - the invoice row, Total charges, or both?
@billing @practice @PMT-5
Feature: Returned (bounced) payment and the returned payment fee

  Background:
    Given "bill1" is logged in
    And the user opens the billing account of policy "PA0005001"
    And the user opens Make Payment
    And the user pays "40.60" by "Check" with reference "1002"

  Scenario: A check payment comes back NSF
    When the user reverses payment 2 with the reason "Insufficient funds (NSF)"
    Then the message "Payment #2 was reversed." is shown
    And payment 2 has the status "Reversed"
    And invoice 2 shows applied "$0.00", remaining "$40.60" and status "Billed"
    And there is an invoice "Returned payment fee" of "$25.00"
    And the billing account summary is:
      | Total charges | $575.00 |
      | Balance due   | $65.60  |
