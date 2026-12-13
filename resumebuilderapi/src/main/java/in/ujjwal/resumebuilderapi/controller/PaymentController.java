package in.ujjwal.resumebuilderapi.controller;

import com.razorpay.RazorpayException;
import in.ujjwal.resumebuilderapi.document.Payment;
import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.dto.VerifyPaymentRequest;
import in.ujjwal.resumebuilderapi.service.PaymentService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

// Razorpay integration
@RestController
@RequestMapping("/api/payment")
@RequiredArgsConstructor
public class PaymentController {

    private final PaymentService paymentService;

    @PostMapping("/create-order")
    public ResponseEntity<Map<String, Object>> createOrder(@RequestBody Map<String, String> body,
                                                           @AuthenticationPrincipal User user) throws RazorpayException {
        String planType = body.getOrDefault("planType", "premium");
        return ResponseEntity.ok(paymentService.createOrder(user, planType));
    }

    @PostMapping("/verify")
    public ResponseEntity<Map<String, Object>> verify(@Valid @RequestBody VerifyPaymentRequest request,
                                                      @AuthenticationPrincipal User user) {
        boolean ok = paymentService.verifyPayment(request, user);
        if (ok) {
            return ResponseEntity.ok(Map.of("success", true, "message", "Payment verified. You are now Premium!"));
        }
        return ResponseEntity.badRequest().body(Map.of("success", false, "message", "Payment verification failed"));
    }

    @GetMapping("/history")
    public ResponseEntity<List<Payment>> history(@AuthenticationPrincipal User user) {
        return ResponseEntity.ok(paymentService.getPaymentHistory(user));
    }

    @GetMapping("/order/{orderId}")
    public ResponseEntity<Payment> order(@PathVariable String orderId, @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(paymentService.getPaymentByOrderId(orderId, user));
    }
}
