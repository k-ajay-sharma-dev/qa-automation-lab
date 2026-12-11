# PRACTICE - mirrors walkthrough Part 9 (Cancellation, steps 9.1 to 9.5) and the Cancellation labs of the app.
# Requirements CAN-1 to CAN-4. PA0005001: premium before fees $480.00, 12 month term.
#
# What you build:
#   - A CancelPolicyPage page object for #/policy/{id}/cancel. Ids: CancelPolicy-CancelPolicyScreen-CancelPolicyDV-source_0
#     (Insured) / _1 (Carrier), ...-reason (select), ...-date; buttons CancelPolicy-Preview, CancelPolicy-Submit;
#     refund preview ids CancelPolicy-RemainingDays, CancelPolicy-ProRata, CancelPolicy-Refund.
#   - A helper that works out "73 days before the policy expiration date" from the Expiration shown on the
#     policy file (do not hard-code a date: the seed is relative to the day you reset the data).
#   - Steps in steps/CancellationSteps.java.
@policy @PA @practice @CAN-3 @CAN-4
Feature: Personal Auto cancellation and return premium

  Background:
    Given "agent1" is logged in
    And the user opens policy "PA0005001" with the QuickJump box
    And the user chooses Actions > Cancel Policy

  Scenario: Reason is required
    When the user clicks Cancel Policy without a reason
    Then the error "Reason is required." is shown

  Scenario Outline: Refund preview for an <source> cancellation 73 days before expiration
    When the user enters a cancellation by "<source>" for reason "Sold vehicle" 73 days before the policy expiration date
    And the user previews the refund
    Then the refund preview shows:
      | Unearned days   | 73       |
      | Pro-rata refund | $96.00   |
      | Refund due      | <refund> |

    Examples:
      | source  | refund |
      | Insured | $86.40 |
      | Carrier | $96.00 |

  Scenario: Cancel the policy as requested by the insured
    When the user enters a cancellation by "Insured" for reason "Sold vehicle" 73 days before the policy expiration date
    And the user cancels the policy and confirms the dialog
    Then the policy status is "Canceled"
    And the message "Policy PA0005001 was canceled. Refund due: $86.40." is shown
