package fu.fa26.sep490.g58.otcms_be.patient.model.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public class CreatePatientProfileRequest {
    private @NotBlank @Size(max = 1000) String fullName;
    private @NotBlank @Size(max = 100) String phone;
    private @NotBlank @Size(max = 50) String phoneOwnerType;
    private @NotNull LocalDate dateOfBirth;
    private @NotBlank @Size(max = 50) String gender;
    private @NotBlank @Size(max = 2000) String address;
    private @Size(max = 100) String nationalId;
    private @Size(max = 50) String identityDocumentType;
    private @Size(max = 500) String email;
    private @Size(max = 50) String emailOwnerType;
    public CreatePatientProfileRequest() { }
    public CreatePatientProfileRequest(@NotBlank String fullName, @NotBlank String phone, @NotBlank String phoneOwnerType, @NotNull LocalDate dateOfBirth, @NotBlank String gender) {
        this.fullName = fullName;
        this.phone = phone;
        this.phoneOwnerType = phoneOwnerType;
        this.dateOfBirth = dateOfBirth;
        this.gender = gender;
    }
    public String getFullName() { return fullName; }
    public String fullName() { return fullName; }
    public void setFullName(String fullName) { this.fullName = fullName; }
    public String getPhone() { return phone; }
    public String phone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public String getPhoneOwnerType() { return phoneOwnerType; }
    public String phoneOwnerType() { return phoneOwnerType; }
    public void setPhoneOwnerType(String phoneOwnerType) { this.phoneOwnerType = phoneOwnerType; }
    public LocalDate getDateOfBirth() { return dateOfBirth; }
    public LocalDate dateOfBirth() { return dateOfBirth; }
    public void setDateOfBirth(LocalDate dateOfBirth) { this.dateOfBirth = dateOfBirth; }
    public String getGender() { return gender; }
    public String gender() { return gender; }
    public void setGender(String gender) { this.gender = gender; }
    public String getAddress() { return address; }
    public String address() { return address; }
    public void setAddress(String address) { this.address = address; }
    public String getNationalId() { return nationalId; }
    public String nationalId() { return nationalId; }
    public void setNationalId(String nationalId) { this.nationalId = nationalId; }
    public String getIdentityDocumentType() { return identityDocumentType; }
    public String identityDocumentType() { return identityDocumentType; }
    public void setIdentityDocumentType(String identityDocumentType) { this.identityDocumentType = identityDocumentType; }
    public String getEmail() { return email; }
    public String email() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getEmailOwnerType() { return emailOwnerType; }
    public String emailOwnerType() { return emailOwnerType; }
    public void setEmailOwnerType(String emailOwnerType) { this.emailOwnerType = emailOwnerType; }
}
