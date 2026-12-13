package in.ujjwal.resumebuilderapi.exception;

/** Returns HTTP 404. Also used when a user asks for someone else's data (so we don't reveal it exists). */
public class NotFoundException extends RuntimeException {

    public NotFoundException(String message) {
        super(message);
    }
}
