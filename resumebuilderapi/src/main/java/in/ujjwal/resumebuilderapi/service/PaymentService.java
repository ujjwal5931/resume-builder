package in.ujjwal.resumebuilderapi.service;

import com.mongodb.client.result.UpdateResult;
import com.razorpay.Order;
import com.razorpay.RazorpayClient;
import com.razorpay.RazorpayException;
import in.ujjwal.resumebuilderapi.document.Payment;
import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.dto.VerifyPaymentRequest;
import in.ujjwal.resumebuilderapi.exception.BadRequestException;
import in.ujjwal.resumebuilderapi.exception.PaymentGatewayException;
import in.ujjwal.resumebuilderapi.repository.PaymentRepository;
import in.ujjwal.resumebuilderapi.repository.UserRepository;
import in.ujjwal.resumebuilderapi.util.AppConstants;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.json.JSONObject;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class PaymentService {

    private static final String STATUS_CREATED = "created";
    private static final String STATUS_PAID = "paid";
    private static final String UNAVAILABLE = "Payments are not available right now. Please try again later.";

    private final PaymentRepository paymentRepository;
    private final UserRepository userRepository;
    private final EmailService emailService;
    private final MongoTemplate mongoTemplate;

    @Value("${razorpay.key-id}")
    private String keyId;

    @Value("${razorpay.key-secret}")
    private String keySecret;

    @Value("${razorpay.premium-amount}")
    private int premiumAmount;

    // ---------- Step 1: create an order on Razorpay ----------
    public Map<String, Object> createOrder(User user, String planType) {
        if (keyId == null || keyId.isBlank() || keySecret == null || keySecret.isBlank()) {
            log.error("Razorpay keys are not configured");
            throw new PaymentGatewayException(503, UNAVAILABLE);
        }
        // Razorpay's minimum order amount is 100 paise (1 rupee)
        if (premiumAmount < 100) {
            log.error("razorpay.premium-amount must be at least 100 paise");
            throw new PaymentGatewayException(503, UNAVAILABLE);
        }
        if (!AppConstants.PLAN_PREMIUM.equals(planType)) {
            throw new BadRequestException("Invalid plan type");
        }

        User fresh = userRepository.findById(user.getId())
                .orElseThrow(() -> new BadRequestException("User not found"));
        if (AppConstants.PLAN_PREMIUM.equals(fresh.getSubscriptionPlan())) {
            throw new BadRequestException("You already have Premium");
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
            // The reason (for example wrong keys) is for us, not for the customer
            log.error("Could not create Razorpay order: {}", e.getMessage());
            throw new PaymentGatewayException(502, UNAVAILABLE);
        }

        Payment payment = Payment.builder()
                .userId(user.getId())
                .razorpayOrderId(orderId)
                .amount(premiumAmount)
                .currency("INR")
                .planType(planType)
                .receipt(receipt)
                .status(STATUS_CREATED)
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
                .orElseThrow(() -> new BadRequestException("Payment order not found"));

        if (!payment.getUserId().equals(user.getId())) {
            throw new BadRequestException("Payment order not found");
        }

        // signature = HMAC_SHA256(order_id + "|" + payment_id, key_secret)
        String data = request.getRazorpay_order_id() + "|" + request.getRazorpay_payment_id();
        String expected = hmacSha256(data, keySecret);
        boolean valid = MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8),
                request.getRazorpay_signature().getBytes(StandardCharsets.UTF_8));

        if (!valid) {
            log.warn("Payment signature mismatch for order {}", request.getRazorpay_order_id());
            return false; // nothing is marked as paid; the user can still retry this order
        }

        if (STATUS_PAID.equals(payment.getStatus())) {
            // An order that is already paid only accepts the payment it was paid with
            if (!request.getRazorpay_payment_id().equals(payment.getRazorpayPaymentId())) {
                return false;
            }
        } else if (!STATUS_CREATED.equals(payment.getStatus())) {
            return false; // failed, refunded, ...
        }

        // Upgrade first, then mark the order as paid. If the server stops in between, sending the same
        // payment again finishes the job: both steps can safely run twice.
        upgrade(payment);
        if (markPaid(payment, request)) {
            sendReceipt(payment, request.getRazorpay_payment_id());
        }
        return true;
    }

    private void upgrade(Payment payment) {
        UpdateResult result = mongoTemplate.updateFirst(
                Query.query(Criteria.where("_id").is(payment.getUserId())),
                new Update().set("subscriptionPlan", payment.getPlanType()).set("updatedAt", Instant.now()),
                User.class);
        if (result.getMatchedCount() == 0) {
            throw new BadRequestException("User not found");
        }
    }

    /** True only for the call that changed the order from "created" to "paid". */
    private boolean markPaid(Payment payment, VerifyPaymentRequest request) {
        UpdateResult result = mongoTemplate.updateFirst(
                Query.query(Criteria.where("_id").is(payment.getId()).and("status").is(STATUS_CREATED)),
                new Update().set("status", STATUS_PAID)
                        .set("razorpayPaymentId", request.getRazorpay_payment_id())
                        .set("razorpaySignature", request.getRazorpay_signature())
                        .set("updatedAt", Instant.now()),
                Payment.class);
        return result.getModifiedCount() == 1;
    }

    private void sendReceipt(Payment payment, String paymentId) {
        log.info("Payment verified. User {} upgraded to {}", payment.getUserId(), payment.getPlanType());
        try {
            User user = userRepository.findById(payment.getUserId()).orElseThrow();
            emailService.sendPaymentSuccessEmail(user.getEmail(), user.getName(),
                    paymentId, payment.getRazorpayOrderId(), payment.getAmount());
        } catch (Exception e) {
            log.warn("Payment receipt email not sent: {}", e.getMessage());
        }
    }

    public List<Payment> getPaymentHistory(User user) {
        return paymentRepository.findByUserIdOrderByCreatedAtDesc(user.getId());
    }

    public Payment getPaymentByOrderId(String orderId, User user) {
        Payment payment = paymentRepository.findByRazorpayOrderId(orderId)
                .orElseThrow(() -> new BadRequestException("Payment not found"));
        if (!payment.getUserId().equals(user.getId())) {
            throw new BadRequestException("Payment not found");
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
            throw new IllegalStateException("Could not verify signature", e);
        }
    }
}
