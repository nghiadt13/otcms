package fu.fa26.sep490.g58.otcms_be.adminrequest.exception;

public class AdminRequestOperationException extends RuntimeException {
    private final String code;

    public AdminRequestOperationException(String code) {
        super(code);
        this.code = code;
    }

    public AdminRequestOperationException(String code, Throwable cause) {
        super(code, cause);
        this.code = code;
    }

    public String code() { return code; }
}
