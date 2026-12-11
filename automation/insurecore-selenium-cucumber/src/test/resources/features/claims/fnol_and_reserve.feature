# Walkthrough Part 10 (Claims), steps 10.1, 10.4, 10.5 and 10.7. Requirements CLM-1, CLM-4, CLM-6, RES-1, RES-2.
# PA0005001 has a collision deductible of $500 and a comprehensive deductible of $250. The seed already has
# claim CL0007001, so the next claim is CL0007002.
@claims @PA
Feature: Adjuster reports a new claim (FNOL) and sets the reserve
  As an Adjuster
  I want to record a loss on a policy and set a reserve on its exposure
  So that the claim can be handled and paid

  Background:
    Given "adj1" is logged in

  @smoke @regression @CLM-1 @CLM-4 @CLM-6 @RES-1
  Scenario: File a collision claim on PA0005001 and set a reserve within authority
    When the user opens "New Claim..." from the "Claim" tab
    And the user searches the policy "pa0005001" for the claim
    Then the selected policy shows "PA0005001"
    When the user continues to the claim details
    And the user enters the loss details:
      | Loss Date     | 5 days ago                                 |
      | Loss Type     | Collision                                  |
      | Cause         | Rear-end collision                         |
      | Loss Location | Lamar Blvd and 5th St, Austin TX           |
      | At fault      | No                                         |
      | Injuries      | No                                         |
      | Driver        | 1 - John Smith                             |
      | Vehicle       | 1 - 2019 Honda Accord                      |
      | Description   | Insured was rear-ended at a traffic light. |
      | Reported By   | Insured                                    |
      | Reporter Name | John Smith                                 |
    And the user continues to the claim review
    Then the policy check is "Verified" and the coverage is "Collision"
    And the exposures to be created are:
      | Vehicle Damage - Collision, deductible $500.00 |
    When the user finishes the claim
    Then the message "Claim CL0007002 was created." is shown
    And the claim number is "CL0007002" with status "Open"
    And the claim financials are:
      | Total Reserve     | $0.00 |
      | Total Paid        | $0.00 |
      | Pending approval  | $0.00 |
      | Remaining Reserve | $0.00 |
    And exposure 1 is "Vehicle Damage" for "Collision" with deductible left "$500.00"
    When the user sets the reserve of exposure 1 to "2500" with reason "Initial estimate"
    Then the message "The reserve was updated to $2,500.00." is shown
    And the claim financials are:
      | Total Reserve     | $2,500.00 |
      | Remaining Reserve | $2,500.00 |

  @regression @CLM-1
  Scenario: An unknown policy number is not found
    When the user opens "New Claim..." from the "Claim" tab
    And the user searches the policy "pa0099999" for the claim
    Then the error "No policy was found with number PA0099999." is shown

  @regression @RES-2
  Scenario Outline: An Adjuster cannot set a reserve above $10,000.00 (<amount>)
    Given the user opens claim "CL0007001" with the QuickJump box
    When the user sets the reserve of exposure 1 to "<amount>" with reason "Repair estimate received"
    Then the <result>

    Examples:
      | amount   | result                                                                                                 |
      | 10000    | message "The reserve was updated to $10,000.00." is shown                                              |
      | 10000.01 | error "The reserve exceeds your authority of $10,000.00. A Claims Supervisor must set it." is shown |
