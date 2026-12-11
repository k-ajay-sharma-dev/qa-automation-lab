# Walkthrough Part 11 (Billing and payments), steps 11.1, 11.4 and 11.5. Requirements BIL-3, PMT-1, PMT-3, PMT-4, ROL-7.
# Seed data after a reset: PA0005001 on the Monthly plan, invoice 1 (down payment $103.40) paid by check 1001,
# invoice 2 ($40.60) due today.
@billing
Feature: Billing Clerk records a payment on a billing account
  As a Billing Clerk
  I want to record the payments customers send
  So that the invoices are paid and the account stays current

  Background:
    Given "bill1" is logged in
    And the user opens the billing account of policy "PA0005001"

  @smoke @regression @BIL-3
  Scenario: The seeded billing account is current
    Then the billing account summary is:
      | Total charges  | $550.00 |
      | Total paid     | $103.40 |
      | Balance due    | $40.60  |
      | Past due       | $0.00   |
      | Credit balance | $0.00   |
      | Account state  | Current |
      | Payment plan   | Monthly |

  @smoke @regression @PMT-1 @PMT-4
  Scenario: A partial check payment is applied to the oldest open invoice
    When the user opens Make Payment
    Then the payment amount is prefilled with "40.60"
    When the user pays "20.00" by "Check" with reference "1002"
    Then the message "Payment #2 of $20.00 was received." is shown
    And the billing account summary is:
      | Total paid  | $123.40 |
      | Balance due | $20.60  |
    And the payment list has 2 payments
    And the last payment is "$20.00" by "Check" reference "1002" with status "Applied"
    And invoice 2 shows applied "$20.00", remaining "$20.60" and status "Billed"

  @regression @PMT-3
  Scenario Outline: Paying the balance due by <method> pays invoice 2 in full
    When the user opens Make Payment
    And the user pays "40.60" by "<method>" with reference "<reference>"
    Then the message "Payment #2 of $40.60 was received." is shown
    And the billing account summary is:
      | Total paid  | $144.00 |
      | Balance due | $0.00   |
    And invoice 2 shows applied "$40.60", remaining "$0.00" and status "Paid"

    Examples:
      | method      | reference |
      | Check       | 1002      |
      | Credit Card | 4242      |
      | ACH         | ACH123456 |
