package in.ujjwal.resumebuilderapi;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.document.AiUsage;
import in.ujjwal.resumebuilderapi.document.CoverLetter;
import in.ujjwal.resumebuilderapi.document.InterviewSession;
import in.ujjwal.resumebuilderapi.document.JobApplication;
import in.ujjwal.resumebuilderapi.document.Portfolio;
import in.ujjwal.resumebuilderapi.document.ResumeVersion;
import in.ujjwal.resumebuilderapi.repository.JobMatchRepository;
import in.ujjwal.resumebuilderapi.repository.PaymentRepository;
import in.ujjwal.resumebuilderapi.repository.RefreshTokenRepository;
import in.ujjwal.resumebuilderapi.repository.ResumeRepository;
import in.ujjwal.resumebuilderapi.repository.UserRepository;
import in.ujjwal.resumebuilderapi.security.RateLimiter;
import in.ujjwal.resumebuilderapi.service.AiClient;
import in.ujjwal.resumebuilderapi.service.EmailService;
import in.ujjwal.resumebuilderapi.service.TemplatesService;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.List;
import java.util.Map;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Starts the whole app (real security filters, real controllers, real embedded MongoDB).
 * Only the email sender and the AI are mocked, so nothing is really sent.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
public abstract class IntegrationTestBase {

    public static final String STRONG_PASSWORD = "Str0ng!Pass";

    @Autowired protected MockMvc mvc;
    @Autowired protected ObjectMapper json;
    @Autowired protected UserRepository userRepository;
    @Autowired protected ResumeRepository resumeRepository;
    @Autowired protected PaymentRepository paymentRepository;
    @Autowired protected RefreshTokenRepository refreshTokenRepository;
    @Autowired protected JobMatchRepository jobMatchRepository;
    @Autowired protected MongoTemplate mongoTemplate;
    @Autowired protected RateLimiter rateLimiter;

    @MockitoBean protected EmailService emailService;
    @MockitoBean protected AiClient aiClient;
    // Keep every mock and spy here: a test class with its own would start a second app and a second
    // MongoDB on the same port
    @MockitoSpyBean protected TemplatesService templatesService;

    @BeforeEach
    void cleanDatabase() {
        userRepository.deleteAll();
        resumeRepository.deleteAll();
        paymentRepository.deleteAll();
        refreshTokenRepository.deleteAll();
        jobMatchRepository.deleteAll();
        for (Class<?> type : List.of(AiUsage.class, ResumeVersion.class, JobApplication.class, CoverLetter.class,
                InterviewSession.class, Portfolio.class)) {
            mongoTemplate.remove(new Query(), type);
        }
        rateLimiter.reset();
        when(emailService.isConfigured()).thenReturn(true);
    }

    /** A logged-in test user: access token + refresh cookie. */
    public record Login(String userId, String accessToken, Cookie refreshCookie) {
        public String bearer() {
            return "Bearer " + accessToken;
        }
    }

    protected String toJson(Object o) throws Exception {
        return json.writeValueAsString(o);
    }

    protected JsonNode body(MvcResult result) throws Exception {
        return json.readTree(result.getResponse().getContentAsString());
    }

    protected void register(String email, String password) throws Exception {
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("name", "Test User", "email", email, "password", password))))
                .andExpect(status().isCreated());
    }

    protected void markVerified(String email) {
        User u = userRepository.findByEmail(email).orElseThrow();
        u.setEmailVerified(true);
        u.setLastEmailSentAt(null); // pretend the 60s email cooldown has passed
        userRepository.save(u);
    }

    protected MvcResult loginRaw(String email, String password) throws Exception {
        return mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(toJson(Map.of("email", email, "password", password)))).andReturn();
    }

    protected Login login(String email, String password) throws Exception {
        MvcResult r = loginRaw(email, password);
        if (r.getResponse().getStatus() != 200) {
            throw new IllegalStateException("login failed: " + r.getResponse().getContentAsString());
        }
        JsonNode b = body(r);
        return new Login(b.get("id").asString(), b.get("token").asString(), r.getResponse().getCookie("rb_refresh"));
    }

    /** Registers, verifies and logs in a brand-new user. */
    protected Login newUser(String email) throws Exception {
        register(email, STRONG_PASSWORD);
        markVerified(email);
        return login(email, STRONG_PASSWORD);
    }
}
