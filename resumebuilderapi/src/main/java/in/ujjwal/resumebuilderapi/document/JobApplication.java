package in.ujjwal.resumebuilderapi.document;

import com.fasterxml.jackson.annotation.JsonIgnore;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;
import java.util.List;

/** A job the user applied to, or wants to. Dates are "2026-12-25". */
@Document(collection = "job_applications")
@CompoundIndex(name = "user_updated", def = "{'userId': 1, 'updatedAt': -1}")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class JobApplication {

    @Id
    private String id;

    @JsonIgnore
    private String userId;
    private String company;
    private String title;
    private String url;
    private String location;
    private String salary;
    private String status;
    private String resumeId;
    private String appliedOn;
    private String followUpOn;
    private String notes;
    private List<StatusChange> history;
    private Instant createdAt;
    private Instant updatedAt;

    public record StatusChange(String status, Instant at) {
    }
}
