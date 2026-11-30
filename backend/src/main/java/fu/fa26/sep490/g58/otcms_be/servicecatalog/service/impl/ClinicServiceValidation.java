package fu.fa26.sep490.g58.otcms_be.servicecatalog.service.impl;

import fu.fa26.sep490.g58.otcms_be.servicecatalog.exception.ClinicServiceException;
import java.math.BigDecimal;
import java.util.UUID;
import java.util.List;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.model.ClinicServiceType;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.model.LabIndicator;

final class ClinicServiceValidation {
    private ClinicServiceValidation() {
    }

    static void ensureId(UUID id) {
        if (id == null) {
            throw new ClinicServiceException("VALIDATION_FAILED");
        }
    }

    static String normalizeName(String name) {
        return name == null ? "" : name.trim().replaceAll("\\s+", " ");
    }

    static String normalizeDescription(String description) {
        return description == null || description.isBlank() ? null : description.trim();
    }

    private static final int MAX_INDICATOR_NAME = 100;
    private static final int MAX_INDICATOR_UNIT = 20;
    private static final double MAX_INDICATOR_RANGE = 1_000_000_000d;

    static void validateCatalogDetails(ClinicServiceType type, String modality, List<LabIndicator> indicators) {
        ClinicServiceType resolved = type == null ? ClinicServiceType.EXAMINATION : type;
        boolean validModality = modality != null && List.of("XRAY", "ULTRASOUND", "CT", "MRI").contains(modality);
        if ((resolved == ClinicServiceType.IMAGING) != validModality
                || (resolved != ClinicServiceType.LABORATORY && indicators != null && !indicators.isEmpty())) {
            throw new ClinicServiceException("VALIDATION_FAILED");
        }
        if (resolved == ClinicServiceType.LABORATORY) {
            if (indicators == null || indicators.isEmpty()) throw new ClinicServiceException("VALIDATION_FAILED");
            // Chỉ số: tên ≤ 100, đơn vị ≤ 20, tên không trùng trong cùng dịch vụ, ngưỡng |giá trị| ≤ 1e9.
            java.util.Set<String> seen = new java.util.HashSet<>();
            for (LabIndicator indicator : indicators) {
                if (indicator == null || indicator.name() == null || indicator.name().isBlank()
                        || indicator.name().trim().length() > MAX_INDICATOR_NAME
                        || !seen.add(indicator.name().trim().toLowerCase(java.util.Locale.ROOT))
                        || indicator.unit() == null || indicator.unit().isBlank()
                        || indicator.unit().trim().length() > MAX_INDICATOR_UNIT
                        || indicator.refMale() == null || indicator.refFemale() == null
                        || Math.abs(indicator.refMale().min()) > MAX_INDICATOR_RANGE
                        || Math.abs(indicator.refMale().max()) > MAX_INDICATOR_RANGE
                        || Math.abs(indicator.refFemale().min()) > MAX_INDICATOR_RANGE
                        || Math.abs(indicator.refFemale().max()) > MAX_INDICATOR_RANGE
                        || indicator.refMale().min() >= indicator.refMale().max()
                        || indicator.refFemale().min() >= indicator.refFemale().max()
                        || !Double.isFinite(indicator.refMale().min()) || !Double.isFinite(indicator.refMale().max())
                        || !Double.isFinite(indicator.refFemale().min()) || !Double.isFinite(indicator.refFemale().max())) {
                    throw new ClinicServiceException("VALIDATION_FAILED");
                }
            }
        }
    }

    // Giá > 0 và là số nguyên VND (chấp nhận "100000.00"); thời lượng 1-480 phút, đệm 0-120 phút.
    static final int MAX_DURATION_MINUTES = 480;
    static final int MAX_BUFFER_MINUTES = 120;

    static void validate(String name, BigDecimal price, int durationMinutes, int bufferMinutes) {
        if (name.length() < 2 || name.length() > 160 || !name.matches(".*[\\p{L}\\p{N}].*")
                || price == null || price.signum() <= 0
                || price.stripTrailingZeros().scale() > 0 || price.precision() - price.scale() > 10
                || durationMinutes <= 0 || durationMinutes > MAX_DURATION_MINUTES
                || bufferMinutes < 0 || bufferMinutes > MAX_BUFFER_MINUTES) {
            throw new ClinicServiceException("VALIDATION_FAILED");
        }
    }
}
