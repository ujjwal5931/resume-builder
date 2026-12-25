package in.ujjwal.resumebuilderapi.controller;

import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.dto.AuthResponse;
import in.ujjwal.resumebuilderapi.dto.ChangePasswordRequest;
import in.ujjwal.resumebuilderapi.dto.DeleteAccountRequest;
import in.ujjwal.resumebuilderapi.dto.EmailRequest;
import in.ujjwal.resumebuilderapi.dto.LoginRequest;
import in.ujjwal.resumebuilderapi.dto.RegisterRequest;
import in.ujjwal.resumebuilderapi.dto.ResetPasswordRequest;
import in.ujjwal.resumebuilderapi.dto.UpdateProfileRequest;
import in.ujjwal.resumebuilderapi.service.AuthService;
import in.ujjwal.resumebuilderapi.service.FileUploadService;
import in.ujjwal.resumebuilderapi.service.RefreshTokenService;
import in.ujjwal.resumebuilderapi.security.ClientIp;
import in.ujjwal.resumebuilderapi.security.RateLimiter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.time.Duration;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    public static final String REFRESH_COOKIE = "rb_refresh";

    private static final Map<String, String> GENERIC_EMAIL_REPLY =
            Map.of("message", "If an account exists for that email, we've sent a message to it.");

    private final AuthService authService;
    private final FileUploadService fileUploadService;
    private final RefreshTokenService refreshTokenService;
    private final RateLimiter rateLimiter;
    private final ClientIp clientIp;

    /** true in production (HTTPS). false only for http://localhost development. */
    @Value("${app.cookie.secure:false}")
    private boolean secureCookie;

    // ---------- register / verify ----------
    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request, HttpServletRequest http) {
        rateLimiter.check("register:" + clientIp.of(http), 20, 3600);
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.register(request));
    }

    @GetMapping("/verify-email")
    public ResponseEntity<Map<String, String>> verifyEmail(@RequestParam String token) {
        authService.verifyEmail(token);
        return ResponseEntity.ok(Map.of("message", "Email verified successfully"));
    }

    @PostMapping("/resend-verification")
    public ResponseEntity<Map<String, String>> resendVerification(@Valid @RequestBody EmailRequest request, HttpServletRequest http) {
        rateLimiter.check("email:" + clientIp.of(http), 10, 3600);
        authService.resendVerification(request.getEmail());
        return ResponseEntity.ok(GENERIC_EMAIL_REPLY);
    }

    // Public: used by the sign-up form before the account exists
    @PostMapping(value = "/upload-image", consumes = "multipart/form-data")
    public ResponseEntity<Map<String, String>> uploadImage(@RequestParam("image") MultipartFile image, HttpServletRequest http) {
        rateLimiter.check("upload:" + clientIp.of(http), 20, 3600);
        return ResponseEntity.ok(Map.of("imageUrl", fileUploadService.uploadImage(image)));
    }

    // ---------- sessions ----------
    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request, HttpServletRequest http) {
        rateLimiter.check("login:" + clientIp.of(http), 30, 600);
        return withSession(authService.login(request));
    }

    /** Swaps the httpOnly refresh cookie for a new access token (and a new refresh cookie). */
    @PostMapping("/refresh")
    public ResponseEntity<AuthResponse> refresh(@CookieValue(name = REFRESH_COOKIE, required = false) String refreshToken) {
        return withSession(authService.refresh(refreshToken));
    }

    @PostMapping("/logout")
    public ResponseEntity<Map<String, String>> logout(@CookieValue(name = REFRESH_COOKIE, required = false) String refreshToken) {
        authService.logout(refreshToken);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, refreshCookie("", Duration.ZERO).toString())
                .body(Map.of("message", "Logged out"));
    }

    @PostMapping("/logout-all")
    public ResponseEntity<Map<String, String>> logoutAll(@AuthenticationPrincipal User user) {
        authService.logoutEverywhere(user);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, refreshCookie("", Duration.ZERO).toString())
                .body(Map.of("message", "Logged out on all devices"));
    }

    // ---------- passwords ----------
    @PostMapping("/forgot-password")
    public ResponseEntity<Map<String, String>> forgotPassword(@Valid @RequestBody EmailRequest request, HttpServletRequest http) {
        rateLimiter.check("email:" + clientIp.of(http), 10, 3600);
        authService.forgotPassword(request.getEmail());
        return ResponseEntity.ok(GENERIC_EMAIL_REPLY);
    }

    @PostMapping("/reset-password")
    public ResponseEntity<Map<String, String>> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        authService.resetPassword(request.getToken(), request.getNewPassword());
        return ResponseEntity.ok(Map.of("message", "Password updated. You can log in now."));
    }

    @PutMapping("/password")
    public ResponseEntity<AuthResponse> changePassword(@AuthenticationPrincipal User user,
                                                       @Valid @RequestBody ChangePasswordRequest request,
                                                       @CookieValue(name = REFRESH_COOKIE, required = false) String refreshToken) {
        return withSession(authService.changePassword(
                user, request.getCurrentPassword(), request.getNewPassword(), refreshToken));
    }

    // ---------- profile / account ----------
    @GetMapping("/profile")
    public ResponseEntity<AuthResponse> profile(@AuthenticationPrincipal User user) {
        return ResponseEntity.ok(authService.getProfile(user));
    }

    @PutMapping("/profile")
    public ResponseEntity<AuthResponse> updateProfile(@AuthenticationPrincipal User user,
                                                      @Valid @RequestBody UpdateProfileRequest request) {
        return ResponseEntity.ok(authService.updateProfile(user, request));
    }

    @DeleteMapping("/account")
    public ResponseEntity<Map<String, String>> deleteAccount(@AuthenticationPrincipal User user,
                                                             @Valid @RequestBody DeleteAccountRequest request) {
        authService.deleteAccount(user, request.getPassword());
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, refreshCookie("", Duration.ZERO).toString())
                .body(Map.of("message", "Your account has been deleted"));
    }

    // ---------- helpers ----------
    private ResponseEntity<AuthResponse> withSession(AuthService.Session session) {
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, refreshCookie(session.refreshToken(), refreshTokenService.lifetime(session.remember())).toString())
                .body(session.body());
    }

    /** httpOnly = JavaScript can't read it (XSS-safe); SameSite=Strict = not sent by other sites (CSRF-safe). */
    private ResponseCookie refreshCookie(String value, Duration maxAge) {
        return ResponseCookie.from(REFRESH_COOKIE, value)
                .httpOnly(true)
                .secure(secureCookie)
                .sameSite("Strict")
                .path("/api/auth")
                .maxAge(maxAge)
                .build();
    }
}
