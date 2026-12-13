package in.ujjwal.resumebuilderapi;

import in.ujjwal.resumebuilderapi.document.Payment;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** The Razorpay order is created directly in the database, so no real Razorpay call is made. */
class PaymentSecurityTest extends IntegrationTestBase {

    private static final String SECRET = "test_secret"; // razorpay.key-secret in application-test.properties

    private static String sign(String orderId, String paymentId) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return HexFormat.of().formatHex(mac.doFinal((orderId + "|" + paymentId).getBytes(StandardCharsets.UTF_8)));
    }

    private void createOrder(String userId, String orderId) {
        paymentRepository.save(Payment.builder().userId(userId).razorpayOrderId(orderId)
                .amount(99900).currency("INR").planType("premium").status("created").build());
    }

    private org.springframework.test.web.servlet.ResultActions verify(Login l, String orderId, String paymentId, String sig) throws Exception {
        return mvc.perform(post("/api/payment/verify").header("Authorization", l.bearer())
                .contentType(MediaType.APPLICATION_JSON)
                .content(toJson(Map.of("razorpay_order_id", orderId, "razorpay_payment_id", paymentId, "razorpay_signature", sig))));
    }

    private String plan(Login l) {
        return userRepository.findById(l.userId()).orElseThrow().getSubscriptionPlan();
    }

    @Test
    void forgedSignatureNeverUpgrades() throws Exception {
        Login l = newUser("pay1@test.com");
        createOrder(l.userId(), "order_A");
        verify(l, "order_A", "pay_1", "0".repeat(64)).andExpect(status().isBadRequest());
        verify(l, "order_A", "pay_1", sign("order_A", "pay_OTHER")).andExpect(status().isBadRequest());
        assertThat(plan(l)).isEqualTo("basic");
        assertThat(paymentRepository.findByRazorpayOrderId("order_A").orElseThrow().getStatus()).isEqualTo("created");
    }

    @Test
    void validSignatureUpgradesOnceAndCannotBeReplayed() throws Exception {
        Login l = newUser("pay2@test.com");
        createOrder(l.userId(), "order_B");
        verify(l, "order_B", "pay_2", sign("order_B", "pay_2"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.success").value(true));
        assertThat(plan(l)).isEqualTo("premium");

        // same order with a different (validly signed) payment id is refused
        verify(l, "order_B", "pay_3", sign("order_B", "pay_3")).andExpect(status().isBadRequest());
        assertThat(paymentRepository.findByRazorpayOrderId("order_B").orElseThrow().getRazorpayPaymentId()).isEqualTo("pay_2");
    }

    @Test
    void cannotVerifySomeoneElsesOrder() throws Exception {
        Login alice = newUser("alicepay@test.com");
        Login bob = newUser("bobpay@test.com");
        createOrder(alice.userId(), "order_C");
        verify(bob, "order_C", "pay_4", sign("order_C", "pay_4"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value("Payment order not found"));
        assertThat(plan(bob)).isEqualTo("basic");
    }

    @Test
    void missingFieldsAreRejected() throws Exception {
        Login l = newUser("pay5@test.com");
        mvc.perform(post("/api/payment/verify").header("Authorization", l.bearer())
                .contentType(MediaType.APPLICATION_JSON).content("{\"razorpay_order_id\":\"order_X\"}"))
                .andExpect(status().isBadRequest());
    }
}
