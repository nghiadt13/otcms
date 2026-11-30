package fu.fa26.sep490.g58.otcms_be.patient.model.dto.request;

import java.time.LocalDate;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

/** {@code @Size} chỉ là trần chống payload khổng lồ; giới hạn nghiệp vụ vẫn do service kiểm (cùng mã MSG-17/MSG-08). */
public record UpdatePatientProfileRequest(@NotBlank @Size(max = 1000) String fullName,
        @NotBlank @Size(max = 100) String phone, @NotBlank @Size(max = 50) String phoneOwnerType,
        @NotNull LocalDate dateOfBirth, @NotBlank @Size(max = 50) String gender,
        @Size(max = 2000) String address, @Size(max = 100) String nationalId,
        @Size(max = 50) String identityDocumentType, @Size(max = 500) String email,
        @Size(max = 50) String emailOwnerType, @NotNull @PositiveOrZero Long version) {
    public UpdatePatientProfileRequest(String fullName, String phone, String phoneOwnerType, LocalDate dateOfBirth,
            String gender, String address, String nationalId, String identityDocumentType, Long version) {
        this(fullName, phone, phoneOwnerType, dateOfBirth, gender, address, nationalId, identityDocumentType,
                null, null, version);
    }
}
