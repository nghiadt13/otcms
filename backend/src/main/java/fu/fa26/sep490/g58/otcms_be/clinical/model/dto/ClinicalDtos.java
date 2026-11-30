package fu.fa26.sep490.g58.otcms_be.clinical.model.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import fu.fa26.sep490.g58.otcms_be.clinical.model.ClinicalExaminationStatus;
import fu.fa26.sep490.g58.otcms_be.clinical.model.DiagnosisType;
import fu.fa26.sep490.g58.otcms_be.clinical.model.dto.PrescriptionDtos.ItemRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class ClinicalDtos {
    private ClinicalDtos() { }

    // Unknown properties are ignored; caller-supplied identities/status never enter commands.
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record ExaminationRequest(@Size(max = 2000) String reasonForVisit, @Size(max = 2000) String symptoms,
            @Size(max = 2000) String examinationFindings, @Size(max = 120) String injuryBodySite, @Size(max = 24) String injurySide,
            @Size(max = 20000) String injuryMechanism, @Size(max = 50) List<@NotNull @Valid DiagnosisRequest> diagnoses,
            @Size(max = 20000) String injuryDescription, @Size(max = 20) List<String> treatmentDirections) { }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record DiagnosisRequest(@Size(max = 32) String code, DiagnosisType type) { }

    public record DiagnosisResponse(String code, DiagnosisType type) { }

    public record ExaminationResponse(UUID id, UUID visitId, String reasonForVisit, String symptoms,
            String examinationFindings, String injuryBodySite, String injurySide, String injuryMechanism,
            ClinicalExaminationStatus status, List<DiagnosisResponse> diagnoses, Long version,
            String injuryDescription, List<String> treatmentDirections) { }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record AdviceRequest(@Size(max = 2000) String homeCareAdvice, @Size(max = 2000) String activityAdvice,
            @Size(max = 2000) String rehabilitationAdvice, @Size(max = 2000) String warningSigns,
            @Size(max = 2000) String followUpRecommendation, Boolean followUpIndicated, LocalDate followUpDate) {
        public AdviceRequest(String homeCareAdvice, String activityAdvice, String rehabilitationAdvice,
                String warningSigns, String followUpRecommendation) {
            this(homeCareAdvice, activityAdvice, rehabilitationAdvice, warningSigns, followUpRecommendation, null, null);
        }
        public AdviceRequest(String homeCareAdvice, String activityAdvice, String rehabilitationAdvice,
                String warningSigns, String followUpRecommendation, Boolean followUpIndicated) {
            this(homeCareAdvice, activityAdvice, rehabilitationAdvice, warningSigns, followUpRecommendation, followUpIndicated, null);
        }
    }

    public record AdviceResponse(UUID visitId, String homeCareAdvice, String activityAdvice,
            String rehabilitationAdvice, String warningSigns, String followUpRecommendation,
            ClinicalExaminationStatus examinationStatus, Instant updatedAt, Long version,
            Boolean followUpIndicated, LocalDate followUpDate) {
        public AdviceResponse(UUID visitId, String homeCareAdvice, String activityAdvice,
                String rehabilitationAdvice, String warningSigns, String followUpRecommendation,
                ClinicalExaminationStatus examinationStatus, Instant updatedAt, Long version, Boolean followUpIndicated) {
            this(visitId, homeCareAdvice, activityAdvice, rehabilitationAdvice, warningSigns, followUpRecommendation,
                    examinationStatus, updatedAt, version, followUpIndicated, null);
        }
    }

    /**
     * UC-38 amendment. A section that is present replaces the stored section as a whole; an absent section is left
     * untouched. {@code reason} is mandatory (BR-47) and is validated by the service so that MSG-39 is returned.
     */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record AmendmentRequest(@Valid ExaminationRequest examination, @Valid AdviceRequest advice,
            @Valid PrescriptionAmendment prescription, @Size(max = 20000) String reason) { }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record PrescriptionAmendment(@Size(max = 100) List<@NotNull @Valid ItemRequest> items) { }

    public record AmendmentResponse(UUID documentId, long version) { }

    /** UC-38 step 2: current values of a closed visit, so the doctor can edit them. */
    public record AmendableResultResponse(ExaminationResponse examination, AdviceResponse advice,
            List<PrescriptionDtos.ItemResponse> prescriptionItems, Long resultSheetVersion) { }
}
