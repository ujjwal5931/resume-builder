package in.ujjwal.resumebuilderapi.security;

import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.repository.UserRepository;
import io.jsonwebtoken.Claims;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

/**
 * Reads "Authorization: Bearer <access token>". The request is authenticated only if:
 *  - the token is signed by us, not expired, and is an access token
 *  - the user still exists and has verified their email
 *  - the token's version matches the user's current tokenVersion
 *    (so changing the password logs out every old token)
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final JwtUtil jwtUtil;
    private final UserRepository userRepository;

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {

        String header = request.getHeader("Authorization");

        if (header != null && header.startsWith("Bearer ")
                && SecurityContextHolder.getContext().getAuthentication() == null) {
            Claims claims = jwtUtil.parseAccessToken(header.substring(7));
            if (claims != null) {
                User user = userRepository.findById(claims.getSubject()).orElse(null);
                Integer ver = claims.get("ver", Integer.class);
                boolean ok = user != null
                        && Boolean.TRUE.equals(user.getEmailVerified())
                        && ver != null && ver == user.safeTokenVersion();
                if (ok) {
                    UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                            user, null, List.of(new SimpleGrantedAuthority("ROLE_USER")));
                    auth.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                    SecurityContextHolder.getContext().setAuthentication(auth);
                } else {
                    log.debug("Rejected access token (user missing, unverified or old version)");
                }
            }
        }

        filterChain.doFilter(request, response);
    }
}
