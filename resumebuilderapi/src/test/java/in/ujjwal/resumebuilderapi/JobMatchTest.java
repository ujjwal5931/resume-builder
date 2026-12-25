package in.ujjwal.resumebuilderapi;

import com.fasterxml.jackson.databind.JsonNode;
import in.ujjwal.resumebuilderapi.document.AiUsage;
import in.ujjwal.resumebuilderapi.document.Resume;
import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.exception.ServiceUnavailableException;
import in.ujjwal.resumebuilderapi.exception.TooManyRequestsException;
import in.ujjwal.resumebuilderapi.service.AiClient;
import in.ujjwal.resumebuilderapi.service.AiUsageService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Limits in tests: 2 a day for basic users, 4 for Premium, 5 for the whole site. */
class JobMatchTest extends IntegrationTestBase {

    private static final String JOB = "We need a Java developer who knows Spring Boot and Kafka, job number ";

    @Autowired private AiUsageService usageService;
    private Login user;
    private String resumeId;

    @BeforeEach
    void setUp() throws Exception {
        user = newUser("asha@test.com");
        resumeId = saveResume(user.userId());
        when(aiClient.isEnabled()).thenReturn(true);
        when(aiClient.model()).thenReturn("test-model");
        aiSays(List.of(Map.of("name", "Spring Boot", "kind", "skill", "required", true,
                "status", "match", "evidence", "refund service in Spring Boot")));
    }

    private String saveResume(String userId) {
        return resumeRepository.save(Resume.builder().userId(userId).title("CV")
                .profileInfo(Resume.ProfileInfo.builder().fullName("Asha Rao").build())
                .contactInfo(Resume.ContactInfo.builder().email("asha@test.com").build())
                .workExperience(List.of(Resume.WorkExperience.builder().role("Intern").startDate("2025-01")
                        .description("Built a refund service in Spring Boot for Asha Rao").build()))
                .build()).getId();
    }

    private void aiSays(List<?> requirements) {
        JsonNode answer = json.valueToTree(Map.of("jobTitle", "Java developer", "requirements", requirements,
                "advice", List.of(Map.of("section", "summary", "text", "Say more"))));
        doReturn(new AiClient.Reply(answer, 1000)).when(aiClient)
                .askForJson(anyString(), anyString(), anyString(), any(), anyInt());
    }

    private void aiFails() {
        doThrow(new ServiceUnavailableException("The AI is busy right now. Please try again in a minute."))
                .when(aiClient).askForJson(anyString(), anyString(), anyString(), any(), anyInt());
    }

    private ResultActions match(Login who, String resume, String job) throws Exception {
        return mvc.perform(post("/api/ai/job-match").header("Authorization", who.bearer())
                .contentType(MediaType.APPLICATION_JSON)
                .content(toJson(Map.of("resumeId", resume, "jobDescription", job, "consent", true))));
    }

    private void verifyAiCalls(int times) {
        verify(aiClient, times(times)).askForJson(anyString(), anyString(), anyString(), any(), anyInt());
    }

    @Test
    void returnsAScoreWithEvidenceAndSendsNoPersonalDetails() throws Exception {
        match(user, resumeId, JOB + 1).andExpect(status().isOk())
                .andExpect(jsonPath("$.match.score").value(100))
                .andExpect(jsonPath("$.match.items[0].evidence").value("refund service in Spring Boot"))
                .andExpect(jsonPath("$.allowance.used").value(1))
                .andExpect(jsonPath("$.allowance.limit").value(2));

        ArgumentCaptor<String> sent = ArgumentCaptor.forClass(String.class);
        verify(aiClient).askForJson(anyString(), sent.capture(), anyString(), any(), anyInt());
        assertTrue(sent.getValue().contains("Spring Boot and Kafka"));
        assertFalse(sent.getValue().contains("Asha"));
        assertFalse(sent.getValue().contains("asha@test.com"));
    }

    @Test
    void theSameQuestionIsAnsweredFromTheSavedResult() throws Exception {
        match(user, resumeId, JOB + 1).andExpect(status().isOk());
        match(user, resumeId, JOB + 1).andExpect(status().isOk())
                .andExpect(jsonPath("$.match.score").value(100))
                .andExpect(jsonPath("$.match.parts[0].label").value("Skills"))
                .andExpect(jsonPath("$.allowance.used").value(1));
        verifyAiCalls(1);

        // An edited resume is a new question
        Resume r = resumeRepository.findById(resumeId).orElseThrow();
        r.getWorkExperience().get(0).setDescription("Built a refund service in Spring Boot and Kafka");
        resumeRepository.save(r);
        match(user, resumeId, JOB + 1).andExpect(jsonPath("$.allowance.used").value(2));
        verifyAiCalls(2);
    }

    @Test
    void needsLoginConsentAndASensibleText() throws Exception {
        mvc.perform(post("/api/ai/job-match")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/ai/allowance")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/ai/job-match").header("Authorization", user.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("resumeId", resumeId, "jobDescription", JOB))))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message", containsString("agree")));
        match(user, resumeId, "short").andExpect(status().isBadRequest());
        match(user, resumeId, "x".repeat(6001)).andExpect(status().isBadRequest());
        verifyAiCalls(0);
    }

    @Test
    void anotherUsersResumeIsNotFound() throws Exception {
        Login other = newUser("other@test.com");
        match(other, resumeId, JOB).andExpect(status().isNotFound());
        verifyAiCalls(0);
    }

    @Test
    void theDailyLimitStopsBasicUsersAndPremiumGetsMore() throws Exception {
        match(user, resumeId, JOB + 1).andExpect(status().isOk());
        match(user, resumeId, JOB + 2).andExpect(status().isOk());
        match(user, resumeId, JOB + 3).andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.message", containsString("2 AI requests")));
        verifyAiCalls(2);

        User u = userRepository.findById(user.userId()).orElseThrow();
        u.setSubscriptionPlan("premium");
        userRepository.save(u);
        match(user, resumeId, JOB + 3).andExpect(status().isOk()).andExpect(jsonPath("$.allowance.limit").value(4));
    }

    @Test
    void aFailedCheckDoesNotCount() throws Exception {
        aiFails();
        match(user, resumeId, JOB).andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.message", containsString("busy")));
        doReturn(new AiClient.Reply(null, 500)).when(aiClient)
                .askForJson(anyString(), anyString(), anyString(), any(), anyInt());
        match(user, resumeId, JOB).andExpect(status().isServiceUnavailable());
        aiSays(List.of());
        match(user, resumeId, JOB).andExpect(status().isBadRequest());

        mvc.perform(get("/api/ai/allowance").header("Authorization", user.bearer()))
                .andExpect(jsonPath("$.used").value(0)).andExpect(jsonPath("$.enabled").value(true));
        // The site counter keeps the two calls that did use tokens
        AiUsage site = mongoTemplate.find(new Query(), AiUsage.class).stream()
                .filter(a -> a.getId().endsWith(":all")).findFirst().orElseThrow();
        assertEquals(2, site.getUsed());
        assertEquals(1500, site.getTokens());
        assertEquals(0, jobMatchRepository.count());
    }

    @Test
    void parallelRequestsCannotPassTheLimits() throws Exception {
        User u = userRepository.findById(user.userId()).orElseThrow();
        assertEquals(2, takeAtOnce(List.of(u, u, u, u, u, u, u, u)));

        // The site limit is 5: 2 are used, so only 3 more users get one
        List<User> many = new ArrayList<>();
        for (int i = 0; i < 8; i++) {
            many.add(User.builder().id("user-" + i).build());
        }
        assertEquals(3, takeAtOnce(many));
        long given = many.stream().filter(m -> usageService.allowance(m).used() == 1).count();
        assertEquals(3, given);
    }

    private int takeAtOnce(List<User> users) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(users.size());
        List<Callable<Boolean>> calls = new ArrayList<>();
        for (User u : users) {
            calls.add(() -> {
                try {
                    usageService.reserve(u);
                    return true;
                } catch (TooManyRequestsException e) {
                    return false;
                }
            });
        }
        int taken = 0;
        for (Future<Boolean> f : pool.invokeAll(calls)) {
            taken += f.get() ? 1 : 0;
        }
        pool.shutdown();
        return taken;
    }

    @Test
    void withoutAKeyTheFeatureIsOff() throws Exception {
        when(aiClient.isEnabled()).thenReturn(false);
        mvc.perform(get("/api/ai/allowance").header("Authorization", user.bearer()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.enabled").value(false));
        match(user, resumeId, JOB).andExpect(status().isServiceUnavailable());
        verifyAiCalls(0);
    }

    @Test
    void savedResultsGoWithTheResumeAndTheAccount() throws Exception {
        match(user, resumeId, JOB + 1).andExpect(status().isOk());
        assertEquals(1, jobMatchRepository.count());
        mvc.perform(delete("/api/resumes/" + resumeId).header("Authorization", user.bearer()))
                .andExpect(status().isOk());
        assertEquals(0, jobMatchRepository.count());

        match(user, saveResume(user.userId()), JOB + 1).andExpect(status().isOk());
        mvc.perform(delete("/api/auth/account").header("Authorization", user.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content(toJson(Map.of("password", STRONG_PASSWORD))))
                .andExpect(status().isOk());
        assertEquals(0, jobMatchRepository.count());
        assertTrue(mongoTemplate.find(new Query(), AiUsage.class).stream().allMatch(a -> a.getUserId().isEmpty()));
    }
}
