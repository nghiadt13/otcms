package fu.fa26.sep490.g58.otcms_be.staff.exception;

public class StaffProfileException extends RuntimeException {
    private final String detailMessage;

    public StaffProfileException(String code) {
        this(code, null);
    }

    public StaffProfileException(String code, String detailMessage) {
        super(code);
        this.detailMessage = detailMessage;
    }

    public String getDetailMessage() {
        return detailMessage;
    }
}
