package in.ujjwal.resumebuilderapi.exception;

/** Returns HTTP 423 (Locked) after too many wrong passwords. */
public class AccountLockedException extends RuntimeException {

    public AccountLockedException(String message) {
        super(message);
    }
}
