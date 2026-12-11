# PRACTICE - mirrors walkthrough Part 8 (Renewal, steps 8.1 to 8.6) and the Renewal labs of the app.
# Requirements REN-1, REN-2, REN-3.
#
# What you build:
#   - A TestLabPanel page object for the purple "Test Lab" button (id TestLab-toggle) and its billing date
#     buttons (TestLab-clock1, TestLab-clock7, TestLab-clock30, TestLab-clock0). The Test Lab is a tool for
#     testers, not part of the application, but it is the only way to move the simulated billing date.
#     (Alternative: set localStorage 'insurecore.clock' with a JavascriptExecutor - discuss which is better.)
#   - PolicySummaryPage.renewPolicy() exists; add a way to read the renewal job (Info Bar id InfoBar-Job).
#   - SubmissionWizard: read the line "Renewal rate adjustment (3%)" (id QuoteScreen-Adjustment) and an
#     issueRenewal() (Bind Options > Issue Renewal, same id as Issue Policy).
#   - Steps in steps/RenewalSteps.java.
@policy @PA @practice @REN-1 @REN-2
Feature: Personal Auto renewal

  Background:
    Given "agent1" is logged in
    And the user opens policy "PA0005001" with the QuickJump box

  Scenario: A policy cannot be renewed more than 60 days before it expires
    When the user chooses Actions > Renew Policy
    Then the error "A policy can be renewed at most 60 days before it expires." is shown

  Scenario: Renew PA0005001 within 60 days of expiry and issue the renewal
    Given the billing date is moved 277 days ahead in the Test Lab
    When the user chooses Actions > Renew Policy
    Then a renewal job opens at "Policy Info" with the Effective Date equal to the policy expiration date
    When the user continues through the renewal to the quote
    Then the quote shows:
      | Premium    | $494.40 |
      | Policy fee | $25.00  |
      | Surcharge  | $12.36  |
      | Total Cost | $531.76 |
    And the quote has a renewal rate adjustment of "$14.40"
    When the user issues the renewal
    Then the policy number is "PA0005001-02"
    And the policy status is "In Force"
    And the old policy "PA0005001" shows "Renewed as PA0005001-02"
