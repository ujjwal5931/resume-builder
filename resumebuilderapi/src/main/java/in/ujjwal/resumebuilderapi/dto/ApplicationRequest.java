package in.ujjwal.resumebuilderapi.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Everything the user can change on a job application. */
public record ApplicationRequest(
        @NotBlank(message = "Company is required")
        @Size(max = 120, message = "The company can have up to 120 characters") String company,
        @NotBlank(message = "Job title is required")
        @Size(max = 120, message = "The job title can have up to 120 characters") String title,
        @Size(max = 1000, message = "The link is too long") String url,
        @Size(max = 120, message = "The location can have up to 120 characters") String location,
        @Size(max = 120, message = "The salary can have up to 120 characters") String salary,
        @NotBlank(message = "Choose a status")
        @Pattern(regexp = "saved|applied|interview|offer|closed", message = "Unknown status") String status,
        @Size(max = 40, message = "Unknown resume") String resumeId,
        String appliedOn,
        String followUpOn,
        @Size(max = 3000, message = "Notes can have up to 3,000 characters") String notes) {
}
