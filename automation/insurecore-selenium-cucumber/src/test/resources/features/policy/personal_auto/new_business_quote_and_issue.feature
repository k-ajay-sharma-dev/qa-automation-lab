# Walkthrough Part 2 (Accounts, step 2.5), Part 3 (the submission happy path, steps 3.1 to 3.17) and Part 6
# (bind and issue). Expected values: requirements RAT-1 to RAT-9, BIL-3, BND-1.
@policy @PA
Feature: Personal Auto new business - quote and issue a policy for a new customer
  As a Producer
  I want to open an account for a new customer, quote a Personal Auto policy and issue it
  So that the customer is insured from the effective date

  Background:
    Given "agent1" is logged in

  @smoke @regression @ACC-1
  Scenario: Create a person account
    When the user creates a new account with:
      | Account Type  | Person                |
      | First Name    | Eva                   |
      | Last Name     | Stone                 |
      | Date of Birth | 05/17/1988            |
      | Address       | 1 Elm St              |
      | City          | Austin                |
      | State         | TX                    |
      | ZIP Code      | 78701                 |
      | Phone         | 512-555-0100          |
      | Email         | eva.stone@example.com |
    Then the message "Account 1005 was created." is shown
    And the account file of account "1005" is displayed

  @smoke @regression @RAT-1 @RAT-9 @BND-1
  Scenario: Quote and issue a Personal Auto policy through the whole wizard
    Given the user creates a new account with:
      | Account Type  | Person                |
      | First Name    | Eva                   |
      | Last Name     | Stone                 |
      | Date of Birth | 05/17/1988            |
      | Address       | 1 Elm St              |
      | City          | Austin                |
      | State         | TX                    |
      | ZIP Code      | 78701                 |
      | Phone         | 512-555-0100          |
      | Email         | eva.stone@example.com |
    When the user starts a new submission for the account
    Then the wizard shows the step "Offerings"
    And the product "Personal Auto" is selected
    When the user answers the qualification questions:
      | cancelled  | No |
      | commercial | No |
      | dui        | No |
    Then the wizard shows the step "Policy Info"
    And the policy info defaults are:
      | Effective Date | tomorrow  |
      | Term           | 12 Months |
      | Base State     | TX        |
      | Payment Plan   | Monthly   |
    When the user continues to the next step
    And the user adds the account holder as a driver with:
      | License Number | E1234567 |
      | License State  | TX       |
      | Years Licensed | 15       |
      | Accidents      | 0        |
      | Violations     | 0        |
    And the user continues to the next step
    And the user adds a vehicle that is 5 years old with:
      | VIN            | 1HGCM82633A004352 |
      | Make           | Honda             |
      | Model          | Civic             |
      | Cost New       | 24000             |
      | Primary Use    | Commute           |
      | Annual Mileage | 12000             |
      | Garaging ZIP   | 78701             |
    And the user continues to the next step
    Then the wizard shows the step "Coverages"
    And the coverages are "100/300" liability, "500" collision and "250" comprehensive
    When the user continues to the next step
    Then the wizard shows the step "Risk Analysis"
    And the risk analysis says "No underwriting issues were found."
    When the user continues to the next step
    Then the wizard shows the step "Quote"
    And the quote shows:
      | Premium       | $480.00 |
      | Policy fee    | $25.00  |
      | Surcharge     | $12.00  |
      | Total Cost    | $517.00 |
      | Driver factor | 1       |
    And the worksheet shows "Total cost $517.00"
    When the user continues to the next step
    Then the wizard shows the step "Policy Review"
    And the policy review total cost is "$517.00" with a payment schedule of 12 invoices
    When the user issues the policy
    Then a policy is created with a number in the format "PA" followed by 7 digits
    And the policy number is "PA0005002"
    And the policy status is "In Force"
    And the policy total premium is "$517.00"
    And the message "Policy PA0005002 was issued and is In Force." is shown

  @regression @RAT-1 @SUB-7
  Scenario Outline: The base state drives the premium (<state>)
    Given the user creates a new account with:
      | Account Type  | Person     |
      | First Name    | Eva        |
      | Last Name     | Stone      |
      | Date of Birth | 05/17/1988 |
      | Address       | 1 Elm St   |
      | City          | Austin     |
      | State         | <state>    |
      | ZIP Code      | 78701      |
    And the user starts a new submission for the account
    And the user answers the qualification questions:
      | cancelled  | No |
      | commercial | No |
      | dui        | No |
    And the user continues to the next step
    And the user adds the account holder as a driver with:
      | License Number | E1234567 |
      | License State  | TX       |
      | Years Licensed | 15       |
    And the user continues to the next step
    And the user adds a vehicle that is 5 years old with:
      | VIN            | 1HGCM82633A004352 |
      | Make           | Honda             |
      | Model          | Civic             |
      | Cost New       | 24000             |
      | Primary Use    | Commute           |
      | Annual Mileage | 12000             |
      | Garaging ZIP   | 78701             |
    And the user continues to the next step
    And the user continues to the next step
    When the user continues to the next step
    Then the wizard shows the step "Quote"
    And the quote shows:
      | Premium    | <premium> |
      | Total Cost | <total>   |

    Examples: walkthrough Part 4, rows 4.1 and 4.2
      | state | premium | total   |
      | TX    | $480.00 | $517.00 |
      | CA    | $520.00 | $558.00 |
