package com.vocabnotes.search;

public final class StubExplanation {

    private static final String PLACEHOLDER = "（待補）";

    private StubExplanation() {
    }

    public static boolean isStub(String explanation) {
        return explanation != null && PLACEHOLDER.equals(explanation.trim());
    }
}
