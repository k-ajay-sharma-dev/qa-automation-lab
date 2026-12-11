package com.insurecore.support;

import org.openqa.selenium.WebDriver;

import java.util.HashMap;
import java.util.Map;

/**
 * Scenario-scoped state shared by hooks and step definition classes. PicoContainer creates one instance per
 * scenario and injects it into every class that asks for it in its constructor.
 *
 * Keep only values here (numbers, names, ids), never WebElements: the application re-renders its screens on
 * every action, so a stored element would be stale on the next step.
 */
public class TestContext {

    private WebDriver driver;
    private final Map<String, Object> data = new HashMap<>();

    public WebDriver driver() {
        if (driver == null) {
            throw new IllegalStateException("The browser has not been started. Is the @Before hook in com.insurecore.hooks on the glue path?");
        }
        return driver;
    }

    public void setDriver(WebDriver driver) {
        this.driver = driver;
    }

    public boolean hasDriver() {
        return driver != null;
    }

    /** Remember a value for a later step of the same scenario, e.g. the new account number. */
    public void put(ScenarioKey key, Object value) {
        data.put(key.name(), value);
    }

    public <T> T get(ScenarioKey key, Class<T> type) {
        Object value = data.get(key.name());
        if (value == null) {
            throw new IllegalStateException("No value for " + key + " was stored by an earlier step of this scenario");
        }
        return type.cast(value);
    }

    public String getString(ScenarioKey key) {
        return get(key, String.class);
    }
}
