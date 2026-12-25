package in.ujjwal.resumebuilderapi.service;

import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.dto.AuthResponse;
import in.ujjwal.resumebuilderapi.dto.LoginRequest;
import in.ujjwal.resumebuilderapi.dto.RegisterRequest;
import in.ujjwal.resumebuilderapi.dto.UpdateProfileRequest;
import in.ujjwal.resumebuilderapi.exception.AccountLockedException;
import in.ujjwal.resumebuilderapi.exception.BadRequestException;
import in.ujjwal.resumebuilderapi.exception.ResourceExistsException;
import in.ujjwal.resumebuilderapi.exception.UnauthorizedException;
import in.ujjwal.resumebuilderapi.repository.JobMatchRepository;
import in.ujjwal.resumebuilderapi.repository.ResumeRepository;
import in.ujjwal.resumebuilderapi.repository.UserRepository;
import in.ujjwal.resumebuilderapi.security.JwtUtil;
import in.ujjwal.resumebuilderapi.util.AppConstants;
import in.ujjwal.resumebuilderapi.util.TokenUtil;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class AuthService {

    public static final int MAX_FAILED_LOGINS = 5;
    public static final int LOCK_MINUTES = 15;
    public static final int RESET_TOKEN_MINUTES = 30;
    public static final int EMAIL_COOLDOWN_SECONDS = 60;

    private final UserRepository userRepository;
    private final ResumeRepository resumeRepository;
    private final PasswordEncoder passwordEncoder;
    private final EmailService emailService;
    private final JwtUtil jwtUtil;
    private final RefreshTokenService refreshTokenService;
    private final JobMatchRepository jobMatchRepository;
    private final AiUsageService aiUsageService;

    @Value("${app.frontend.url}")
    private String frontendUrl;

    // Used so "unknown email" takes the same time as "wrong password" (no user-enumeration by timing)
    private String dummyHash;

    @PostConstruct
    void init() {
        dummyHash = passwordEncoder.encode(UUID.randomUUID().toString());
    }

    /** What the controller needs after a successful login: JSON body + refresh token for the cookie. */
    public record Session(AuthResponse body, String refreshToken, boolean remember) {
    }

    // ---------------- Register ----------------
    public AuthResponse register(RegisterRequest request) {
        String email = normalizeEmail(request.getEmail());
        log.info("Register request for {}", email);

        if (userRepository.existsByEmail(email)) {
            throw new ResourceExistsException("An account with this email already exists");
        }

        User user = User.builder()
                .name(request.getName().trim())
                .email(email)
                .password(passwordEncoder.encode(request.getPassword()))
                .profileImageUrl(cleanUrl(request.getProfileImageUrl()))
                .subscriptionPlan(AppConstants.PLAN_BASIC)
                .emailVerified(false)
                .verificationToken(UUID.randomUUID().toString())
                .verificationExpires(LocalDateTime.now().plusHours(24))
                .lastEmailSentAt(LocalDateTime.now())
                .build();

        user = userRepository.save(user);
        sendVerificationEmail(user);
        return toResponse(user, null);
    }

    // ---------------- Verify email ----------------
    public void verifyEmail(String token) {
        if (token == null || token.isBlank() || token.length() > 100) {
            throw new BadRequestException("Invalid or already used verification link");
        }
        User user = userRepository.findByVerificationToken(token)
                .orElseThrow(() -> new BadRequestException("Invalid or already used verification link"));

        if (user.getVerificationExpires() != null
                && user.getVerificationExpires().isBefore(LocalDateTime.now())) {
            throw new BadRequestException("Verification link has expired. Please request a new one.");
        }

        user.setEmailVerified(true);
        user.setVerificationToken(null);
        user.setVerificationExpires(null);
        userRepository.save(user);
        log.info("Email verified for {}", user.getEmail());

        try {
            emailService.sendWelcomeEmail(user.getEmail(), user.getName());
        } catch (Exception e) {
            log.warn("Welcome email not sent: {}", e.getMessage());
        }
    }

    // ---------------- Login (with lockout) ----------------
    public Session login(LoginRequest request) {
        String email = normalizeEmail(request.getEmail());
        Optional<User> found = userRepository.findByEmail(email);

        if (found.isEmpty()) {
            passwordEncoder.matches(request.getPassword(), dummyHash); // same timing as a real check
            throw new BadCredentialsException("Invalid email or password");
        }
        User user = found.get();

        if (user.getLockUntil() != null && user.getLockUntil().isAfter(LocalDateTime.now())) {
            long minutes = Math.max(1, Duration.between(LocalDateTime.now(), user.getLockUntil()).toMinutes() + 1);
            throw new AccountLockedException("Too many failed attempts. Try again in " + minutes + " minute(s) or reset your password.");
        }

        if (!passwordEncoder.matches(request.getPassword(), user.getPassword())) {
            int attempts = (user.getFailedLoginAttempts() == null ? 0 : user.getFailedLoginAttempts()) + 1;
            if (attempts >= MAX_FAILED_LOGINS) {
                user.setFailedLoginAttempts(0);
                user.setLockUntil(LocalDateTime.now().plusMinutes(LOCK_MINUTES));
                userRepository.save(user);
                log.warn("Account locked after {} failed logins: {}", MAX_FAILED_LOGINS, email);
                throw new AccountLockedException("Too many failed attempts. Your account is locked for "
                        + LOCK_MINUTES + " minutes. You can also reset your password.");
            }
            user.setFailedLoginAttempts(attempts);
            userRepository.save(user);
            throw new BadCredentialsException("Invalid email or password");
        }

        if (!Boolean.TRUE.equals(user.getEmailVerified())) {
            throw new BadRequestException("Please verify your email before logging in");
        }

        user.setFailedLoginAttempts(0);
        user.setLockUntil(null);
        userRepository.save(user);
        log.info("User logged in: {}", email);
        return newSession(user, request.isRemember());
    }

    // ---------------- Refresh / logout ----------------
    public Session refresh(String refreshToken) {
        RefreshTokenService.Rotation rotation = refreshTokenService.rotate(refreshToken);
        User user = userRepository.findById(rotation.userId())
                .orElseThrow(() -> new UnauthorizedException("Session expired. Please log in again."));
        if (!Boolean.TRUE.equals(user.getEmailVerified())) {
            throw new UnauthorizedException("Session expired. Please log in again.");
        }
        return session(user, rotation.newRawToken(), rotation.remember());
    }

    public void logout(String refreshToken) {
        refreshTokenService.revoke(refreshToken);
    }

    /** Logs out every device: old access tokens and all refresh tokens stop working. */
    public void logoutEverywhere(User user) {
        User fresh = getUser(user.getId());
        fresh.setTokenVersion(fresh.safeTokenVersion() + 1);
        userRepository.save(fresh);
        refreshTokenService.revokeAll(fresh.getId());
    }

    // ---------------- Resend verification ----------------
    /** Always answers the same way, so nobody can check which emails have accounts. */
    public void resendVerification(String email) {
        userRepository.findByEmail(normalizeEmail(email)).ifPresent(user -> {
            if (Boolean.TRUE.equals(user.getEmailVerified()) || inCooldown(user)) {
                return;
            }
            user.setVerificationToken(UUID.randomUUID().toString());
            user.setVerificationExpires(LocalDateTime.now().plusHours(24));
            user.setLastEmailSentAt(LocalDateTime.now());
            userRepository.save(user);
            sendVerificationEmail(user);
        });
    }

    // ---------------- Forgot / reset password ----------------
    /** Always answers the same way (no user enumeration). The token is single-use and expires in 30 minutes. */
    public void forgotPassword(String email) {
        userRepository.findByEmail(normalizeEmail(email)).ifPresent(user -> {
            if (inCooldown(user)) {
                return;
            }
            String rawToken = TokenUtil.randomToken();
            user.setPasswordResetTokenHash(TokenUtil.sha256(rawToken));
            user.setPasswordResetExpires(LocalDateTime.now().plusMinutes(RESET_TOKEN_MINUTES));
            user.setLastEmailSentAt(LocalDateTime.now());
            userRepository.save(user);

            String link = frontendUrl + "/reset-password?token=" + rawToken;
            if (!emailService.isConfigured()) {
                log.info("Password reset link for {}: {}", user.getEmail(), link);
            }
            try {
                emailService.sendPasswordResetEmail(user.getEmail(), user.getName(), link, RESET_TOKEN_MINUTES);
            } catch (Exception e) {
                log.error("Could not send password reset email: {}", e.getMessage());
            }
        });
    }

    public void resetPassword(String rawToken, String newPassword) {
        User user = userRepository.findByPasswordResetTokenHash(TokenUtil.sha256(rawToken))
                .orElseThrow(() -> new BadRequestException("This reset link is invalid or has already been used"));
        if (user.getPasswordResetExpires() == null || user.getPasswordResetExpires().isBefore(LocalDateTime.now())) {
            throw new BadRequestException("This reset link has expired. Please request a new one.");
        }

        user.setPassword(passwordEncoder.encode(newPassword));
        user.setPasswordResetTokenHash(null);
        user.setPasswordResetExpires(null);
        user.setFailedLoginAttempts(0);
        user.setLockUntil(null);
        user.setEmailVerified(true); // they proved they own the inbox
        user.setVerificationToken(null);
        user.setTokenVersion(user.safeTokenVersion() + 1);
        userRepository.save(user);
        refreshTokenService.revokeAll(user.getId());
        log.info("Password reset for {}", user.getEmail());
        notifyPasswordChanged(user);
    }

    // ---------------- Change password (logged in) ----------------
    public Session changePassword(User current, String currentPassword, String newPassword, String refreshToken) {
        User user = getUser(current.getId());
        if (!passwordEncoder.matches(currentPassword, user.getPassword())) {
            throw new BadRequestException("Current password is incorrect");
        }
        if (passwordEncoder.matches(newPassword, user.getPassword())) {
            throw new BadRequestException("New password must be different from the current one");
        }
        boolean remember = refreshTokenService.isRemembered(refreshToken);
        user.setPassword(passwordEncoder.encode(newPassword));
        user.setTokenVersion(user.safeTokenVersion() + 1);
        userRepository.save(user);
        refreshTokenService.revokeAll(user.getId());
        notifyPasswordChanged(user);
        return newSession(user, remember); // keep THIS device logged in, all others are signed out
    }

    // ---------------- Delete account ----------------
    public void deleteAccount(User current, String password) {
        User user = getUser(current.getId());
        if (!passwordEncoder.matches(password, user.getPassword())) {
            throw new BadRequestException("Password is incorrect");
        }
        resumeRepository.deleteByUserId(user.getId());
        jobMatchRepository.deleteByUserId(user.getId());
        aiUsageService.deleteAll(user.getId());
        refreshTokenService.deleteAll(user.getId());
        userRepository.delete(user);
        log.info("Account deleted: {}", user.getId());
    }

    // ---------------- Profile ----------------
    public AuthResponse getProfile(User user) {
        return toResponse(getUser(user.getId()), null);
    }

    public AuthResponse updateProfile(User user, UpdateProfileRequest request) {
        User fresh = getUser(user.getId());
        fresh.setName(request.getName().trim());
        if (request.getProfileImageUrl() != null) {
            fresh.setProfileImageUrl(cleanUrl(request.getProfileImageUrl()));
        }
        fresh = userRepository.save(fresh);
        return toResponse(fresh, null);
    }

    // ---------------- helpers ----------------
    private Session newSession(User user, boolean remember) {
        return session(user, refreshTokenService.create(user.getId(), remember), remember);
    }

    private Session session(User user, String refreshToken, boolean remember) {
        AuthResponse body = toResponse(user, jwtUtil.generateAccessToken(user));
        body.setIdleTimeoutMinutes(refreshTokenService.idleTimeout(remember));
        return new Session(body, refreshToken, remember);
    }

    private User getUser(String id) {
        return userRepository.findById(id).orElseThrow(() -> new UnauthorizedException("Account not found"));
    }

    private boolean inCooldown(User user) {
        return user.getLastEmailSentAt() != null
                && user.getLastEmailSentAt().isAfter(LocalDateTime.now().minusSeconds(EMAIL_COOLDOWN_SECONDS));
    }

    private String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase();
    }

    /** Only allow http(s) image URLs. */
    private String cleanUrl(String url) {
        if (url == null || url.isBlank()) {
            return "";
        }
        String u = url.trim();
        if (!u.startsWith("https://") && !u.startsWith("http://")) {
            throw new BadRequestException("Invalid image URL");
        }
        return u;
    }

    private void sendVerificationEmail(User user) {
        String link = frontendUrl + "/verify-email?token=" + user.getVerificationToken();
        if (!emailService.isConfigured()) {
            // Development help: email isn't set up, so print the link in the backend log
            log.info("Verification link for {}: {}", user.getEmail(), link);
        }
        try {
            emailService.sendVerificationEmail(user.getEmail(), user.getName(), link);
        } catch (Exception e) {
            log.error("Could not send verification email: {}", e.getMessage());
        }
    }

    private void notifyPasswordChanged(User user) {
        try {
            emailService.sendPasswordChangedEmail(user.getEmail(), user.getName());
        } catch (Exception e) {
            log.warn("Password-changed email not sent: {}", e.getMessage());
        }
    }

    private AuthResponse toResponse(User user, String token) {
        return AuthResponse.builder()
                .id(user.getId())
                .name(user.getName())
                .email(user.getEmail())
                .profileImageUrl(user.getProfileImageUrl())
                .subscriptionPlan(user.getSubscriptionPlan())
                .emailVerified(user.getEmailVerified())
                .token(token)
                .expiresIn(token == null ? null : jwtUtil.getAccessExpirationMs())
                .createdAt(user.getCreatedAt())
                .build();
    }
}
