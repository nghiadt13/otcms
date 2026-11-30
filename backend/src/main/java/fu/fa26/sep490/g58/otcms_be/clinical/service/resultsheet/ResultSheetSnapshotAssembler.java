package fu.fa26.sep490.g58.otcms_be.clinical.service.resultsheet;

import fu.fa26.sep490.g58.otcms_be.auth.service.PatientProfileDirectory;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalExamFieldRules;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalExaminationHistoryQueryService;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalLaboratoryHistoryQueryService;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalPrescriptionHistoryQueryService;
import fu.fa26.sep490.g58.otcms_be.diagnostic.model.LaboratoryResultValue;
import fu.fa26.sep490.g58.otcms_be.diagnostic.service.ResultSheetImagingQueryService;
import fu.fa26.sep490.g58.otcms_be.staff.service.DoctorProfileIdentityQueryService;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitReviewSourceService;
import java.time.Instant;
import java.time.Period;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;

/** Composes an immutable view of the clinical data at the moment the sheet is issued. */
@Service
public class ResultSheetSnapshotAssembler {
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm").withZone(ZONE);
    private final VisitReviewSourceService visits;
    private final PatientProfileDirectory patients;
    private final ClinicalExaminationHistoryQueryService examinations;
    private final ClinicalPrescriptionHistoryQueryService prescriptions;
    private final ResultSheetImagingQueryService imaging;
    private final ClinicalLaboratoryHistoryQueryService laboratory;
    private final DoctorProfileIdentityQueryService doctors;

    public ResultSheetSnapshotAssembler(VisitReviewSourceService visits, PatientProfileDirectory patients,
            ClinicalExaminationHistoryQueryService examinations, ClinicalPrescriptionHistoryQueryService prescriptions,
            ResultSheetImagingQueryService imaging, ClinicalLaboratoryHistoryQueryService laboratory,
            DoctorProfileIdentityQueryService doctors) {
        this.visits = visits; this.patients = patients; this.examinations = examinations;
        this.prescriptions = prescriptions; this.imaging = imaging; this.laboratory = laboratory;
        this.doctors = doctors;
    }

    public ResultSheetPdfRenderer.Snapshot assemble(UUID visitId, UUID doctorId, Instant issuedAt, long version) {
        var visit = visits.find(visitId).orElseThrow();
        var patient = patients.findProfile(visit.patientProfileId()).orElseThrow();
        var completed = examinations.findCompletedByVisitIds(List.of(visitId)).get(visitId);
        if (completed == null) throw new IllegalStateException("Completed examination missing");
        var exam = completed.examination();
        var advice = completed.advice();
        List<String> lines = new ArrayList<>();
        lines.add("Mã bệnh nhân: " + value(patient.patientCode()));
        lines.add("Ngày khám: " + (visit.arrivedAt() == null ? "—" : TIME.format(visit.arrivedAt())));
        lines.add("Tuổi: " + (patient.dateOfBirth() == null ? "—" : Period.between(patient.dateOfBirth(), issuedAt.atZone(ZONE).toLocalDate()).getYears()));
        lines.add("Giới tính: " + gender(patient.gender()));
        lines.add("I. KHÁM BỆNH");
        lines.add("Lý do khám: " + value(exam.reasonForVisit()));
        lines.add("Triệu chứng: " + value(exam.symptoms()));
        lines.add("Khám lâm sàng: " + value(exam.examinationFindings()));
        lines.add("Bộ phận: " + value(exam.injuryBodySite()));
        lines.add("Bên: " + value(ClinicalExamFieldRules.sideLabel(exam.injurySide())));
        lines.add("Cơ chế: " + value(exam.injuryMechanism()));
        lines.add("Mô tả chấn thương: " + value(exam.injuryDescription()));
        lines.add("Hướng điều trị: " + value(ClinicalExamFieldRules.directionText(exam.treatmentDirections())));
        lines.add("Chẩn đoán ICD-10: " + (exam.diagnoses().isEmpty() ? "—" : String.join(", ", exam.diagnoses().stream().map(d -> d.code()).toList())));
        lines.add("II. CẬN LÂM SÀNG");
        lines.add("A. Xét nghiệm");
        addLaboratoryLines(lines, laboratory.findReleased(List.of(visitId)));
        lines.add("B. Chẩn đoán hình ảnh");
        var images = imaging.findReleased(visit.patientProfileId(), visitId);
        if (images.isEmpty()) lines.add("—");
        for (var image : images) lines.add(value(image.imagingType()) + " (" + value(image.bodyArea()) + "): " + value(image.findingsText()));
        lines.add("III. ĐƠN THUỐC");
        var issued = prescriptions.findIssuedByVisit(visitId);
        if (issued.isEmpty()) lines.add("—");
        for (var prescription : issued) for (var item : prescription.items()) {
            lines.add(item.lineNumber() + ". " + value(item.medicine()) + " | " + value(item.dose()) + " | "
                    + value(item.frequency()) + " | " + value(item.usage()));
        }
        lines.add("IV. LỜI DẶN / TÁI KHÁM");
        lines.add("Lời dặn chăm sóc: " + value(advice.homeCareAdvice()));
        lines.add("Hoạt động: " + value(advice.activityAdvice()));
        lines.add("Phục hồi chức năng: " + value(advice.rehabilitationAdvice()));
        lines.add("Dấu hiệu cảnh báo: " + value(advice.warningSigns()));
        if (advice.followUpDate() != null) {
            lines.add("Ngày tái khám dự kiến: " + advice.followUpDate().format(java.time.format.DateTimeFormatter.ofPattern("dd/MM/uuuu")));
        }
        lines.add("Tái khám: " + value(advice.followUpRecommendation()));
        lines.add("Bác sĩ: " + value(doctors.findDoctorNames(List.of(doctorId)).get(doctorId)));
        lines.add("Giờ phát hành: " + TIME.format(issuedAt));
        lines.add("Phiên bản: " + version);
        return new ResultSheetPdfRenderer.Snapshot(value(patient.fullName()), lines);
    }

    /**
     * Laboratory rows are encoded as {@code LAB|stt|indicator|result|unit|reference|evaluation|abnormal(0/1)}; the renderer
     * draws them as a table. With several laboratory orders each table is introduced by {@code LABNAME|service name}.
     */
    private static void addLaboratoryLines(List<String> lines,
            List<ClinicalLaboratoryHistoryQueryService.LaboratoryResultSummary> results) {
        if (results.isEmpty()) {
            lines.add("—");
            return;
        }
        for (var result : results) {
            if (results.size() > 1) lines.add("LABNAME|" + cell(result.serviceName()));
            int number = 1;
            for (LaboratoryResultValue value : result.values()) {
                lines.add(String.join("|", "LAB", String.valueOf(number++), cell(value.indicator()),
                        cell(value.value()), cell(value.unit()), cell(value.referenceRange()),
                        evaluation(value), Boolean.TRUE.equals(value.abnormal()) ? "1" : "0"));
            }
        }
    }

    private static final Pattern RANGE = Pattern.compile("(\\d+(?:[.,]\\d+)?)\\s*[-–—~]\\s*(\\d+(?:[.,]\\d+)?)");
    private static final Pattern UPPER_BOUND = Pattern.compile("^\\s*(?:<|≤|<=)\\s*(\\d+(?:[.,]\\d+)?)");
    private static final Pattern LOWER_BOUND = Pattern.compile("^\\s*(?:>|≥|>=)\\s*(\\d+(?:[.,]\\d+)?)");

    /** Technician's classification as text: "Trong khoảng", or "Cao"/"Thấp" when the numbers allow telling which. */
    static String evaluation(LaboratoryResultValue value) {
        if (value.abnormal() == null) return "—";
        if (!value.abnormal()) return "Trong khoảng";
        Double result = number(value.value());
        String reference = value.referenceRange() == null ? "" : value.referenceRange();
        if (result != null) {
            Matcher range = RANGE.matcher(reference);
            Matcher upper = UPPER_BOUND.matcher(reference);
            Matcher lower = LOWER_BOUND.matcher(reference);
            if (range.find()) {
                if (result > number(range.group(2))) return "Cao";
                if (result < number(range.group(1))) return "Thấp";
            } else if (upper.find() && result > number(upper.group(1))) {
                return "Cao";
            } else if (lower.find() && result < number(lower.group(1))) {
                return "Thấp";
            }
        }
        return "Bất thường";
    }

    private static Double number(String text) {
        if (text == null) return null;
        Matcher matcher = Pattern.compile("^\\s*(\\d+(?:[.,]\\d+)?)").matcher(text);
        return matcher.find() ? Double.valueOf(matcher.group(1).replace(',', '.')) : null;
    }

    /** One table cell: a single line without the field separator. */
    private static String cell(String text) {
        return text == null || text.isBlank() ? "—" : text.replace('|', '/').replaceAll("\\s+", " ").trim();
    }

    private static String value(String text) { return text == null || text.isBlank() ? "—" : text; }
    private static String gender(String gender) {
        if (gender == null) return "—";
        return switch (gender.toUpperCase(java.util.Locale.ROOT)) {
            case "MALE" -> "Nam";
            case "FEMALE" -> "Nữ";
            default -> "Khác";
        };
    }
}
