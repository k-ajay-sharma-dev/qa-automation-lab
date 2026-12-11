package com.insurecore.support;

/** Names of the values that steps hand to later steps through {@link TestContext}. */
public enum ScenarioKey {
    /** set by "the user creates a new account with:" */
    ACCOUNT_NUMBER,
    /** set by "the user starts a new submission for the account" (digits only, e.g. "3002") */
    SUBMISSION_ID,
    /** set by "the user issues the policy" */
    POLICY_NUMBER,
    /** set by "the user finishes the claim" */
    CLAIM_NUMBER
}
