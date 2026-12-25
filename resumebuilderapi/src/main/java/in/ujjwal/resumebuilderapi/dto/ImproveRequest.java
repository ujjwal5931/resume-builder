package in.ujjwal.resumebuilderapi.dto;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class ImproveRequest {

    public static final int MAX_CHARS = 3000;

    /** The parts of a resume that hold written text. */
    public enum Section {
        summary("summary at the top"), workExperience("points about a job"), projects("description of a project");

        private final String label;

        Section(String label) {
            this.label = label;
        }

        public String label() {
            return label;
        }
    }

    @NotBlank(message = "Choose a resume")
    private String resumeId;

    @NotNull(message = "Choose a part of the resume")
    private Section section;

    @NotBlank(message = "Write something first")
    @Size(min = 20, max = MAX_CHARS, message = "The text must be 20 to 3,000 characters")
    private String text;

    @AssertTrue(message = "Please agree to send the text to the AI first")
    private boolean consent;
}
