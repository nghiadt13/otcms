package fu.fa26.sep490.g58.otcms_be.appointment;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import fu.fa26.sep490.g58.otcms_be.appointment.exception.AppointmentBookingException;
import fu.fa26.sep490.g58.otcms_be.appointment.model.CheckInAppointment;
import fu.fa26.sep490.g58.otcms_be.appointment.model.CheckedInAppointment;
import fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentCheckInRepository;
import fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentJpaRepository;
import fu.fa26.sep490.g58.otcms_be.appointment.service.CheckInAppointmentCommand;
import fu.fa26.sep490.g58.otcms_be.appointment.service.CheckInAppointmentService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.ClinicArrivalProofService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.impl.AppointmentArrivalApplicationServiceImpl;
import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import fu.fa26.sep490.g58.otcms_be.config.AppointmentBookingProperties;
import fu.fa26.sep490.g58.otcms_be.patient.exception.PatientAuthorizationDeniedException;
import fu.fa26.sep490.g58.otcms_be.patient.service.AuthorizePatientProfileService;
import fu.fa26.sep490.g58.otcms_be.visit.service.AppointmentArrivalClaimStore;
import fu.fa26.sep490.g58.otcms_be.visit.service.ReceptionWorkflowService;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

// DEP-01 / BR-16: a QR check-in is authorised for the appointment's patient (SELF or a confirmed dependent), not SELF only.
class AppointmentArrivalApplicationServiceImplTest {
    private final Instant now = Instant.parse("2026-11-29T02:00:00Z");
    private final UUID appointmentId = UUID.randomUUID();
    private final UUID dependentProfileId = UUID.randomUUID();
    private final UUID caregiverAccountId = UUID.randomUUID();
    private final UUID visitId = UUID.randomUUID();
    private final AppointmentCheckInRepository checkIns = mock(AppointmentCheckInRepository.class);
    private final CheckInAppointmentService checkIn = mock(CheckInAppointmentService.class);
    private final AuthorizePatientProfileService auth = mock(AuthorizePatientProfileService.class);
    private final AppointmentArrivalClaimStore arrivals = mock(AppointmentArrivalClaimStore.class);
    private AppointmentArrivalApplicationServiceImpl service;

    @BeforeEach
    void setUp() {
        var properties = new AppointmentBookingProperties(30, 120, 30, 15, 15,
                ZoneId.of("Asia/Ho_Chi_Minh"), new AppointmentBookingProperties.PublicRateLimit(60, 60), 15, 30000L, false);
        service = new AppointmentArrivalApplicationServiceImpl(mock(CoordinationGuardService.class), checkIns,
                mock(AppointmentJpaRepository.class), checkIn, mock(ReceptionWorkflowService.class), auth, arrivals,
                mock(ClinicArrivalProofService.class), properties, Clock.fixed(now, ZoneOffset.UTC));
        when(checkIns.findForUpdate(appointmentId)).thenReturn(Optional.of(new CheckInAppointment(appointmentId,
                dependentProfileId, UUID.randomUUID(), "CONFIRMED", null, null, now.plusSeconds(3600), now.plusSeconds(5400))));
        when(arrivals.find(appointmentId)).thenReturn(Optional.empty());
        when(arrivals.record(any(), any(), any(), any(), any(), any())).thenAnswer(call -> new AppointmentArrivalClaimStore.ArrivalClaim(
                call.getArgument(0), call.getArgument(1), call.getArgument(2), call.getArgument(3), call.getArgument(4), call.getArgument(5), now));
        when(checkIn.checkIn(eq(appointmentId), any())).thenReturn(new CheckedInAppointment(appointmentId, visitId, now, null));
    }

    @Test
    void caregiverWithConfirmedLinkChecksInDependentsAppointment() {
        when(auth.authorize(caregiverAccountId, dependentProfileId)).thenReturn(new AuthorizePatientProfileService.AuthorizedPatientProfile(
                dependentProfileId, AuthorizePatientProfileService.AuthorizationScope.DEPENDENT));

        var response = service.recordQr(appointmentId, caregiverAccountId, "proof", "trace-id");

        assertEquals(dependentProfileId, response.patientProfileId());
        assertTrue(response.checkedIn());
        assertEquals(visitId, response.visitId());
        var command = ArgumentCaptor.forClass(CheckInAppointmentCommand.class);
        verify(checkIn).checkIn(eq(appointmentId), command.capture());
        assertEquals(dependentProfileId, command.getValue().verifiedPatientProfileId());
        assertEquals(caregiverAccountId, command.getValue().actorAccountId());
    }

    @Test
    void patientChecksInOwnAppointmentThroughSelfScope() {
        var selfAccountId = UUID.randomUUID();
        when(auth.authorize(selfAccountId, dependentProfileId)).thenReturn(new AuthorizePatientProfileService.AuthorizedPatientProfile(
                dependentProfileId, AuthorizePatientProfileService.AuthorizationScope.SELF));

        assertEquals(dependentProfileId, service.recordQr(appointmentId, selfAccountId, "proof", "trace-id").patientProfileId());
    }

    @Test
    void strangerWithoutCareRelationshipIsDeniedBeforeAnyWrite() {
        when(auth.authorize(caregiverAccountId, dependentProfileId)).thenThrow(new PatientAuthorizationDeniedException());

        assertEquals("ACCESS_DENIED", assertThrows(AppointmentBookingException.class,
                () -> service.recordQr(appointmentId, caregiverAccountId, "proof", "trace-id")).code());
        verifyNoInteractions(arrivals, checkIn);
    }
}
