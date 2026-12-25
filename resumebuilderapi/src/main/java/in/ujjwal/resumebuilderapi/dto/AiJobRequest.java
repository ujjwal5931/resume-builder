package in.ujjwal.resumebuilderapi.dto;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** A resume and a job description for the AI: job match, cover letter and interview practice. */
@Data
public class AiJobRequest {

    /** Free AI plans allow about 8,000 tokens a minute, for the question and the answer together. */
    public static final int MAX_JOB_CHARS = 6000;

    @NotBlank(message = "Choose a resume")
    private String resumeId;

    @NotBlank(message = "Paste the job description")
    @Size(min = 50, max = MAX_JOB_CHARS, message = "The job description must be 50 to 6,000 characters")
    private String jobDescription;

    @AssertTrue(message = "Please agree to send the text to the AI first")
    private boolean consent;
}
