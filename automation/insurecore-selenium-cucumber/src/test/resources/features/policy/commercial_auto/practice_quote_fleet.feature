# PRACTICE - mirrors the Commercial Auto (CA) labs of the app (lab list > CA - Commercial Auto) and
# requirements section 18: CA-VAL-1 to CA-VAL-5, CA-RAT-1 to CA-RAT-4.
#
# The CA wizard is generic (declared in ic-lob-commercial-auto.js): Offerings, Qualification, Policy Info,
# Business, Vehicles and Drivers, Coverages, Risk Analysis, Quote, Policy Review.
#
# What you build:
#   - A CommercialAutoWizard page object (or extend SubmissionWizard). Ids follow one pattern:
#       Business:  SubmissionWizard-BusinessScreen-BusinessDV-name | -radius | -garaging
#       Vehicles:  add button SubmissionWizard-VehiclesScreen-VehiclesLV-Add,
#                  fields SubmissionWizard-VehiclesScreen-VehiclesDV-vehicles-{i}-vin | -year | -make | -model | -vclass | -cost | -gvw
#       Drivers:   add button SubmissionWizard-DriversScreen-DriversLV-Add,
#                  fields SubmissionWizard-DriversScreen-DriversDV-drivers-{i}-name | -dob | -license | -years | -accidents
#       Qualification: SubmissionWizard-QualificationScreen-qual-hazmat_0/_1 and -qual-dui_0/_1
#     Check every id in the browser (DevTools) before you trust it: this comment is a hint, the app is the truth.
#   - A step that reads a data table with one row per vehicle (DataTable.asMaps()).
#   - Steps in steps/CommercialAutoSteps.java. The account is the seeded company Acme Logistics LLC (1004, FL).
@policy @CA @practice @CA-RAT-1 @CA-RAT-4
Feature: Commercial Auto - quote a fleet of three light trucks

  Background:
    Given "agent1" is logged in
    And the user opens account "1004" with the QuickJump box

  Scenario: Three light trucks get the 5% fleet discount
    Given the user starts a new submission for the account
    And the user selects the product "Commercial Auto" and continues
    And the user answers the Commercial Auto qualification questions:
      | hazmat | No |
      | dui    | No |
    And the policy info is left at its defaults
    And the business is "Acme Logistics LLC" with radius "Local" garaged in "FL"
    And the fleet has these vehicles:
      | VIN               | Year | Make | Model | Vehicle Class | Cost New | Gross Vehicle Weight |
      | 1FTFW1E50MFA00001 | 2022 | Ford | F-150 | Light truck   | 28000    | 6000                 |
      | 1FTFW1E50MFA00002 | 2022 | Ford | F-150 | Light truck   | 28000    | 6000                 |
      | 1FTFW1E50MFA00003 | 2022 | Ford | F-150 | Light truck   | 28000    | 6000                 |
    And the fleet has these drivers:
      | Driver Name | Date of Birth | License Number | Years Licensed | At-fault Accidents |
      | Carlos Diaz | 04/12/1985    | D7654321       | 15             | 0                  |
    And the coverages are left at their defaults
    When the user quotes the submission
    Then the quote has a fleet discount of 5% of "-$185.40"
    And the quote shows:
      | Premium    | $3,522.60 |
      | Policy fee | $25.00    |
      | Surcharge  | $88.07    |
      | Total Cost | $3,635.67 |
    When the user issues the policy
    Then a policy is created with a number in the format "CA" followed by 7 digits
    And the policy status is "In Force"

  Scenario: Two vehicles with the same VIN are refused
    Given the user starts a new submission for the account
    And the user selects the product "Commercial Auto" and continues
    And the user answers the Commercial Auto qualification questions:
      | hazmat | No |
      | dui    | No |
    And the policy info is left at its defaults
    And the business is "Acme Logistics LLC" with radius "Local" garaged in "FL"
    And the fleet has these vehicles:
      | VIN               | Year | Make | Model | Vehicle Class | Cost New | Gross Vehicle Weight |
      | 1FTFW1E50MFA00001 | 2022 | Ford | F-150 | Light truck   | 28000    | 6000                 |
      | 1FTFW1E50MFA00001 | 2022 | Ford | F-150 | Light truck   | 28000    | 6000                 |
    When the user continues to the next step
    Then the error "Vehicle 2: VIN is the same as Vehicle 1." is shown
