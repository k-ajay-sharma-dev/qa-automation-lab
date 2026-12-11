package com.insurecore.support;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.Year;
import java.time.format.DateTimeFormatter;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Test data helpers. The application works with relative dates ("tomorrow", "5 days ago") and US money
 * format ("$1,234.50"), so features use those words and this class turns them into field values.
 */
public final class TestData {

    public static final DateTimeFormatter US_DATE = DateTimeFormatter.ofPattern("MM/dd/yyyy");
    private static final Pattern RELATIVE = Pattern.compile("(?i)^(\\d+) days? (ago|from today)$");

    private TestData() {
    }

    /** today + offset days in MM/DD/YYYY, the format of every date field of the application. */
    public static String usDate(int offsetDays) {
        return LocalDate.now().plusDays(offsetDays).format(US_DATE);
    }

    /**
     * Resolves "today", "tomorrow", "yesterday", "5 days ago", "10 days from today" or a literal MM/DD/YYYY.
     */
    public static String resolveDate(String text) {
        String t = text.trim();
        switch (t.toLowerCase()) {
            case "today":
                return usDate(0);
            case "tomorrow":
                return usDate(1);
            case "yesterday":
                return usDate(-1);
            default:
                break;
        }
        Matcher m = RELATIVE.matcher(t);
        if (m.matches()) {
            int n = Integer.parseInt(m.group(1));
            return usDate("ago".equalsIgnoreCase(m.group(2)) ? -n : n);
        }
        return t;
    }

    /** Model year of a vehicle that is {@code ageInYears} old (rating uses current year minus model year). */
    public static String modelYearForAge(int ageInYears) {
        return String.valueOf(Year.now().getValue() - ageInYears);
    }

    /** "$1,234.50" or "-$9.60" to a BigDecimal. */
    public static BigDecimal money(String text) {
        String t = text.trim();
        boolean negative = t.startsWith("-");
        BigDecimal value = new BigDecimal(t.replaceAll("[^0-9.]", ""));
        return negative ? value.negate() : value;
    }
}
