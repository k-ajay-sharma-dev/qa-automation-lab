export default {
  id: 'ins-016',
  category: 'insurance',
  kind: 'code',
  title: 'InsureCore API: change a policy mid-term and check the prorated premium',
  level: 'ADVANCED',
  tags: ['restassured', 'policy-change', 'proration', 'negative-tests', 'insurecore'],
  estMinutes: 35,
  scenario: `Release 5 of InsureCore added **policy change**: the customer buys a second car in the middle of the term and the insurer charges the difference for the days that are left.
The manual test was long: log in, open the policy, Actions > Change Policy, walk through five steps, quote, issue. The lead wants the same check in the API suite so it runs in seconds on every build.
A manual tester would also try to break it: change the effective date, start a second change, send a change with the wrong data. The API test should do the same.`,
  description: `Start the API (\`npm run api:insurecore\`) and test a policy change on the seeded policy **PA0005001**.

**Steps**
1. \`POST /reset\`, then log in as \`agent1\` (\`Test@123\`).
2. Start the change: \`POST /policies/PA0005001/changes\` with \`effectiveDate\` (today, ISO) and a \`description\`. Expect **201** and keep the submission \`id\`.
3. Negative checks: a **second** change on the same policy gives **409**; a \`PATCH\` that changes \`policyInfo.effectiveDate\` gives **422** with \`error.code\` \`READ_ONLY_FIELD\`.
4. \`PATCH /submissions/{id}\` and send a \`vehicles\` array with the existing vehicle plus a second one.
5. \`POST /submissions/{id}/quote\`. Read \`quote.change\` and check the rules **without hard-coding money**: \`proratedChange\` = \`difference\` x \`remainingDays\` / \`totalDays\` (rounded to cents), \`surcharge\` = 2.5% of the prorated change, \`totalChange\` = both added.
6. \`POST /submissions/{id}/bind\` expects **200**. Then check that the policy \`totalPremium\` went up by \`totalChange\`.

**Rules**
- Set \`baseURI\` to \`http://localhost:5182/api/v1\`.
- Read the numbers from the responses (\`jsonPath()\`); do not copy today's amounts into the test, they depend on the day.`,
  hints: [
    'Keep a small helper that returns a request with the Bearer token already set, so each call stays short.',
    'The vehicles in the PATCH replace the old list, so send the existing vehicle again: vin 1HGCM82633A004352, year 2019, Honda Accord, costNew 27500, Commute, 12000 miles, zip 78701.',
    'Compute the expected prorated amount in Java with Math.round(x * 100) / 100.0 and compare with an assertEquals delta of 0.01.',
  ],
  language: 'java',
  starterCode: `package com.insurecore.api;

import io.restassured.RestAssured;
import org.testng.annotations.BeforeMethod;
import org.testng.annotations.Test;

public class PolicyChangeApiTest {

    @BeforeMethod
    public void setUp() {
        // TODO: set the base URI and put the server back to its seed data
    }

    @Test
    public void addingASecondCarIsProratedForTheDaysLeft() {
        // TODO 1: log in as agent1 and keep the token
        // TODO 2: start a change on PA0005001 for today, expect 201, keep the submission id
        // TODO 3: a second change must give 409; changing policyInfo.effectiveDate must give 422 READ_ONLY_FIELD
        // TODO 4: PATCH the vehicles (existing car plus a second car)
        // TODO 5: quote, then check proratedChange, surcharge and totalChange from quote.change
        // TODO 6: bind (200) and check that totalPremium grew by totalChange
    }
}
`,
  solution: `package com.insurecore.api;

import io.restassured.RestAssured;
import io.restassured.http.ContentType;
import io.restassured.path.json.JsonPath;
import io.restassured.specification.RequestSpecification;
import org.testng.annotations.BeforeMethod;
import org.testng.annotations.Test;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertTrue;

public class PolicyChangeApiTest {

    private String token;

    @BeforeMethod
    public void setUp() {
        RestAssured.baseURI = "http://localhost:5182/api/v1";
        given().when().post("/reset").then().statusCode(200);
        token = given()
                .contentType(ContentType.JSON)
                .body(Map.of("username", "agent1", "password", "Test@123"))
            .when().post("/auth/login")
            .then().statusCode(200)
                .extract().path("token");
    }

    private RequestSpecification asProducer() {
        return given().header("Authorization", "Bearer " + token).contentType(ContentType.JSON);
    }

    private static double round2(double v) {
        return Math.round(v * 100) / 100.0;
    }

    @Test
    public void addingASecondCarIsProratedForTheDaysLeft() {
        int submissionId = asProducer()
                .body(Map.of("effectiveDate", LocalDate.now().toString(), "description", "Add a second car"))
            .when().post("/policies/PA0005001/changes")
            .then().statusCode(201)
                .body("kind", equalTo("Change"))
                .extract().path("id");

        asProducer()
                .body(Map.of("effectiveDate", LocalDate.now().toString(), "description", "Another change"))
            .when().post("/policies/PA0005001/changes")
            .then().statusCode(409);

        asProducer()
                .body(Map.of("policyInfo", Map.of("effectiveDate", "2030-01-01")))
            .when().patch("/submissions/{id}", submissionId)
            .then().statusCode(422)
                .body("error.code", equalTo("READ_ONLY_FIELD"));

        Map<String, Object> existing = Map.of("vin", "1HGCM82633A004352", "year", 2019, "make", "Honda", "model", "Accord",
                "costNew", 27500, "usage", "Commute", "annualMileage", 12000, "garagingZip", "78701");
        Map<String, Object> added = Map.of("vin", "2T1BR32E64C123456", "year", LocalDate.now().getYear() - 4, "make", "Toyota",
                "model", "Corolla", "costNew", 23000, "usage", "Commute", "annualMileage", 12000, "garagingZip", "78701");
        asProducer()
                .body(Map.of("vehicles", List.of(existing, added)))
            .when().patch("/submissions/{id}", submissionId)
            .then().statusCode(200);

        JsonPath quote = asProducer()
            .when().post("/submissions/{id}/quote", submissionId)
            .then().statusCode(200)
                .extract().jsonPath();
        double difference = quote.getDouble("quote.change.difference");
        double remaining = quote.getDouble("quote.change.remainingDays");
        double total = quote.getDouble("quote.change.totalDays");
        double expectedProrated = round2(difference * remaining / total);
        assertTrue(difference > 0, "a second car must add premium");
        assertEquals(quote.getDouble("quote.change.proratedChange"), expectedProrated, 0.01);
        assertEquals(quote.getDouble("quote.change.surcharge"), round2(expectedProrated * 0.025), 0.01);
        double totalChange = quote.getDouble("quote.change.totalChange");
        assertEquals(totalChange, round2(expectedProrated + round2(expectedProrated * 0.025)), 0.01);

        double before = asProducer().when().get("/policies/PA0005001").then().extract().jsonPath().getDouble("totalPremium");
        asProducer().body(Map.of()).when().post("/submissions/{id}/bind", submissionId).then().statusCode(200);
        double after = asProducer().when().get("/policies/PA0005001").then().extract().jsonPath().getDouble("totalPremium");
        assertEquals(after - before, totalChange, 0.01);
    }
}
`,
  checks: [
    { label: 'Resets the server data before each test', pattern: 'BeforeMethod[\\s\\S]*post\\(\\s*"/reset"\\s*\\)', hint: 'POST /reset in a @BeforeMethod so every run starts from the same seed' },
    { label: 'Starts a change with POST /policies/.../changes', pattern: 'post\\(\\s*"/policies/[^"]*/changes"\\s*\\)', hint: 'The change job starts with POST /policies/PA0005001/changes' },
    { label: 'Checks the second change is refused with 409', pattern: 'statusCode\\(\\s*409\\s*\\)', hint: 'A policy can have only one open job: expect 409' },
    { label: 'Checks the read-only field error code', pattern: 'READ_ONLY_FIELD', hint: 'The 422 body has error.code READ_ONLY_FIELD' },
    { label: 'Patches the vehicles of the change', pattern: 'patch\\(\\s*"/submissions/\\{id\\}"', hint: 'PATCH /submissions/{id} with a vehicles array' },
    { label: 'Reads the prorated amounts from quote.change', pattern: 'quote\\.change\\.proratedChange', hint: 'getDouble("quote.change.proratedChange")' },
    { label: 'Does not hard-code the money amounts', pattern: '406\\.4|396\\.49', mustNot: true, hint: 'Amounts depend on the day; compute the expected value from the response fields' },
    { label: 'Binds the change and expects 200', pattern: 'post\\(\\s*"/submissions/\\{id\\}/bind"[\\s\\S]*?statusCode\\(\\s*200\\s*\\)', hint: 'Binding a change returns 200 with the changed policy' },
  ],
  explanation: `This is the test a manual tester would run by hand, written down:

1. **Set-up through the API, not the screens.** The reset in \`@BeforeMethod\` and the token login make every test independent. Reusing leftovers of a previous run is the number one reason API suites flicker.
2. **Negative checks first.** A second open job on the same policy (409) and a read-only field (422 \`READ_ONLY_FIELD\`) are business rules (CHG-1 and the wizard rules). They are quick and catch real defects.
3. **Rule, not number.** The premium depends on how many days of the term are left, so today's amount is different tomorrow. The test recomputes the expected value from the response (\`difference\` x \`remainingDays\` / \`totalDays\`) and compares with a cent tolerance. That tests the **rule** (CHG-2) and survives the calendar.
4. **Side effect.** After the bind, the policy premium must have grown by exactly \`totalChange\`. Checking the response of the bind only would miss a change that was quoted but never applied.

A reviewer looks for: no hard-coded money, a reset, both negative cases, and the before/after premium comparison.`,
  mistakes: [
    'Copying 406.40 from the screen into the test. It passes today and fails when the date moves (and when seeded defect D33 is switched on it should fail, which is the point of testing the rule).',
    'Forgetting that the PATCH replaces the whole vehicles list: sending only the new car removes the old one and the difference becomes negative.',
    'Not resetting the data: the second run gets 409 because the first run left an open change job on the policy.',
    'Comparing doubles with equalTo: use assertEquals with a delta of 0.01.',
  ],
  interview: [
    { q: 'How do you test a calculation that depends on the current date?', a: 'Recompute the expected value from inputs the system returns (days remaining, difference) so the test checks the rule and not the value of the day. If the date itself matters, expose a controllable clock, as InsureCore does with PUT /clock.' },
    { q: 'Why test the side effect after a bind?', a: 'The response only says what the server intended. Reading the policy again proves the change was actually stored; a bug that quotes correctly but never applies the change is invisible otherwise.' },
    { q: 'What is a good negative test for a state machine like this?', a: 'Try an action that is not allowed in the current state: a second change while one is open, editing a field the job locks, binding before quoting. Each one should return a precise 4xx and leave the data unchanged.' },
  ],
}
