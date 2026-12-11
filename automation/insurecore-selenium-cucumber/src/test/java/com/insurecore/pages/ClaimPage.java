package com.insurecore.pages;

import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;

import java.util.List;
import java.util.stream.Collectors;

/**
 * app.html#/claim/{id} - the claim file (summary, financials, exposures, payments) and the Set Reserve
 * screen (#/claim/{id}/reserve/{exposure}). Reserve authority: Adjuster $10,000, Claims Supervisor $100,000 (RES-2).
 */
public class ClaimPage extends BasePage {

    private static final By CLAIM_NUMBER = By.id("ClaimFile_Summary-Number");
    private static final By STATUS = By.id("ClaimFile_Summary-Status");
    private static final By TOTAL_RESERVE = By.id("ClaimFile_Financials-Reserve");
    private static final By TOTAL_PAID = By.id("ClaimFile_Financials-Paid");
    private static final By PENDING_APPROVAL = By.id("ClaimFile_Financials-Pending");
    private static final By REMAINING_RESERVE = By.id("ClaimFile_Financials-Remaining");
    private static final By EXPOSURE_ROWS = By.cssSelector("#ClaimFile-ExposuresLV tbody tr");

    // Set Reserve screen
    private static final String RES = "SetReserve-SetReserveScreen-SetReserveDV-";
    private static final By NEW_RESERVE = By.id(RES + "amount");
    private static final By REASON = By.id(RES + "reason");
    private static final By CURRENT_RESERVE = By.id("SetReserve-Current");
    private static final By UPDATE = By.id("SetReserve-Update");

    public ClaimPage(WebDriver driver) {
        super(driver);
    }

    public ClaimPage waitUntilLoaded() {
        waitForHash("#/claim/\\d+");
        visible(CLAIM_NUMBER);
        return this;
    }

    /** "CL0007002" */
    public String claimNumber() {
        return textOf(CLAIM_NUMBER);
    }

    public String status() {
        return textOf(STATUS);
    }

    public String totalReserve() {
        return textOf(TOTAL_RESERVE);
    }

    public String totalPaid() {
        return textOf(TOTAL_PAID);
    }

    public String pendingApproval() {
        return textOf(PENDING_APPROVAL);
    }

    public String remainingReserve() {
        return textOf(REMAINING_RESERVE);
    }

    public int exposureCount() {
        return driver.findElements(EXPOSURE_ROWS).size();
    }

    /**
     * Cells of exposure row {@code n} (1 based): #, Type, Claimant, Coverage, Deductible left, Reserve, Paid,
     * Remaining, Status, (actions).
     */
    public List<String> exposureRow(int n) {
        By row = By.cssSelector("#ClaimFile-ExposuresLV tbody tr:nth-child(" + n + ")");
        visible(row);
        return driver.findElement(row).findElements(By.tagName("td")).stream()
            .map(td -> td.getText().trim())
            .collect(Collectors.toList());
    }

    /** Exposure row button Set Reserve (n is 1 based). Opens the Set Reserve screen. */
    public ClaimPage openSetReserve(int exposure) {
        clickAndWaitForRender(By.id("ClaimFile-ExposuresLV-" + (exposure - 1) + "-Reserve"));
        waitForPageTitle("Set Reserve");
        return this;
    }

    public String currentReserve() {
        return textOf(CURRENT_RESERVE);
    }

    /** Fills New Reserve and Reason and clicks Update. On success the claim file opens again. */
    public ClaimPage setReserve(String amount, String reason) {
        type(NEW_RESERVE, amount);
        if (reason != null && !reason.isEmpty()) {
            selectByText(REASON, reason);
        }
        clickAndWaitForRender(UPDATE);
        return this;
    }
}
