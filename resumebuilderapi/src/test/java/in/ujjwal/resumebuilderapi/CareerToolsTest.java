package in.ujjwal.resumebuilderapi;

import tools.jackson.databind.JsonNode;
import in.ujjwal.resumebuilderapi.document.CoverLetter;
import in.ujjwal.resumebuilderapi.document.InterviewSession;
import in.ujjwal.resumebuilderapi.document.JobApplication;
import in.ujjwal.resumebuilderapi.document.Resume;
import in.ujjwal.resumebuilderapi.document.ResumeVersion;
import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.service.AiClient;
import in.ujjwal.resumebuilderapi.service.ResumeVersionService;
import in.ujjwal.resumebuilderapi.util.NewClaims;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Older copies of a resume, the AI writer, cover letters, interview practice and the application tracker. */
class CareerToolsTest extends IntegrationTestBase {

    private static final String JOB = "We need a Java developer who knows Spring Boot and Kafka for our team.";
    private static final String TEXT = "Worked on refund service in Spring Boot, mail asha@test.com";

    private Login user;
    private Login other;
    private String resumeId;

    @BeforeEach
    void setUp() throws Exception {
        user = newUser("asha@test.com");
        other = newUser("other@test.com");
        resumeId = resumeRepository.save(Resume.builder().userId(user.userId()).title("CV")
                .template(Resume.Template.builder().theme("01").build())
                .profileInfo(Resume.ProfileInfo.builder().fullName("Asha Rao").summary("First").build())
                .workExperience(List.of(Resume.WorkExperience.builder().role("Intern").company("Finly")
                        .description("Built a refund service in Spring Boot, used by 40 people").build()))
                .build()).getId();
        when(aiClient.isEnabled()).thenReturn(true);
        when(aiClient.model()).thenReturn("test-model");
    }

    private void aiSays(Object answer) {
        JsonNode node = json.valueToTree(answer);
        doReturn(new AiClient.Reply(node, 500)).when(aiClient)
                .askForJson(anyString(), anyString(), anyString(), any(), anyInt());
    }

    private String sentToAi() {
        ArgumentCaptor<String> sent = ArgumentCaptor.forClass(String.class);
        verify(aiClient, atLeastOnce()).askForJson(anyString(), sent.capture(), anyString(), any(), anyInt());
        return sent.getValue();
    }

    private ResultActions send(MockHttpServletRequestBuilder request, Login who, Object body) throws Exception {
        return mvc.perform(request.header("Authorization", who.bearer())
                .contentType(MediaType.APPLICATION_JSON).content(toJson(body)));
    }

    private ResultActions read(String path, Login who) throws Exception {
        return mvc.perform(get(path).header("Authorization", who.bearer()));
    }

    private void saveSummary(String summary) throws Exception {
        Resume r = resumeRepository.findById(resumeId).orElseThrow();
        r.getProfileInfo().setSummary(summary);
        send(put("/api/resumes/" + resumeId), user, r).andExpect(status().isOk());
    }

    private void lastEditWas(Duration ago) {
        mongoTemplate.updateFirst(Query.query(Criteria.where("_id").is(resumeId)),
                new Update().set("updatedAt", Instant.now().minus(ago)), Resume.class);
    }

    private String versions() {
        return "/api/resumes/" + resumeId + "/versions";
    }

    // ---------- older copies ----------

    @Test
    void aCopyIsKeptWhenEditingStartsAgainButNotOnEverySave() throws Exception {
        lastEditWas(Duration.ofHours(2));
        saveSummary("Second");
        saveSummary("Third");
        String id = body(read(versions(), user).andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].content").doesNotExist()).andReturn()).get(0).get("id").asString();

        send(post(versions() + "/" + id + "/restore"), user, Map.of()).andExpect(status().isOk())
                .andExpect(jsonPath("$.profileInfo.summary").value("First"))
                .andExpect(jsonPath("$.workExperience[0].company").value("Finly"));

        // restoring can be undone: "Third" was copied first
        id = body(read(versions(), user).andExpect(jsonPath("$.length()").value(2)).andReturn())
                .get(0).get("id").asString();
        send(post(versions() + "/" + id + "/restore"), user, Map.of())
                .andExpect(jsonPath("$.profileInfo.summary").value("Third"));
    }

    @Test
    void theSameContentIsCopiedOnceAndOldCopiesAreRemoved() throws Exception {
        send(post(versions()), user, Map.of()).andExpect(status().isOk());
        send(post(versions()), user, Map.of("beforeAi", true)).andExpect(jsonPath("$.length()").value(1));
        for (int i = 0; i < ResumeVersionService.MAX_VERSIONS + 2; i++) {
            saveSummary("Text " + i);
            send(post(versions()), user, Map.of());
        }
        read(versions(), user).andExpect(jsonPath("$.length()").value(ResumeVersionService.MAX_VERSIONS));
    }

    @Test
    void restoringKeepsTheShareLinkAndNeverBringsBackALockedTemplate() throws Exception {
        mongoTemplate.updateFirst(Query.query(Criteria.where("_id").is(resumeId)),
                new Update().set("template.theme", "05").set("shareId", "abcdefgh1234").set("viewCount", 7), Resume.class);
        send(post(versions()), user, Map.of());
        mongoTemplate.updateFirst(Query.query(Criteria.where("_id").is(resumeId)),
                new Update().set("template.theme", "02").set("shared", true), Resume.class);
        String id = body(read(versions(), user).andReturn()).get(0).get("id").asString();
        send(post(versions() + "/" + id + "/restore"), user, Map.of()).andExpect(status().isOk())
                .andExpect(jsonPath("$.template.theme").value("02"))
                .andExpect(jsonPath("$.shared").value(true))
                .andExpect(jsonPath("$.shareId").value("abcdefgh1234"))
                .andExpect(jsonPath("$.viewCount").value(7));
    }

    @Test
    void copiesArePrivateAndGoWithTheResume() throws Exception {
        send(post(versions()), user, Map.of());
        String id = body(read(versions(), user).andReturn()).get(0).get("id").asString();
        read(versions(), other).andExpect(status().isNotFound());
        send(post(versions()), other, Map.of()).andExpect(status().isNotFound());
        send(post(versions() + "/" + id + "/restore"), other, Map.of()).andExpect(status().isNotFound());

        mvc.perform(delete("/api/resumes/" + resumeId).header("Authorization", user.bearer())).andExpect(status().isOk());
        assertEquals(0, mongoTemplate.count(new Query(), ResumeVersion.class));
    }

    // ---------- AI writer ----------

    private Map<String, Object> improveBody() {
        return new HashMap<>(Map.of("resumeId", resumeId, "section", "workExperience", "text", TEXT, "consent", true));
    }

    @Test
    void suggestionsComeWithWarningsAndNothingIsSaved() throws Exception {
        aiSays(Map.of("suggestions", List.of(
                Map.of("text", "- Built a refund service in Spring Boot, mail [email]"),
                Map.of("text", "- Built a refund service in Spring Boot and Kafka, 40% faster"))));
        Resume before = resumeRepository.findById(resumeId).orElseThrow();

        send(post("/api/ai/improve"), user, improveBody()).andExpect(status().isOk())
                .andExpect(jsonPath("$.suggestions.length()").value(2))
                .andExpect(jsonPath("$.suggestions[0].warnings", hasSize(1)))
                .andExpect(jsonPath("$.suggestions[1].warnings[0]", containsString("40")))
                .andExpect(jsonPath("$.suggestions[1].warnings[1]", containsString("Kafka")))
                .andExpect(jsonPath("$.allowance.used").value(1));

        assertFalse(sentToAi().contains("asha@test.com"));
        assertEquals(before, resumeRepository.findById(resumeId).orElseThrow());
    }

    @Test
    void theWriterNeedsConsentAnOwnedResumeAndAnAllowance() throws Exception {
        aiSays(Map.of("suggestions", List.of(Map.of("text", "Built a refund service"))));
        Map<String, Object> noConsent = improveBody();
        noConsent.put("consent", false);
        send(post("/api/ai/improve"), user, noConsent).andExpect(status().isBadRequest());
        send(post("/api/ai/improve"), other, improveBody()).andExpect(status().isNotFound());
        verify(aiClient, never()).askForJson(anyString(), anyString(), anyString(), any(), anyInt());

        send(post("/api/ai/improve"), user, improveBody()).andExpect(status().isOk());
        send(post("/api/ai/improve"), user, improveBody()).andExpect(status().isOk());
        send(post("/api/ai/improve"), user, improveBody()).andExpect(status().isTooManyRequests());
    }

    @Test
    void anEmptyAnswerDoesNotCount() throws Exception {
        aiSays(Map.of("suggestions", List.of()));
        send(post("/api/ai/improve"), user, improveBody()).andExpect(status().isServiceUnavailable());
        read("/api/ai/allowance", user).andExpect(jsonPath("$.used").value(0));
    }

    @Test
    void newClaimsAreFoundWithoutFalseAlarms() {
        String source = "- worked on REST APIs with spring boot for 1,200 users";
        assertEquals(List.of(), NewClaims.warnings("- Built REST APIs with Spring Boot.\n- Served 1200 users", source));
        assertEquals(1, NewClaims.warnings("Built REST APIs with gRPC", source).size());
        assertEquals(1, NewClaims.warnings("Built REST APIs for 5,000 users", source).size());
        assertEquals(1, NewClaims.warnings("See [link]", source).size());
    }

    // ---------- cover letters ----------

    @Test
    void aDraftLetterIsSavedWithTheNameButTheAiNeverSeesIt() throws Exception {
        aiSays(Map.of("jobTitle", "Java Developer", "paragraphs", List.of("I build services in Spring Boot.", "Thank you.")));
        send(post("/api/ai/cover-letter"), user, Map.of("resumeId", resumeId, "jobDescription", JOB, "consent", true))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.draft.letter.title").value("Java Developer"))
                .andExpect(jsonPath("$.draft.letter.body", org.hamcrest.Matchers.endsWith("Sincerely,\nAsha Rao")))
                .andExpect(jsonPath("$.draft.letter.userId").doesNotExist());
        assertFalse(sentToAi().contains("Asha"));
        assertFalse(sentToAi().contains("Finly"));
        read("/api/cover-letters", user).andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void lettersCanBeEditedOnlyByTheirOwner() throws Exception {
        String id = body(send(post("/api/cover-letters"), user, Map.of("title", "", "body", "Hello"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.title").value("Cover letter")).andReturn())
                .get("id").asString();
        Map<String, String> change = Map.of("title", "For Finly", "body", "Dear team");
        send(put("/api/cover-letters/" + id), other, change).andExpect(status().isNotFound());
        send(delete("/api/cover-letters/" + id), other, Map.of()).andExpect(status().isNotFound());
        read("/api/cover-letters", other).andExpect(jsonPath("$.length()").value(0));
        send(put("/api/cover-letters/" + id), user, change).andExpect(jsonPath("$.body").value("Dear team"));
        send(put("/api/cover-letters/" + id), user, Map.of("title", "x", "body", "a".repeat(6001)))
                .andExpect(status().isBadRequest());
        send(delete("/api/cover-letters/" + id), user, Map.of()).andExpect(status().isOk());
    }

    // ---------- interview practice ----------

    @Test
    void questionsAreSavedAndEachAnswerGetsItsOwnFeedback() throws Exception {
        aiSays(Map.of("jobTitle", "Java Developer", "questions", List.of(
                Map.of("kind", "technical", "question", "What is a bean?", "tip", "Say who creates it"),
                Map.of("kind", "resume", "question", "Tell me about refunds", "tip", "Give a result"))));
        String id = body(send(post("/api/ai/interviews"), user,
                Map.of("resumeId", resumeId, "jobDescription", JOB, "consent", true)).andExpect(status().isOk())
                .andExpect(jsonPath("$.session.nameOnResume").doesNotExist())
                .andExpect(jsonPath("$.session.questions.length()").value(2)).andReturn())
                .get("session").get("id").asString();

        aiSays(Map.of("good", List.of("Clear"), "improve", List.of("Add an example")));
        Map<String, Object> answer = Map.of("answer", "I am Test User, call me Asha, or Ms Rao, and a bean is an object made by Spring", "consent", true);
        String path = "/api/ai/interviews/" + id + "/answers/";
        send(post(path + 1), other, answer).andExpect(status().isNotFound());
        send(post(path + 9), user, answer).andExpect(status().isBadRequest());
        send(post(path + 1), user, answer).andExpect(status().isOk())
                .andExpect(jsonPath("$.session.questions[0].answer").value(""))
                .andExpect(jsonPath("$.session.questions[1].feedback.improve[0]").value("Add an example"))
                .andExpect(jsonPath("$.allowance.used").value(2));
        for (String name : List.of("Test", "User", "Asha", "Rao")) {
            assertFalse(sentToAi().contains(name), name);
        }

        read("/api/ai/interviews", other).andExpect(jsonPath("$.length()").value(0));
        send(delete("/api/ai/interviews/" + id), other, Map.of()).andExpect(status().isNotFound());
        send(delete("/api/ai/interviews/" + id), user, Map.of()).andExpect(status().isOk());
    }

    @Test
    void textThatIsNotAJobGivesAClearMessage() throws Exception {
        aiSays(Map.of("paragraphs", List.of(), "questions", List.of()));
        Map<String, Object> request = Map.of("resumeId", resumeId, "jobDescription", JOB, "consent", true);
        send(post("/api/ai/cover-letter"), user, request).andExpect(status().isBadRequest());
        send(post("/api/ai/interviews"), user, request).andExpect(status().isBadRequest());
        read("/api/ai/allowance", user).andExpect(jsonPath("$.used").value(0));
        assertEquals(0, mongoTemplate.count(new Query(), CoverLetter.class));
        assertEquals(0, mongoTemplate.count(new Query(), InterviewSession.class));
    }

    // ---------- application tracker ----------

    private Map<String, Object> application(String status) {
        return new HashMap<>(Map.of("company", "Finly", "title", "Java Developer", "status", status,
                "url", "finly.example/jobs/1", "appliedOn", "2026-12-20", "resumeId", resumeId));
    }

    @Test
    void applicationsKeepTheirStatusHistory() throws Exception {
        String id = body(send(post("/api/applications"), user, application("applied")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.url").value("https://finly.example/jobs/1"))
                .andExpect(jsonPath("$.userId").doesNotExist()).andReturn()).get("id").asString();
        send(put("/api/applications/" + id), user, application("applied"))
                .andExpect(jsonPath("$.history.length()").value(1));
        send(put("/api/applications/" + id), user, application("interview"))
                .andExpect(jsonPath("$.history.length()").value(2))
                .andExpect(jsonPath("$.history[1].status").value("interview"));

        send(put("/api/applications/" + id), other, application("offer")).andExpect(status().isNotFound());
        send(delete("/api/applications/" + id), other, Map.of()).andExpect(status().isNotFound());
        read("/api/applications", other).andExpect(jsonPath("$.length()").value(0));
        send(delete("/api/applications/" + id), user, Map.of()).andExpect(status().isOk());
    }

    @Test
    void badApplicationsAreRejected() throws Exception {
        Map<String, Object> bad = application("applied");
        bad.put("url", "javascript:alert(1)");
        send(post("/api/applications"), user, bad).andExpect(status().isBadRequest());
        bad = application("applied");
        bad.put("appliedOn", "2026-02-31");
        send(post("/api/applications"), user, bad).andExpect(status().isBadRequest());
        send(post("/api/applications"), user, application("hired")).andExpect(status().isBadRequest());
        // someone else's resume can't be linked
        Map<String, Object> stolen = application("applied");
        send(post("/api/applications"), other, stolen).andExpect(status().isNotFound());
    }

    @Test
    void deletingTheAccountRemovesEverything() throws Exception {
        send(post(versions()), user, Map.of());
        send(post("/api/cover-letters"), user, Map.of("title", "x", "body", "y"));
        send(post("/api/applications"), user, application("saved"));
        mongoTemplate.save(InterviewSession.builder().userId(user.userId()).build());
        send(delete("/api/auth/account"), user, Map.of("password", STRONG_PASSWORD)).andExpect(status().isOk());
        for (Class<?> type : List.of(Resume.class, ResumeVersion.class, CoverLetter.class, JobApplication.class,
                InterviewSession.class)) {
            assertEquals(0, mongoTemplate.count(new Query(), type), type.getSimpleName());
        }
        assertEquals(1, mongoTemplate.count(new Query(), User.class));
    }
}
