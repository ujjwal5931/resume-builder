package in.ujjwal.resumebuilderapi.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class VerifyPaymentRequest {

    @NotBlank
    private String razorpay_order_id;

    @NotBlank
    private String razorpay_payment_id;

    @NotBlank
    private String razorpay_signature;
}
