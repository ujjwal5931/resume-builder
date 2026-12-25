package in.ujjwal.resumebuilderapi.exception;

/**
 * Thrown when talking to Razorpay fails.
 * status = 502 when Razorpay refuses or fails, 503 when payments are not set up on this server.
 * The message is sent to the user, so log the technical reason instead of putting it here.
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
