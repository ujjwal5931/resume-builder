package in.ujjwal.resumebuilderapi.dto;

import java.util.List;

/** What the user sees. The scores are calculated by JobMatchScorer, never by the AI. */
public record JobMatchResult(
        String jobTitle,
        int score,
        List<Part> parts,
        List<Item> items,
        List<Advice> advice,
        boolean resumeShortened) {

    /** One part of the score, for example "Skills: 85, counts for 45". */
    public record Part(String id, String label, int score, int weight, String reason) {
    }

    /** One thing the job asks for. status: "match", "partial" or "not_found". */
    public record Item(String name, String kind, boolean required, String status, String evidence) {
    }

    public record Advice(String section, String text) {
    }
}
