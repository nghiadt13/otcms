package fu.fa26.sep490.g58.otcms_be.patient.model.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

/**
 * Thân POST /api/v1/me/patient-profile: bệnh nhân tự hoàn thành hồ sơ hành chính của chính mình
 * lần đầu. Số điện thoại là của bệnh nhân nên không nhận phoneOwnerType; địa chỉ bắt buộc.
 * {@code @Size} chỉ là trần chống payload khổng lồ; giới hạn nghiệp vụ (tên 100, địa chỉ 255, giấy tờ 20)
 * vẫn do service kiểm sau khi trim và cùng trả MSG-08.
 */
public record CreateMyPatientProfileRequest(@NotBlank @Size(max = 1000) String fullName,
        @NotBlank @Size(max = 100) String phone, @NotNull LocalDate dateOfBirth,
        @NotBlank @Size(max = 50) String gender, @NotBlank @Size(max = 2000) String address,
        @Size(max = 100) String nationalId, @Size(max = 50) String identityDocumentType) { }
