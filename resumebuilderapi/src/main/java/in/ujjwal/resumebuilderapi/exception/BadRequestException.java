package in.ujjwal.resumebuilderapi.exception;

/** The request breaks a rule. The message is written for the user and is sent to them (HTTP 400). */
public class BadRequestException extends RuntimeException {

    public BadRequestException(String message) {
        super(message);
    }
}
