export default {
  id: 'ins-011',
  category: 'insurance',
  kind: 'code',
  title: 'End-to-end API chain: quote, refused bind, approval, bind',
  level: 'ADVANCED',
  tags: ['restassured', 'testng', 'chaining', 'underwriting', 'roles', 'insurecore'],
  estMinutes: 40,
  scenario: `The underwriting rule UWR-3 says: if the customer answers **Yes** to the DUI question, the policy can be quoted but **cannot be bound** until an Underwriter approves the issue.
Manually this takes six screens and two logins (a Producer and an Underwriter). The regression pack must run it on every build, so you automate it at the API level where it takes two seconds.
It is the best example of a **chain**: each call needs a value from the previous one, and two different users take part.`,
  description: `Write a TestNG + RestAssured test for the full flow. The server must be running (\`npm run api:insurecore\`).

**Flow**
1. \`POST /reset\`, then log in as \`agent1\` (Producer) and as \`uw1\` (Underwriter). Write a **reusable helper** that returns a token for a user.
2. \`POST /accounts\` (a Person account), then \`POST /submissions\` with \`accountId\` and \`data\`:
   - \`qualification\`: \`cancelled\` "No", \`commercial\` "No", **\`dui\` "Yes"**
   - \`policyInfo\`: \`effectiveDate\` (ISO, tomorrow), \`term\` "12 Months", \`state\` "TX", \`paymentPlan\` "Monthly"
   - \`drivers\`: one driver (\`firstName\`, \`lastName\`, \`dateOfBirth\` ISO, \`licenseNumber\`, \`licenseState\`, \`yearsLicensed\`, \`accidents\`, \`violations\`)
   - \`vehicles\`: one vehicle (\`vin\`, \`year\`, \`make\`, \`model\`, \`costNew\`, \`usage\`, \`annualMileage\`, \`garagingZip\`)
   - \`coverages\`: \`liability\` "100/300", \`collisionDeductible\` "500", \`comprehensiveDeductible\` "250"
3. \`POST /submissions/{id}/quote\` returns the submission with \`quote.totalCost\`. Assert it (with your data it is **517.00**). The response also lists \`underwritingIssues\`; one has \`key\` **U3**.
4. \`POST /submissions/{id}/bind\` as \`agent1\`: expect **422** and \`error.code\` = **UW_APPROVAL_REQUIRED**.
5. \`POST /submissions/{id}/approval-requests\` as \`agent1\` with \`{ "issueKey": "U3" }\`: expect 201.
6. \`POST /submissions/{id}/approvals\` as \`uw1\` with the same body: expect 201.
7. \`POST /submissions/{id}/bind\` with \`{ "issue": true }\` as \`agent1\`: expect **201** and \`status\` = **In Force**.

**Rules**
- TestNG \`@Test\`. A helper method for tokens (and, if you like, one for an authenticated request).
- Use JsonPath to read ids from earlier responses. No hard-coded ids.
- Model year must stay in the 3 to 7 year age band, so calculate it with \`LocalDate.now().getYear() - 5\`.`,
  hints: [
    'Helper: private static String tokenFor(String user) { return given()...post("/auth/login")...extract().path("token"); }',
    'A reusable request: given().header("Authorization", "Bearer " + token).contentType(ContentType.JSON)',
    'Check the second bind with .body("error.code", equalTo("UW_APPROVAL_REQUIRED")); the successful bind with .body("status", equalTo("In Force")).',
  ],
  language: 'java',
  starterCode: `package com.insurecore.api;

import io.restassured.RestAssured;
import org.testng.annotations.BeforeClass;
import org.testng.annotations.Test;

public class UnderwritingApprovalFlowTest {

    @BeforeClass
    public void setUp() {
        RestAssured.baseURI = "http://localhost:5182/api/v1";
        // TODO: reset the server data
    }

    // TODO: helper that logs in a user and returns the token

    @Test
    public void duiSubmissionNeedsUnderwriterApprovalBeforeBinding() {
        // TODO: account -> submission (dui "Yes") -> quote (assert totalCost) -> bind refused (422)
        // TODO: request approval (agent1, U3) -> approve (uw1) -> bind (201, In Force)
    }
}
`,
  solution: `package com.insurecore.api;

import io.restassured.RestAssured;
import io.restassured.http.ContentType;
import io.restassured.specification.RequestSpecification;
import org.testng.annotations.BeforeClass;
import org.testng.annotations.Test;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasItem;
import static org.testng.Assert.assertEquals;

public class UnderwritingApprovalFlowTest {

    @BeforeClass
    public void setUp() {
        RestAssured.baseURI = "http://localhost:5182/api/v1";
        given().when().post("/reset").then().statusCode(200);
    }

    private static String tokenFor(String username) {
        return given()
                .contentType(ContentType.JSON)
                .body(Map.of("username", username, "password", "Test@123"))
            .when()
                .post("/auth/login")
            .then()
                .statusCode(200)
                .extract().path("token");
    }

    private static RequestSpecification as(String token) {
        return given().header("Authorization", "Bearer " + token).contentType(ContentType.JSON);
    }

    private Map<String, Object> submissionData() {
        return Map.of(
                "qualification", Map.of("cancelled", "No", "commercial", "No", "dui", "Yes"),
                "policyInfo", Map.of("effectiveDate", LocalDate.now().plusDays(1).toString(),
                        "term", "12 Months", "state", "TX", "paymentPlan", "Monthly"),
                "drivers", List.of(Map.of("firstName", "Sam", "lastName", "Rivera", "dateOfBirth", "1985-03-14",
                        "licenseNumber", "R1234567", "licenseState", "TX", "yearsLicensed", 18,
                        "accidents", 0, "violations", 0)),
                "vehicles", List.of(Map.of("vin", "1HGCM82633A004352", "year", LocalDate.now().getYear() - 5,
                        "make", "Honda", "model", "Accord", "costNew", 27500, "usage", "Commute",
                        "annualMileage", 12000, "garagingZip", "78701")),
                "coverages", Map.of("liability", "100/300", "collisionDeductible", "500",
                        "comprehensiveDeductible", "250"));
    }

    @Test
    public void duiSubmissionNeedsUnderwriterApprovalBeforeBinding() {
        String producer = tokenFor("agent1");
        String underwriter = tokenFor("uw1");

        int accountId = as(producer)
                .body(Map.of("type", "Person", "firstName", "Sam", "lastName", "Rivera", "dateOfBirth", "1985-03-14",
                        "address", Map.of("street", "7 Oak Lane", "city", "Austin", "state", "TX", "zip", "78701")))
            .when().post("/accounts")
            .then().statusCode(201)
                .extract().path("id");

        int submissionId = as(producer)
                .body(Map.of("accountId", accountId, "data", submissionData()))
            .when().post("/submissions")
            .then().statusCode(201)
                .extract().path("id");

        double totalCost = as(producer)
            .when().post("/submissions/{id}/quote", submissionId)
            .then().statusCode(200)
                .body("underwritingIssues.key", hasItem("U3"))
                .extract().jsonPath().getDouble("quote.totalCost");
        assertEquals(totalCost, 517.00, 0.001);

        as(producer)
                .body(Map.of())
            .when().post("/submissions/{id}/bind", submissionId)
            .then().statusCode(422)
                .body("error.code", equalTo("UW_APPROVAL_REQUIRED"));

        as(producer)
                .body(Map.of("issueKey", "U3"))
            .when().post("/submissions/{id}/approval-requests", submissionId)
            .then().statusCode(201);

        as(underwriter)
                .body(Map.of("issueKey", "U3"))
            .when().post("/submissions/{id}/approvals", submissionId)
            .then().statusCode(201);

        as(producer)
                .body(Map.of("issue", true))
            .when().post("/submissions/{id}/bind", submissionId)
            .then().statusCode(201)
                .body("status", equalTo("In Force"));
    }
}
`,
  checks: [
    { label: 'Uses TestNG @Test', pattern: '@Test', hint: 'Annotate the test method with @Test (org.testng.annotations.Test)' },
    { label: 'Has a reusable login/token helper', pattern: '(String|RequestSpecification)\\s+\\w+\\s*\\(\\s*String\\s+\\w+\\s*\\)\\s*\\{', hint: 'A method such as tokenFor(String username) that returns the token' },
    { label: 'Logs in both Producer and Underwriter', pattern: '(?=[\\s\\S]*agent1)(?=[\\s\\S]*uw1)', hint: 'agent1 requests the approval, uw1 approves it' },
    { label: 'Sends dui "Yes" and quotes the submission', pattern: '(?=[\\s\\S]*"dui"\\s*,\\s*"Yes")(?=[\\s\\S]*/quote)', hint: 'qualification dui = Yes, then POST /submissions/{id}/quote' },
    { label: 'Asserts the total cost from the quote', pattern: 'totalCost', hint: 'Read quote.totalCost with JsonPath and assert 517.00' },
    { label: 'First bind is refused: 422 and UW_APPROVAL_REQUIRED', pattern: '(?=[\\s\\S]*statusCode\\(\\s*422\\s*\\))(?=[\\s\\S]*UW_APPROVAL_REQUIRED)', hint: 'Assert statusCode(422) and error.code = UW_APPROVAL_REQUIRED' },
    { label: 'Requests approval for U3, then approves it', pattern: '(?=[\\s\\S]*approval-requests)(?=[\\s\\S]*/approvals)(?=[\\s\\S]*"U3")', hint: 'POST /approval-requests then /approvals with issueKey U3' },
    { label: 'Final bind returns 201 and In Force', pattern: '(?=[\\s\\S]*statusCode\\(\\s*201\\s*\\))(?=[\\s\\S]*"In Force")', hint: 'Bind with { "issue": true } and assert status In Force' },
  ],
  explanation: `This test checks a **business rule across two roles**. The producer is allowed to ask; only the underwriter is allowed to approve (ROL-2, UWR-8). The most valuable assertions are in the middle:
the first bind is **refused with the right error code**. A test that only checks the happy path would pass even if the rule were deleted.

Techniques to notice:
- **Chaining.** The account id feeds the submission, the submission id feeds the quote, approval and bind. The ids come out of the responses with \`extract().path("id")\`.
- **Helpers.** \`tokenFor(user)\` and \`as(token)\` remove the repeated header and login code, so the test reads like the manual steps.
- **Data that does not age.** The effective date is "tomorrow" and the vehicle year is "five years ago", so the vehicle stays in the 3 to 7 year rating band (RAT-2) and the expected total of 517.00 is valid next year as well.
- **Seeing the rule fire.** The quote response lists \`underwritingIssues\` with \`key\` U3 (the DUI issue). The test asserts it, so you know the bind was refused for the right reason.

A reviewer looks for: assertions on error **code** (not only the status), both users involved, no hard-coded ids, and a reset so the 409 duplicate rule (ACC-3) does not appear on the second run.`,
  mistakes: [
    'Using the Underwriter token to request the approval. The request endpoint is for the Producer; the API answers 403.',
    'Asserting only status 422 on the first bind. Another problem (not quoted yet, validation) also gives 422, so check error.code.',
    'Sending dateOfBirth as MM/DD/YYYY. The API takes ISO dates (YYYY-MM-DD).',
    'Binding without { "issue": true } and then expecting In Force. A plain bind creates a Bound policy.',
  ],
  interview: [
    { q: 'What do you assert when a request is refused?', a: 'The status code and the error code or message, because several different errors can share one status. I also check that nothing was created: here, that the policy does not exist until the final bind.' },
    { q: 'Why test business rules at the API level rather than the UI?', a: 'The rule runs in the same place, but the test is fast and stable and does not depend on a screen. I keep a small number of UI tests to prove the screens call the service correctly.' },
    { q: 'How do you keep chained tests independent?', a: 'Each test creates its own data with unique values and a reset in setup. Tests must not rely on another test having run first.' },
  ],
}
