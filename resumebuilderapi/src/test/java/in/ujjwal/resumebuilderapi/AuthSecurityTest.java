package in.ujjwal.resumebuilderapi;

import com.fasterxml.jackson.databind.JsonNode;
import in.ujjwal.resumebuilderapi.document.User;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Date;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class AuthSecurityTest extends IntegrationTestBase {

    @Nested
    @DisplayName("Registration and email verification")
    class Registration {

        @Test
        void weakPasswordsAreRejected() throws Exception {
            for (String weak : new String[]{"short1!", "alllowercase1!", "ALLUPPER1!", "NoDigits!!", "NoSpecial11"}) {
                mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                                .content(toJson(Map.of("name", "A B", "email", "a@test.com", "password", weak))))
                        .andExpect(status().isBadRequest())
                        .andExpect(jsonPath("$.errors.password").exists());
            }
        }

        @Test
        void passwordIsStoredHashedNeverReturned() throws Exception {
            MvcResult r = mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                            .content(toJson(Map.of("name", "A B", "email", "hash@test.com", "password", STRONG_PASSWORD))))
                    .andExpect(status().isCreated()).andReturn();
            assertThat(r.getResponse().getContentAsString()).doesNotContain(STRONG_PASSWORD).doesNotContain("password");
            User u = userRepository.findByEmail("hash@test.com").orElseThrow();
            assertThat(u.getPassword()).startsWith("$2a$12$").isNotEqualTo(STRONG_PASSWORD);
        }

        @Test
        void cannotLogInBeforeVerifyingEmail() throws Exception {
            register("unverified@test.com", STRONG_PASSWORD);
            mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                            .content(toJson(Map.of("email", "unverified@test.com", "password", STRONG_PASSWORD))))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("Please verify your email before logging in"));
        }

        @Test
        void verificationLinkWorksOnlyOnce() throws Exception {
            register("once@test.com", STRONG_PASSWORD);
            String token = userRepository.findByEmail("once@test.com").orElseThrow().getVerificationToken();
            mvc.perform(get("/api/auth/verify-email").param("token", token)).andExpect(status().isOk());
            mvc.perform(get("/api/auth/verify-email").param("token", token)).andExpect(status().isBadRequest());
            login("once@test.com", STRONG_PASSWORD); // works now
        }

        @Test
        void resendVerificationDoesNotRevealWhichEmailsExist() throws Exception {
            register("exists@test.com", STRONG_PASSWORD);
            String known = mvc.perform(post("/api/auth/resend-verification").contentType(MediaType.APPLICATION_JSON)
                    .content(toJson(Map.of("email", "exists@test.com")))).andExpect(status().isOk())
                    .andReturn().getResponse().getContentAsString();
            String unknown = mvc.perform(post("/api/auth/resend-verification").contentType(MediaType.APPLICATION_JSON)
                    .content(toJson(Map.of("email", "nobody@test.com")))).andExpect(status().isOk())
                    .andReturn().getResponse().getContentAsString();
            assertThat(known).isEqualTo(unknown);
        }
    }

    @Nested
    @DisplayName("Login, lockout and sessions")
    class Sessions {

        @Test
        void loginSetsSecureRefreshCookieAndShortAccessToken() throws Exception {
            register("cookie@test.com", STRONG_PASSWORD);
            markVerified("cookie@test.com");
            MvcResult r = loginRaw("cookie@test.com", STRONG_PASSWORD);
            assertThat(r.getResponse().getStatus()).isEqualTo(200);
            String setCookie = r.getResponse().getHeader("Set-Cookie");
            assertThat(setCookie).contains("rb_refresh=").contains("HttpOnly").contains("SameSite=Strict").contains("Path=/api/auth");
            assertThat(body(r).get("expiresIn").asLong()).isEqualTo(900000L);
        }

        @Test
        void wrongPasswordAndUnknownEmailGiveTheSameAnswer() throws Exception {
            register("same@test.com", STRONG_PASSWORD);
            markVerified("same@test.com");
            MvcResult wrongPw = loginRaw("same@test.com", "Wrong!Pass1");
            MvcResult noUser = loginRaw("ghost@test.com", "Wrong!Pass1");
            assertThat(wrongPw.getResponse().getStatus()).isEqualTo(401);
            assertThat(noUser.getResponse().getStatus()).isEqualTo(401);
            assertThat(wrongPw.getResponse().getContentAsString()).isEqualTo(noUser.getResponse().getContentAsString());
        }

        @Test
        void accountLocksAfterFiveWrongPasswords() throws Exception {
            register("lock@test.com", STRONG_PASSWORD);
            markVerified("lock@test.com");
            for (int i = 0; i < 4; i++) {
                assertThat(loginRaw("lock@test.com", "Wrong!Pass1").getResponse().getStatus()).isEqualTo(401);
            }
            assertThat(loginRaw("lock@test.com", "Wrong!Pass1").getResponse().getStatus()).isEqualTo(423);
            // even the correct password is refused while locked
            MvcResult locked = loginRaw("lock@test.com", STRONG_PASSWORD);
            assertThat(locked.getResponse().getStatus()).isEqualTo(423);
            assertThat(body(locked).get("message").asText()).contains("Try again");
        }

        @Test
        void refreshRotatesTokenAndDetectsReuse() throws Exception {
            Login l = newUser("rotate@test.com");

            MvcResult first = mvc.perform(post("/api/auth/refresh").cookie(l.refreshCookie()))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.token").exists()).andReturn();
            Cookie second = first.getResponse().getCookie("rb_refresh");
            assertThat(second.getValue()).isNotEqualTo(l.refreshCookie().getValue());

            // two tabs refreshing at once: the old token is accepted again within 30 seconds
            mvc.perform(post("/api/auth/refresh").cookie(l.refreshCookie())).andExpect(status().isOk());

            // ...but re-using it LATER = possible theft -> refused, and every session is revoked
            var old = refreshTokenRepository.findAll().stream()
                    .filter(t -> t.getRevokedAt() != null && !t.isHardRevoked()).toList();
            old.forEach(t -> t.setRevokedAt(java.time.Instant.now().minusSeconds(120)));
            refreshTokenRepository.saveAll(old);
            mvc.perform(post("/api/auth/refresh").cookie(l.refreshCookie())).andExpect(status().isUnauthorized());
            mvc.perform(post("/api/auth/refresh").cookie(second)).andExpect(status().isUnauthorized());
        }

        @Test
        void refreshWithoutOrWithFakeCookieIsRejected() throws Exception {
            mvc.perform(post("/api/auth/refresh")).andExpect(status().isUnauthorized());
            mvc.perform(post("/api/auth/refresh").cookie(new Cookie("rb_refresh", "made-up")))
                    .andExpect(status().isUnauthorized());
        }

        @Test
        void logoutRevokesRefreshToken() throws Exception {
            Login l = newUser("logout@test.com");
            mvc.perform(post("/api/auth/logout").cookie(l.refreshCookie()))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Set-Cookie", org.hamcrest.Matchers.containsString("Max-Age=0")));
            mvc.perform(post("/api/auth/refresh").cookie(l.refreshCookie())).andExpect(status().isUnauthorized());
        }

        @Test
        void logoutEverywhereKillsAccessTokensToo() throws Exception {
            Login l = newUser("everywhere@test.com");
            mvc.perform(post("/api/auth/logout-all").header("Authorization", l.bearer())).andExpect(status().isOk());
            mvc.perform(get("/api/auth/profile").header("Authorization", l.bearer())).andExpect(status().isUnauthorized());
        }
    }

    @Nested
    @DisplayName("Access tokens")
    class Tokens {

        @Test
        void protectedEndpointsNeedAToken() throws Exception {
            mvc.perform(get("/api/auth/profile")).andExpect(status().isUnauthorized());
            mvc.perform(get("/api/resumes")).andExpect(status().isUnauthorized());
            mvc.perform(get("/api/templates")).andExpect(status().isUnauthorized());
            mvc.perform(get("/api/payment/history")).andExpect(status().isUnauthorized());
            mvc.perform(post("/api/payment/create-order").contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isUnauthorized());
            mvc.perform(delete("/api/auth/account").contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isUnauthorized());
        }

        @Test
        void tamperedTokenIsRejected() throws Exception {
            Login l = newUser("tamper@test.com");
            String[] parts = l.accessToken().split("\\.");
            String payload = new String(Base64.getUrlDecoder().decode(parts[1]), StandardCharsets.UTF_8)
                    .replace(l.userId(), "000000000000000000000000");
            String forged = parts[0] + "." + Base64.getUrlEncoder().withoutPadding()
                    .encodeToString(payload.getBytes(StandardCharsets.UTF_8)) + "." + parts[2];
            mvc.perform(get("/api/auth/profile").header("Authorization", "Bearer " + forged))
                    .andExpect(status().isUnauthorized());
        }

        @Test
        void unsignedAlgNoneTokenIsRejected() throws Exception {
            Login l = newUser("none@test.com");
            String header = Base64.getUrlEncoder().withoutPadding().encodeToString("{\"alg\":\"none\"}".getBytes());
            String payload = Base64.getUrlEncoder().withoutPadding().encodeToString(
                    ("{\"sub\":\"" + l.userId() + "\",\"ver\":0,\"typ\":\"access\",\"iss\":\"resume-builder\"}").getBytes());
            mvc.perform(get("/api/auth/profile").header("Authorization", "Bearer " + header + "." + payload + "."))
                    .andExpect(status().isUnauthorized());
        }

        @Test
        void tokenSignedWithAnotherKeyIsRejected() throws Exception {
            Login l = newUser("otherkey@test.com");
            String token = Jwts.builder().issuer("resume-builder").subject(l.userId())
                    .claim("ver", 0).claim("typ", "access")
                    .expiration(new Date(System.currentTimeMillis() + 60000))
                    .signWith(Keys.hmacShaKeyFor("another-secret-another-secret-another-secret".getBytes()))
                    .compact();
            mvc.perform(get("/api/auth/profile").header("Authorization", "Bearer " + token))
                    .andExpect(status().isUnauthorized());
        }

        @Test
        void expiredTokenIsRejected() throws Exception {
            Login l = newUser("expired@test.com");
            String token = Jwts.builder().issuer("resume-builder").subject(l.userId())
                    .claim("ver", 0).claim("typ", "access")
                    .issuedAt(new Date(System.currentTimeMillis() - 120000))
                    .expiration(new Date(System.currentTimeMillis() - 60000))
                    .signWith(Keys.hmacShaKeyFor("test-secret-test-secret-test-secret-1234567890".getBytes()))
                    .compact();
            mvc.perform(get("/api/auth/profile").header("Authorization", "Bearer " + token))
                    .andExpect(status().isUnauthorized());
        }

        @Test
        void securityHeadersAreSent() throws Exception {
            mvc.perform(get("/api/auth/profile"))
                    .andExpect(header().string("X-Frame-Options", "DENY"))
                    .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                    .andExpect(header().string("Content-Security-Policy", org.hamcrest.Matchers.containsString("default-src 'none'")))
                    .andExpect(header().string("Referrer-Policy", "no-referrer"));
        }
    }

    @Nested
    @DisplayName("Passwords and account")
    class Passwords {

        @Test
        void forgotPasswordAnswersTheSameForUnknownEmails() throws Exception {
            register("forgot@test.com", STRONG_PASSWORD);
            String a = mvc.perform(post("/api/auth/forgot-password").contentType(MediaType.APPLICATION_JSON)
                    .content(toJson(Map.of("email", "forgot@test.com")))).andExpect(status().isOk())
                    .andReturn().getResponse().getContentAsString();
            String b = mvc.perform(post("/api/auth/forgot-password").contentType(MediaType.APPLICATION_JSON)
                    .content(toJson(Map.of("email", "nobody@test.com")))).andExpect(status().isOk())
                    .andReturn().getResponse().getContentAsString();
            assertThat(a).isEqualTo(b);
            verify(emailService, never()).sendPasswordResetEmail(eq("nobody@test.com"), anyString(), anyString(), anyInt());
        }

        @Test
        void resetLinkWorksOnceAndOldSessionsDie() throws Exception {
            Login l = newUser("reset@test.com");
            mvc.perform(post("/api/auth/forgot-password").contentType(MediaType.APPLICATION_JSON)
                    .content(toJson(Map.of("email", "reset@test.com")))).andExpect(status().isOk());

            ArgumentCaptor<String> link = ArgumentCaptor.forClass(String.class);
            verify(emailService).sendPasswordResetEmail(eq("reset@test.com"), anyString(), link.capture(), anyInt());
            String token = link.getValue().substring(link.getValue().indexOf("token=") + 6);

            // only a hash is stored, never the raw token
            assertThat(userRepository.findByEmail("reset@test.com").orElseThrow().getPasswordResetTokenHash())
                    .isNotEqualTo(token).hasSize(64);

            String newPassword = "N3w!Password";
            mvc.perform(post("/api/auth/reset-password").contentType(MediaType.APPLICATION_JSON)
                    .content(toJson(Map.of("token", token, "newPassword", newPassword)))).andExpect(status().isOk());
            mvc.perform(post("/api/auth/reset-password").contentType(MediaType.APPLICATION_JSON)
                    .content(toJson(Map.of("token", token, "newPassword", "An0ther!Pass")))).andExpect(status().isBadRequest());

            mvc.perform(get("/api/auth/profile").header("Authorization", l.bearer())).andExpect(status().isUnauthorized());
            assertThat(loginRaw("reset@test.com", STRONG_PASSWORD).getResponse().getStatus()).isEqualTo(401);
            login("reset@test.com", newPassword);
        }

        @Test
        void changePasswordNeedsCurrentPasswordAndLogsOutOtherDevices() throws Exception {
            Login device1 = newUser("change@test.com");
            Login device2 = login("change@test.com", STRONG_PASSWORD);

            mvc.perform(put("/api/auth/password").header("Authorization", device1.bearer())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(toJson(Map.of("currentPassword", "Wrong!Pass1", "newPassword", "N3w!Password"))))
                    .andExpect(status().isBadRequest());

            MvcResult ok = mvc.perform(put("/api/auth/password").header("Authorization", device1.bearer())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(toJson(Map.of("currentPassword", STRONG_PASSWORD, "newPassword", "N3w!Password"))))
                    .andExpect(status().isOk()).andReturn();
            String freshToken = body(ok).get("token").asText();

            mvc.perform(get("/api/auth/profile").header("Authorization", device2.bearer())).andExpect(status().isUnauthorized());
            mvc.perform(post("/api/auth/refresh").cookie(device2.refreshCookie())).andExpect(status().isUnauthorized());
            mvc.perform(get("/api/auth/profile").header("Authorization", "Bearer " + freshToken)).andExpect(status().isOk());
        }

        @Test
        void deleteAccountNeedsPasswordAndRemovesData() throws Exception {
            Login l = newUser("delete@test.com");
            mvc.perform(post("/api/resumes").header("Authorization", l.bearer()).contentType(MediaType.APPLICATION_JSON)
                    .content(toJson(Map.of("title", "CV")))).andExpect(status().isCreated());

            mvc.perform(delete("/api/auth/account").header("Authorization", l.bearer()).contentType(MediaType.APPLICATION_JSON)
                    .content(toJson(Map.of("password", "Wrong!Pass1")))).andExpect(status().isBadRequest());
            assertThat(userRepository.findByEmail("delete@test.com")).isPresent();

            mvc.perform(delete("/api/auth/account").header("Authorization", l.bearer()).contentType(MediaType.APPLICATION_JSON)
                    .content(toJson(Map.of("password", STRONG_PASSWORD)))).andExpect(status().isOk());
            assertThat(userRepository.findByEmail("delete@test.com")).isEmpty();
            assertThat(resumeRepository.countByUserId(l.userId())).isZero();
            mvc.perform(get("/api/auth/profile").header("Authorization", l.bearer())).andExpect(status().isUnauthorized());
        }

        @Test
        void profileUpdateRejectsNonHttpImageUrls() throws Exception {
            Login l = newUser("profile@test.com");
            mvc.perform(put("/api/auth/profile").header("Authorization", l.bearer()).contentType(MediaType.APPLICATION_JSON)
                            .content(toJson(Map.of("name", "New Name", "profileImageUrl", "javascript:alert(1)"))))
                    .andExpect(status().isBadRequest());
            MvcResult ok = mvc.perform(put("/api/auth/profile").header("Authorization", l.bearer()).contentType(MediaType.APPLICATION_JSON)
                            .content(toJson(Map.of("name", "New Name")))).andExpect(status().isOk()).andReturn();
            JsonNode b = body(ok);
            assertThat(b.get("name").asText()).isEqualTo("New Name");
            assertThat(b.has("password")).isFalse();
        }
    }

    @Test
    void registrationIsRateLimited() throws Exception {
        for (int i = 0; i < 20; i++) {
            mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                    .content(toJson(Map.of("name", "A B", "email", "rl" + i + "@test.com", "password", STRONG_PASSWORD))));
        }
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("name", "A B", "email", "rl99@test.com", "password", STRONG_PASSWORD))))
                .andExpect(status().isTooManyRequests());
    }
}
