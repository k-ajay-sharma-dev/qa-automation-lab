# Walkthrough Part 1 (Login and roles), steps 1.4 to 1.7, and the Switch User list of the Tab Bar.
# Requirements ROL-3, ROL-5, ROL-7.
@common @roles
Feature: Role based access and Switch User
  The lab steps change roles often, so the Tab Bar has a Switch User list that logs out and logs in
  as another training user in one step. Every role only reaches the screens it is allowed to use.

  @smoke @regression
  Scenario: The Producer switches to the Underwriter with the Switch User list
    Given "agent1" is logged in
    And the Tab Bar shows the signed in user "Alex Producer (Producer)"
    When the user switches user to "uw1"
    Then the Desktop is displayed with the greeting "Welcome, Una Underwriter"
    And the Tab Bar shows the signed in user "Una Underwriter (Underwriter)"
    And the Desktop shows the "Approval Requests" panel

  @regression @ROL-3
  Scenario: A Producer cannot open Administration
    Given "agent1" is logged in
    When the user opens the "Administration" tab
    Then access is denied with the message "You do not have permission to view this page. Required role: Administrator."

  @regression @ROL-5
  Scenario: A Producer cannot report a new claim
    Given "agent1" is logged in
    When the user opens "New Claim..." from the "Claim" tab
    Then access is denied with the message "Only an Adjuster or a Claims Supervisor can create a claim. Your role: Producer."

  @regression @ACT-1
  Scenario Outline: The Desktop shows the role panel of <user>
    Given "<user>" is logged in
    Then the Desktop shows the "<panel>" panel

    Examples:
      | user  | panel                      |
      | uw1   | Approval Requests          |
      | sup1  | Payments Awaiting Approval |
      | bill1 | Delinquent Accounts        |
      | adj1  | Open Claims                |
