package fu.fa26.sep490.g58.otcms_be.staff.exception;

public class ShiftTemplateException extends RuntimeException {
    public enum Reason { INVALID, NOT_FOUND, CONFLICT }
    private final Reason reason;
    public ShiftTemplateException(Reason reason) { super(reason.name()); this.reason = reason; }
    public Reason reason() { return reason; }
}
