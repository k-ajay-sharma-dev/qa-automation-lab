export default {
  slug: 'api-testing-insurecore',
  category: 'insurance',
  order: 4,
  title: 'API testing InsureCore: tokens, chains and business-rule errors',
  minutes: 10,
  summary: 'Call the InsureCore REST API with RestAssured, log in as different roles, chain responses into requests and assert error codes.',
  manualAnalogy: `In a manual test of "create an account, quote it, bind it" you copy things from screen to screen: the account you just created, the submission number, the policy number. You also switch users: the Producer asks, the Underwriter approves. An API test does the same, but the copy and paste is a variable in code and "switching users" is another token in a header.`,
  body: `## The API and its conventions

The API runs the same business rules as the web app. Start it with \`npm run api:insurecore\`; it listens on \`http://localhost:5182/api/v1\`. Everything is JSON, dates are ISO (\`2026-05-12\`), and errors always look the same:

\`\`\`json
{ "error": { "code": "UW_APPROVAL_REQUIRED", "message": "...", "details": [ ... ] } }
\`\`\`

\`POST /reset\` puts the data back to the seed (and drops all tokens), so a test can start from a known state.

## Step 1: a token per user

\`POST /auth/login\` returns a token. Roles are users: \`agent1\` is a Producer, \`uw1\` an Underwriter, \`admin1\` an Administrator. Send the token on protected calls as \`Authorization: Bearer <token>\`.

\`\`\`java
static String tokenFor(String user) {
    return given().contentType(ContentType.JSON)
            .body(Map.of("username", user, "password", "Test@123"))
        .when().post("/auth/login")
        .then().statusCode(200)
        .extract().path("token");
}
\`\`\`

\`extract().path("token")\` ends the checking part and takes one value out of the response. Wrap the login in a helper once, and every test reads \`tokenFor("uw1")\`.

## Step 2: chain responses into requests

A chain is "create A, use A's id to create B". You pull the id out of the response and put it into the next call, for example a path parameter:

\`\`\`java
int id = given().header("Authorization", "Bearer " + token)...
        .then().statusCode(201).extract().path("id");

given().header("Authorization", "Bearer " + token)
    .when().get("/accounts/{id}", id)
    .then().statusCode(200);
\`\`\`

Never type an id from a previous run: it will be different next time.

## Step 3: what to assert on a create

A tester checks three things after "Save": a message, the new record number and the data. In an API test they are the **status code** (201 Created), the **Location header** (where the new thing lives) and the **body fields**. For a refused action you check the status **and the error code**, because several different problems can share status 422.

## Step 4: roles are rules

The Producer may request an approval, only the Underwriter may approve it, and both are allowed to bind once nothing blocks. The test that matters is: bind **before** approval gives 422 with the code \`UW_APPROVAL_REQUIRED\`, approve, bind **again** and see the policy. If you can only write the happy path you will never see the rule fire. A good chain also asks "what if the wrong role calls it?": the API answers 403.

## Step 5: independent tests

Put \`POST /reset\` in a TestNG \`@BeforeClass\` or \`@BeforeMethod\`. Without it, the second run of an "create account" test fails with 409 DUPLICATE_ACCOUNT, because the same name and birth date is already stored (rule ACC-3). Use data that does not age: derive dates from \`LocalDate.now()\` instead of typing them.`,
  keyPoints: [
    'Log in once per role with a helper and send the Bearer token in a header.',
    'extract().path(...) takes a value from a response so you can use it in the next call.',
    'After a create, assert status 201, the Location header and the body.',
    'For a refusal assert the status and error.code, not only the status.',
    'Reset the data first so tests can run twice and in any order.',
  ],
  mistakes: [
    'Hard-coding a token or an id from Postman. Both change on the next run.',
    'Asserting only the status code. Check the body fields and the error code.',
    'Using the wrong role for a step (Producer approving). The rule is part of what you test.',
    'Typing dates that will be in the past next month. Derive them from LocalDate.now().',
  ],
  tryIt: `Start the API (\`npm run api:insurecore\`) and try \`GET http://localhost:5182/api/v1/health\` in the browser. In Postman or curl log in with \`POST /auth/login\` (\`agent1\`, \`Test@123\`), copy the token, then call \`GET /policies/PA0005001\` (a seeded policy) with the header \`Authorization: Bearer <token>\`. Then call it without the header and note the status and the error code. Compare with the same data in the web app at http://localhost:5180/practice-site/insurecore/index.html.`,
  problems: ['ins-010', 'ins-011', 'ins-016'],
}
