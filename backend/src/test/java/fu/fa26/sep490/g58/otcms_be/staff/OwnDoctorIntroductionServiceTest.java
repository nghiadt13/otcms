package fu.fa26.sep490.g58.otcms_be.staff;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;

import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import fu.fa26.sep490.g58.otcms_be.staff.exception.DoctorProfileException;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.request.DoctorIntroduction;
import fu.fa26.sep490.g58.otcms_be.staff.repository.StaffProfileRepository;
import fu.fa26.sep490.g58.otcms_be.staff.service.impl.OwnDoctorIntroductionService;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class OwnDoctorIntroductionServiceTest {
    private final StaffProfileRepository profiles = mock(StaffProfileRepository.class);
    private final CoordinationGuardService guard = mock(CoordinationGuardService.class);
    private final OwnDoctorIntroductionService service = new OwnDoctorIntroductionService(profiles, guard);

    @Test
    void rejectsSpecialtiesWithStraySymbolsBeforeAnyLookup() {
        var request = new DoctorIntroduction("Nội, Nội, ???", "MD", "Bio");
        assertEquals("DOCTOR_PROFILE_INVALID", assertThrows(DoctorProfileException.class,
                () -> service.update(UUID.randomUUID(), request)).getMessage());
        verifyNoInteractions(guard, profiles);
    }
}
