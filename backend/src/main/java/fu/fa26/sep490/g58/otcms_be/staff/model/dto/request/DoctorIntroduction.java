package fu.fa26.sep490.g58.otcms_be.staff.model.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Limits match the admin profile form: specialties 500, qualifications 200, biography 2000. */
public record DoctorIntroduction(@NotNull @Size(max = 500) String specialties,
        @NotNull @Size(max = 200) String qualifications,
        @NotNull @Size(max = 2000) String biography) { }
