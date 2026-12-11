# PRACTICE - mirrors walkthrough Part 7 (Policy change, steps 7.3 to 7.8) and the Policy Change labs of the app.
# Requirements CHG-1, CHG-2, CHG-4.
#
# What you build:
#   - PolicySummaryPage: open a policy by QuickJump is already there (TabBar.quickJump); startPolicyChange() exists,
#     check that it works and add a method that reads the "Job in progress" banner if you need it.
#   - SubmissionWizard: methods that read the change panel of the Quote step
#     (ids QuoteScreen-ChangeNew, QuoteScreen-ChangeDays, QuoteScreen-ChangeProrated, QuoteScreen-ChangeTotal)
#     and an issueChange() for Bind Options > Issue Change (same id as Issue Policy) + the confirmation dialog.
#   - Steps in a new class steps/PolicyChangeSteps.java. Reuse the vehicle step of PolicySteps where you can.
# Tip: the effective date of change is "today", so the numbers only match on the day you reset the data.
@policy @PA @practice @CHG-2 @CHG-4
Feature: Personal Auto mid-term change - add a second car

  Background:
    Given "agent1" is logged in
    And the user opens policy "PA0005001" with the QuickJump box

  Scenario: Add a second vehicle mid-term and issue the change
    When the user starts a policy change effective "today" with description "Add a second car"
    Then the change job opens at "Policy Info" with Effective Date, Term, Base State and Payment Plan read only
    When the user moves to the "Vehicles" step of the change
    And the user adds a vehicle that is 4 years old with:
      | VIN            | 2T1BR32E64C123456 |
      | Make           | Toyota            |
      | Model          | Corolla           |
      | Cost New       | 23000             |
      | Primary Use    | Commute           |
      | Annual Mileage | 12000             |
      | Garaging ZIP   | 78701             |
    And the user quotes the policy change
    Then the policy change panel shows:
      | Current term premium | $480.00    |
      | New term premium     | $912.00    |
      | Difference           | $432.00    |
      | Days remaining       | 335 of 365 |
      | Prorated change      | $396.49    |
      | Surcharge (2.5%)     | $9.91      |
      | Total change         | $406.40    |
    When the user issues the policy change
    Then the message "The policy change was issued. Premium change: $406.40." is shown
    And the policy total premium is "$923.40"
    And the policy has 2 vehicles
    And the billing account of "PA0005001" has a billed invoice "Policy change" of "$406.40"
