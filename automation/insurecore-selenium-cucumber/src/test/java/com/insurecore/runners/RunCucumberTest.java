package com.insurecore.runners;

import org.junit.platform.suite.api.IncludeEngines;
import org.junit.platform.suite.api.SelectClasspathResource;
import org.junit.platform.suite.api.Suite;

/**
 * Runs every feature under src/test/resources/features with the Cucumber engine.
 *
 * Glue, plugins and the default tag filter come from src/test/resources/junit-platform.properties.
 * Choose scenarios with a tag expression on the command line, which overrides the default filter:
 *   mvn test -Dcucumber.filter.tags="@smoke"
 *   mvn test -Dcucumber.filter.tags="@billing and not @practice"
 *
 * Do not add @ConfigurationParameter for cucumber.filter.tags here: an annotation value wins over -D and
 * would make the command line filter useless.
 */
@Suite
@IncludeEngines("cucumber")
@SelectClasspathResource("features")
public class RunCucumberTest {
}
