package fu.fa26.sep490.g58.otcms_be.staff.service;

import fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.DoctorIntervalResponse;
import fu.fa26.sep490.g58.otcms_be.staff.model.DoctorProfile;
import fu.fa26.sep490.g58.otcms_be.common.model.AdminMutationImpact;
import java.time.Instant;
import java.util.UUID;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;

public interface ManageDoctorResourcesService {
    DoctorIntervalResponse createShift(UUID doctorId, Instant startsAt, Instant endsAt, UUID roomId, AuthenticatedAccount actor, String correlationId);
    DoctorIntervalResponse createShift(UUID doctorId, Instant startsAt, Instant endsAt, UUID roomId,
            UUID shiftTemplateId, AuthenticatedAccount actor, String correlationId);
    void deleteShift(UUID doctorId, UUID shiftId, AuthenticatedAccount actor, String correlationId);
    DoctorIntervalResponse updateShift(UUID doctorId, UUID shiftId, Instant startsAt, Instant endsAt, UUID roomId, AuthenticatedAccount actor, String correlationId);
    DoctorIntervalResponse updateShift(UUID doctorId, UUID shiftId, Instant startsAt, Instant endsAt, UUID roomId,
            UUID shiftTemplateId, AuthenticatedAccount actor, String correlationId);
    DoctorIntervalResponse publishShift(UUID doctorId, UUID shiftId, AuthenticatedAccount actor, String correlationId);
    void lockSlot(UUID doctorId, UUID shiftId, Instant slotStart, AuthenticatedAccount actor, String correlationId);
    void unlockSlot(UUID doctorId, UUID shiftId, Instant slotStart, AuthenticatedAccount actor, String correlationId);
    void cancelDutySlot(UUID doctorId, UUID shiftId, Instant startsAt, Instant endsAt,
            AuthenticatedAccount actor, String correlationId);
    void reassignDutySlot(UUID doctorId, UUID shiftId, Instant startsAt, Instant endsAt, UUID targetDoctorId,
            AuthenticatedAccount actor, String correlationId);
    fu.fa26.sep490.g58.otcms_be.staff.model.dto.response.DutyTransferPreview previewDutyTransfer(
            UUID doctorId, UUID shiftId, Instant startsAt, Instant endsAt, UUID targetDoctorId,
            AuthenticatedAccount actor, String correlationId);
    DoctorProfile updateDirectoryState(UUID doctorId, boolean publiclyVisible, boolean acceptingNewBookings,
            boolean inActiveDirectory, AuthenticatedAccount actor, String correlationId);
    AdminMutationImpact assessImpact(UUID doctorId, String resourceType, UUID resourceId,
            Instant startsAt, Instant endsAt, AuthenticatedAccount actor);
}
