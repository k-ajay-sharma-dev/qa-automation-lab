# PRACTICE - mirrors walkthrough Part 10 (Claims, steps 10.6 to 10.11) and the Claims payment labs of the app.
# Requirements PAY-2, PAY-4, PAY-5, ROL-6. Payment authority: Adjuster $5,000.00, Claims Supervisor $25,000.00.
#
# What you build:
#   - A NewPaymentPage page object for #/claim/{id}/payment/{exposure}. Ids: NewPayment-NewPaymentScreen-NewPaymentDV-payee,
#     ...-kind_0 (Partial) / ...-kind_1 (Final), ...-gross; buttons NewPayment-Preview, NewPayment-Submit;
#     preview ids NewPayment-Ded, NewPayment-Net, NewPayment-Route. Open it from the exposure row
#     (id ClaimFile-ExposuresLV-{row}-Pay) on ClaimPage.
#   - ClaimPage: read the Payments list (id ClaimFile-PaymentsLV) and click Approve / Reject
#     (ids ClaimFile-PaymentsLV-{row}-Approve / -Reject; only a Claims Supervisor sees them).
#   - Steps in steps/ClaimPaymentSteps.java. Switch user inside the scenario with TabBar.switchUserTo().
@claims @PA @practice @PAY-4 @ROL-6
Feature: A claim payment above the Adjuster's authority is approved by the Claims Supervisor

  Background:
    Given "adj1" is logged in
    And the user opens "New Claim..." from the "Claim" tab
    And the user searches the policy "PA0005001" for the claim
    And the user continues to the claim details
    And the user enters the loss details:
      | Loss Date     | 3 days ago                              |
      | Loss Type     | Collision                               |
      | Loss Location | I-35 frontage road, Austin TX           |
      | At fault      | Yes                                     |
      | Injuries      | No                                      |
      | Driver        | 1 - John Smith                          |
      | Vehicle       | 1 - 2019 Honda Accord                   |
      | Description   | Insured slid into a guard rail in rain. |
      | Reported By   | Insured                                 |
      | Reporter Name | John Smith                              |
    And the user continues to the claim review
    And the user finishes the claim
    And the user sets the reserve of exposure 1 to "7500" with reason "Initial estimate"

  Scenario: Adjuster pays $6,000 gross, the Supervisor approves the net $5,500
    When the user previews a "Partial" payment of "6000" to "Capital City Auto Body" on exposure 1
    Then the payment preview shows deductible "-$500.00", net "$5,500.00" and routing "Sent to a Claims Supervisor for approval"
    When the user submits the payment
    Then the message "Payment #1 of $5,500.00 net is waiting for Claims Supervisor approval." is shown
    And the claim financials are:
      | Total Reserve     | $7,500.00 |
      | Total Paid        | $0.00     |
      | Pending approval  | $5,500.00 |
      | Remaining Reserve | $2,000.00 |
    And the Adjuster sees no Approve button on payment 1
    When the user switches user to "sup1"
    And the supervisor opens the claim from "Payments Awaiting Approval" and approves payment 1
    Then payment 1 has the status "Paid"
    And the claim financials are:
      | Total Paid        | $5,500.00 |
      | Pending approval  | $0.00     |
      | Remaining Reserve | $2,000.00 |
