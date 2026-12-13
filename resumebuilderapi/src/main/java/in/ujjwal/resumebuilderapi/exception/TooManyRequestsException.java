package in.ujjwal.resumebuilderapi.exception;

/** Returns HTTP 429. */
public class TooManyRequestsException extends RuntimeException {

    public TooManyRequestsException(String message) {
        super(message);
    }
}
