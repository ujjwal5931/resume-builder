package in.ujjwal.resumebuilderapi.service;

import com.razorpay.Order;
import com.razorpay.RazorpayClient;
import com.razorpay.RazorpayException;
import in.ujjwal.resumebuilderapi.document.Payment;
import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.dto.VerifyPaymentRequest;
import in.ujjwal.resumebuilderapi.exception.PaymentGatewayException;
import in.ujjwal.resumebuilderapi.repository.PaymentRepository;
import in.ujjwal.resumebuilderapi.repository.UserRepository;
import in.ujjwal.resumebuilderapi.util.AppConstants;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.json.JSONObject;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class PaymentService {

    private final PaymentRepository paymentRepository;
    private final UserRepository userRepository;
    private final EmailService emailService;

    @Value("${razorpay.key-id}")
    private String keyId;

    @Value("${razorpay.key-secret}")
    private String keySecret;

    @Value("${razorpay.premium-amount}")
    private int premiumAmount;

    // ---------- Step 1: create an order on Razorpay ----------
    public Map<String, Object> createOrder(User user, String planType) {
        if (keyId == null || keyId.isBlank() || keySecret == null || keySecret.isBlank()) {
            throw new PaymentGatewayException(500, "Razorpay keys are not configured on the server");
        }
        // Razorpay's minimum order amount is 100 paise (1 rupee)
        if (premiumAmount < 100) {
            throw new RuntimeException("Amount must be at least 100 paise");
        }
        if (!AppConstants.PLAN_PREMIUM.equals(planType)) {
            throw new RuntimeException("Invalid plan type");
        }

        User fresh = userRepository.findById(user.getId())
                .orElseThrow(() -> new RuntimeException("User not found"));
        if (AppConstants.PLAN_PREMIUM.equals(fresh.getSubscriptionPlan())) {
            throw new RuntimeException("You already have Premium");
        }

        // Receipt must be <= 40 characters
        String receipt = "rcpt_" + UUID.randomUUID().toString().substring(0, 20);

        JSONObject orderRequest = new JSONObject();
        orderRequest.put("amount", premiumAmount);
        orderRequest.put("currency", "INR");
        orderRequest.put("receipt", receipt);

        String orderId;
        try {
            RazorpayClient client = new RazorpayClient(keyId, keySecret);
            Order order = client.orders.create(orderRequest);
            orderId = order.get("id");
        } catch (RazorpayException e) {
            String msg = e.getMessage() == null ? "" : e.getMessage();
            if (msg.toLowerCase().contains("authentication")) {
                throw new PaymentGatewayException(401, "Razorpay authentication failed. Check RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.");
            }
            throw new PaymentGatewayException(500, "Could not create Razorpay order: " + msg);
        }

        Payment payment = Payment.builder()
                .userId(user.getId())
                .razorpayOrderId(orderId)
                .amount(premiumAmount)
                .currency("INR")
                .planType(planType)
                .receipt(receipt)
                .status("created")
                .build();
        paymentRepository.save(payment);
        log.info("Razorpay order {} created for {}", orderId, user.getEmail());

        // The frontend needs these to open Razorpay checkout
        Map<String, Object> response = new HashMap<>();
        response.put("orderId", orderId);
        response.put("order_id", orderId);
        response.put("amount", premiumAmount);
        response.put("currency", "INR");
        response.put("receipt", receipt);
        response.put("keyId", keyId);
        return response;
    }

    // ---------- Step 2: verify the signature Razorpay sent back ----------
    public boolean verifyPayment(VerifyPaymentRequest request, User user) {
        Payment payment = paymentRepository.findByRazorpayOrderId(request.getRazorpay_order_id())
                .orElseThrow(() -> new RuntimeException("Payment order not found"));

        if (!payment.getUserId().equals(user.getId())) {
            throw new RuntimeException("Payment order not found");
        }

        // signature = HMAC_SHA256(order_id + "|" + payment_id, key_secret)
        String data = request.getRazorpay_order_id() + "|" + request.getRazorpay_payment_id();
        String expected = hmacSha256(data, keySecret);
        boolean valid = MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8),
                request.getRazorpay_signature().getBytes(StandardCharsets.UTF_8));

        // Replay protection: an order that is already paid is never processed twice
        if ("paid".equals(payment.getStatus())) {
            return valid && request.getRazorpay_payment_id().equals(payment.getRazorpayPaymentId());
        }

        if (!valid) {
            log.warn("Payment signature mismatch for order {}", request.getRazorpay_order_id());
            return false; // nothing is marked as paid; the user can still retry this order
        }

        payment.setRazorpayPaymentId(request.getRazorpay_payment_id());
        payment.setRazorpaySignature(request.getRazorpay_signature());

        if (valid) {
            payment.setStatus("paid");
            paymentRepository.save(payment);

            User fresh = userRepository.findById(user.getId())
                    .orElseThrow(() -> new RuntimeException("User not found"));
            fresh.setSubscriptionPlan(payment.getPlanType());
            userRepository.save(fresh);
            log.info("Payment verified. {} upgraded to {}", fresh.getEmail(), payment.getPlanType());

            try {
                emailService.sendPaymentSuccessEmail(fresh.getEmail(), fresh.getName(),
                        payment.getRazorpayPaymentId(), payment.getRazorpayOrderId(), payment.getAmount());
            } catch (Exception e) {
                log.warn("Payment receipt email not sent: {}", e.getMessage());
            }
        } else {
            payment.setStatus("failed");
            paymentRepository.save(payment);
            log.warn("Payment signature mismatch for order {}", request.getRazorpay_order_id());
        }
        return valid;
    }

    public List<Payment> getPaymentHistory(User user) {
        return paymentRepository.findByUserIdOrderByCreatedAtDesc(user.getId());
    }

    public Payment getPaymentByOrderId(String orderId, User user) {
        Payment payment = paymentRepository.findByRazorpayOrderId(orderId)
                .orElseThrow(() -> new RuntimeException("Payment not found"));
        if (!payment.getUserId().equals(user.getId())) {
            throw new RuntimeException("Payment not found");
        }
        return payment;
    }

    private String hmacSha256(String data, String secret) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] hash = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder();
            int i = 0;
            while (i < hash.length) {
                hex.append(String.format("%02x", hash[i]));
                i++;
            }
            return hex.toString();
        } catch (Exception e) {
            throw new RuntimeException("Could not verify signature: " + e.getMessage());
        }
    }
}
