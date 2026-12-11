package com.insurecore.support;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.time.Duration;
import java.util.Properties;

/**
 * Reads src/test/resources/config.properties once. A JVM system property with the same key wins,
 * so every value can be changed from the command line: mvn test -Dbrowser=edge -Dheadless=true
 */
public final class Config {

    private static final String FILE = "config.properties";
    private static final Properties PROPS = load();

    private Config() {
    }

    private static Properties load() {
        Properties p = new Properties();
        try (InputStream in = Config.class.getClassLoader().getResourceAsStream(FILE)) {
            if (in == null) {
                throw new IllegalStateException(FILE + " was not found on the test classpath");
            }
            p.load(in);
        } catch (IOException e) {
            throw new UncheckedIOException("Could not read " + FILE, e);
        }
        return p;
    }

    public static String get(String key) {
        String sys = System.getProperty(key);
        if (sys != null && !sys.isBlank()) {
            return sys.trim();
        }
        String value = PROPS.getProperty(key);
        if (value == null) {
            throw new IllegalStateException("Missing configuration key '" + key + "' in " + FILE);
        }
        return value.trim();
    }

    public static int getInt(String key) {
        return Integer.parseInt(get(key));
    }

    public static boolean getBoolean(String key) {
        return Boolean.parseBoolean(get(key));
    }

    /** The application root, always ending with a slash. */
    public static String baseUrl() {
        String url = get("baseUrl");
        return url.endsWith("/") ? url : url + "/";
    }

    public static String browser() {
        return get("browser").toLowerCase();
    }

    public static boolean headless() {
        return getBoolean("headless");
    }

    public static Duration explicitWait() {
        return Duration.ofSeconds(getInt("explicitWait"));
    }

    public static Duration pageLoadTimeout() {
        return Duration.ofSeconds(getInt("pageLoadTimeout"));
    }

    public static String defaultPassword() {
        return get("defaultPassword");
    }
}
