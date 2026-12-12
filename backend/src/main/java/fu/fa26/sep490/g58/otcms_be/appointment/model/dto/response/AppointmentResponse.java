package fu.fa26.sep490.g58.otcms_be.appointment.model.dto.response;


import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public class AppointmentResponse {
    private final UUID id;
    private final UUID patientProfileId;
    private final UUID serviceId;
    private final String serviceName;
    private final BigDecimal servicePrice;
    private final UUID doctorId;
    private final String doctorDisplayName;
    private final String status;
    private final String bookingSource;
    private final String purpose;
    private final Instant startTime;
    private final Instant endTime;
    private final int durationMinutes;
    private final int bufferMinutes;
    private final Instant occupiedUntil;
    private final UUID visitId;
    private final UUID sourceVisitId;
    private final Instant createdAt;
    private final Instant updatedAt;
    private final Boolean examFeePaid;
    private final String patientName;
    private final Instant paymentDeadline;
    private final String patientCode;
    private final Integer patientRescheduleCount;
    private final Integer remainingReschedules;
    private final Integer maxPatientReschedules;
    private final Integer receptionQueueNumber;
    private final String calledCounterLabel;
    private Boolean doctorUnavailable;
    private Boolean refundEligible;
    private String examFeeStatus;
    public AppointmentResponse(UUID id, UUID patientProfileId, UUID serviceId, String serviceName, BigDecimal servicePrice, UUID doctorId, String doctorDisplayName, String status, String bookingSource, String purpose, Instant startTime, Instant endTime, int durationMinutes, int bufferMinutes, Instant occupiedUntil, UUID visitId, UUID sourceVisitId, Instant createdAt, Instant updatedAt) {
        this(id, patientProfileId, serviceId, serviceName, servicePrice, doctorId, doctorDisplayName, status,
                bookingSource, purpose, startTime, endTime, durationMinutes, bufferMinutes, occupiedUntil,
                visitId, sourceVisitId, createdAt, updatedAt, null);
    }
    public AppointmentResponse(UUID id, UUID patientProfileId, UUID serviceId, String serviceName,
            BigDecimal servicePrice, UUID doctorId, String doctorDisplayName, String status, String bookingSource,
            String purpose, Instant startTime, Instant endTime, int durationMinutes, int bufferMinutes,
            Instant occupiedUntil, UUID visitId, UUID sourceVisitId, Instant createdAt, Instant updatedAt,
            Boolean examFeePaid) {
        this(id, patientProfileId, serviceId, serviceName, servicePrice, doctorId, doctorDisplayName, status,
                bookingSource, purpose, startTime, endTime, durationMinutes, bufferMinutes, occupiedUntil,
                visitId, sourceVisitId, createdAt, updatedAt, examFeePaid, null);
    }
    public AppointmentResponse(UUID id, UUID patientProfileId, UUID serviceId, String serviceName,
            BigDecimal servicePrice, UUID doctorId, String doctorDisplayName, String status, String bookingSource,
            String purpose, Instant startTime, Instant endTime, int durationMinutes, int bufferMinutes,
            Instant occupiedUntil, UUID visitId, UUID sourceVisitId, Instant createdAt, Instant updatedAt,
            Boolean examFeePaid, String patientName) {
        this(id, patientProfileId, serviceId, serviceName, servicePrice, doctorId, doctorDisplayName, status,
                bookingSource, purpose, startTime, endTime, durationMinutes, bufferMinutes, occupiedUntil,
                visitId, sourceVisitId, createdAt, updatedAt, examFeePaid, patientName, null);
    }
    /** @param paymentDeadline end of the AWAITING_PAYMENT hold (ISO instant in JSON); null for every other status. */
    public AppointmentResponse(UUID id, UUID patientProfileId, UUID serviceId, String serviceName,
            BigDecimal servicePrice, UUID doctorId, String doctorDisplayName, String status, String bookingSource,
            String purpose, Instant startTime, Instant endTime, int durationMinutes, int bufferMinutes,
            Instant occupiedUntil, UUID visitId, UUID sourceVisitId, Instant createdAt, Instant updatedAt,
            Boolean examFeePaid, String patientName, Instant paymentDeadline) {
        this(id, patientProfileId, serviceId, serviceName, servicePrice, doctorId, doctorDisplayName, status,
                bookingSource, purpose, startTime, endTime, durationMinutes, bufferMinutes, occupiedUntil,
                visitId, sourceVisitId, createdAt, updatedAt, examFeePaid, patientName, paymentDeadline,
                null, null, null);
    }
    public AppointmentResponse(UUID id, UUID patientProfileId, UUID serviceId, String serviceName,
            BigDecimal servicePrice, UUID doctorId, String doctorDisplayName, String status, String bookingSource,
            String purpose, Instant startTime, Instant endTime, int durationMinutes, int bufferMinutes,
            Instant occupiedUntil, UUID visitId, UUID sourceVisitId, Instant createdAt, Instant updatedAt,
            Boolean examFeePaid, String patientName, Instant paymentDeadline, String patientCode) {
        this(id, patientProfileId, serviceId, serviceName, servicePrice, doctorId, doctorDisplayName, status,
                bookingSource, purpose, startTime, endTime, durationMinutes, bufferMinutes, occupiedUntil,
                visitId, sourceVisitId, createdAt, updatedAt, examFeePaid, patientName, paymentDeadline,
                null, null, null, patientCode);
    }
    public AppointmentResponse(UUID id, UUID patientProfileId, UUID serviceId, String serviceName,
            BigDecimal servicePrice, UUID doctorId, String doctorDisplayName, String status, String bookingSource,
            String purpose, Instant startTime, Instant endTime, int durationMinutes, int bufferMinutes,
            Instant occupiedUntil, UUID visitId, UUID sourceVisitId, Instant createdAt, Instant updatedAt,
            Boolean examFeePaid, String patientName, Instant paymentDeadline,
            Integer patientRescheduleCount, Integer remainingReschedules, Integer maxPatientReschedules) {
        this(id, patientProfileId, serviceId, serviceName, servicePrice, doctorId, doctorDisplayName, status,
                bookingSource, purpose, startTime, endTime, durationMinutes, bufferMinutes, occupiedUntil,
                visitId, sourceVisitId, createdAt, updatedAt, examFeePaid, patientName, paymentDeadline,
                patientRescheduleCount, remainingReschedules, maxPatientReschedules, null);
    }
    public AppointmentResponse(UUID id, UUID patientProfileId, UUID serviceId, String serviceName,
            BigDecimal servicePrice, UUID doctorId, String doctorDisplayName, String status, String bookingSource,
            String purpose, Instant startTime, Instant endTime, int durationMinutes, int bufferMinutes,
            Instant occupiedUntil, UUID visitId, UUID sourceVisitId, Instant createdAt, Instant updatedAt,
            Boolean examFeePaid, String patientName, Instant paymentDeadline,
            Integer patientRescheduleCount, Integer remainingReschedules, Integer maxPatientReschedules,
            String patientCode) {
        this(id, patientProfileId, serviceId, serviceName, servicePrice, doctorId, doctorDisplayName, status,
                bookingSource, purpose, startTime, endTime, durationMinutes, bufferMinutes, occupiedUntil,
                visitId, sourceVisitId, createdAt, updatedAt, examFeePaid, patientName, paymentDeadline,
                patientRescheduleCount, remainingReschedules, maxPatientReschedules, patientCode, null, null);
    }
    public AppointmentResponse(UUID id, UUID patientProfileId, UUID serviceId, String serviceName,
            BigDecimal servicePrice, UUID doctorId, String doctorDisplayName, String status, String bookingSource,
            String purpose, Instant startTime, Instant endTime, int durationMinutes, int bufferMinutes,
            Instant occupiedUntil, UUID visitId, UUID sourceVisitId, Instant createdAt, Instant updatedAt,
            Boolean examFeePaid, String patientName, Instant paymentDeadline,
            Integer patientRescheduleCount, Integer remainingReschedules, Integer maxPatientReschedules,
            String patientCode, Integer receptionQueueNumber, String calledCounterLabel) {
        this.paymentDeadline = paymentDeadline;
        this.patientName = patientName;
        this.patientCode = patientCode;
        this.id = id;
        this.patientProfileId = patientProfileId;
        this.serviceId = serviceId;
        this.serviceName = serviceName;
        this.servicePrice = servicePrice;
        this.doctorId = doctorId;
        this.doctorDisplayName = doctorDisplayName;
        this.status = status;
        this.bookingSource = bookingSource;
        this.purpose = purpose;
        this.startTime = startTime;
        this.endTime = endTime;
        this.durationMinutes = durationMinutes;
        this.bufferMinutes = bufferMinutes;
        this.occupiedUntil = occupiedUntil;
        this.visitId = visitId;
        this.sourceVisitId = sourceVisitId;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
        this.examFeePaid = examFeePaid;
        this.patientRescheduleCount = patientRescheduleCount;
        this.remainingReschedules = remainingReschedules;
        this.maxPatientReschedules = maxPatientReschedules;
        this.receptionQueueNumber = receptionQueueNumber;
        this.calledCounterLabel = calledCounterLabel;
    }
    public UUID getId() { return id; }
    public UUID id() { return id; }
    public UUID getPatientProfileId() { return patientProfileId; }
    public UUID patientProfileId() { return patientProfileId; }
    public UUID getServiceId() { return serviceId; }
    public UUID serviceId() { return serviceId; }
    public String getServiceName() { return serviceName; }
    public String serviceName() { return serviceName; }
    public BigDecimal getServicePrice() { return servicePrice; }
    public BigDecimal servicePrice() { return servicePrice; }
    public UUID getDoctorId() { return doctorId; }
    public UUID doctorId() { return doctorId; }
    public String getDoctorDisplayName() { return doctorDisplayName; }
    public String doctorDisplayName() { return doctorDisplayName; }
    public String getStatus() { return status; }
    public String status() { return status; }
    public String getBookingSource() { return bookingSource; }
    public String bookingSource() { return bookingSource; }
    public String getPurpose() { return purpose; }
    public String purpose() { return purpose; }
    public Instant getStartTime() { return startTime; }
    public Instant startTime() { return startTime; }
    public Instant getEndTime() { return endTime; }
    public Instant endTime() { return endTime; }
    public int getDurationMinutes() { return durationMinutes; }
    public int durationMinutes() { return durationMinutes; }
    public int getBufferMinutes() { return bufferMinutes; }
    public int bufferMinutes() { return bufferMinutes; }
    public Instant getOccupiedUntil() { return occupiedUntil; }
    public Instant occupiedUntil() { return occupiedUntil; }
    public UUID getVisitId() { return visitId; }
    public UUID visitId() { return visitId; }
    public UUID getSourceVisitId() { return sourceVisitId; }
    public UUID sourceVisitId() { return sourceVisitId; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant createdAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Instant updatedAt() { return updatedAt; }
    public Boolean getExamFeePaid() { return examFeePaid; }
    public Boolean examFeePaid() { return examFeePaid; }
    public String getPatientName() { return patientName; }
    public String patientName() { return patientName; }
    public String getPatientCode() { return patientCode; }
    public String patientCode() { return patientCode; }
    public Instant getPaymentDeadline() { return paymentDeadline; }
    public Instant paymentDeadline() { return paymentDeadline; }
    public Integer getPatientRescheduleCount() { return patientRescheduleCount; }
    public Integer patientRescheduleCount() { return patientRescheduleCount; }
    public Integer getRemainingReschedules() { return remainingReschedules; }
    public Integer remainingReschedules() { return remainingReschedules; }
    public Integer getMaxPatientReschedules() { return maxPatientReschedules; }
    public Integer maxPatientReschedules() { return maxPatientReschedules; }
    public Integer getReceptionQueueNumber() { return receptionQueueNumber; }
    public Integer receptionQueueNumber() { return receptionQueueNumber; }
    public String getCalledCounterLabel() { return calledCounterLabel; }
    public String calledCounterLabel() { return calledCounterLabel; }
    @JsonProperty("doctorUnavailable")
    public Boolean getDoctorUnavailable() { return doctorUnavailable; }
    public AppointmentResponse withDoctorUnavailable(Boolean unavailable) {
        this.doctorUnavailable = unavailable;
        return this;
    }
    @JsonProperty("refundEligible")
    public Boolean getRefundEligible() { return refundEligible; }
    public AppointmentResponse withRefundEligible(Boolean refundEligible) {
        this.refundEligible = refundEligible;
        return this;
    }
    /**
     * How the fee of this appointment is being refunded (null when nothing is owed or refunded). {@code method} is
     * COUNTER or BANK_TRANSFER, {@code status} REFUND_PENDING or REFUNDED; the account number is masked;
     * {@code receiptStatus} is the patient's answer after a transfer (RECEIVED / NOT_RECEIVED, null until answered).
     */
    public record RefundInfo(String method, String status, java.time.LocalDate pickupDate, String bankShortName,
            String maskedAccountNumber, String receiptStatus) { }
    private RefundInfo refund;
    @JsonProperty("refund")
    public RefundInfo getRefund() { return refund; }
    public AppointmentResponse withRefund(RefundInfo refund) {
        this.refund = refund;
        return this;
    }
    @JsonProperty("examFeeStatus")
    public String getExamFeeStatus() { return examFeeStatus; }
    public AppointmentResponse withExamFeeStatus(String examFeeStatus) {
        this.examFeeStatus = examFeeStatus;
        return this;
    }
    public AppointmentResponse withExamFeePaid(Boolean paid) {
        return new AppointmentResponse(id, patientProfileId, serviceId, serviceName, servicePrice, doctorId,
                doctorDisplayName, status, bookingSource, purpose, startTime, endTime, durationMinutes,
                bufferMinutes, occupiedUntil, visitId, sourceVisitId, createdAt, updatedAt, paid, patientName,
                paymentDeadline, patientRescheduleCount, remainingReschedules, maxPatientReschedules, patientCode,
                receptionQueueNumber, calledCounterLabel);
    }
    public AppointmentResponse withPatientRescheduleStats(int count, int max) {
        int safeCount = Math.max(0, count);
        int safeMax = Math.max(0, max);
        return new AppointmentResponse(id, patientProfileId, serviceId, serviceName, servicePrice, doctorId,
                doctorDisplayName, status, bookingSource, purpose, startTime, endTime, durationMinutes,
                bufferMinutes, occupiedUntil, visitId, sourceVisitId, createdAt, updatedAt, examFeePaid, patientName,
                paymentDeadline, safeCount, Math.max(0, safeMax - safeCount), safeMax, patientCode,
                receptionQueueNumber, calledCounterLabel);
    }
    public AppointmentResponse withReceptionQueueInfo(Integer queueNumber, String counterLabel) {
        return new AppointmentResponse(id, patientProfileId, serviceId, serviceName, servicePrice, doctorId,
                doctorDisplayName, status, bookingSource, purpose, startTime, endTime, durationMinutes,
                bufferMinutes, occupiedUntil, visitId, sourceVisitId, createdAt, updatedAt, examFeePaid, patientName,
                paymentDeadline, patientRescheduleCount, remainingReschedules, maxPatientReschedules, patientCode,
                queueNumber, counterLabel);
    }
}
