package in.ujjwal.resumebuilderapi.security;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Finds the visitor's IP address for rate limiting.
 *
 * In production the site runs behind Vercel, which forwards /api calls to this server.
 * Every request then arrives from a Vercel address, so we read the visitor's real address
 * from the header Vercel sets (it replaces any value the browser sends).
 * Locally (TRUST_PROXY_HEADER=false) we just use the connection's address.
 */
@Component
public class ClientIp {

    private static final String VERCEL_HEADER = "X-Vercel-Forwarded-For";

    private final boolean trustProxyHeader;

    public ClientIp(@Value("${app.trust-proxy-header:false}") boolean trustProxyHeader) {
        this.trustProxyHeader = trustProxyHeader;
    }

    public String of(HttpServletRequest request) {
        if (trustProxyHeader) {
            String forwarded = request.getHeader(VERCEL_HEADER);
            if (forwarded != null && !forwarded.isBlank()) {
                String first = forwarded.split(",")[0].trim();
                if (looksLikeIp(first)) {
                    return first;
                }
            }
        }
        return request.getRemoteAddr();
    }

    // Only digits, dots, colons and hex letters, so a made-up header can't flood the limiter's map with long keys
    private static boolean looksLikeIp(String value) {
        if (value.length() > 45) {
            return false;
        }
        int i = 0;
        while (i < value.length()) {
            char c = value.charAt(i);
            boolean ok = Character.isDigit(c) || c == '.' || c == ':' || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');
            if (!ok) {
                return false;
            }
            i++;
        }
        return !value.isEmpty();
    }
}
