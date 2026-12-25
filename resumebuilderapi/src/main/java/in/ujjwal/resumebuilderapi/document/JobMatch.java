package in.ujjwal.resumebuilderapi.document;

import in.ujjwal.resumebuilderapi.dto.JobMatchResult;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;

/**
 * A finished comparison, kept for 30 days so the same resume and job give the same answer without
 * using the AI again. The job description itself is not stored, only a hash of the input.
 */
@Document(collection = "job_matches")
@CompoundIndex(name = "user_input", def = "{'userId': 1, 'inputHash': 1}")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class JobMatch {

    @Id
    private String id;
    private String userId;

    @Indexed
    private String resumeId;
    private String inputHash;
    private JobMatchResult result;

    @Indexed(expireAfter = "30d")
    private Instant createdAt;
}
