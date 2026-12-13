package in.ujjwal.resumebuilderapi.exception;

/**
 * Thrown when talking to Razorpay fails.
 * status = 401 when Razorpay rejects our API keys, 500 for other gateway errors.
 */
public class PaymentGatewayException extends RuntimeException {

    private final int status;

    public PaymentGatewayException(int status, String message) {
        super(message);
        this.status = status;
    }

    public int getStatus() {
        return status;
    }
}
