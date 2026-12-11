# PRACTICE - mirrors walkthrough Part 5 (Underwriting and approval, steps 5.3 to 5.7) and the Underwriting labs.
# Requirements UWR-3, UWR-8, ROL-2, BND-1.
#
# What you build:
#   - SubmissionWizard: read the Risk Analysis issues table (id SubmissionWizard-RiskAnalysisScreen-UWIssuesLV),
#     click Request Approval (id UWIssuesLV-{row}-Request) and Approve (id UWIssuesLV-{row}-Approve),
#     and remember the submission number from the job title (Sidebar-JobTitle, "Submission SUB-3002").
#   - DesktopPage: read the Underwriter's "Approval Requests" panel (table id DesktopApprovals) and open a row.
#   - Steps that switch user INSIDE the scenario with TabBar.switchUserTo() (already implemented) and use the
#     submission number stored in TestContext (ScenarioKey.SUBMISSION_ID) to find the job again.
#   - Steps in steps/UnderwritingSteps.java. Reuse the account, driver and vehicle steps of PolicySteps.
@policy @PA @practice @UWR-3 @UWR-8 @ROL-2
Feature: Underwriting referral - a DUI answer needs Underwriter approval before binding

  Background:
    Given "agent1" is logged in
    And the user creates a new account with:
      | Account Type  | Person     |
      | First Name    | Liam       |
      | Last Name     | Carter     |
      | Date of Birth | 02/09/1984 |
      | Address       | 77 Oak Ave |
      | City          | Austin     |
      | State         | TX         |
      | ZIP Code      | 78702      |

  Scenario: The producer requests approval, uw1 approves, the producer binds
    Given the user starts a new submission for the account
    And the user answers the qualification questions:
      | cancelled  | No  |
      | commercial | No  |
      | dui        | Yes |
    And the user completes the standard Texas driver and a 5 year old Honda Civic
    When the user quotes the submission
    Then the quote total cost is "$517.00"
    And the risk analysis has 1 "Block Bind" issue with a Request Approval button
    When the user tries Bind Options > Bind Only
    Then the error "Bind is blocked. Underwriter approval is required for:" is shown
    When the user requests approval on the Risk Analysis step
    Then the issue status is "Approval requested" and there is no Approve button
    When the user switches user to "uw1"
    Then the Desktop "Approval Requests" panel lists the submission
    When the underwriter opens the submission and approves the issue
    Then the issue status is "Approved"
    When the user switches user to "agent1"
    And the producer opens the submission and chooses Bind Options > Bind Only
    Then the policy status is "Bound"
