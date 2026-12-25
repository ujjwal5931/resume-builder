package in.ujjwal.resumebuilderapi.document;

import lombok.Data;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;

/** How many AI requests were used on one day: one document per user, and one for the whole site. */
@Document(collection = "ai_usage")
@Data
public class AiUsage {

    @Id
    private String id; // "2026-12-25:<user id>" or "2026-12-25:all"

    @Indexed
    private String userId; // empty for the whole site

    private long used;
    private long tokens;

    @Indexed(expireAfter = "0s")
    private Instant expiresAt;
}
