package com.insurecore.support;

import org.openqa.selenium.Dimension;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.chrome.ChromeDriver;
import org.openqa.selenium.chrome.ChromeOptions;
import org.openqa.selenium.edge.EdgeDriver;
import org.openqa.selenium.edge.EdgeOptions;

/**
 * Creates a new browser for every scenario. Selenium Manager (part of selenium-java 4.x) finds or downloads
 * the driver binary that matches the installed browser, so no WebDriverManager and no driver path are needed.
 */
public final class DriverFactory {

    private DriverFactory() {
    }

    public static WebDriver create() {
        String browser = Config.browser();
        WebDriver driver = switch (browser) {
            case "chrome" -> new ChromeDriver(chromeOptions());
            case "edge" -> new EdgeDriver(edgeOptions());
            default -> throw new IllegalArgumentException("Unsupported browser '" + browser + "'. Use chrome or edge.");
        };
        // explicit waits only: an implicit wait mixed with explicit waits makes timeouts unpredictable
        driver.manage().timeouts().pageLoadTimeout(Config.pageLoadTimeout());
        if (!Config.headless()) {
            driver.manage().window().setSize(new Dimension(Config.getInt("windowWidth"), Config.getInt("windowHeight")));
        }
        return driver;
    }

    private static ChromeOptions chromeOptions() {
        ChromeOptions options = new ChromeOptions();
        options.addArguments("--disable-search-engine-choice-screen", "--no-first-run", "--disable-notifications");
        if (Config.headless()) {
            options.addArguments("--headless=new", windowSizeArg());
        }
        return options;
    }

    private static EdgeOptions edgeOptions() {
        EdgeOptions options = new EdgeOptions();
        options.addArguments("--no-first-run", "--disable-notifications");
        if (Config.headless()) {
            options.addArguments("--headless=new", windowSizeArg());
        }
        return options;
    }

    private static String windowSizeArg() {
        return "--window-size=" + Config.getInt("windowWidth") + "," + Config.getInt("windowHeight");
    }
}
