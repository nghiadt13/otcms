package fu.fa26.sep490.g58.otcms_be.servicecatalog.model.dto.request;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.model.ClinicServiceType;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.model.LabIndicator;
import java.util.List;

// Giá VND phải > 0 và là số nguyên (phần lẻ chỉ được là .00); thời lượng 1-480 phút; đệm 0-120 phút.
public record ServiceRequest(@NotBlank @Size(max = 160) String name, @Size(max = 2000) String description,
        @NotNull @DecimalMin("1") @Digits(integer = 10, fraction = 2) BigDecimal price,
        @NotNull @Min(1) @Max(480) Integer durationMinutes, @NotNull @Min(0) @Max(120) Integer bufferMinutes,
        ClinicServiceType type,
        boolean onlineBookable,
        @Size(max = 20) String modality,
        @Size(max = 1000) String patientNote,
        @Size(max = 100) List<LabIndicator> indicators) { }
