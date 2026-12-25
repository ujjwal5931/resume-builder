package in.ujjwal.resumebuilderapi.document;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;
import java.util.Map;

/** An older copy of a resume, so a change can be taken back. The newest 20 per resume are kept. */
@Document(collection = "resume_versions")
@CompoundIndex(name = "resume_date", def = "{'resumeId': 1, 'createdAt': -1}")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ResumeVersion {

    @Id
    private String id;

    @Indexed
    private String userId;
    private String resumeId;
    private String reason;

    /**
     * Only the editable content. A plain map on purpose: a nested Resume would also create its indexes
     * (such as the unique share link) on this collection.
     */
    private Map<String, Object> content;
    private String contentHash;
    private Instant createdAt;
}
