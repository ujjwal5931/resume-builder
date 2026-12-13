package in.ujjwal.resumebuilderapi.security;

import in.ujjwal.resumebuilderapi.document.User;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;

/**
 * Short-lived ACCESS tokens (default 15 minutes).
 * Claims: sub = user id, ver = user's tokenVersion, typ = "access".
 * Long-lived sessions use refresh tokens instead (see RefreshTokenService).
 */
@Component
public class JwtUtil {

    public static final String ISSUER = "resume-builder";

    @Value("${jwt.secret}")
    private String secret;

    @Value("${jwt.access-expiration-ms:900000}")
    private long accessExpirationMs;

    private SecretKey key;

    @PostConstruct
    void init() {
        if (secret == null || secret.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException("JWT_SECRET must be at least 32 characters");
        }
        key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
    }

    public long getAccessExpirationMs() {
        return accessExpirationMs;
    }

    public String generateAccessToken(User user) {
        Date now = new Date();
        return Jwts.builder()
                .issuer(ISSUER)
                .subject(user.getId())
                .claim("ver", user.safeTokenVersion())
                .claim("typ", "access")
                .issuedAt(now)
                .expiration(new Date(now.getTime() + accessExpirationMs))
                .signWith(key)
                .compact();
    }

    /** Returns the claims if the token is valid, signed by us and an access token; otherwise null. */
    public Claims parseAccessToken(String token) {
        try {
            Claims claims = Jwts.parser()
                    .verifyWith(key)
                    .requireIssuer(ISSUER)
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();
            if (!"access".equals(claims.get("typ", String.class))) {
                return null;
            }
            return claims;
        } catch (Exception e) {
            return null; // expired, tampered, wrong signature, malformed...
        }
    }
}
