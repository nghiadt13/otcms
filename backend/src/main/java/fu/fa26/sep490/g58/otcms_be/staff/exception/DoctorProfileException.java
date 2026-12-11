package fu.fa26.sep490.g58.otcms_be.staff.exception;

public class DoctorProfileException extends RuntimeException {
    private final String detailMessage;

    public DoctorProfileException(String code) {
        this(code, (String) null);
    }

    public DoctorProfileException(String code, String detailMessage) {
        super(code);
        this.detailMessage = detailMessage;
    }

    public DoctorProfileException(String code, Throwable cause) {
        super(code, cause);
        this.detailMessage = null;
    }

    public String getDetailMessage() {
        return detailMessage;
    }
}
