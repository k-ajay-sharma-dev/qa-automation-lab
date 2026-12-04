export default {
  id: 'ins-012',
  category: 'insurance',
  kind: 'code',
  title: 'Billing time travel: cancel for non-payment with the test clock',
  level: 'EXPERT',
  tags: ['restassured', 'testng', 'time', 'billing', 'batch', 'test-isolation', 'insurecore'],
  estMinutes: 45,
  scenario: `Cancellation for non-payment happens over three weeks: invoice due, grace period, notice, cancellation date. Nobody can wait three weeks to run a regression test, and nobody wants
to change the laptop's date either. The InsureCore API has a **test clock**: \`PUT /clock\` moves the *billing date* forward, and the nightly **billing batch** (run by an Administrator) then does
what it would do on that day. You need a test that jumps through the timeline and checks each stage, **and leaves no trace** that breaks the next test.`,
  description: `Write a TestNG test that follows an unpaid policy to cancellation. The server is \`http://localhost:5182/api/v1\`.

**Setup (a new Monthly policy that is In Force, effective today)**
- Log in as \`agent1\`, create an account, create a submission (Monthly plan, \`effectiveDate\` = today), quote it and bind it with \`{ "issue": true }\`. Keep the policy \`number\`.
- Nobody pays the first invoice. It is due on the effective date.

**Test**
1. Log in as \`admin1\` (Administrator). Move the clock with \`PUT /clock\` and \`{ "offsetDays": 11 }\` (11 days after the due date, rule DEL-2).
2. Run the batch with \`POST /billing/batch-runs\` as admin1. Then \`GET /policies/{number}\`: \`status\` is still **In Force** and \`pendingCancellation\` is present with a \`cancellationDate\`.
3. Calculate how many days from today to that \`cancellationDate\` (do not hard-code it). Move the clock to **one day before** it, run the batch: the policy is still In Force.
4. Move the clock **to** the cancellation date, run the batch: \`status\` is **Canceled** and \`canceled.reason\` is **Non-payment**.

**Rules**
- \`@BeforeMethod\`: \`POST /reset\` so every test starts from the seed data.
- \`@AfterMethod\`: put the clock back to 0 with \`PUT /clock\`.
- The batch is run **as the Administrator**.
- No \`Thread.sleep\`: time is moved by the API, never waited for.`,
  hints: [
    'The clock call needs any valid token, so log in again inside @AfterMethod: the reset drops old tokens.',
    'ChronoUnit.DAYS.between(LocalDate.now(), LocalDate.parse(cancellationDate)) gives the offset to send.',
    'The first policy invoice is due today, so on day 11 the notice goes out; if the policy is still In Force, the second batch on the day before must not cancel it.',
  ],
  language: 'java',
  starterCode: `package com.insurecore.api;

import io.restassured.RestAssured;
import org.testng.annotations.Test;

public class BillingTimeTravelTest {

    // TODO: @BeforeMethod - set the base URI and POST /reset
    // TODO: @AfterMethod  - put the clock back to offsetDays 0

    @Test
    public void unpaidPolicyIsCanceledForNonPayment() {
        // TODO: bind a Monthly policy (In Force, effective today) as agent1
        // TODO: admin1 moves the clock to day 11 and runs the batch -> pendingCancellation
        // TODO: move to the day before the cancellation date -> still In Force
        // TODO: move to the cancellation date -> Canceled, reason Non-payment
    }
}
`,
  solution: `package com.insurecore.api;

import io.restassured.RestAssured;
import io.restassured.http.ContentType;
import io.restassured.specification.RequestSpecification;
import org.testng.annotations.AfterMethod;
import org.testng.annotations.BeforeMethod;
import org.testng.annotations.Test;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.notNullValue;
import static org.hamcrest.Matchers.nullValue;

public class BillingTimeTravelTest {

    @BeforeMethod
    public void resetServer() {
        RestAssured.baseURI = "http://localhost:5182/api/v1";
        given().when().post("/reset").then().statusCode(200);
    }

    @AfterMethod(alwaysRun = true)
    public void resetClock() {
        String token = tokenFor("admin1");
        as(token).body(Map.of("offsetDays", 0)).when().put("/clock").then().statusCode(200);
    }

    private static String tokenFor(String username) {
        return given().contentType(ContentType.JSON)
                .body(Map.of("username", username, "password", "Test@123"))
            .when().post("/auth/login")
            .then().statusCode(200).extract().path("token");
    }

    private static RequestSpecification as(String token) {
        return given().header("Authorization", "Bearer " + token).contentType(ContentType.JSON);
    }

    private static void moveClockAndRunBatch(String admin, int offsetDays) {
        as(admin).body(Map.of("offsetDays", offsetDays)).when().put("/clock").then().statusCode(200);
        as(admin).when().post("/billing/batch-runs").then().statusCode(200);
    }

    private String bindMonthlyPolicyEffectiveToday(String producer) {
        int accountId = as(producer)
                .body(Map.of("type", "Person", "firstName", "Lena", "lastName", "Ortiz", "dateOfBirth", "1985-03-14",
                        "address", Map.of("street", "5 Pine Road", "city", "Austin", "state", "TX", "zip", "78701")))
            .when().post("/accounts").then().statusCode(201).extract().path("id");

        Map<String, Object> data = Map.of(
                "qualification", Map.of("cancelled", "No", "commercial", "No", "dui", "No"),
                "policyInfo", Map.of("effectiveDate", LocalDate.now().toString(), "term", "12 Months",
                        "state", "TX", "paymentPlan", "Monthly"),
                "drivers", List.of(Map.of("firstName", "Lena", "lastName", "Ortiz", "dateOfBirth", "1985-03-14",
                        "licenseNumber", "O1234567", "licenseState", "TX", "yearsLicensed", 18,
                        "accidents", 0, "violations", 0)),
                "vehicles", List.of(Map.of("vin", "1HGCM82633A004352", "year", LocalDate.now().getYear() - 5,
                        "make", "Honda", "model", "Accord", "costNew", 27500, "usage", "Commute",
                        "annualMileage", 12000, "garagingZip", "78701")),
                "coverages", Map.of("liability", "100/300", "collisionDeductible", "500",
                        "comprehensiveDeductible", "250"));

        int submissionId = as(producer).body(Map.of("accountId", accountId, "data", data))
            .when().post("/submissions").then().statusCode(201).extract().path("id");
        as(producer).when().post("/submissions/{id}/quote", submissionId).then().statusCode(200);

        return as(producer).body(Map.of("issue", true))
            .when().post("/submissions/{id}/bind", submissionId)
            .then().statusCode(201).body("status", equalTo("In Force"))
            .extract().path("number");
    }

    @Test
    public void unpaidPolicyIsCanceledForNonPayment() {
        String policy = bindMonthlyPolicyEffectiveToday(tokenFor("agent1"));
        String admin = tokenFor("admin1");

        moveClockAndRunBatch(admin, 11);
        String cancellationDate = as(admin).when().get("/policies/{n}", policy)
            .then().statusCode(200)
                .body("status", equalTo("In Force"))
                .body("pendingCancellation", notNullValue())
                .extract().path("pendingCancellation.cancellationDate");

        int cancelOffset = (int) ChronoUnit.DAYS.between(LocalDate.now(), LocalDate.parse(cancellationDate));

        moveClockAndRunBatch(admin, cancelOffset - 1);
        as(admin).when().get("/policies/{n}", policy)
            .then().statusCode(200).body("status", equalTo("In Force"));

        moveClockAndRunBatch(admin, cancelOffset);
        as(admin).when().get("/policies/{n}", policy)
            .then().statusCode(200)
                .body("status", equalTo("Canceled"))
                .body("canceled.reason", equalTo("Non-payment"))
                .body("pendingCancellation", nullValue());
    }
}
`,
  checks: [
    { label: 'Resets the server before each test', pattern: '@BeforeMethod[\\s\\S]*?/reset', hint: '@BeforeMethod that calls POST /reset' },
    { label: 'Puts the clock back in @AfterMethod', pattern: '@AfterMethod[\\s\\S]*?/clock[\\s\\S]*?offsetDays', hint: '@AfterMethod that sends PUT /clock with offsetDays 0' },
    { label: 'Moves the clock with PUT /clock and offsetDays', pattern: '(?=[\\s\\S]*put\\(\\s*"/clock"\\s*\\))(?=[\\s\\S]*offsetDays)', hint: 'PUT /clock with { "offsetDays": n }' },
    { label: 'Runs the billing batch', pattern: 'post\\(\\s*"/billing/batch-runs"\\s*\\)', hint: 'POST /billing/batch-runs' },
    { label: 'Runs the batch as the Administrator', pattern: 'admin1', hint: 'Only admin1 may run the batch (ROL-7)' },
    { label: 'Checks pendingCancellation and the final Canceled status', pattern: '(?=[\\s\\S]*pendingCancellation)(?=[\\s\\S]*"Canceled")(?=[\\s\\S]*Non-payment)', hint: 'Assert pendingCancellation, then status Canceled with reason Non-payment' },
    { label: 'Calculates the cancellation offset instead of hard-coding it', pattern: 'ChronoUnit|DAYS\\.between|daysBetween', hint: 'ChronoUnit.DAYS.between(LocalDate.now(), cancellationDate)' },
    { label: 'No Thread.sleep', pattern: 'Thread\\.sleep', mustNot: true, hint: 'Time is moved with the clock, not waited for' },
  ],
  explanation: `**Time is test data.** The billing rules (grace period, notice on day 11, cancellation date) depend on the date, so a good test controls the date. \`PUT /clock\` shifts the billing date, and the batch applies the rules for that date,
exactly as the nightly job would. Without the batch, nothing is sent or canceled (the requirements say so), which is why the test calls it at each step.

The three-step timeline is also **boundary testing on a calendar**: day 11 creates the notice; the day *before* the cancellation date must still be In Force; the cancellation date itself cancels. The offset is **calculated from the policy's own cancellationDate**, because the rule is "the later of due date + 21 days and batch date + 10 days" and a hard-coded 21 would hide a defect in that formula.

**Isolation is the second lesson.** The clock and the data live on the server, so a test that moves the clock to day 21 and then fails halfway leaves the next test running in the future. \`@BeforeMethod\` resets the data; \`@AfterMethod(alwaysRun = true)\` resets the clock even after a failure. The reset drops tokens, so the cleanup logs in again.

A reviewer looks for: setup and cleanup in the TestNG hooks, the batch run by the right role, assertions at every stage, no sleeps, and dates calculated rather than copied.`,
  mistakes: [
    'Forgetting to run the batch after moving the clock. Moving the date alone changes nothing; the batch applies the rules.',
    'Running the batch as the Billing Clerk or Producer. Only an Administrator may run it, the API answers 403.',
    'Leaving the clock moved after a failed test. Put the cleanup in @AfterMethod with alwaysRun = true.',
    'Hard-coding the cancellation date or offset 21. Read it from pendingCancellation.cancellationDate.',
  ],
  interview: [
    { q: 'How do you test time based rules without waiting?', a: 'I control the clock: a test endpoint or a configurable clock injected in the application. Then I move to each boundary day (day before, the day, the day after) and run the scheduled job on demand.' },
    { q: 'Why reset in @BeforeMethod and not only once?', a: 'State from one test (moved clock, bound policies) can change the result of the next. Resetting before each method makes every test start from the same known data and lets them run in any order.' },
    { q: 'What do you do when a test needs a hidden state such as a defect mode?', a: 'Set it explicitly in the test setup and clear it in the cleanup, so the result never depends on what ran before.' },
  ],
}
