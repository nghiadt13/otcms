package fu.fa26.sep490.g58.otcms_be.notification.model;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.UUID;

/** User-facing notification templates; dates always use the clinic's Vietnamese timezone. */
public final class NotificationMessages {
    public static final String APPOINTMENT_BOOKED = "APPOINTMENT_BOOKED";
    public static final String APPOINTMENT_CANCELLED = "APPOINTMENT_CANCELLED";
    public static final String APPOINTMENT_DOCTOR_CHANGED = "APPOINTMENT_DOCTOR_CHANGED";
    public static final String APPOINTMENT_RESCHEDULED = "APPOINTMENT_RESCHEDULED";
    public static final String VISIT_CLOSED_REVIEW_INVITE = "VISIT_CLOSED_REVIEW_INVITE";
    public static final String REVIEW_SUBMITTED = "REVIEW_SUBMITTED";
    public static final String REFUND_AWAITING_CLINIC_CANCELLATION = "REFUND_AWAITING_CLINIC_CANCELLATION";
    public static final String VISIT_INCOMPLETE = "VISIT_INCOMPLETE";
    public static final String VISIT_CHANGED = "VISIT_CHANGED";
    public static final String VISIT_RESULTS_PUBLISHED = "VISIT_RESULTS_PUBLISHED";
    public static final String APPOINTMENT_REMINDER = "APPOINTMENT_REMINDER";
    public static final String FOLLOW_UP_REMINDER = "FOLLOW_UP_REMINDER";
    public static final String FOLLOW_UP_OVERDUE = "FOLLOW_UP_OVERDUE";
    public static final String RESULT_SHEET_NEW_VERSION = "RESULT_SHEET_NEW_VERSION";
    public static final String SHIFT_UNAVAILABILITY_SUBMITTED = "SHIFT_UNAVAILABILITY_SUBMITTED";
    public static final String SHIFT_UNAVAILABILITY_WITHDRAWN = "SHIFT_UNAVAILABILITY_WITHDRAWN";
    public static final String SHIFT_UNAVAILABILITY_APPROVED = "SHIFT_UNAVAILABILITY_APPROVED";
    public static final String SHIFT_UNAVAILABILITY_REJECTED = "SHIFT_UNAVAILABILITY_REJECTED";
    public static final String REFUND_APPROVAL_SUBMITTED = "REFUND_APPROVAL_SUBMITTED";
    public static final String REFUND_APPROVAL_APPROVED = "REFUND_APPROVAL_APPROVED";
    public static final String REFUND_APPROVAL_REJECTED = "REFUND_APPROVAL_REJECTED";
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("dd/MM/uuuu 'lúc' HH:mm",
            Locale.forLanguageTag("vi-VN")).withZone(ZoneId.of("Asia/Ho_Chi_Minh"));

    private static final DateTimeFormatter HOUR = DateTimeFormatter.ofPattern("HH:mm", Locale.forLanguageTag("vi-VN"))
            .withZone(ZoneId.of("Asia/Ho_Chi_Minh"));

    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/uuuu",
            Locale.forLanguageTag("vi-VN")).withZone(ZoneId.of("Asia/Ho_Chi_Minh"));

    private static final DateTimeFormatter LOCAL_DATE = DateTimeFormatter.ofPattern("dd/MM/uuuu",
            Locale.forLanguageTag("vi-VN"));

    private NotificationMessages() { }
    public static NotificationMessage appointmentBooked(UUID id, Instant at, String doctor) {
        return appointment(APPOINTMENT_BOOKED, "Đặt lịch khám thành công", "Lịch khám ngày " + TIME.format(at)
                + doctor(doctor) + " đã được xác nhận.", id);
    }
    public static NotificationMessage appointmentPaid(UUID id) {
        return appointment("APPOINTMENT_PAID", "Thanh toán phí khám thành công",
                "Bạn đã thanh toán phí khám — có thể quét mã QR khi đến phòng khám để nhận STT vào phòng bác sĩ.",
                id);
    }
    public static NotificationMessage appointmentCancelled(UUID id, Instant at, String doctor) {
        return appointment(APPOINTMENT_CANCELLED, "Lịch khám đã được hủy", "Phòng khám đã hủy lịch khám ngày "
                + TIME.format(at) + doctor(doctor) + ".", id);
    }
    public static NotificationMessage appointmentDoctorChanged(UUID id, Instant at, String doctor) {
        return appointment(APPOINTMENT_DOCTOR_CHANGED, "Thay đổi bác sĩ khám", "Lịch khám ngày " + TIME.format(at)
                + " được cập nhật" + doctor(doctor) + ".", id);
    }
    public static NotificationMessage appointmentRescheduled(UUID id, Instant at, String doctor) {
        return appointment(APPOINTMENT_RESCHEDULED, "Thay đổi giờ khám", "Lịch khám được chuyển sang ngày "
                + TIME.format(at) + doctor(doctor) + ".", id);
    }
    public static NotificationMessage appointmentDoctorUnavailable(UUID id, Instant at, String doctor) {
        return appointment("APPOINTMENT_DOCTOR_UNAVAILABLE", "Bác sĩ báo bận — cần xử lý lịch khám",
                "Lịch khám ngày " + TIME.format(at) + doctor(doctor)
                        + " bị ảnh hưởng do bác sĩ có việc đột xuất. Vui lòng chọn đổi lịch hoặc hủy lịch.",
                id);
    }
    public static NotificationMessage appointmentRefundOffered(UUID id, Instant at) {
        return appointment("APPOINTMENT_REFUND_OFFERED", "Không có bác sĩ thay thế — có thể hoàn tiền",
                "Lịch khám ngày " + TIME.format(at)
                        + " hiện không có bác sĩ thay thế. Bạn có thể chọn hoàn tiền (nhận tại phòng khám hoặc qua chuyển khoản) hoặc đổi lịch khác.",
                id);
    }
    public static NotificationMessage appointmentRefundByTransferRequested(UUID id, String bank, String maskedAccount) {
        return appointment("APPOINTMENT_REFUND_TRANSFER_REQUESTED", "Lịch hẹn đã hủy — chờ chuyển khoản hoàn tiền",
                "Lịch khám đã được hủy theo yêu cầu hoàn tiền. Phòng khám sẽ chuyển khoản hoàn tiền tới "
                        + account(bank, maskedAccount)
                        + " trong vòng 1–2 ngày làm việc. Nếu chưa nhận được, vui lòng liên hệ hotline 028 3822 1234.",
                id);
    }
    public static NotificationMessage refundTransferred(UUID appointmentId, String bank, String maskedAccount) {
        return appointment("REFUND_TRANSFERRED", "Đã chuyển khoản hoàn tiền",
                "Phòng khám đã chuyển khoản hoàn tiền tới " + account(bank, maskedAccount)
                        + ". Vui lòng mở lịch hẹn và xác nhận bạn đã nhận được tiền hay chưa. Nếu sau 72 giờ bạn không phản hồi, hệ thống sẽ tự động ghi nhận bạn đã nhận được tiền.",
                appointmentId);
    }
    public static NotificationMessage refundPaidAtCounter(UUID appointmentId) {
        return appointment("REFUND_PAID_AT_COUNTER", "Đã hoàn tiền",
                "Phòng khám đã ghi nhận hoàn lại phí khám của lịch hẹn này cho bạn tại quầy."
                        + " Vui lòng mở lịch hẹn và xác nhận bạn đã nhận được tiền hay chưa. Nếu sau 72 giờ bạn không phản hồi, hệ thống sẽ tự động ghi nhận bạn đã nhận được tiền.", appointmentId);
    }
    public static NotificationMessage refundReceiptDisputed(UUID invoiceId, String invoiceNumber, String patientName,
            boolean bankTransfer) {
        return new NotificationMessage("REFUND_RECEIPT_DISPUTED", "Bệnh nhân chưa nhận được tiền hoàn",
                (patientName == null || patientName.isBlank() ? "Bệnh nhân" : patientName.trim())
                        + " báo chưa nhận được tiền hoàn của hóa đơn " + invoiceNumber
                        + (bankTransfer ? ". Vui lòng kiểm tra lại giao dịch chuyển khoản."
                                : ". Vui lòng kiểm tra lại với nhân viên đã trả tiền tại quầy."),
                NotificationRelatedKind.PAYMENT, invoiceId);
    }
    public static NotificationMessage refundRetransferred(UUID appointmentId, String bank, String maskedAccount) {
        return appointment("REFUND_RETRANSFERRED", "Đã chuyển lại tiền hoàn",
                "Phòng khám đã kiểm tra và chuyển lại tiền hoàn tới " + account(bank, maskedAccount)
                        + ". Vui lòng mở lịch hẹn và xác nhận bạn đã nhận được tiền hay chưa.", appointmentId);
    }
    public static NotificationMessage refundDisputeVerified(UUID appointmentId, String note) {
        return appointment("REFUND_DISPUTE_VERIFIED", "Phòng khám đã kiểm tra tiền hoàn",
                "Phòng khám đã kiểm tra và xác nhận tiền hoàn đã được gửi. Kết quả kiểm tra: " + note
                        + " Nếu vẫn chưa thấy tiền, vui lòng liên hệ lễ tân phòng khám để được hỗ trợ.", appointmentId);
    }
    private static String account(String bank, String maskedAccount) {
        return "tài khoản " + (maskedAccount == null ? "" : maskedAccount) + (bank == null ? "" : " (" + bank + ")");
    }
    public static NotificationMessage appointmentRefundScheduled(UUID id, Instant refundAt) {
        return appointment("APPOINTMENT_REFUND_SCHEDULED", "Lịch hẹn đã hủy — hẹn đến nhận hoàn tiền",
                "Lịch khám đã được hủy theo yêu cầu hoàn tiền. Vui lòng đến phòng khám vào "
                        + TIME.format(refundAt)
                        + " để nhận lại tiền. Nếu cần hỗ trợ, vui lòng liên hệ hotline 028 3822 1234.",
                id);
    }
    public static NotificationMessage visitClosedReviewInvite(UUID id, Instant at, String doctor) {
        return new NotificationMessage(VISIT_CLOSED_REVIEW_INVITE, "Mời bạn đánh giá phòng khám",
                "Lượt khám hoàn tất ngày " + TIME.format(at) + doctor(doctor) + ". Mời bạn gửi đánh giá về phòng khám.",
                NotificationRelatedKind.VISIT, id);
    }
    public static NotificationMessage reviewSubmitted(UUID id, Instant visitAt, String doctor, int rating) {
        return new NotificationMessage(REVIEW_SUBMITTED, "Đánh giá mới cần duyệt", "Đánh giá " + rating
                + "/5 cho lượt khám ngày " + TIME.format(visitAt) + doctor(doctor) + " đang chờ kiểm duyệt.",
                NotificationRelatedKind.REVIEW, id);
    }
    /** MSG-97: the clinic cancelled the appointment, so its paid fee awaits a manual refund. {@code invoiceId} is the related record. */
    public static NotificationMessage refundAwaitingClinicCancellation(UUID invoiceId, Instant appointmentAt) {
        return new NotificationMessage(REFUND_AWAITING_CLINIC_CANCELLATION, "Khoản phí chờ hoàn lại", "Lịch hẹn ngày "
                + DATE.format(appointmentAt) + " đã bị hủy bởi phòng khám. Khoản phí đã thanh toán sẽ được hoàn lại, "
                + "phòng khám sẽ liên hệ với bạn.", NotificationRelatedKind.PAYMENT, invoiceId);
    }
    /** MSG-82: the 7-day period of a visit ended, so it is closed as Incomplete. */
    public static NotificationMessage visitIncomplete(UUID visitId, Instant visitAt, String patientName) {
        return new NotificationMessage(VISIT_INCOMPLETE, "Lượt khám chưa hoàn tất", "Lượt khám ngày " + DATE.format(visitAt)
                + (patientName == null || patientName.isBlank() ? "" : " của " + patientName.trim())
                + " đã đóng ở trạng thái chưa hoàn tất. Ảnh và kết quả xét nghiệm đã được công bố; các chỉ định chưa thực hiện"
                + " đã bị hủy; khoản đã thanh toán không được hoàn.", NotificationRelatedKind.VISIT, visitId);
    }

    /** MSG-83: the responsible doctor is told that a visit changed (transferred to them, or a result was corrected). */
    public static NotificationMessage visitChanged(UUID visitId, String patientRef, String change) {
        return new NotificationMessage(VISIT_CHANGED, "Lượt khám có thay đổi", "Lượt khám của bệnh nhân " + patientRef
                + " có thay đổi: " + change + ". Vui lòng xem lại.", NotificationRelatedKind.VISIT, visitId);
    }
    /** MSG-78: results of a completed visit are available to the patient. */
    public static NotificationMessage visitResultsPublished(UUID visitId, Instant visitAt, String patientName) {
        return new NotificationMessage(VISIT_RESULTS_PUBLISHED, "Kết quả khám đã được công bố",
                "Kết quả khám ngày " + DATE.format(visitAt) + " của " + patientName
                + " đã được công bố. Vui lòng đăng nhập để xem.", NotificationRelatedKind.VISIT, visitId);
    }
    /** MSG-80: reminder 24 hours before a booked appointment or a follow-up booked by the doctor. */
    public static NotificationMessage appointmentReminder(UUID appointmentId, Instant at, String patientName, boolean followUp) {
        return new NotificationMessage(followUp ? FOLLOW_UP_REMINDER : APPOINTMENT_REMINDER, "Nhắc lịch khám",
                "Nhắc lịch khám: " + patientName(patientName) + " có lịch " + (followUp ? "tái khám" : "khám lần đầu")
                + " vào " + HOUR.format(at) + " ngày " + DATE.format(at) + ".", NotificationRelatedKind.APPOINTMENT, appointmentId);
    }
    /** MSG-80 (overdue form): a recommended follow-up date has passed and the patient has not returned. */
    public static NotificationMessage followUpOverdue(UUID appointmentId, Instant at, String patientName) {
        return new NotificationMessage(FOLLOW_UP_OVERDUE, "Quá hạn tái khám", patientName(patientName)
                + " chưa quay lại theo hẹn ngày " + DATE.format(at) + ", vui lòng liên hệ phòng khám để đặt lịch.",
                NotificationRelatedKind.APPOINTMENT, appointmentId);
    }
    /** MSG-80 (date-only follow-up): reminder before a doctor-recommended follow-up date recorded in UC42. */
    public static NotificationMessage followUpDateReminder(UUID visitId, LocalDate followUpDate, String patientName) {
        return new NotificationMessage(FOLLOW_UP_REMINDER, "Nhắc lịch tái khám",
                "Nhắc tái khám: " + patientName(patientName) + " có mốc hẹn tái khám dự kiến ngày "
                + LOCAL_DATE.format(followUpDate) + ", vui lòng đặt lịch khám.",
                NotificationRelatedKind.VISIT, visitId);
    }
    /** MSG-80 (date-only follow-up overdue): a doctor-recommended follow-up date has passed without a new booking/visit. */
    public static NotificationMessage followUpDateOverdue(UUID visitId, LocalDate followUpDate, String patientName) {
        return new NotificationMessage(FOLLOW_UP_OVERDUE, "Quá hạn tái khám", patientName(patientName)
                + " chưa quay lại theo mốc tái khám ngày " + LOCAL_DATE.format(followUpDate)
                + ", vui lòng liên hệ phòng khám để đặt lịch.",
                NotificationRelatedKind.VISIT, visitId);
    }
    private static String patientName(String name) {
        return name == null || name.isBlank() ? "Bệnh nhân" : name.trim();
    }
    /** MSG-79: a completed visit's result sheet has a new version after a correction. */
    public static NotificationMessage resultSheetNewVersion(UUID visitId, Instant visitAt, String patientName) {
        return new NotificationMessage(RESULT_SHEET_NEW_VERSION, "Phiếu kết quả có phiên bản mới",
                "Phiếu kết quả khám ngày " + DATE.format(visitAt) + " của " + patientName
                + " đã có phiên bản mới. Vui lòng xem lại.", NotificationRelatedKind.VISIT, visitId);
    }
    public static NotificationMessage shiftUnavailabilitySubmitted(UUID requestId) {
        return request(SHIFT_UNAVAILABILITY_SUBMITTED, "Có yêu cầu báo bận mới",
                "Có yêu cầu báo bận của nhân viên đang chờ xử lý.", NotificationRelatedKind.SHIFT_REQUEST, requestId);
    }
    public static NotificationMessage shiftUnavailabilityWithdrawn(UUID requestId) {
        return request(SHIFT_UNAVAILABILITY_WITHDRAWN, "Yêu cầu báo bận đã được rút",
                "Một yêu cầu báo bận của nhân viên đã được rút.", NotificationRelatedKind.SHIFT_REQUEST, requestId);
    }
    public static NotificationMessage shiftUnavailabilityApproved(UUID requestId) {
        return request(SHIFT_UNAVAILABILITY_APPROVED, "Yêu cầu báo bận đã được duyệt",
                "Yêu cầu báo bận của bạn đã được duyệt.", NotificationRelatedKind.SHIFT_REQUEST, requestId);
    }
    public static NotificationMessage shiftUnavailabilityRejected(UUID requestId) {
        return request(SHIFT_UNAVAILABILITY_REJECTED, "Yêu cầu báo bận bị từ chối",
                "Yêu cầu báo bận của bạn bị từ chối. Mở yêu cầu để xem thông tin xử lý.",
                NotificationRelatedKind.SHIFT_REQUEST, requestId);
    }
    public static NotificationMessage refundApprovalSubmitted(UUID requestId) {
        return request(REFUND_APPROVAL_SUBMITTED, "Có yêu cầu duyệt hoàn tiền mới",
                "Có yêu cầu hoàn tiền đang chờ xử lý.", NotificationRelatedKind.REFUND_REQUEST, requestId);
    }
    public static NotificationMessage refundApprovalApproved(UUID requestId) {
        return request(REFUND_APPROVAL_APPROVED, "Yêu cầu hoàn tiền đã được duyệt",
                "Yêu cầu hoàn tiền của bạn đã được duyệt.", NotificationRelatedKind.REFUND_REQUEST, requestId);
    }
    public static NotificationMessage refundApprovalRejected(UUID requestId) {
        return request(REFUND_APPROVAL_REJECTED, "Yêu cầu hoàn tiền bị từ chối",
                "Yêu cầu hoàn tiền của bạn bị từ chối. Mở yêu cầu để xem thông tin xử lý.",
                NotificationRelatedKind.REFUND_REQUEST, requestId);
    }
    private static NotificationMessage request(String type, String title, String content,
            NotificationRelatedKind kind, UUID id) {
        return new NotificationMessage(type, title, content, kind, id);
    }
    private static NotificationMessage appointment(String type, String title, String content, UUID id) {
        return new NotificationMessage(type, title, content, NotificationRelatedKind.APPOINTMENT, id);
    }
    private static String doctor(String name) {
        // Historical visits may lack a recorded doctor; never invent a name or reject the source operation.
        return name == null || name.isBlank() ? "" : " với bác sĩ " + name.trim();
    }
}
