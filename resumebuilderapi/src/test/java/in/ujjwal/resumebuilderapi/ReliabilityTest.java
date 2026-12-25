package in.ujjwal.resumebuilderapi;

import in.ujjwal.resumebuilderapi.document.Payment;
import in.ujjwal.resumebuilderapi.document.Resume;
import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.service.ResumeService;
import in.ujjwal.resumebuilderapi.service.TemplatesService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Two things happening at once, half-finished payments, and errors that must not leak details. */
class ReliabilityTest extends IntegrationTestBase {

    @Autowired private ResumeService resumeService;
    @Autowired private MongoTemplate mongoTemplate;
    @MockitoSpyBean private TemplatesService templatesService;

    private Resume savedResume(String userId) {
        return resumeRepository.save(Resume.builder().userId(userId).title("Old title")
                .template(Resume.Template.builder().theme("01").build())
                .profileInfo(Resume.ProfileInfo.builder().fullName("Test User").build())
                .shared(true).shareId("shareid12345").viewCount(5L).build());
    }

    private Query byId(String id) {
        return Query.query(Criteria.where("_id").is(id));
    }

    private Resume edit(String title) {
        return Resume.builder().title(title).template(Resume.Template.builder().theme("01").build()).build();
    }

    // ---------- sharing and autosave at the same moment ----------

    @Test
    void aSaveInProgressCannotTurnSharingBackOnOrLoseViews() throws Exception {
        Login l = newUser("race1@test.com");
        User user = userRepository.findById(l.userId()).orElseThrow();
        Resume resume = savedResume(l.userId());

        // updateResume has already read the resume when the owner turns the link off and a visitor is counted
        doAnswer(call -> {
            mongoTemplate.updateFirst(byId(resume.getId()),
                    new Update().set("shared", false).inc("viewCount", 1), Resume.class);
            return call.callRealMethod();
        }).when(templatesService).getAllowedTemplates(any());

        Resume result = resumeService.updateResume(resume.getId(), edit("New title"), user);

        Resume stored = resumeRepository.findById(resume.getId()).orElseThrow();
        assertThat(stored.getTitle()).isEqualTo("New title");
        assertThat(stored.getShared()).isFalse();
        assertThat(stored.getViewCount()).isEqualTo(6L);
        assertThat(stored.getShareId()).isEqualTo("shareid12345");
        assertThat(result.getShared()).isFalse();
        assertThat(result.getUpdatedAt()).isEqualTo(stored.getUpdatedAt()).isAfter(resume.getUpdatedAt());
        assertThat(stored.getCreatedAt()).isNotNull();
    }

    @Test
    void sharingChangesOnlyTheLinkAndKeepsItsId() throws Exception {
        Login l = newUser("race2@test.com");
        User user = userRepository.findById(l.userId()).orElseThrow();
        Resume resume = savedResume(l.userId());

        assertThat(resumeService.setSharing(resume.getId(), false, user))
                .containsEntry("shared", false).containsEntry("viewCount", 5L);
        assertThat(resumeService.setSharing(resume.getId(), true, user)).containsEntry("shareId", "shareid12345");
        assertThat(resumeRepository.findById(resume.getId()).orElseThrow().getTitle()).isEqualTo("Old title");
    }

    @Test
    void clearedTextIsReallyRemoved() throws Exception {
        Login l = newUser("clear@test.com");
        User user = userRepository.findById(l.userId()).orElseThrow();
        Resume resume = savedResume(l.userId());
        Resume change = edit("T");
        change.setProfileInfo(Resume.ProfileInfo.builder().fullName("").build());

        resumeService.updateResume(resume.getId(), change, user);

        String name = resumeRepository.findById(resume.getId()).orElseThrow().getProfileInfo().getFullName();
        assertThat(name == null || name.isEmpty()).isTrue();
    }

    // ---------- payments that stopped halfway ----------

    private static String sign(String orderId, String paymentId) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec("test_secret".getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return HexFormat.of().formatHex(mac.doFinal((orderId + "|" + paymentId).getBytes(StandardCharsets.UTF_8)));
    }

    private int verifyPayment(Login l, String orderId, String paymentId) throws Exception {
        return mvc.perform(post("/api/payment/verify").header("Authorization", l.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("razorpay_order_id", orderId, "razorpay_payment_id", paymentId,
                                "razorpay_signature", sign(orderId, paymentId)))))
                .andReturn().getResponse().getStatus();
    }

    private Payment order(String userId, String orderId, String status, String paymentId) {
        return paymentRepository.save(Payment.builder().userId(userId).razorpayOrderId(orderId)
                .razorpayPaymentId(paymentId).amount(99900).currency("INR").planType("premium").status(status).build());
    }

    private String plan(Login l) {
        return userRepository.findById(l.userId()).orElseThrow().getSubscriptionPlan();
    }

    @Test
    void retryingAPaidOrderGivesPremiumIfTheUpgradeWasMissed() throws Exception {
        Login l = newUser("half@test.com");
        order(l.userId(), "order_half", "paid", "pay_half"); // paid, but the server stopped before upgrading

        assertThat(verifyPayment(l, "order_half", "pay_other")).isEqualTo(400);
        assertThat(plan(l)).isEqualTo("basic");

        assertThat(verifyPayment(l, "order_half", "pay_half")).isEqualTo(200);
        assertThat(plan(l)).isEqualTo("premium");
    }

    @Test
    void theReceiptIsSentOnlyOnce() throws Exception {
        Login l = newUser("twice@test.com");
        order(l.userId(), "order_twice", "created", null);
        assertThat(verifyPayment(l, "order_twice", "pay_t")).isEqualTo(200);
        assertThat(verifyPayment(l, "order_twice", "pay_t")).isEqualTo(200);
        verify(emailService, times(1)).sendPaymentSuccessEmail(anyString(), anyString(), anyString(), anyString(), anyInt());
    }

    @Test
    void aRefundedOrderCannotBeUsedAgain() throws Exception {
        Login l = newUser("refund@test.com");
        order(l.userId(), "order_ref", "refunded", "pay_ref");
        assertThat(verifyPayment(l, "order_ref", "pay_ref")).isEqualTo(400);
        assertThat(plan(l)).isEqualTo("basic");
    }

    // ---------- errors ----------

    @Test
    void unexpectedErrorsAreHiddenAndCountAsServerErrors() throws Exception {
        Login l = newUser("leak@test.com");
        doThrow(new IllegalStateException("mongodb://secret-host:27017 collection resumes"))
                .when(templatesService).getAllowedTemplates(any());
        mvc.perform(get("/api/templates").header("Authorization", l.bearer()))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.message").value(not(containsString("mongodb"))));
    }

    @Test
    void helpfulMessagesStillReachTheUser() throws Exception {
        Login l = newUser("rule@test.com");
        Resume resume = savedResume(l.userId());
        mvc.perform(put("/api/resumes/" + resume.getId()).header("Authorization", l.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("title", "x", "template", Map.of("theme", "03")))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("This template needs a Premium plan"));
        mvc.perform(post("/api/auth/reset-password").contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("token", "nope", "newPassword", STRONG_PASSWORD))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("This reset link is invalid or has already been used"));
    }
}
