package in.ujjwal.resumebuilderapi.document;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;

/**
 * One login session. The browser keeps the raw token in an httpOnly cookie;
 * we only store its SHA-256 hash, so a database leak does not leak sessions.
 */
@Document(collection = "refresh_tokens")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RefreshToken {

    @Id
    private String id;

    @Indexed
    private String userId;

    @Indexed(unique = true)
    private String tokenHash;

    /** MongoDB deletes the document automatically after this time (TTL index). */
    @Indexed(expireAfter = "0s")
    private Instant expiresAt;

    @Builder.Default
    private boolean revoked = false;

    /** When this token was used up (rotated) or revoked. */
    private Instant revokedAt;

    /** true = revoked by logout / password change (never accepted again). false = just rotated. */
    @Builder.Default
    private boolean hardRevoked = false;

    /** The user ticked "Keep me logged in". false for logins made before this choice existed. */
    @Builder.Default
    private boolean remember = false;

    @CreatedDate
    private Instant createdAt;
}
