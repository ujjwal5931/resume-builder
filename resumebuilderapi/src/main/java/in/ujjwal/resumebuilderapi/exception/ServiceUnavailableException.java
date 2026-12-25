package in.ujjwal.resumebuilderapi.exception;

/**
 * An outside service (email, image storage) failed or is not set up (HTTP 503).
 * The message is sent to the user, so log the technical reason instead of putting it here.
 */
public class ServiceUnavailableException extends RuntimeException {

    public ServiceUnavailableException(String message) {
        super(message);
    }
}
