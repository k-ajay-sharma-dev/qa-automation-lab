# Walkthrough Part 1 (Login and roles), steps 1.1 to 1.3. Requirements ROL-1 to ROL-4.
@common @login
Feature: Log in to InsureCore PolicyHub
  As a user of the insurance company
  I want to log in with my own user name and password
  So that I only see and do what my role allows

  Background:
    Given the user is on the InsureCore login page

  @smoke @regression @roles @ROL-1
  Scenario Outline: <username> logs in and lands on the Desktop as <role>
    When the user logs in as "<username>" with password "Test@123"
    Then the Desktop is displayed with the greeting "Welcome, <name>"
    And the Tab Bar shows the signed in user "<name> (<role>)"

    Examples: work users of the training environment
      | username | name            | role              |
      | agent1   | Alex Producer   | Producer          |
      | uw1      | Una Underwriter | Underwriter       |
      | admin1   | Adam Admin      | Administrator     |
      | bill1    | Bella Billing   | Billing Clerk     |
      | adj1     | Adam Adjuster   | Adjuster          |
      | sup1     | Sara Supervisor | Claims Supervisor |

  @regression @ROL-4
  Scenario Outline: A wrong password or an unknown user gets one generic message (<case>)
    When the user logs in as "<username>" with password "<password>"
    Then the login error "Login failed: the user name or password is incorrect." is displayed
    And the user is still on the login page

    Examples:
      | case           | username | password  |
      | wrong password | agent1   | Wrong@999 |
      | unknown user   | nobody   | Test@123  |

  @regression @ROL-4
  Scenario: Both fields are required
    When the user logs in as "" with password ""
    Then the login error "User name and password are required." is displayed

  @smoke @regression @ROL-4
  Scenario: A locked user cannot log in
    When the user logs in as "locked1" with password "Test@123"
    Then the login error "Your account is locked. Contact your administrator." is displayed
    And the user is still on the login page
