export default {
  id: 'ins-010',
  category: 'insurance',
  kind: 'code',
  title: 'InsureCore API: log in, create an account, check the response',
  level: 'INTERMEDIATE',
  tags: ['restassured', 'auth', 'post', 'location-header', 'jsonpath', 'insurecore'],
  estMinutes: 25,
  scenario: `The web screens are slow to automate, but the InsureCore team also publishes a REST API with the **same business rules**. The lead says: "Every UI test that
only needs an account should create it through the API. Start with one test that proves the account service works: log in as a Producer, create a Person account and check what the
service returns." When you create something manually you look at three things: the success message, the new record number and the data saved. In an API test the same three things are the status code,
the \`Location\` header and the body.`,
  description: `Start the API (\`npm run api:insurecore\`, it listens on \`http://localhost:5182/api/v1\`) and write a RestAssured test.

**Steps**
1. Log in with \`POST /auth/login\`, body \`{ "username": "agent1", "password": "Test@123" }\`, and **extract the token** from the response.
2. Create an account with \`POST /accounts\`, sending \`Authorization: Bearer <token>\` and a Person body: \`type\`, \`firstName\`, \`lastName\`, \`dateOfBirth\` (ISO \`YYYY-MM-DD\`) and \`address\` with \`street\`, \`city\`, \`state\`, \`zip\`.
3. Assert: status **201**, the \`Location\` header **ends with the new account id** and the body \`firstName\` is what you sent.

**Rules**
- Set \`baseURI\` to \`http://localhost:5182/api/v1\`.
- Use the \`given() / when() / then()\` style.
- Read the new id with JsonPath (\`extract().path("id")\` or \`jsonPath()\`).`,
  hints: [
    'Login: given().contentType(ContentType.JSON).body(Map.of("username","agent1","password","Test@123")).when().post("/auth/login").then().statusCode(200).extract().path("token")',
    'Header on the request: .header("Authorization", "Bearer " + token). Nested address: Map.of("address", Map.of(...)).',
    'After the post, extract().response(); then response.jsonPath().getInt("id") and response.getHeader("Location").',
  ],
  language: 'java',
  starterCode: `package com.insurecore.api;

import io.restassured.RestAssured;
import org.testng.annotations.BeforeClass;
import org.testng.annotations.Test;

public class AccountApiTest {

    @BeforeClass
    public void setUp() {
        // TODO: set the base URI of the InsureCore API
    }

    @Test
    public void producerCanCreateAPersonAccount() {
        // TODO 1: log in as agent1 and extract the token
        // TODO 2: POST /accounts with the Bearer token and a Person body
        // TODO 3: assert 201, Location ends with the new id, firstName matches
    }
}
`,
  solution: `package com.insurecore.api;

import io.restassured.RestAssured;
import io.restassured.http.ContentType;
import io.restassured.response.Response;
import org.testng.annotations.BeforeClass;
import org.testng.annotations.Test;

import java.util.Map;

import static io.restassured.RestAssured.given;
import static org.hamcrest.MatcherAssert.assertThat;
import static org.hamcrest.Matchers.endsWith;
import static org.hamcrest.Matchers.equalTo;

public class AccountApiTest {

    @BeforeClass
    public void setUp() {
        RestAssured.baseURI = "http://localhost:5182/api/v1";
        given().when().post("/reset").then().statusCode(200);
    }

    @Test
    public void producerCanCreateAPersonAccount() {
        String token = given()
                .contentType(ContentType.JSON)
                .body(Map.of("username", "agent1", "password", "Test@123"))
            .when()
                .post("/auth/login")
            .then()
                .statusCode(200)
                .extract().path("token");

        Map<String, Object> account = Map.of(
                "type", "Person",
                "firstName", "Dana",
                "lastName", "Whitfield",
                "dateOfBirth", "1989-05-12",
                "address", Map.of("street", "12 Elm Street", "city", "Austin", "state", "TX", "zip", "78701"));

        Response response = given()
                .header("Authorization", "Bearer " + token)
                .contentType(ContentType.JSON)
                .body(account)
            .when()
                .post("/accounts")
            .then()
                .statusCode(201)
                .body("firstName", equalTo("Dana"))
                .extract().response();

        int id = response.jsonPath().getInt("id");
        assertThat(response.getHeader("Location"), endsWith("/accounts/" + id));
    }
}
`,
  checks: [
    { label: 'Sets baseURI to the InsureCore API', pattern: 'baseURI\\s*=\\s*"http://localhost:5182/api/v1"', hint: 'RestAssured.baseURI = "http://localhost:5182/api/v1";' },
    { label: 'Logs in with POST /auth/login', pattern: 'post\\(\\s*"/auth/login"\\s*\\)', hint: 'The login endpoint is /auth/login' },
    { label: 'Extracts the token from the response', pattern: 'extract\\(\\)[\\s\\S]*?(path|jsonPath|asString)\\s*\\(|jsonPath\\(\\)\\.get', hint: '.extract().path("token")' },
    { label: 'Sends the Bearer token', pattern: 'Authorization"?\\s*,\\s*"Bearer\\s', hint: '.header("Authorization", "Bearer " + token)' },
    { label: 'Creates the account with POST /accounts and expects 201', pattern: '(?=[\\s\\S]*post\\(\\s*"/accounts"\\s*\\))(?=[\\s\\S]*statusCode\\(\\s*201\\s*\\))', hint: 'post("/accounts") then statusCode(201)' },
    { label: 'Checks the Location header', pattern: '[Ll]ocation', hint: 'response.getHeader("Location") should end with the new id' },
    { label: 'Checks firstName in the body', pattern: '"firstName"\\s*,\\s*equalTo|path\\(\\s*"firstName"\\s*\\)|getString\\(\\s*"firstName"\\s*\\)', hint: '.body("firstName", equalTo("..."))' },
    { label: 'Uses given/when/then', pattern: 'given\\(\\)[\\s\\S]*when\\(\\)[\\s\\S]*then\\(\\)', hint: 'given() ... when() ... then()' },
  ],
  explanation: `The test follows what a tester checks by hand when creating a record:

1. **Authentication.** A Bearer token is the API's version of "I am logged in". We get it once and send it on every protected call.
2. **Status code 201.** "Created" is more precise than "200 OK". It says a new resource exists now.
3. **Location header.** The service tells the client where the new resource lives (\`/api/v1/accounts/1005\`). A client that cannot find the new record from this header cannot continue its flow, so it is part of the contract.
4. **Body.** The data that came back is the data saved. \`firstName\` proves the server did not swap or lose a field.

The id is read from the response with JsonPath (\`getInt("id")\`) and then used to check the header, so the test never hard codes "1005". Hard-coded ids pass the first run and fail the second, when the id is one higher.

The \`POST /reset\` in \`@BeforeClass\` returns the server to the same seed data. Without it, the second run of this test would receive **409 DUPLICATE_ACCOUNT** (requirement ACC-3: same name and date of birth is refused).
A reviewer looks for: base URI set once, given/when/then, assertions on status, header **and** body, and no copy pasted token.`,
  mistakes: [
    'Hard-coding a token copied from Postman. Tokens belong to a login and are dropped on POST /reset.',
    'Asserting only the status code. A 201 with the wrong firstName would still pass.',
    'Hard-coding the new account id in the Location assertion. Extract it from the response instead.',
    'Running the test twice and getting 409 DUPLICATE_ACCOUNT. Reset the data or use a new name for every run.',
  ],
  interview: [
    { q: 'Why check the Location header on a 201?', a: 'It is part of the REST contract for creates: it tells the client where the new resource is. If it is missing or wrong, a client following the link gets a 404, even though the create itself worked.' },
    { q: 'How do you share a token between tests?', a: 'Log in once in a @BeforeClass or a small helper and keep the token in a field. For tests that must be independent, a helper that logs in on demand is cleaner than a static token.' },
  ],
}
