# PRACTICE - mirrors walkthrough Part 10 (Claims, steps 10.10 and 10.15) and the claim close / reopen labs
# (ticket "Reopen a closed claim", requirement REO-1). Requirements CLS-1, CLS-2, CLS-3, PAY-6, ROL-6, REO-1.
#
# Seed claim CL0007001: reserve $7,500.00 on exposure 1 and payment #1 ($5,500.00 net) pending approval.
#
# What you build:
#   - ClaimPage: Actions > Close Claim (ids ClaimFile-Actions, ClaimFile-Actions-Close) + the dialog,
#     Actions > Reopen Claim (id ClaimFile-Actions-Reopen). Reopen opens its OWN screen (#/claim/{id}/reopen,
#     REO-1): inspect it and build a ReopenClaimPage (reason field and Submit button - find the ids yourself).
#   - Reuse the NewPaymentPage of practice_payment_approval.feature for the Final payment.
#   - Steps in steps/ClaimLifecycleSteps.java.
@claims @PA @practice @CLS-3 @REO-1
Feature: Close a claim and reopen it

  Background:
    Given "sup1" is logged in
    And the user opens claim "CL0007001" with the QuickJump box

  Scenario: A claim with a pending payment cannot be closed
    When the user chooses Actions > Close Claim
    Then the error "The claim cannot be closed:" is shown
    And the error "Payment #1 is waiting for approval." is shown

  Scenario: Pay the rest as Final, close the claim and reopen it
    Given the supervisor approves payment 1
    And the user makes a "Final" payment of "2000" to "Capital City Auto Body" on exposure 1
    Then exposure 1 has the status "Closed"
    When the user chooses Actions > Close Claim and confirms the dialog
    Then the message "Claim CL0007001 was closed." is shown
    And the claim status is "Closed"
    When the user chooses Actions > Reopen Claim
    And the user reopens the claim with the reason "Supplement received from the body shop"
    Then the claim status is "Open"

  Scenario: An Adjuster cannot reopen a closed claim
    Given the claim "CL0007001" has been closed by the supervisor
    When the user switches user to "adj1"
    And the user opens claim "CL0007001" with the QuickJump box
    Then the Reopen Claim action is greyed out
