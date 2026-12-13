package in.ujjwal.resumebuilderapi.document;

import com.fasterxml.jackson.annotation.JsonIgnore;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.Id;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;
import java.time.LocalDateTime;

@Document(collection = "users")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class User {

    @Id
    private String id;

    private String name;

    @Indexed(unique = true)
    private String email;

    @JsonIgnore
    private String password;

    private String profileImageUrl;

    // "basic" or "premium"
    @Builder.Default
    private String subscriptionPlan = "basic";

    @Builder.Default
    private Boolean emailVerified = false;

    @JsonIgnore
    private String verificationToken;

    @JsonIgnore
    private LocalDateTime verificationExpires;

    // ---------- security ----------

    /** Bumped on password change / reset / "log out everywhere". Old access tokens stop working. */
    @JsonIgnore
    @Builder.Default
    private Integer tokenVersion = 0;

    /** Wrong passwords in a row. After 5 the account is locked for 15 minutes. */
    @JsonIgnore
    @Builder.Default
    private Integer failedLoginAttempts = 0;

    @JsonIgnore
    private LocalDateTime lockUntil;

    /** SHA-256 hash of the password-reset token (the raw token is only in the email). */
    @JsonIgnore
    private String passwordResetTokenHash;

    @JsonIgnore
    private LocalDateTime passwordResetExpires;

    /** Last time we sent a verification / reset email (to stop email spamming). */
    @JsonIgnore
    private LocalDateTime lastEmailSentAt;

    @CreatedDate
    private Instant createdAt;

    @LastModifiedDate
    private Instant updatedAt;

    public int safeTokenVersion() {
        return tokenVersion == null ? 0 : tokenVersion;
    }
}
