package in.ujjwal.resumebuilderapi;

import in.ujjwal.resumebuilderapi.document.RefreshToken;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** A login ends after 30 minutes without activity, unless "Keep me logged in" was ticked. */
class SessionLengthTest extends IntegrationTestBase {

    private static final int SHORT = (int) Duration.ofMinutes(35).toSeconds(); // 30 + 5 to renew
    private static final int LONG = (int) Duration.ofDays(7).toSeconds();

    private MvcResult loginWith(String email, Object remember) throws Exception {
        register(email, STRONG_PASSWORD);
        markVerified(email);
        return mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("email", email, "password", STRONG_PASSWORD, "remember", remember))))
                .andExpect(status().isOk()).andReturn();
    }

    private Cookie cookie(MvcResult r) {
        return r.getResponse().getCookie("rb_refresh");
    }

    private MvcResult refresh(Cookie cookie) throws Exception {
        return mvc.perform(post("/api/auth/refresh").cookie(cookie)).andReturn();
    }

    private void assertShort(MvcResult r) throws Exception {
        assertThat(cookie(r).getMaxAge()).isEqualTo(SHORT);
        assertThat(body(r).get("idleTimeoutMinutes").asInt()).isEqualTo(30);
    }

    private void assertLong(MvcResult r) throws Exception {
        assertThat(cookie(r).getMaxAge()).isEqualTo(LONG);
        assertThat(body(r).has("idleTimeoutMinutes")).isFalse();
    }

    @Test
    void aNormalLoginIsShortAndStaysShortWhenRenewed() throws Exception {
        MvcResult login = loginWith("short@test.com", false);
        assertShort(login);
        assertShort(refresh(cookie(login)));
        assertThat(refreshTokenRepository.findAll()).allSatisfy(t ->
                assertThat(t.getExpiresAt()).isBefore(Instant.now().plus(Duration.ofMinutes(36))));
    }

    @Test
    void keepMeLoggedInLastsAWeekAndSurvivesRenewing() throws Exception {
        MvcResult login = loginWith("long@test.com", true);
        assertLong(login);
        assertLong(refresh(cookie(login)));
    }

    @Test
    void theServerRefusesALoginThatWasIdleTooLong() throws Exception {
        MvcResult login = loginWith("idle@test.com", false);
        List<RefreshToken> tokens = refreshTokenRepository.findAll();
        tokens.get(0).setExpiresAt(Instant.now().minusSeconds(1));
        refreshTokenRepository.saveAll(tokens);

        assertThat(refresh(cookie(login)).getResponse().getStatus()).isEqualTo(401);
    }

    @Test
    void changingThePasswordKeepsTheChoice() throws Exception {
        MvcResult login = loginWith("change@test.com", true);
        MvcResult changed = mvc.perform(put("/api/auth/password").cookie(cookie(login))
                        .header("Authorization", "Bearer " + body(login).get("token").asString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("currentPassword", STRONG_PASSWORD, "newPassword", "N3w!Passw0rd"))))
                .andExpect(status().isOk()).andReturn();
        assertLong(changed);
    }

    @Test
    void anOlderBrowserThatSendsNoChoiceGetsTheShortLogin() throws Exception {
        Login l = newUser("old@test.com");
        assertThat(l.refreshCookie().getMaxAge()).isEqualTo(SHORT);
    }
}
