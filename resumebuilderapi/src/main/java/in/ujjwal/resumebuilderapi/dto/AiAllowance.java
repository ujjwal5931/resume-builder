package in.ujjwal.resumebuilderapi.dto;

/** Today's AI allowance of one user. */
public record AiAllowance(boolean enabled, long used, long limit) {
}
