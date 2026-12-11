package com.insurecore.steps;

import com.insurecore.pages.AccountFilePage;
import com.insurecore.pages.BasePage;
import com.insurecore.pages.ClaimPage;
import com.insurecore.pages.DesktopPage;
import com.insurecore.pages.LoginPage;
import com.insurecore.pages.PolicySummaryPage;
import com.insurecore.pages.TabBar;
import com.insurecore.support.TestContext;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** Login, roles, Switch User, navigation through the Tab Bar and the messages every screen can show. */
public class CommonSteps {

    private final TestContext context;

    public CommonSteps(TestContext context) {
        this.context = context;
    }

    private LoginPage loginPage() {
        return new LoginPage(context.driver());
    }

    private TabBar tabBar() {
        return new TabBar(context.driver());
    }

    /** Any page object gives access to the parts every screen shares (title, messages, access denied). */
    private BasePage screen() {
        return new DesktopPage(context.driver());
    }

    // ------------------------------------------------------------------ login

    @Given("the user is on the InsureCore login page")
    public void theUserIsOnTheLoginPage() {
        loginPage().open();
    }

    @When("the user logs in as {string} with password {string}")
    public void theUserLogsInAs(String username, String password) {
        loginPage().submit(username, password);
    }

    @Given("{string} is logged in")
    public void userIsLoggedIn(String username) {
        loginPage().open().loginAs(username);
    }

    @Then("the Desktop is displayed with the greeting {string}")
    public void theDesktopIsDisplayedWithTheGreeting(String greeting) {
        DesktopPage desktop = new DesktopPage(context.driver()).waitUntilLoaded();
        assertThat(desktop.welcomeText()).isEqualTo(greeting);
    }

    @Then("the Tab Bar shows the signed in user {string}")
    public void theTabBarShowsTheSignedInUser(String expected) {
        assertThat(tabBar().signedInUser()).isEqualTo(expected);
    }

    @Then("the login error {string} is displayed")
    public void theLoginErrorIsDisplayed(String expected) {
        assertThat(loginPage().errorMessage()).isEqualTo(expected);
    }

    @Then("the user is still on the login page")
    public void theUserIsStillOnTheLoginPage() {
        assertThat(loginPage().isDisplayed()).as("login form is shown").isTrue();
    }

    // ------------------------------------------------------------------ roles and Switch User

    @When("the user switches user to {string}")
    public void theUserSwitchesUserTo(String username) {
        tabBar().switchUserTo(username);
    }

    @Then("the Desktop shows the {string} panel")
    public void theDesktopShowsThePanel(String panel) {
        DesktopPage desktop = new DesktopPage(context.driver()).waitUntilLoaded();
        assertThat(desktop.hasPanel(panel)).as("Desktop panel '%s'", panel).isTrue();
    }

    @Then("access is denied with the message {string}")
    public void accessIsDeniedWithTheMessage(String expected) {
        assertThat(screen().accessDeniedMessage()).isEqualTo(expected);
    }

    // ------------------------------------------------------------------ navigation

    @When("the user opens the {string} tab")
    public void theUserOpensTheTab(String tabName) {
        tabBar().openTab(tabName);
    }

    @When("the user opens {string} from the {string} tab")
    public void theUserOpensFromTheTab(String menuItem, String tabName) {
        tabBar().openMenuItem(tabName, menuItem);
    }

    /** QuickJump: "policy" PA0005001, "claim" CL0007001 or "account" 1004. */
    @Given("the user opens {word} {string} with the QuickJump box")
    public void theUserOpensWithTheQuickJumpBox(String kind, String number) {
        tabBar().quickJump(number);
        switch (kind) {
            case "policy" -> assertThat(new PolicySummaryPage(context.driver()).waitUntilLoaded().policyNumber()).isEqualTo(number);
            case "claim" -> assertThat(new ClaimPage(context.driver()).waitUntilLoaded().claimNumber()).isEqualTo(number);
            case "account" -> assertThat(new AccountFilePage(context.driver()).waitUntilLoaded().accountNumber()).isEqualTo(number);
            default -> throw new IllegalArgumentException("QuickJump supports policy, claim or account, not " + kind);
        }
    }

    // ------------------------------------------------------------------ messages

    @Then("the message {string} is shown")
    public void theMessageIsShown(String expected) {
        assertThat(screen().messageBoxTitle()).isIn("Information", "Warnings");
        assertMessage(expected);
    }

    @Then("the error {string} is shown")
    public void theErrorIsShown(String expected) {
        assertThat(screen().messageBoxTitle()).isEqualTo("Validation Results");
        assertMessage(expected);
    }

    private void assertMessage(String expected) {
        List<String> lines = screen().messages();
        assertThat(lines).as("messages on the screen").anySatisfy(line -> assertThat(line).contains(expected));
    }
}
