package in.ujjwal.resumebuilderapi.service;

import in.ujjwal.resumebuilderapi.document.RefreshToken;
import in.ujjwal.resumebuilderapi.exception.UnauthorizedException;
import in.ujjwal.resumebuilderapi.repository.RefreshTokenRepository;
import in.ujjwal.resumebuilderapi.util.TokenUtil;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

/**
 * Refresh tokens with ROTATION and REUSE DETECTION:
 *  - every refresh returns a brand-new token and revokes the old one
 *  - if an already-used token is presented again, someone may have stolen it,
 *    so every session of that user is revoked
 *  - exception: two browser tabs refreshing at the same moment. A token rotated less than
 *    30 seconds ago is accepted once more (but never one that was revoked by logout)
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class RefreshTokenService {

    public static final long REUSE_GRACE_SECONDS = 30;

    /** The browser renews an active login every 5 minutes, so the server waits that much longer. */
    public static final int RENEW_MINUTES = 5;

    private final RefreshTokenRepository repository;

    @Value("${jwt.refresh-expiration-days:7}")
    private long refreshDays;

    @Value("${jwt.idle-timeout-minutes:30}")
    private int idleMinutes;

    /** How long a login lasts when nobody uses it. */
    public Duration lifetime(boolean remember) {
        return remember ? Duration.ofDays(refreshDays) : Duration.ofMinutes(idleMinutes + RENEW_MINUTES);
    }

    /** What the browser is told: minutes without activity before logging out, or null to stay logged in. */
    public Integer idleTimeout(boolean remember) {
        return remember ? null : idleMinutes;
    }

    /** Did the owner of this session tick "Keep me logged in"? */
    public boolean isRemembered(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            return false;
        }
        return repository.findByTokenHash(TokenUtil.sha256(rawToken)).map(RefreshToken::isRemember).orElse(false);
    }

    /** Creates a new session and returns the RAW token (to put in the cookie). */
    public String create(String userId, boolean remember) {
        String raw = TokenUtil.randomToken();
        repository.save(RefreshToken.builder()
                .userId(userId)
                .tokenHash(TokenUtil.sha256(raw))
                .remember(remember)
                .expiresAt(Instant.now().plus(lifetime(remember)))
                .build());
        return raw;
    }

    public record Rotation(String userId, String newRawToken, boolean remember) {
    }

    /** Validates the raw token, revokes it and issues a new one. */
    public Rotation rotate(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new UnauthorizedException("Session expired. Please log in again.");
        }
        RefreshToken token = repository.findByTokenHash(TokenUtil.sha256(rawToken))
                .orElseThrow(() -> new UnauthorizedException("Session expired. Please log in again."));

        if (token.isRevoked()) {
            boolean justRotated = !token.isHardRevoked() && token.getRevokedAt() != null
                    && token.getRevokedAt().isAfter(Instant.now().minusSeconds(REUSE_GRACE_SECONDS));
            if (justRotated) {
                return renew(token); // parallel tabs
            }
            log.warn("Refresh token reuse detected for user {} - revoking all sessions", token.getUserId());
            revokeAll(token.getUserId());
            throw new UnauthorizedException("Session expired. Please log in again.");
        }
        if (token.getExpiresAt() == null || token.getExpiresAt().isBefore(Instant.now())) {
            throw new UnauthorizedException("Session expired. Please log in again.");
        }

        token.setRevoked(true);
        token.setRevokedAt(Instant.now());
        repository.save(token);
        return renew(token);
    }

    private Rotation renew(RefreshToken token) {
        String raw = create(token.getUserId(), token.isRemember());
        return new Rotation(token.getUserId(), raw, token.isRemember());
    }

    /** Log out this one session. */
    public void revoke(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            return;
        }
        repository.findByTokenHash(TokenUtil.sha256(rawToken)).ifPresent(t -> {
            t.setRevoked(true);
            t.setHardRevoked(true);
            t.setRevokedAt(Instant.now());
            repository.save(t);
        });
    }

    /** Log out everywhere. */
    public void revokeAll(String userId) {
        List<RefreshToken> tokens = repository.findByUserId(userId);
        int i = 0;
        while (i < tokens.size()) {
            tokens.get(i).setRevoked(true);
            tokens.get(i).setHardRevoked(true);
            tokens.get(i).setRevokedAt(Instant.now());
            i++;
        }
        repository.saveAll(tokens);
    }

    public void deleteAll(String userId) {
        repository.deleteByUserId(userId);
    }
}
