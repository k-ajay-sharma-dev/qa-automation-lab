# InsureCore PolicyHub - Selenium + Cucumber BDD framework

UI test automation for **InsureCore PolicyHub**, the Guidewire-style (PolicyCenter / BillingCenter / ClaimCenter)
training application in `public/practice-site/insurecore/` of this repository.

It is built the way a delivery team builds a real framework: Java 17, Selenium 4, Cucumber 7 on the JUnit Platform,
page objects, dependency injection with PicoContainer, explicit waits, a clean data reset before every scenario and
HTML / JSON reports. Every locator in the page objects was checked against the application.

Part of the scenarios are **implemented** (they run green). The others are tagged **`@practice`**: the Gherkin is
written, the step definitions are not. Implementing them is your job - see [Real-time practice tasks](#real-time-practice-tasks).

## Prerequisites

| Tool | Version | Check |
|---|---|---|
| JDK | 17 or later | `java -version` |
| Maven | 3.9+ (or the Maven bundled with IntelliJ IDEA) | `mvn -v` |
| Browser | Google Chrome (default) or Microsoft Edge | |
| Node.js | to serve the application | `node -v` |

No driver download is needed: **Selenium Manager** (part of selenium-java) finds or downloads the chromedriver /
msedgedriver that matches your browser on the first run.

Start the application from the **repository root** and keep it running:

```bash
npm install      # first time only
npm run dev      # serves http://localhost:5180/
```

Check that http://localhost:5180/practice-site/insurecore/ shows the InsureCore login page.

## How to run

From this folder (`automation/insurecore-selenium-cucumber`):

```bash
# everything that is implemented (the default filter is: not @practice and not @wip)
mvn test

# by tag
mvn test -Dcucumber.filter.tags="@smoke"
mvn test -Dcucumber.filter.tags="@billing"
mvn test -Dcucumber.filter.tags="@policy and @PA and not @practice"
mvn test -Dcucumber.filter.tags="@ROL-4"

# the practice scenarios (they report undefined steps until you implement them)
mvn test -Dcucumber.filter.tags="@practice"

# headless, Edge, or another server
mvn test -Dheadless=true
mvn test -Dbrowser=edge
mvn test -DbaseUrl=http://localhost:5180/practice-site/insurecore/
```

Windows PowerShell: put the whole `-D` argument in quotes, e.g. `mvn test "-Dcucumber.filter.tags=@smoke"`.

In IntelliJ IDEA: run `RunCucumberTest`, or right-click a `.feature` file / a scenario and *Run* (install the
*Cucumber for Java* plugin). Add `-Dcucumber.filter.tags=@smoke` to *VM options* to filter.

Reports after a run:

* `target/cucumber-report.html` - open in a browser; a failed scenario has a screenshot attached
* `target/cucumber.json` - for CI tools (Jenkins Cucumber Reports, Allure converters ...)
* `target/surefire-reports/` - JUnit XML

## Configuration

`src/test/resources/config.properties` - each key can be overridden with `-D<key>=<value>`:

| Key | Default | Meaning |
|---|---|---|
| `baseUrl` | `http://localhost:5180/practice-site/insurecore/` | where the app is served |
| `browser` | `chrome` | `chrome` or `edge` |
| `headless` | `false` | run without a window |
| `windowWidth` / `windowHeight` | `1600` / `1000` | browser size |
| `explicitWait` | `10` | seconds an explicit wait waits |
| `pageLoadTimeout` | `30` | seconds |
| `defaultPassword` | `Test@123` | password of every training user |

`src/test/resources/junit-platform.properties` holds the Cucumber options: glue `com.insurecore`, plugins
(pretty, html, json) and the default tag filter.

## Project structure

```
insurecore-selenium-cucumber
├── pom.xml
├── README.md
└── src/test
    ├── java/com/insurecore
    │   ├── hooks/Hooks.java                  @Before: new browser, IC.reset(), log out; @After: screenshot on failure, quit
    │   ├── pages/                            page objects (By locators + actions + reads, no assertions)
    │   │   ├── BasePage.java                 explicit-wait helpers: click, type, select, waitForText, waitForHash ...
    │   │   ├── LoginPage.java                index.html
    │   │   ├── TabBar.java                   tabs and menus, QuickJump, Switch User, Log Out
    │   │   ├── DesktopPage.java              #/desktop
    │   │   ├── NewAccountPage.java           #/account/new
    │   │   ├── AccountFilePage.java          #/account/{id}
    │   │   ├── SubmissionWizard.java         #/submission/{id}/{step} (Personal Auto steps)
    │   │   ├── PolicySummaryPage.java        #/policy/{id}, Actions menu, Start Policy Change
    │   │   ├── BillingPage.java              #/billing, #/billing/{id}, #/billing/{id}/pay
    │   │   ├── ClaimFnolPage.java            #/fnol (New Claim)
    │   │   └── ClaimPage.java                #/claim/{id}, Set Reserve
    │   ├── runners/RunCucumberTest.java      JUnit Platform @Suite running the cucumber engine
    │   ├── steps/                            step definitions per area (CommonSteps, PolicySteps, BillingSteps, ClaimSteps)
    │   └── support/
    │       ├── Config.java                   config.properties + -D overrides
    │       ├── DriverFactory.java            Chrome / Edge, headless, window size
    │       ├── TestContext.java              per-scenario state shared through PicoContainer
    │       ├── ScenarioKey.java              names of the values steps pass on (account number, policy number ...)
    │       └── TestData.java                 relative dates ("5 days ago"), model year by age, money parsing
    └── resources
        ├── config.properties
        ├── junit-platform.properties
        └── features                          organised like the lab list of the app
            ├── common/                       login.feature, roles_and_switch_user.feature
            ├── policy/personal_auto/         new business + practice: change, renewal, cancellation, UW referral
            ├── policy/commercial_auto/       practice: fleet quote
            ├── billing/                      make_payment.feature + practice: returned payment
            └── claims/                       fnol_and_reserve.feature + practice: payment approval, close and reopen
```

## Tags

| Tag | Meaning |
|---|---|
| `@smoke` | the short, most important set - run it first |
| `@regression` | the full implemented set |
| `@policy` `@billing` `@claims` `@common` | area (BillingCenter, ClaimCenter ... in Guidewire terms) |
| `@PA` `@CA` | line of business: Personal Auto, Commercial Auto |
| `@roles` `@login` | role-based access and authentication |
| `@ROL-4`, `@RAT-1`, `@PMT-4` ... | requirement IDs from `requirements.html` (traceability) |
| `@practice` | exercise for the learner: steps not implemented, excluded by default |
| `@wip` | work in progress, excluded by default |

## Conventions

**Page objects**

* One class per screen (or screen part such as the Tab Bar). Locators are `private static final By` constants at the
  top; prefer the Guidewire-style ids of the app (`SubmissionWizard-Next`, `BillingAccount-Due`) over CSS paths or text.
* Page objects do things and read things. They **do not assert** - assertions (AssertJ) live in the step definitions.
* A method that leads to another screen returns that page object, e.g. `AccountFilePage.startNewSubmission()`
  returns `SubmissionWizard`.
* No locators in step definitions. If a step needs something new, add a method to the page object.

**Waits and the re-rendering screens**

* The app redraws the whole screen (`innerHTML`) after every click and after many field changes. A `WebElement`
  found before an action is **stale** after it. So: never keep WebElements in fields or across steps; look them up
  again for every action. `BasePage` does that for you.
* Only explicit waits (`WebDriverWait` in `BasePage`). No implicit wait, **no `Thread.sleep`**.
* `clickAndWaitForRender(By)` clicks and waits until the old page title element is gone - use it for every button
  that redraws the screen (Next, Submit, Update, Actions ...).
* Form fields are bound on the DOM **change** event, which fires when the field loses focus. `type()` therefore
  ends with TAB. Selects fire change by themselves.
* Menus of the Tab Bar open on mouse hover: `TabBar.openMenuItem()` hovers with `Actions`, then clicks the item.

**Test data**

* Every scenario starts with a fresh browser and the **seed data**: the `@Before` hook runs `IC.reset()` on the login
  page, logs out, turns the training defects off and resets the simulated billing date. Scenarios never depend on
  each other and can run in any order.
* Seed after a reset: accounts 1001 John Smith, 1002 Maria Gonzalez, 1003 Priya Patel, 1004 Acme Logistics LLC;
  policy PA0005001 (In Force, Monthly, $517.00); claim CL0007001 (Open). New numbers continue from there
  (account 1005, policy PA0005002, claim CL0007002), which is why expected values can be exact.
* Dates are relative to today: write `tomorrow`, `5 days ago`, `10 days from today` in the feature; `TestData`
  turns them into `MM/DD/YYYY`.
* Expected values come from `walkthrough.html` and `requirements.html` - quote the step / requirement in a comment
  or a tag so a reviewer can check them.

**Users** (password `Test@123`): `agent1` Producer, `uw1` Underwriter, `admin1` Administrator, `bill1` Billing
Clerk, `adj1` Adjuster, `sup1` Claims Supervisor, `locked1` locked. Change the user inside a scenario with
`When the user switches user to "uw1"` (the Tab Bar's Switch User list).

## Real-time practice tasks

Each task is one `@practice` feature. Read the comment at the top of the feature: it names the lab / walkthrough
flow it mirrors and the page object methods and step classes you need. Run it alone with
`mvn test -Dcucumber.filter.tags="@practice and @CHG-2"` (use the feature's own tag); Cucumber prints snippets for
the undefined steps that you can paste into a new step class.

**Done means** for every task: the scenario passes 3 runs in a row (also headless), no `Thread.sleep`, no locator
outside a page object, no assertion inside a page object, steps reused where the wording is the same, and the
`@practice` tag replaced by `@regression` in a pull request with a short description.

### 1. Policy change - add a second car (`policy/personal_auto/practice_policy_change_add_vehicle.feature`)
* Start a change on PA0005001 effective today with description "Add a second car"; the change job opens at Policy Info
  with Effective Date, Term, Base State and Payment Plan read only (CHG-1).
* Add the 4 year old Toyota Corolla; the change panel shows new term premium $912.00, 335 of 365 days, prorated
  $396.49, surcharge $9.91, total change **$406.40** (CHG-2).
* Issue Change: total premium **$923.40**, 2 vehicles, and a billed "Policy change" invoice of $406.40 (CHG-4).

### 2. Renewal (`policy/personal_auto/practice_renewal.feature`)
* Renew Policy early is refused with "A policy can be renewed at most 60 days before it expires." (REN-1).
* After moving the billing date 277 days in the Test Lab, the renewal job starts at Policy Info with the old
  expiration date as Effective Date; the quote has a renewal adjustment of $14.40 and Total Cost **$531.76** (REN-2).
* Issue Renewal creates **PA0005001-02** In Force; the old policy shows "Renewed as PA0005001-02" (REN-3).

### 3. Cancellation and refund (`policy/personal_auto/practice_cancellation_refund.feature`)
* Cancel Policy without a reason shows "Reason is required." (CAN-1).
* 73 days before expiration: Insured refund **$86.40** (10% short-rate penalty), Carrier refund **$96.00** (CAN-3).
* Confirming the cancellation sets the status to Canceled with "Refund due: $86.40." (CAN-4).

### 4. Underwriting referral approved by uw1 (`policy/personal_auto/practice_underwriting_referral.feature`)
* DUI = Yes still quotes ($517.00) but raises one Block Bind issue; Bind Only is refused (UWR-3, UWR-8).
* The Producer requests approval and has no Approve button; **switch user** to uw1 inside the scenario, find the
  submission in "Approval Requests", approve; switch back to agent1 and Bind Only gives a **Bound** policy (ROL-2, BND-1).

### 5. Commercial Auto fleet of three vehicles (`policy/commercial_auto/practice_quote_fleet.feature`)
* Quote 3 light trucks for Acme Logistics LLC: fleet discount 5% (**-$185.40**), premium $3,522.60, total
  **$3,635.67**; issue it and check the number matches `CA` + 7 digits (CA-RAT-1 to CA-RAT-4).
* Two vehicles with the same VIN are refused with "Vehicle 2: VIN is the same as Vehicle 1." (CA-VAL-3).

### 6. Returned (bounced) payment and fee (`billing/practice_returned_payment.feature`)
* Reverse payment #2 with reason NSF: status Reversed, invoice 2 open again ($40.60 remaining), a **$25.00
  "Returned payment fee"** invoice, total charges $575.00 and balance due $65.60 (PMT-5).

### 7. Claim payment above the Adjuster's authority (`claims/practice_payment_approval.feature`)
* Gross $6,000 on a collision exposure: deductible -$500.00, net **$5,500.00**, routed to a Claims Supervisor;
  financials show Total Paid $0.00 and Pending approval $5,500.00 (PAY-2, PAY-4, PAY-5).
* adj1 has no Approve button; **switch user** to sup1, approve from "Payments Awaiting Approval": Paid,
  Total Paid $5,500.00 (ROL-6).

### 8. Close and reopen a claim (`claims/practice_close_and_reopen.feature`)
* A claim with a pending payment cannot be closed; each blocker is listed (CLS-1, CLS-2).
* Approve, pay the rest as Final (the exposure closes), close the claim, then reopen it through the Reopen Claim
  screen with a reason (CLS-3, REO-1). An Adjuster sees Reopen Claim greyed out (ROL-6).

### Stretch goals
* Add a `@negative` outline for the New Account validation (walkthrough 2.1 to 2.4).
* Run the suite in parallel (`cucumber.execution.parallel.enabled=true`) - what has to change in `DriverFactory`
  and the hooks, and why does the per-scenario `IC.reset()` still keep scenarios independent?
* Turn on a mystery defect set in the Test Lab (`IC.setDefects`) and see which of your scenarios catch it.
