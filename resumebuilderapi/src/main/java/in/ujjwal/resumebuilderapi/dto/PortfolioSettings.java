package in.ujjwal.resumebuilderapi.dto;

import in.ujjwal.resumebuilderapi.document.Portfolio;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/** What the owner sends and gets back. No user id. */
public record PortfolioSettings(
        String resumeId,
        boolean published,
        String address,
        @NotNull(message = "Choose a design")
        @Pattern(regexp = "paper|night|bold", message = "Unknown design") String design,
        boolean showEmail,
        boolean showPhone,
        boolean showPhoto
) {
    public static PortfolioSettings from(Portfolio p) {
        return new PortfolioSettings(p.getResumeId(), p.isPublished(), p.getAddress(), p.getDesign(),
                p.isShowEmail(), p.isShowPhone(), p.isShowPhoto());
    }
}
